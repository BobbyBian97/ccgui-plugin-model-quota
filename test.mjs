// 零依赖自检：node --test test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {
  sessionFromEvent,
  resolveActiveProvider,
  reduceFetchResult,
  errorSummary,
  parseGlmHttpResult,
  parseOpenCodeHttpResult,
  normalizeConfig,
  formatResetInfo,
  subscriptionResetInfo,
} from "./src/main.js";

const autoBoth = { source: "auto", glmKey: "g", glmRegion: "cn", opencodeKey: "o" };
const autoGlm = { source: "auto", glmKey: "g", glmRegion: "cn", opencodeKey: "" };
const fixedGlm = { source: "glm", glmKey: "", glmRegion: "cn", opencodeKey: "" };
const fixedOpenCode = { source: "opencode", glmKey: "", glmRegion: "cn", opencodeKey: "" };

function cachedSnap() {
  const quota = { ok: true, level: "pro", windows: { session: { kind: "session", usedPercent: 30 } }, fetchedAt: 1000 };
  return {
    quotas: { glm: quota, opencode: quota },
    errors: { glm: null, opencode: null },
    lastSuccessAt: { glm: 1000, opencode: 1000 },
  };
}

test("宿主全 null 事件 → 无活动会话", () => {
  assert.equal(sessionFromEvent({ engine: null, sessionId: null, provider: null, model: null }), null);
  assert.equal(sessionFromEvent({}), null);
  assert.equal(sessionFromEvent(null), null);
});

test("pending 会话保留 provider/model（sessionId 为 null）", () => {
  const s = sessionFromEvent({ engine: "claude", sessionId: null, provider: "uuid-1", model: "glm-4.6" });
  assert.deepEqual(s, { engine: "claude", sessionId: null, provider: "uuid-1", model: "glm-4.6" });
});

test("未选择会话：自动模式隐藏，固定源照旧显示", () => {
  assert.equal(resolveActiveProvider(autoBoth, null, {}), null);
  assert.equal(resolveActiveProvider(autoGlm, null, {}), null);
  assert.equal(resolveActiveProvider(fixedGlm, null, {}), "glm");
  assert.equal(resolveActiveProvider(fixedOpenCode, null, {}), "opencode");
});

test("pending 会话按渠道 UUID 映射正常显示", () => {
  const s = sessionFromEvent({ engine: "claude", sessionId: null, provider: "uuid-1", model: "opus" });
  assert.equal(resolveActiveProvider(autoBoth, s, { "uuid-1": "Zhipu GLM" }), "glm");
});

test("活动会话但信息未知/识别为其它：兜底行为保持不变", () => {
  const unknown = sessionFromEvent({ engine: "claude", sessionId: null, provider: null, model: null });
  assert.equal(resolveActiveProvider(autoGlm, unknown, {}), "glm");
  const other = sessionFromEvent({ engine: "claude", sessionId: "s1", provider: "anthropic", model: "claude-4" });
  assert.equal(resolveActiveProvider(autoBoth, other, {}), null);
  assert.equal(resolveActiveProvider(autoGlm, other, {}), "glm");
});

test("鉴权失败：清该源缓存并标记写回，其它源缓存不受影响", () => {
  const snap = cachedSnap();
  const out = reduceFetchResult(snap, "glm", { ok: false, kind: "auth", error: "HTTP 401" }, 5000);
  assert.equal(out.ok, false);
  assert.equal(out.kind, "auth");
  assert.equal(out.invalidateCache, true);
  assert.equal(out.patch.quotas.glm, null);
  assert.deepEqual(out.patch.quotas.opencode, snap.quotas.opencode);
  assert.equal(out.patch.lastSuccessAt.glm, 0);
  assert.deepEqual(out.patch.errors.glm, { kind: "auth", message: "HTTP 401" });
  assert.equal(out.patch.errors.opencode, null);
});

test("非鉴权失败（网络/限流）：保留缓存额度供灰显", () => {
  const snap = cachedSnap();
  for (const kind of ["network", "rateLimited", "api", "http", "parse"]) {
    const out = reduceFetchResult(snap, "glm", { ok: false, kind, error: "boom" }, 5000);
    assert.equal(out.invalidateCache, false);
    assert.equal(out.patch.quotas, undefined);
    assert.equal(snap.quotas.glm.ok, true);
    assert.equal(out.patch.errors.glm.kind, kind);
  }
});

test("查询成功：写入新额度并清除错误", () => {
  const snap = cachedSnap();
  snap.errors.glm = { kind: "auth", message: "old" };
  const out = reduceFetchResult(
    snap,
    "glm",
    { ok: true, level: "max", windows: { weekly: { kind: "weekly", usedPercent: 5 } } },
    9000
  );
  assert.equal(out.ok, true);
  assert.equal(out.invalidateCache, false);
  assert.equal(out.patch.quotas.glm.fetchedAt, 9000);
  assert.equal(out.patch.quotas.glm.level, "max");
  assert.equal(out.patch.errors.glm, null);
  assert.equal(out.patch.lastSuccessAt.glm, 9000);
});

test("鉴权失败的 HTTP / GLM 业务码映射", () => {
  assert.equal(parseGlmHttpResult({ status: 401, body: "{}" }).kind, "auth");
  assert.equal(parseGlmHttpResult({ status: 403, body: "{}" }).kind, "auth");
  assert.equal(parseGlmHttpResult({ status: 200, body: JSON.stringify({ code: 1002, msg: "expired" }) }).kind, "auth");
  assert.equal(parseOpenCodeHttpResult({ status: 401, body: "{}" }).kind, "auth");
  assert.equal(parseOpenCodeHttpResult({ status: 403, body: "{}" }).kind, "auth");
});

test("错误摘要文案", () => {
  assert.equal(errorSummary("glm", { kind: "auth", message: "HTTP 401" }), "GLM 订阅已失效：HTTP 401");
  assert.equal(errorSummary("opencode", { kind: "network", message: "timeout" }), "OpenCode 查询失败：timeout");
});

test("配置开关 showReset：默认开启，显式关闭才关，v1 配置同样默认开启", () => {
  assert.equal(normalizeConfig(null).showReset, true);
  assert.equal(normalizeConfig({ source: "auto", glmKey: "g", opencodeKey: "o" }).showReset, true);
  assert.equal(normalizeConfig({ source: "auto", glmKey: "g", opencodeKey: "o", showReset: false }).showReset, false);
  assert.equal(normalizeConfig({ apiKey: "g", region: "cn" }).showReset, true);
  assert.equal(normalizeConfig({ apiKey: "g", showReset: false }).showReset, false);
});

test("订阅续期时间：格式化到分钟，非法/已过返回 null", () => {
  const now = new Date(2026, 11, 28, 22, 50, 0).getTime();
  assert.equal(formatResetInfo(null, now), null);
  assert.equal(formatResetInfo(0, now), null);
  assert.equal(formatResetInfo("not-a-date", now), null);
  assert.equal(formatResetInfo(now - 1, now), null);
  assert.equal(formatResetInfo(now, now), null);

  const far = formatResetInfo(new Date(2027, 0, 15, 9, 30, 0).getTime(), now);
  assert.equal(far.short, "01-15 09:30");
  assert.equal(far.full, "2027-01-15 09:30");
  assert.equal(far.remaining, "还剩 17 天 10 小时");

  const hours = formatResetInfo(new Date(2026, 11, 29, 10, 20, 0).getTime(), now);
  assert.equal(hours.short, "12-29 10:20");
  assert.equal(hours.remaining, "还剩 11 小时 30 分钟");

  const minutes = formatResetInfo(now + 25 * 60000 + 30000, now);
  assert.equal(minutes.remaining, "还剩 25 分钟");

  const soon = formatResetInfo(now + 30000, now);
  assert.equal(soon.remaining, "不足 1 分钟");
});

test("订阅续期时间只取月度窗口", () => {
  const now = new Date(2026, 11, 28, 22, 50, 0).getTime();
  const monthlyTs = new Date(2027, 0, 1, 0, 0, 0).getTime();
  const info = subscriptionResetInfo(
    { windows: { weekly: { nextResetTime: now + 3600000 }, monthly: { nextResetTime: monthlyTs } } },
    now
  );
  assert.equal(info.short, "01-01 00:00");
  assert.equal(subscriptionResetInfo({ windows: { weekly: { nextResetTime: monthlyTs } } }, now), null);
  assert.equal(subscriptionResetInfo({ windows: { monthly: { nextResetTime: now - 1000 } } }, now), null);
  assert.equal(subscriptionResetInfo(null, now), null);
});
