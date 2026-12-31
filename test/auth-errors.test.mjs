import test from "node:test"
import assert from "node:assert/strict"
import { _internal } from "../index.mjs"

const { chatErrorStatus, isExplicitAuthFailure } = _internal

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
