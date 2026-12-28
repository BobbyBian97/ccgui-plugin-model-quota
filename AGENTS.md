# AGENTS.md

CC GUI 插件「模型额度胶囊」：单文件 ESM 源码 `src/main.js`，零第三方依赖。

## 按需读取的指针

- **构建 / 测试 / 发版**：看 README.md「开发」「发版」两节。自检命令：`npm test`（`node --test test.mjs`）、`npm run build`（`node build.mjs`，含体积与黑名单检查）。CI 见 `.github/workflows/`。
- **宿主插件 SDK 契约**（`ctx.*`、权限门禁、manifest 字段）：`~/.claude/skills/ccgui-plugin-creator/references/sdk-api.md`。改 `ctx` 调用、权限或 manifest 前先查；文档里没有的 API 视为不存在。
- **宿主源码稀疏检出**：`D:\workspace\desktop-cc-gui`（远程 `zhukunpenglinyutong/desktop-cc-gui`，仅检出 `src/features/plugins/runtime`、`src/features/chat/store`、`packages/plugin-sdk`）。插件行为依赖宿主事件载荷或时序时查这里：
  - `src/features/plugins/runtime/events.ts` — `session://activated` / `session://selection-changed` 载荷契约：清空全部标签时四个字段全为 null；pending 标签 `sessionId: null` 但可能带默认 provider/model。
  - `src/features/chat/store/tabs.ts`、`selection.ts` — 事件触发点与选择解析。
- **本机安装与重载**：把 `dist/` 复制到 `~/.ccgui-next/plugins/model-quota/`，同步 `~/.ccgui-next/plugins.json` 里的 `version`，然后在 CC GUI 窗口按 F5。不要终止 `ccgui-next.exe`。
- **术语**：GLOSSARY.md。
