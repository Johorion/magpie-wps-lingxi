# magpie-wps-lingxi · WPS 灵犀
> **当前可用性（2026-12-04）**：Issue #29–#32 报告签到领取和两条推理通路出现 `PermissionDenied / 40301`，部分报告称官方网页也无法对话或提示账号封禁。这些是用户反馈，维护者尚未使用真实账号独立复现；新增签名校验和具体封控条件均未确认。账号资料、目录或额度查询成功不代表推理可用，`cowork_web` 回退也不保证恢复。请勿将重新登录或更换账号视为已验证的解决办法。详见 [#29](https://github.com/KevinFX-code/magpie-wps-lingxi/issues/29)、[#30](https://github.com/KevinFX-code/magpie-wps-lingxi/issues/30)、[#31](https://github.com/KevinFX-code/magpie-wps-lingxi/issues/31)、[#32](https://github.com/KevinFX-code/magpie-wps-lingxi/issues/32)。

<div align="center">

<img src="./icon.png" width="100" height="100" alt="WPS 灵犀 Logo" />

### WPS 灵犀 (Lingxi Claw) Provider Plugin for Magpie & OpenCode

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

</div>

> **来源与维护**：本仓库由 johorion 维护（见 [NOTICE.md](./NOTICE.md)）。0.3.0 起以**桌面端 agent-runtime** 为主通路，不再使用旧 AIGC 对话端点。0.3.0 起基于该桌面端实现持续改进；各版本变化见 [CHANGELOG](./CHANGELOG.md)。

一个 magpie / OpenCode 供应商插件：登录 WPS 灵犀，把它的模型接进 Magpie、DeepSeek Harness、
Claude Code、Codex、Cursor 等任何支持 OpenAI 格式的客户端。

**桌面端对齐（灵犀 1.3.31）**：11 个默认模型；agent-runtime 为主通路，遇到明确权限拒绝时纯文本请求可回退到 cowork_web。

---

## 📌 登录什么、怎么登录、存哪里、有哪些模型

- **登录什么**：WPS 灵犀账号的网页会话（`wps_sid` Cookie），用于换取智点并调用客户端同款模型；不保存密码，也不登录灵犀之外的其它服务。
- **怎么登录**：`magpie plugin login wps-lingxi`，三条路——浏览器登录（默认）、导入本机灵犀客户端登录态（Windows）、粘贴 `wps_sid` / 整段 Cookie 兜底；详见[登录与使用](#-登录与使用)。
- **登录信息存哪里**：由 magpie 保存在配置目录（`~/.config/magpie` 或 `$XDG_CONFIG_HOME/magpie`）的 `plugin-auth.json`（权限 600，格式与 OpenCode 的 `auth.json` 相同）；本插件只保留 `wps_sid` 与 `uid` 两个键，不写额外的凭据文件。
- **有哪些模型**：登录后取客户端 `GET /api/aioffice/v1/sessions/plans` 的 `data.models`（带倍率与推理档位，随账号/套餐变化）；未登录或目录不可用时的 11 个兜底模型：`deepseek-v4.1-flash`、`deepseek-v4-flash-0731`、`deepseek-v4-pro-0813`、`kimi-k3`、`GLM-5.3`、`GLM-5.3-Flash`、`qwen3.8_max`、`qwen3.8_flash`、`minimax_m3`、`doubao_seed_2_1_pro_260628`、`mimo-v2.6-pro`。

---

## 🌟 核心特性

- 🖥 **桌面客户端主通路**
  与安装包里的 app-server 完全一致：`POST /api/aioffice/v1/cowork/sessions` 建会话 →
  `POST /api/public/v1/credits/runs` 领 run → `POST /api/public/v1/agent-runtime/chat/completions` 对话。
  原生 `messages` / `tools` 进，原生 `tool_calls` / `reasoning_content` / `usage` 出；同时转换 Codex Responses 的 `input`、函数工具和调用结果。
- 🔁 **权限拒绝回退**
  只有上游明确返回 HTTP 403 `PermissionDenied` 才尝试 `cowork_web`。默认只回退纯文本；工具请求保留 403。可通过 `MAGPIE_LINGXI_EXPERIMENTAL_TOOL_CALLS=1` 显式启用文本提示协议实验，但它不是 WPS 原生工具调用，尚未完成真实上游闭环验证。
- 🧵 **会话隔离**
  有稳定会话 ID 时按账号、模型、客户端、模式和会话分别缓存 run。请求未带会话 ID 时每次新建 run，避免不同对话共用上下文；如果客户端每轮不提供稳定 ID，可能增加 run 用量。
- 🧹 **不走旧 AIGC 对话接口**
  `/api/aigc/v3/assistant/...`、`question` 压平和旧正文工具桥已删除。`cowork_web` 用于一次性任务及明确权限拒绝后的纯文本回退；工具文本协议仅在显式实验开关下启用。
- 🎁 **每日签到 + 一次性任务 (`auth.checkin`)**  
  读客户端任务中心 `GET /api/public/v1/tasks`，领取 `daily_check_in`；
  已领过返回 `done`，领到返回 `claimed` 并用领前/领后余额差作为奖励。
  一次性任务**全自动**：上游已判 `claimable` 的直接领；「专家模式 + 使用客户端」
  用一次双标志对话完成；「体验群聊」走网页端同款流程（`cowork_web` 会话 +
  WS `user.input` → 建群 → 解散）。干净账号实测三任务一次签到全部翻转领取。
- 📊 **智点额度 (`auth.usage`)**  
  `GET /api/public/v1/credits/balance`：`total_balance` 是全部来源剩余，接口同时按来源分桶（2027-01-01 实测字段）：
  - **赠送智点** `bonus_credits` / `total_bonus` / `bonus_summary`：每日签到（100/200 智点，连续签到 Day7 起 200/天；批次约 31 天有效）、一次性功能任务（专家模式 200、群聊 400、客户端 800）、活动/兑换码赠送、首次购买加赠。每批带 `expire_time`。
  - **加量包** `purchased_credits` / `total_purchased` / `purchased_summary`：仅付费订阅用户可买，1 元 = 80 智点，官方文档有效期 1 年（372 天）。
  - **套餐智点** `total_contract`：体验版 800/月、标准版 5,000、进阶版 14,000、旗舰版 48,000，按 31 天为一周期发放。
  - **VIP 365 智点** `total_vip_365`：接口另有这一来源的余额字段（具体有效期以官方页面为准）。

  窗口口径：主窗口「智点」在**赠送 + 加量包**两桶的 `total_value`/`total_consumed` 都齐全、且没有套餐/VIP 365 余额时按真实占比显示；存在口径未知的套餐/VIP 365 余额时改用 `balance` 钱包窗口（不拿赠送桶的分母去套全部余额）；余额为 0 时明确报已用 100%。赠送/加量包/套餐/VIP 365 另以 `aside` 分来源行展示余额（不参与路由/聚合，避免重复计额度），赠送与加量包行带各自最早到期批次的 `runsOutAt`/`runsOut`。**这些来源都不是周期刷新**：套餐按月发放是新批次、签到/任务/活动是赠送批次、加量包是购买包，所以不写 `resetsAt`，只用 `runsOutAt`/`runsOut` 表达到期作废。
- ⏳ **临时积分（快到期的那部分）**  
  赠送与加量包批次按 `expire_time` 分档：**15 天内到期**的单独显示成「临时积分」窗口，
  带余额、到期日和 `runsOutAt`/`runsOut`（判据与 jet 插件一致；`MAGPIE_LINGXI_TEMP_DAYS` 可改天数）。
  优先消耗由服务端决定，这里只负责让你看见“哪部分马上要过期”。
- 🔄 **模型目录 (`provider.models`)**  
  只读客户端自己的 `GET /api/aioffice/v1/sessions/plans`（只取 `data.models`，带倍率与推理档位）；
  未登录时用手指量的快照，不假装实时。
- 🔑 **账号导入 + 多账号**  
  三条登录路：浏览器登录自己抓会话、导入本机灵犀客户端登录态（Windows，读客户端 Cookie 库）、
  或直接粘贴 `wps_sid` / 整段 Cookie 兜底。
  凭据只保留 `wps_sid` 与 `uid`，按 `uid` 区分账号，第二个账号不会覆盖第一个。

---

## 🔌 agent-runtime 主通路

| 步骤 | 请求 | 说明 |
|---|---|---|
| 1 | `POST /api/aioffice/v1/cowork/sessions` | `{session_type:"cowork_client", agent_version:2, env:{device_id,device_name,...}}`，返回 `session_id` |
| 2 | `POST /api/public/v1/credits/runs` | `{client_request_id, session_id, model_provider:"lingxi", model_id, agent_input:{...}}`，返回 `run_id` |
| 3 | `POST /api/public/v1/agent-runtime/chat/completions` | 头带 `X-Cc-Session-ID` / `X-Cc-Run-ID`，SSE 返回 |

- 计费按 run：一个 run 内多次调用只扣一次智点。有 `client_metadata.thread_id`（或等效会话 ID）时，session/run 按「账号 × 模型 × 客户端 × 模式 × 会话」缓存 1 小时；
  没有稳定会话 ID 时不缓存，每次创建独立 run。上游报 `SQLNoRows` / 会话不存在时自动重建一次。
- 若上游明确返回 403 `PermissionDenied`，纯文本请求会改用 `cowork_web` WebSocket；默认情况下工具调用、工具历史和图片内容不降级，仍返回 403。
- `MAGPIE_LINGXI_EXPERIMENTAL_TOOL_CALLS=1` 可选择启用 cowork_web 文本工具协议。该协议只把提示词标记转换成 OpenAI `tool_calls`，未证明 WPS 上游会稳定生成这些标记；生产使用前请自行验证工具往返。
- 响应帧：`data:{"code":"Success","usage":{…},"choices":[{"text","reasoning_content","tool_calls","finish_reason"}]}`，
  没有 `[DONE]`，靠 `finish_reason` 收尾；`code != Success` 直接作为上游错误返回。
- 请求头（与客户端一致）：`X-Client-Type: lingxi_claw`、`X-Client-Lang: zh-CN`、
  `X-Cc-Agent-Type: lingxi_claw`，Cookie 带 `copilot_server_branch` 时再加 `X-Cc-Region`。

---

## ✅ 与桌面客户端对齐清单（1.3.31）

| 项 | 状态 | 说明 |
|---|---|---|
| 对话端点 | ✅ | `agent-runtime/chat/completions` 主通路；明确 `PermissionDenied` 时纯文本回退 `cowork_web` |
| 会话 / run | ✅ | cowork 会话 + credits/runs，`session_type:"cowork_client"`、`agent_version:2` |
| 请求头 | ✅ | `X-Client-Type`、`X-Client-Lang`、`X-Cc-Agent-Type`、`X-Cc-Session-ID`、`X-Cc-Run-ID`、`X-Request-Id`；有 `copilot_server_branch` 时带 `X-Cc-Region` |
| 模型目录 | ✅ | 登录后只取 `sessions/plans` 的 `data.models`；未登录用真实模型快照 |
| 思考档位 | ✅ | 每个模型按目录里的 `reasoning_efforts` 生成 `variants`（对象），宿主选档后原样作为 `reasoning_effort` 发上游 |
| 工具调用 | ✅ | agent-runtime 使用原生 `tools` / `tool_calls`；cowork_web 文本工具协议为显式 opt-in 实验功能 |
| 流式帧 | ✅ | `choices[].text` / `reasoning_content` / `tool_calls` / `finish_reason`，`code != Success` 即报错 |
| 用量 | ✅ | `usage` 原样带回；`cached_tokens` / `reasoning_tokens` 归一成 OpenAI 形状 |
| 会话缓存 | ✅ | 按对话 ID 隔离并缓存 1 小时；缺少 ID 时每次新建 run；过期会话重建一次 |
| 额度 | ✅ | `credits/balance`：`total_balance` 为全部剩余；`bonus_summary` + `purchased_summary` 齐全且无套餐/VIP 365 余额时算占比，否则用钱包窗口；分来源行展示赠送/加量包/套餐/VIP 365，最早到期批次写 `runsOutAt`/`runsOut` |
| 签到 | ✅ | `tasks` + `tasks/{key}/claim`；已领返回 `done` |
| 多账号 | ✅ | 按 `uid` 区分（无 uid 用 sid 尾部），不互相覆盖 |
| 错误语义 | ✅ | `InvalidArgument` / 审核拦截 → 400；`PermissionDenied` → 403，纯文本默认尝试回退，工具请求默认保留 403 |
| 一次性任务·群聊 | ✅ | 网页端同款流程：`cowork_web` 会话 + WS `user.input` → 建群 → 解散（issue #5 的 400 根因已修：空会话缺真实使用信号） |
| 一次性任务·专家/客户端 | ✅ 已验证 | v0.3.15 的 `execution_status` 生命周期（running → 对话 → completed，真实内核抓包复刻）是真根因修复；未领账号实测两任务同时翻转并自动领取（issue #5） |
| 脚手架 | ✅ | `check.mjs` 30 通过 / 0 警告 / 0 失败；`score.mjs` 身份门通过、自动分 65/65 |

> 三个一次性任务的翻转已在未领账号实测通过（issue #5 三轮验证），
> 过程与协议依据见 [`docs/ONE-TIME-TASKS.md`](./docs/ONE-TIME-TASKS.md)。

### 怎么验一次性任务

```bash
# 只读：看任务状态（group_chat 是否 incomplete/claimable/claimed）
node tests/test_tasks.mjs --sid "你的 wps_sid"
```

脚本会：列出任务 → 完成未完成的任务动作（专家/客户端对话、建群）→ 重拉任务 →
领取所有 `claimable`，并打印每一步前后的 `status`。

---

## 🧮 提示词预算（0.3.0）

上游按 **token** 限量，超了不会告诉你「太长」，而是直接 `400 AI服务异常`，整轮失败、也不说原因。
实测上限约 150K token（中文填充约 175 token/KB，混合内容约 255 token/KB）。

插件在**发请求之前**按字节做保守裁剪：

| 步骤 | 行为 |
|---|---|
| 1. 掐长条 | 单条消息超过 `MAGPIE_LINGXI_MAX_MESSAGE_KB`（默认 `48`）→ 掐头去尾留标记，**不整条丢** |
| 2. 丢历史 | 还超就从最老的一端整条丢，`system` 消息一律保留（工具协议在里面） |
| 3. 保配对 | 丢完若头一条是 `tool` 结果，继续丢 —— `tool_calls` 与结果必须成对，孤儿结果会被上游拒 |
| 4. 留标记 | 插一行 `[历史已压缩：更早的 N 条消息被省略…]`，让模型知道历史不完整 |

```bash
MAGPIE_LINGXI_MAX_PROMPT_KB=320     # 总预算，默认 320KB（约 80K token，留一半余量）
MAGPIE_LINGXI_MAX_MESSAGE_KB=48     # 单条上限，默认 48KB
MAGPIE_LINGXI_PLANE=cowork_web     # 可选：强制 cowork_web；图片请求会被拒绝，工具需显式启用实验开关
MAGPIE_LINGXI_EXPERIMENTAL_TOOL_CALLS=1 # 可选：启用未验证的 cowork_web 文本工具协议实验
```

> 为什么需要：网页端时代（0.2.2）靠的是同一个预算才把一个 961KB、已经彻底打不开的会话救回来。
> 桌面端有了真实 `usage`，理论上 DSH 会自己压缩，但一次 500KB 的粘贴仍然能瞬间把单轮顶爆 ——
> 第 1 步就是为这种情况准备的。
>
> 裁剪触发时会在 stderr 打一行 `[magpie-wps-lingxi] 提示词超过 320KB，已省略 N 条历史…`，不静默。

---

## 📦 安装

```bash
# 从本仓库源码安装
magpie plugin add github:Johorion/magpie-wps-lingxi

# 或在本地开发目录
magpie plugin add /path/to/magpie-wps-lingxi
```

也可以写进 `~/.config/magpie/plugins.json`：

```json
{
  "plugins": [{ "spec": "github:Johorion/magpie-wps-lingxi" }]
}
```

> 安装前先关掉上游同名插件：两者声明同一个 provider id `wps-lingxi`，同时启用会互相覆盖。

> **通过 npm 安装（推荐）**：[`@johorion/magpie-wps-lingxi`](https://www.npmjs.com/package/@johorion/magpie-wps-lingxi) 当前 `latest` 为 `0.3.6`。在 Magpie 中运行：
> ```bash
> magpie plugin add @johorion/magpie-wps-lingxi
> ```
> 也可以直接从 GitHub 主线安装：`magpie plugin add github:Johorion/magpie-wps-lingxi`.

---

## 🚀 登录与使用

```bash
magpie plugin login wps-lingxi
```

或在 Magpie 桌面客户端的 Provider 面板点 **Login**：

1. **浏览器登录（默认）**：插件直接打开 WPS 登录页（`https://lingxi.wps.cn/`），你在浏览器里正常登录，
   登录成功后插件自己读取会话并保存账号 —— **不弹本地页面、不复制 Cookie、不需要任何粘贴**。
   支持任意 Chromium 内核浏览器：Chrome / Edge / Brave / Vivaldi / 360极速 / 360安全 / QQ / 搜狗；
   找不到时可用 `MAGPIE_LINGXI_BROWSER` 指定浏览器 exe（360 安全浏览器可能不支持调试端口，建议 360极速）。
2. **导入本机灵犀客户端账号**：已经在灵犀客户端登录过时，点这一项直接读客户端本地会话，
   不打开浏览器、不用重新登录、也不用填任何路径（自动扫描客户端数据目录；Windows
   用 DPAPI + AES-GCM 解密客户端 Cookie 库，macOS 的客户端 Cookie 本身就是明文存储、
   直接读取即可 —— 1.3.27 / 1.3.31 实测，需 Node 22+）。
3. **粘贴 Cookie 登录（兜底）**：上面两条都走不通时（没装客户端、浏览器不支持调试端口、
   或在别人的机器上临时用），选这一项粘贴 `wps_sid` 或整段 Cookie 即可 ——
   从浏览器 DevTools 的 Application → Cookies 里复制 `wps_sid`，或直接粘 `Cookie:` 那一行。
   插件只保留 `wps_sid` + `uid` 两个键，`lang` / `kso_sid` / `rtk` 这类噪声一律丢掉；
   提交时先打上游 `account/profile` 验一次（`wps.cn` 不通自动回落 `kdocs.cn`），
   粘错了当场报「Cookie 无效或已过期」，不会把一个坏账号存进列表。

多账号：凭据按 `uid` 区分（没有 `uid` 时按 `wps_sid` 尾部），界面显示尾号 4 位。

> **卡片名还是「WPS 灵犀账户」的旧账号**不会自己变成 `wps-<uid>`：迁移写在 `auth.refresh` 里，
> magpie 只在 `expires` 前 5 分钟才调它，`expires` 还在很久以后的账号就等不到。
> 删掉那个账号，重登一次即可（浏览器登录或「导入本机灵犀客户端账号」）。

查看额度与签到：

```bash
magpie quota wps-lingxi
magpie accounts checkin
```

### 登录态与错误映射

- 上游 HTTP 401 保留为 401；HTTP 403 只有明确的鉴权失败（`upstreamCode` 为 `UserUnauthorized` / `Unauthorized`，或文案明确写出「登录态失效」「凭据失效」等）才映射为 401。智点不足等业务 403 保持 403，不提示「登录态失效」，也不再被改成 404。
- `auth.usage` 的余额接口返回 401/403 时，会额外请求一次不缓存的 `account/profile` 复核登录态：只有 profile 也返回 401/403 才报 `signIn: "expired"`；profile 成功、网络错误、5xx 或响应格式异常都保留登录态（`signIn: "kept"`），错误文案中带上复核失败原因。
- 非流式错误响应在「映射为 401 且没有明确鉴权信号」时会带 `X-Magpie-Sign-In: kept`，避免宿主把仍有登录态的账号标成失效。覆盖最外层异常、`coworkWebChat` 建会话/非流式 web 错误和 `agentChat` 非流式 body 读取；流式响应已以 200 发出，SSE 错误帧无法再设置响应头。
- `auth.usage` 成功读取不再返回 `signIn: "kept"`：一次干净的额度读取会清除该账号旧的登录异常标记。
