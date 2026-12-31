# 模型额度胶囊（model-quota）

在 CC GUI 输入框状态栏展示当前会话所选渠道额度的插件；本表固化插件语境里的核心术语。

## Language

**数据源（数据源 / source）**:
插件支持的额度查询渠道，当前为智谱 GLM Coding Plan（`glm`）与 OpenCode Go（`opencode`）。每个**数据源**有独立的 API Key 与额度窗口。
_Avoid_: 提供商、provider（与宿主会话事件里的渠道字段区分）

**渠道（channel）**:
宿主模型目录里登记的模型提供方条目，会话事件以渠道 UUID 指代它；通过宿主 `models.catalog()` 映射为显示名后才能识别为某个**数据源**。
_Avoid_: 数据源（当指宿主侧的模型提供方时）

**活动会话（active session）**:
宿主当前激活的标签页所对应的会话或 pending 新会话；宿主在 `session://activated` / `session://selection-changed` 中报告其 engine、sessionId、provider、model。
_Avoid_: 当前项目、选中会话

**未选择会话（no active session）**:
宿主清空全部标签页（四个会话字段全为 null）的状态，即界面上没有打开任何项目或会话。自动模式下此时不显示胶囊；固定**数据源**模式不受影响。

**pending 会话（pending session）**:
尚未发送首条消息的新会话标签页，`sessionId` 为 null，但可能带有宿主默认的 **渠道** / 模型。它仍算**活动会话**。

**订阅已失效（subscription invalid）**:
数据源接口鉴权失败（HTTP 401/403 或 GLM 业务码 1001–1004）所对应的状态，包含 API Key 无效与订阅到期两种情况。进入该状态时丢弃该**数据源**的**缓存额度**并显示「订阅已失效」。
_Avoid_: Key 无效（仅指其中一种成因）

**缓存额度（cached quota）**:
最近一次成功查询后保存在本机插件存储里的额度快照。非鉴权失败时仍可灰显降级展示；**订阅已失效**时必须丢弃。
_Avoid_: 上次数据、历史额度

**订阅续期时间（renewal time）**:
当前**数据源**月度额度窗口的下次重置时间（GLM `TIME_LIMIT.nextResetTime`、OpenCode `monthly.resetsAt`），作为订阅周期续期点展示，精确到分钟。无月度窗口或时间已过时不展示；是否显示由全局配置开关 `showReset`（默认开启）控制。
_Avoid_: 订阅到期时间、到期日
