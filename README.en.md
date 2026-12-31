# magpie-wps-lingxi · WPS Lingxi

> **Current availability (2026-12-04)**: Issues #29–#32 report `PermissionDenied / 40301` on check-in claims and both inference paths; some reports say the official web page also cannot chat or shows an account ban. These are user reports; the maintainer has not independently reproduced them with a real account, and the new signature checks and the exact blocking conditions are unconfirmed. A successful account profile, catalog or usage query does not mean inference works, and the `cowork_web` fallback does not guarantee recovery. Please do not treat re-login or switching accounts as a verified fix. See [#29](https://github.com/KevinFX-code/magpie-wps-lingxi/issues/29), [#30](https://github.com/KevinFX-code/magpie-wps-lingxi/issues/30), [#31](https://github.com/KevinFX-code/magpie-wps-lingxi/issues/31), [#32](https://github.com/KevinFX-code/magpie-wps-lingxi/issues/32).

<div align="center">

<img src="./icon.png" width="100" height="100" alt="WPS Lingxi Logo" />

### WPS Lingxi (Lingxi Claw) Provider Plugin for Magpie & OpenCode

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

</div>

> **Origin and maintenance**: This repository is maintained by johorion (see [NOTICE.md](./NOTICE.md)). Since 0.3.0 the **desktop agent-runtime** is the primary path and the legacy AIGC chat endpoints are no longer used. Since 0.3.0 it is continuously improved on top of that desktop implementation; see [CHANGELOG](./CHANGELOG.md) for the changes in each version.

A magpie / OpenCode provider plugin: sign in to WPS Lingxi and connect its models to Magpie, DeepSeek Harness,
Claude Code, Codex, Cursor or any other client that speaks the OpenAI format.

**Desktop alignment (Lingxi 1.3.31)**: 11 default models; agent-runtime is the primary path, and plain-text requests fall back to cowork_web when the upstream explicitly returns PermissionDenied.

---

## 📌 What you sign in to, how to sign in, where it is stored, which models you get

- **What you sign in to**: the web session of your WPS Lingxi account (the `wps_sid` Cookie), used to spend 智点 (credits) and call the same models as the desktop client. No password is stored and no service other than Lingxi is signed in to.
- **How to sign in**: `magpie plugin login wps-lingxi`, with three paths — browser login (default), importing the local Lingxi client session (Windows), or pasting `wps_sid` / a whole Cookie as a fallback; see [Sign-in and usage](#-sign-in-and-usage).
- **Where the sign-in data is stored**: magpie stores it in `plugin-auth.json` (mode 600, same format as OpenCode's `auth.json`) inside the config directory (`~/.config/magpie` or `$XDG_CONFIG_HOME/magpie`); this plugin keeps only `wps_sid` and `uid` and writes no extra credential files.
- **Which models you get**: once signed in, the client's `GET /api/aioffice/v1/sessions/plans` → `data.models` (with multipliers and reasoning levels; varies by account / plan). When signed out or when the catalog is unavailable, the 11 fallback models are: `deepseek-v4.1-flash`, `deepseek-v4-flash-0731`, `deepseek-v4-pro-0813`, `kimi-k3`, `GLM-5.3`, `GLM-5.3-Flash`, `qwen3.8_max`, `qwen3.8_flash`, `minimax_m3`, `doubao_seed_2_1_pro_260628`, `mimo-v2.6-pro`.

---

## 🌟 Core features

- 🖥 **Desktop client as the primary path**
  Identical to the app-server inside the installer: `POST /api/aioffice/v1/cowork/sessions` creates a session →
  `POST /api/public/v1/credits/runs` claims a run → `POST /api/public/v1/agent-runtime/chat/completions` chats.
  Native `messages` / `tools` in; native `tool_calls` / `reasoning_content` / `usage` out; it also converts Codex Responses `input`, function tools and tool results.
- 🔁 **PermissionDenied fallback**
  Only an explicit HTTP 403 `PermissionDenied` from upstream triggers `cowork_web`. By default only plain text falls back; tool requests keep the 403. `MAGPIE_LINGXI_EXPERIMENTAL_TOOL_CALLS=1` explicitly enables the text-prompt protocol experiment, but that is not WPS native tool calling and has not been verified end-to-end against the real upstream.
- 🧵 **Session isolation**
  With a stable session ID, runs are cached per account × model × client × mode × session. Requests without a session ID create a new run every time so that conversations never share context; if a client does not provide a stable ID each turn, run usage may increase.
- 🧹 **No legacy AIGC chat endpoints**
  `/api/aigc/v3/assistant/...`, `question` flattening and the old plain-text tool bridge have been removed. `cowork_web` is only used for one-time tasks and for plain-text fallback after an explicit PermissionDenied; the text tool protocol is enabled only behind the explicit experimental switch.
- 🎁 **Daily check-in + one-time tasks (`auth.checkin`)**
  Reads the client task center `GET /api/public/v1/tasks` and claims `daily_check_in`;
  an already-claimed task returns `done`, a successful claim returns `claimed` with the before/after balance delta as the reward.
  One-time tasks are **fully automatic**: tasks upstream already marks `claimable` are claimed directly; "expert mode + use the client"
  is completed with one dual-flag conversation; "try group chat" follows the same flow as the web client (`cowork_web` session +
  WS `user.input` → create group → dissolve). On a clean account all three tasks flipped and were claimed in a single check-in.
- 📊 **Credits usage (`auth.usage`)**
  `GET /api/public/v1/credits/balance`: `total_balance` is what remains, `bonus_summary.total_value/total_consumed`
  gives the used ratio; wallet-type accounts (no total) report used 100% when the balance reaches zero and a `balance` wallet window when it is positive, so they never drop out of routing.
- ⏳ **Temporary credits (the part about to expire)**
  Bonus batches are grouped by `expire_time`: batches **expiring within 15 days** are shown as separate "temporary credits" windows
  with balance and expiry date (same criterion as the jet plugin; `MAGPIE_LINGXI_TEMP_DAYS` changes the number of days).
  Consumption order is decided by the server; this only lets you see which part is about to expire.
- 🔄 **Model catalog (`provider.models`)**
  Reads only the client's own `GET /api/aioffice/v1/sessions/plans` (only `data.models`, with multipliers and reasoning levels);
  when signed out it falls back to a hand-measured snapshot and never pretends to be live.
- 🔑 **Account import + multi-account**
  Three sign-in paths: browser login that captures the session itself, importing the local Lingxi client session (Windows, reads the client cookie database),
  or pasting `wps_sid` / a whole Cookie as a fallback.
  Only `wps_sid` and `uid` are kept; accounts are distinguished by `uid`, so a second account never overwrites the first.

---

## 🔌 agent-runtime primary path

| Step | Request | Notes |
|---|---|---|
| 1 | `POST /api/aioffice/v1/cowork/sessions` | `{session_type:"cowork_client", agent_version:2, env:{device_id,device_name,...}}`, returns `session_id` |
| 2 | `POST /api/public/v1/credits/runs` | `{client_request_id, session_id, model_provider:"lingxi", model_id, agent_input:{...}}`, returns `run_id` |
| 3 | `POST /api/public/v1/agent-runtime/chat/completions` | headers `X-Cc-Session-ID` / `X-Cc-Run-ID`, SSE response |

- Billing is per run: multiple calls inside one run cost one credit. With `client_metadata.thread_id` (or an equivalent session ID), session/run is cached for 1 hour per "account × model × client × mode × session";
  without a stable session ID nothing is cached and every request creates an isolated run. When upstream reports `SQLNoRows` / session not found, the session is recreated once automatically.
- If upstream explicitly returns 403 `PermissionDenied`, plain-text requests switch to the `cowork_web` WebSocket; by default tool calls, tool history and image content do not downgrade and still return 403.
- `MAGPIE_LINGXI_EXPERIMENTAL_TOOL_CALLS=1` optionally enables the cowork_web text tool protocol. That protocol only converts prompt markers into OpenAI `tool_calls` and does not prove that WPS upstream reliably generates those markers; verify tool round-trips yourself before production use.
- Response frames: `data:{"code":"Success","usage":{…},"choices":[{"text","reasoning_content","tool_calls","finish_reason"}]}`;
  there is no `[DONE]`, the stream ends with `finish_reason`; `code != Success` is returned directly as an upstream error.
- Request headers (same as the client): `X-Client-Type: lingxi_claw`, `X-Client-Lang: zh-CN`,
  `X-Cc-Agent-Type: lingxi_claw`; when the Cookie carries `copilot_server_branch`, `X-Cc-Region` is added.

---

## ✅ Alignment checklist with the desktop client (1.3.31)

| Item | Status | Notes |
|---|---|---|
| Chat endpoint | ✅ | `agent-runtime/chat/completions` is the primary path; plain text falls back to `cowork_web` on an explicit `PermissionDenied` |
| Session / run | ✅ | cowork session + credits/runs, `session_type:"cowork_client"`, `agent_version:2` |
| Request headers | ✅ | `X-Client-Type`, `X-Client-Lang`, `X-Cc-Agent-Type`, `X-Cc-Session-ID`, `X-Cc-Run-ID`, `X-Request-Id`; `X-Cc-Region` when `copilot_server_branch` is present |
| Model catalog | ✅ | Once signed in, only `data.models` from `sessions/plans`; when signed out, a real model snapshot |
| Reasoning levels | ✅ | Each model's `variants` (object) are generated from the catalog's `reasoning_efforts`; the host's choice is sent upstream as `reasoning_effort` |
| Tool calling | ✅ | agent-runtime uses native `tools` / `tool_calls`; the cowork_web text tool protocol is an explicit opt-in experiment |
| Streaming frames | ✅ | `choices[].text` / `reasoning_content` / `tool_calls` / `finish_reason`; `code != Success` raises an error |
| Usage | ✅ | `usage` is passed through; `cached_tokens` / `reasoning_tokens` are normalized to the OpenAI shape |
| Session cache | ✅ | Isolated by conversation ID and cached for 1 hour; without an ID every request creates a new run; expired sessions are recreated once |
| Quota | ✅ | `credits/balance`: `total_balance` + `bonus_summary` compute used; without a total, zero balance reports used 100% and positive balance uses a wallet window |
| Check-in | ✅ | `tasks` + `tasks/{key}/claim`; already claimed returns `done` |
| Multi-account | ✅ | Distinguished by `uid` (fall back to the sid tail), without overwriting each other |
| Error semantics | ✅ | `InvalidArgument` / moderation blocks → 400; `PermissionDenied` → 403, plain text tries fallback by default, tool requests keep 403 by default |
| One-time task · group chat | ✅ | Same flow as the web client: `cowork_web` session + WS `user.input` → create group → dissolve (issue #5's 400 root cause fixed: an empty session lacks a real usage signal) |
| One-time task · expert/client | ✅ Verified | v0.3.15's `execution_status` lifecycle (running → chat → completed, reconstructed from a real kernel capture) is the real root-cause fix; on an unclaimed account both tasks flipped and were claimed automatically (issue #5) |
| Scaffolding | ✅ | `check.mjs` 30 passed / 0 warnings / 0 failures; `score.mjs` identity gates passed, auto score 65/65 |

> The three one-time tasks were measured to flip on an unclaimed account (issue #5, three rounds of verification);
> process and protocol evidence are in [`docs/ONE-TIME-TASKS.md`](./docs/ONE-TIME-TASKS.md).

### How to verify one-time tasks

```bash
# Read-only: show task status (whether group_chat is incomplete/claimable/claimed)
node tests/test_tasks.mjs --sid "your wps_sid"
```

The script lists tasks → performs the incomplete task actions (expert/client conversation, group creation) → re-fetches tasks →
claims everything `claimable`, printing the `status` before and after each step.

---

## 🧮 Prompt budget (0.3.0)

Upstream limits by **token**; when exceeded it does not say "too long" but returns `400 AI service error`, failing the whole turn without a reason.
The measured limit is about 150K tokens (Chinese filler ≈ 175 tokens/KB, mixed content ≈ 255 tokens/KB).

Before sending a request, the plugin trims conservatively by bytes:

| Step | Behavior |
|---|---|
| 1. Trim long items | A single message over `MAGPIE_LINGXI_MAX_MESSAGE_KB` (default `48`) is trimmed head and tail with a marker, **never dropped whole** |
| 2. Drop history | If still over, drop whole messages from the oldest end; `system` messages are always kept (the tool protocol lives there) |
| 3. Keep pairs | If the first remaining message is a `tool` result, keep dropping — `tool_calls` and results must pair up, orphan results are rejected upstream |
| 4. Leave a marker | Insert `[History compacted: earlier N messages omitted…]` so the model knows history is incomplete |

```bash
MAGPIE_LINGXI_MAX_PROMPT_KB=320     # total budget, default 320KB (~80K tokens, half the limit kept as headroom)
MAGPIE_LINGXI_MAX_MESSAGE_KB=48     # per-message limit, default 48KB
MAGPIE_LINGXI_PLANE=cowork_web     # optional: force cowork_web; image requests are rejected, tools need the explicit experimental switch
MAGPIE_LINGXI_EXPERIMENTAL_TOOL_CALLS=1 # optional: enable the unverified cowork_web text tool protocol experiment
```

> Why this exists: in the web era (0.2.2) this same budget rescued a 961KB conversation that had become completely unusable.
> With the desktop client's real `usage`, DSH should compact on its own in theory, but a single 500KB paste can still blow up one turn immediately —
> step 1 is exactly for that.
>
> When trimming triggers, a line `[magpie-wps-lingxi] prompt exceeds 320KB, omitted N history messages…` is printed to stderr — never silently.

---

## 📦 Installation

```bash
# Install from this repository's source
magpie plugin add github:Johorion/magpie-wps-lingxi

# Or from a local development directory
magpie plugin add /path/to/magpie-wps-lingxi
```

You can also write it into `~/.config/magpie/plugins.json`:

```json
{
  "plugins": [{ "spec": "github:Johorion/magpie-wps-lingxi" }]
}
```

> Disable any upstream plugin with the same name first: both declare the same provider id `wps-lingxi`, and enabling both makes them overwrite each other.

> **Install via npm (recommended)**: [`@johorion/magpie-wps-lingxi`](https://www.npmjs.com/package/@johorion/magpie-wps-lingxi) currently has `latest` at `0.3.6`. In Magpie run:
> ```bash
> magpie plugin add @johorion/magpie-wps-lingxi
> ```
> You can also install straight from GitHub main: `magpie plugin add github:Johorion/magpie-wps-lingxi`.

---

## 🚀 Sign-in and usage

```bash
magpie plugin login wps-lingxi
```

Or click **Login** on the provider panel in the Magpie desktop client:

1. **Browser login (default)**: the plugin opens the WPS login page (`https://lingxi.wps.cn/`); sign in normally in the browser, and the plugin reads the session and saves the account itself — **no local page, no copying cookies, no pasting**.
   Any Chromium-based browser works: Chrome / Edge / Brave / Vivaldi / 360 Extreme / 360 Secure / QQ / Sogou;
   if none is found, set `MAGPIE_LINGXI_BROWSER` to a browser exe (360 Secure may not support the debug port; 360 Extreme is recommended).
2. **Import the local Lingxi client account**: if you are already signed in on the Lingxi desktop client, pick this to read the client's local session directly —
   no browser, no re-login, no path to fill in (the client data directory is scanned automatically; on Windows
   the client cookie database is decrypted with DPAPI + AES-GCM, on macOS the client cookies are stored in plain text
   and read directly — tested on 1.3.27 / 1.3.31, requires Node 22+).
3. **Paste a Cookie (fallback)**: when neither of the above works (no client installed, browser does not support the debug port,
   or temporarily on someone else's machine), pick this and paste `wps_sid` or a whole Cookie —
   copy `wps_sid` from DevTools → Application → Cookies, or paste the whole `Cookie:` line.
   The plugin keeps only `wps_sid` + `uid` and drops noise such as `lang` / `kso_sid` / `rtk`;
   on submit it verifies once against upstream `account/profile` (`wps.cn` falls back to `kdocs.cn` automatically),
   and a bad paste reports "Cookie invalid or expired" on the spot instead of storing a broken account.

Multi-account: credentials are distinguished by `uid` (fall back to the tail of `wps_sid`), and the UI shows the last 4 characters.

> **Old accounts still titled "WPS Lingxi account"** will not turn into `wps-<uid>` by themselves: the migration lives in `auth.refresh`,
> which magpie only calls 5 minutes before `expires`, so accounts whose `expires` is far in the future never reach it.
> Delete that account and sign in again (browser login or "import the local Lingxi client account").

View usage and check in:

```bash
magpie quota wps-lingxi
magpie accounts checkin
```

### Sign-in state and error mapping

- Upstream HTTP 401 stays 401. HTTP 403 is mapped to 401 only for an explicit authentication failure (`upstreamCode` is `UserUnauthorized` / `Unauthorized`, or the text explicitly says the login state/credential has expired). Business 403s such as exhausted credits keep 403, no longer show a "sign-in expired" hint, and are no longer rewritten to 404.
- When the `auth.usage` balance endpoint returns 401/403, the plugin makes one uncached `account/profile` request to re-check the sign-in: only a profile 401/403 reports `signIn: "expired"`; a successful profile, a network error, a 5xx or a malformed profile response keeps the sign-in (`signIn: "kept"`) and includes the re-check failure in the error text.
- Non-streaming error responses carry `X-Magpie-Sign-In: kept` when they map to 401 without an explicit authentication signal, so the host does not mark an account that is still signed in as lapsed. This covers the outer catch, `coworkWebChat` session creation / non-streaming web errors and the non-streaming body read in `agentChat`; streaming responses have already been sent as 200, so their SSE error frames cannot set response headers.
- A successful `auth.usage` read no longer returns `signIn: "kept"`: per the host semantics, a clean usage read clears the account's old sign-in error marker.
