import test from "node:test"
import assert from "node:assert/strict"
import WPSLingxiAuthPlugin from "../index.mjs"

// usage() 只通过 globalThis.fetch 访问上游：按 URL 区分账号资料和智点额度两个假响应。
function stubFetch(balanceData) {
  const original = globalThis.fetch
  globalThis.fetch = async (url) => {
    const data = String(url).includes("/credits/balance") ? balanceData : { id: "10001", name: "测试账号" }
    return new Response(JSON.stringify({ data }), { status: 200, headers: { "Content-Type": "application/json" } })
  }
  return () => {
    globalThis.fetch = original
  }
}

const FAKE_COOKIE = "FAKESID_PLAIN_ALNUM_0123456789"

async function usageOf(balanceData) {
  const plugin = await WPSLingxiAuthPlugin({}, {})
  const restore = stubFetch(balanceData)
  try {
    return await plugin.auth.usage(async () => ({ metadata: { cookie: FAKE_COOKIE } }))
  } finally {
    restore()
  }
}

test("usage 有总额/已用时按真实占比上报智点窗口", async () => {
  const usage = await usageOf({ total_balance: 150, bonus_summary: { total_value: 300, total_consumed: 150 } })
  const window = usage.windows.find((w) => w.name === "智点")
  assert.equal(window.used, 50)
  assert.equal(window.amount, 150)
  assert.equal(window.limit, 300)
  assert.equal(window.display, "150 / 300 智点")
  assert.equal(window.unit, "智点")
  assert.equal(usage.balance, "150 智点")
})

test("usage 没有总额且智点归零时上报已用 100%", async () => {
  const usage = await usageOf({ total_balance: 0, bonus_summary: {} })
  const window = usage.windows.find((w) => w.name === "智点")
  assert.equal(window.used, 100)
  assert.equal(window.balance, undefined)
  assert.equal(window.display, "0 智点")
  assert.equal(usage.balance, "0 智点")
})

test("usage 没有总额但还有智点时用 balance 钱包窗口，保留最早到期信息", async () => {
  const usage = await usageOf({
    total_balance: 120,
    bonus_summary: {},
    bonus_credits: [{ balance: 40, value: 100, consumed: 60, expire_time: "2099-01-01T00:00:00+08:00" }],
  })
  const window = usage.windows.find((w) => w.name === "智点")
  assert.equal(window.balance, 120)
  assert.equal(window.balanceText, "120 智点")
  assert.equal(window.used, undefined)
  assert.equal(window.display, "120 智点")
  assert.equal(window.runsOutAt, "2099-01-01T00:00:00+08:00")
  assert.equal(window.runsOut, 40)
})
