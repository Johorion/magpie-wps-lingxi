import test from "node:test"
import assert from "node:assert/strict"
import WPSLingxiAuthPlugin, { _internal } from "../index.mjs"

const { chatErrorStatus, isExplicitAuthFailure, signInHintForError } = _internal
const FAKE_COOKIE = "FAKESID_PLAIN_ALNUM_0123456789"

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } })
}

// 通过 loader.fetch 走完整非流式链路；只伪造 globalThis.fetch，不访问真实上游。
async function fetchThroughLoader(fetchImpl, { plane } = {}) {
  const plugin = await WPSLingxiAuthPlugin({}, {})
  const loader = await plugin.auth.loader(async () => ({ metadata: { cookie: FAKE_COOKIE } }))
  const originalFetch = globalThis.fetch
  const originalPlane = process.env.MAGPIE_LINGXI_PLANE
  globalThis.fetch = fetchImpl
  if (plane === undefined) delete process.env.MAGPIE_LINGXI_PLANE
  else process.env.MAGPIE_LINGXI_PLANE = plane
  try {
    return await loader.fetch("https://magpie.test/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: "deepseek-v4.1-flash", messages: [{ role: "user", content: "你好" }], stream: false }),
    })
  } finally {
    globalThis.fetch = originalFetch
    if (originalPlane === undefined) delete process.env.MAGPIE_LINGXI_PLANE
    else process.env.MAGPIE_LINGXI_PLANE = originalPlane
  }
}

// 建会话 + 领 run 成功，由 agent chat 请求返回给定响应。
function ensureRunStub(chatResponse) {
  return async (url) => {
    const text = String(url)
    if (text.includes("/cowork/sessions")) return jsonResponse({ data: { session_id: "sess-1" } })
    if (text.includes("/credits/runs")) return jsonResponse({ data: { run_id: "run-1", group_id: "grp-1" } })
    if (text.includes("/agent-runtime/chat/completions")) return chatResponse()
    throw new Error(`unexpected fetch: ${text}`)
  }
}

test("chatErrorStatus：401 只按状态映射，不看文案", () => {
  assert.equal(chatErrorStatus({ status: 401, message: "whatever" }), 401)
  assert.equal(chatErrorStatus({ status: 401, message: "WPS 灵犀上游返回 401：HTTP 401 upstream" }), 401)
})

test("chatErrorStatus：403 额度/业务限制保持 403，不变 404/401", () => {
  assert.equal(chatErrorStatus({ status: 403, message: "智点额度已用完，请充值", upstreamCode: "QuotaExhausted" }), 403)
  assert.equal(chatErrorStatus({ status: 403, message: "quota exhausted" }), 403)
  assert.equal(chatErrorStatus({ status: 403, message: "PermissionDenied 权限不足", upstreamCode: "PermissionDenied" }), 403)
})

test("chatErrorStatus：403 仅在明确鉴权失败时映射 401", () => {
  assert.equal(chatErrorStatus({ status: 403, message: "UserUnauthorized" }), 401)
  assert.equal(chatErrorStatus({ status: 403, message: "forbidden", upstreamCode: "UserUnauthorized" }), 401)
  assert.equal(chatErrorStatus({ status: 403, message: "forbidden", upstreamCode: "Unauthorized" }), 401)
  assert.equal(chatErrorStatus({ status: 403, message: "登录态失效，请重新登录" }), 401)
  assert.equal(chatErrorStatus({ status: 403, message: "凭据失效" }), 401)
})

test("chatErrorStatus：其它状态沿用既有映射", () => {
  assert.equal(chatErrorStatus({ status: 400, upstreamCode: "InvalidArgument", message: "bad" }), 400)
  assert.equal(chatErrorStatus({ status: 400, message: "AuditFailed" }), 400)
  assert.equal(chatErrorStatus({ status: 422, message: "unprocessable" }), 404)
  assert.equal(chatErrorStatus({ status: 400, message: "bad request" }), 404)
  assert.equal(chatErrorStatus({ status: 404, message: "not found" }), 404)
  assert.equal(chatErrorStatus({ status: 503, message: "unavailable" }), 503)
  assert.equal(chatErrorStatus(new Error("network down")), 502)
  assert.equal(chatErrorStatus({ code: "invalid_request", message: "x" }), 400)
})

test("isExplicitAuthFailure：优先采用 upstreamCode", () => {
  assert.equal(isExplicitAuthFailure({ upstreamCode: "UserUnauthorized", message: "业务文案" }), true)
  assert.equal(isExplicitAuthFailure({ upstreamCode: "Unauthorized", message: "业务文案" }), true)
  assert.equal(isExplicitAuthFailure({ upstreamCode: "PermissionDenied", message: "登录态失效" }), false)
  assert.equal(isExplicitAuthFailure({ upstreamCode: "QuotaExhausted", message: "登录 凭据 cookie sid" }), false)
})

test("isExplicitAuthFailure：没有错误码时只认明确的鉴权文案", () => {
  assert.equal(isExplicitAuthFailure({ message: "WPS 灵犀上游返回 403：登录态失效，请重新登录" }), true)
  assert.equal(isExplicitAuthFailure({ message: "UserUnauthorized" }), true)
  assert.equal(isExplicitAuthFailure({ message: "credential is invalid" }), true)
  assert.equal(isExplicitAuthFailure({ message: "HTTP 401 upstream" }), false)
  assert.equal(isExplicitAuthFailure({ message: "智点不足" }), false)
  // postJson 自己加的固定提示只表示“可能失效”，不能反过来当成鉴权失败的证据。
  assert.equal(
    isExplicitAuthFailure({ message: "WPS 灵犀上游返回 401（WPS 登录态可能已失效，请重新粘贴 Cookie）：busy" }),
    false,
  )
})

test("signInHintForError：仅非鉴权 401 带 kept", () => {
  assert.equal(signInHintForError({ status: 401, message: "HTTP 401 upstream" }), "kept")
  assert.equal(signInHintForError({ status: 401, message: "busy", upstreamCode: "UpstreamBusy" }), "kept")
  assert.equal(signInHintForError({ status: 401, message: "UserUnauthorized" }), "")
  assert.equal(signInHintForError({ status: 401, message: "x", upstreamCode: "UserUnauthorized" }), "")
  assert.equal(signInHintForError({ status: 403, message: "智点不足", upstreamCode: "QuotaExhausted" }), "")
  assert.equal(signInHintForError({ status: 503, message: "unavailable" }), "")
  assert.equal(signInHintForError({ status: 403, message: "登录态失效", upstreamCode: "UserUnauthorized" }), "")
})

test("loader：上游额度 403 保持 403，正文不提示登录态失效", async () => {
  const res = await fetchThroughLoader(async () => jsonResponse({ code: "QuotaExhausted", message: "智点不足" }, 403))
  assert.equal(res.status, 403)
  assert.equal(res.headers.get("x-magpie-sign-in"), null)
  const text = await res.text()
  assert.match(text, /智点不足/)
  assert.doesNotMatch(text, /登录态可能已失效|重新粘贴 Cookie/)
})

test("loader：postJson 路径的 401 没有鉴权信号时带 kept", async () => {
  const res = await fetchThroughLoader(async () => jsonResponse({ code: "UpstreamBusy", message: "busy" }, 401))
  assert.equal(res.status, 401)
  assert.equal(res.headers.get("x-magpie-sign-in"), "kept")
  const text = await res.text()
  assert.match(text, /busy/)
})

test("loader：postJson 路径的 401 带 UserUnauthorized 错误码时不带 kept", async () => {
  const res = await fetchThroughLoader(async () => jsonResponse({ code: "UserUnauthorized", message: "login required" }, 401))
  assert.equal(res.status, 401)
  assert.equal(res.headers.get("x-magpie-sign-in"), null)
})

test("loader：agent chat 401 且正文无鉴权信号时保留登录态（requestAgent 路径）", async () => {
  const res = await fetchThroughLoader(ensureRunStub(() => new Response("upstream busy", { status: 401 })))
  assert.equal(res.status, 401)
  assert.equal(res.headers.get("x-magpie-sign-in"), "kept")
  const text = await res.text()
  assert.match(text, /上游返回 401/)
})

test("loader：agent chat 401 且正文明确鉴权失败时不带 kept", async () => {
  const res = await fetchThroughLoader(ensureRunStub(() => new Response("UserUnauthorized: token invalid", { status: 401 })))
  assert.equal(res.status, 401)
  assert.equal(res.headers.get("x-magpie-sign-in"), null)
})

test("loader：cowork_web 建会话 401 无鉴权信号时，内部 errorResponse 也带 kept", async () => {
  const res = await fetchThroughLoader(
    async () => jsonResponse({ code: "UpstreamBusy", message: "busy" }, 401),
    { plane: "cowork_web" },
  )
  assert.equal(res.status, 401)
  assert.equal(res.headers.get("x-magpie-sign-in"), "kept")
})

test("loader：cowork_web 建会话 401 明确鉴权失败时不带 kept", async () => {
  const res = await fetchThroughLoader(
    async () => jsonResponse({ code: "UserUnauthorized", message: "login required" }, 401),
    { plane: "cowork_web" },
  )
  assert.equal(res.status, 401)
  assert.equal(res.headers.get("x-magpie-sign-in"), null)
})
