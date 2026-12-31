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

// 按 URL 分别伪造余额接口与 profile 接口的状态码/响应体/网络异常。
async function usageWithRoutes({ balance, profile }) {
  const plugin = await WPSLingxiAuthPlugin({}, {})
  const original = globalThis.fetch
  globalThis.fetch = async (url) => {
    const route = String(url).includes("/credits/balance") ? balance : profile
    if (route?.throws) throw route.throws
    return new Response(JSON.stringify(route?.body ?? {}), {
      status: route?.status ?? 200,
      headers: { "Content-Type": "application/json" },
    })
  }
  try {
    return await plugin.auth.usage(async () => ({ metadata: { cookie: FAKE_COOKIE } }))
  } finally {
    globalThis.fetch = original
  }
}

const PROFILE_OK = { status: 200, body: { data: { id: "10001", name: "测试账号" } } }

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

test("usage 把赠送与付费加量包一起计入总额/已用，并分别列出两个来源", async () => {
  const usage = await usageOf({
    total_balance: 150,
    total_bonus: 100,
    total_purchased: 50,
    bonus_summary: { total_value: 200, total_consumed: 120 },
    purchased_summary: { total_value: 100, total_consumed: 30 },
    bonus_credits: [{ balance: 80, value: 100, consumed: 20, expire_time: "2099-01-01T00:00:00+08:00" }],
    purchased_credits: [{ balance: 50, value: 100, consumed: 50, expire_time: "2098-01-01T00:00:00+08:00" }],
  })
  const window = usage.windows.find((w) => w.name === "智点")
  assert.equal(window.used, 50)
  assert.equal(window.amount, 150)
  assert.equal(window.limit, 300)
  assert.equal(window.display, "150 / 300 智点")
  assert.equal(window.runsOutAt, "2098-01-01T00:00:00+08:00")
  assert.equal(window.runsOut, 50)

  const bonus = usage.windows.find((w) => w.name === "赠送智点")
  assert.equal(bonus.display, "100 智点（签到/任务/活动等赠送）")
  assert.equal(bonus.aside, true)
  assert.equal(bonus.runsOutAt, "2099-01-01T00:00:00+08:00")
  assert.equal(bonus.runsOut, 80)

  const purchased = usage.windows.find((w) => w.name === "加量包")
  assert.equal(purchased.display, "50 智点（付费加量包，购买起 372 天有效）")
  assert.equal(purchased.aside, true)
  assert.equal(purchased.runsOutAt, "2098-01-01T00:00:00+08:00")
  assert.equal(purchased.runsOut, 50)
})

test("usage 有套餐/VIP 365 余额时不拿赠送桶分母算百分比，改用钱包并单列来源", async () => {
  const usage = await usageOf({
    total_balance: 500,
    total_bonus: 100,
    total_purchased: 50,
    total_contract: 300,
    total_vip_365: 50,
    bonus_summary: { total_value: 200, total_consumed: 100 },
    purchased_summary: { total_value: 100, total_consumed: 50 },
    bonus_credits: [{ balance: 100, value: 200, consumed: 100, expire_time: "2099-01-01T00:00:00+08:00" }],
    purchased_credits: [{ balance: 50, value: 100, consumed: 50, expire_time: "2098-01-01T00:00:00+08:00" }],
  })
  const window = usage.windows.find((w) => w.name === "智点")
  assert.equal(window.balance, 500)
  assert.equal(window.balanceText, "500 智点")
  assert.equal(window.used, undefined)
  assert.equal(window.display, "500 智点")
  assert.equal(window.runsOutAt, "2098-01-01T00:00:00+08:00")
  assert.equal(window.runsOut, 50)

  const contract = usage.windows.find((w) => w.name === "套餐智点")
  assert.equal(contract.display, "300 智点（订阅套餐按 31 天周期发放）")
  assert.equal(contract.aside, true)
  assert.equal("runsOutAt" in contract, false)

  const vip = usage.windows.find((w) => w.name === "VIP 365 智点")
  assert.equal(vip.display, "50 智点")
  assert.equal(vip.aside, true)
})

test("usage 临时积分行携带到期作废金额，只列 15 天内到期批次", async () => {
  const soon = new Date(Date.now() + 5 * 86_400_000).toISOString()
  const later = new Date(Date.now() + 40 * 86_400_000).toISOString()
  const usage = await usageOf({
    total_balance: 150,
    total_bonus: 150,
    bonus_summary: { total_value: 150, total_consumed: 0 },
    bonus_credits: [
      { balance: 100, value: 100, consumed: 0, expire_time: soon },
      { balance: 50, value: 50, consumed: 0, expire_time: later },
    ],
  })
  const temp = usage.windows.filter((w) => w.name === "临时积分")
  assert.equal(temp.length, 1)
  assert.equal(temp[0].runsOutAt, soon)
  assert.equal(temp[0].runsOut, 100)
  assert.equal(temp[0].aside, true)
  const window = usage.windows.find((w) => w.name === "智点")
  assert.equal(window.runsOutAt, soon)
  assert.equal(window.runsOut, 100)
})

test("usage 成功读取不返回 signIn，让宿主清除旧的登录异常标记", async () => {
  for (const data of [
    { total_balance: 150, bonus_summary: { total_value: 300, total_consumed: 150 } },
    { total_balance: 0, bonus_summary: {} },
    { total_balance: 120, bonus_summary: {} },
  ]) {
    const usage = await usageOf(data)
    assert.equal(usage.signIn, undefined)
    assert.equal("signIn" in usage, false)
  }
})

test("usage 余额 403 但 profile 复核成功：报 HTTP 403 并保留登录态", async () => {
  const usage = await usageWithRoutes({
    balance: { status: 403, body: { code: "QuotaExhausted", message: "智点不足" } },
    profile: PROFILE_OK,
  })
  assert.match(usage.error, /HTTP 403/)
  assert.equal(usage.signIn, "kept")
  assert.equal(usage.windows, undefined)
})

test("usage 余额 401 但 profile 复核成功：报 HTTP 401 并保留登录态", async () => {
  const usage = await usageWithRoutes({
    balance: { status: 401, body: {} },
    profile: PROFILE_OK,
  })
  assert.match(usage.error, /HTTP 401/)
  assert.equal(usage.signIn, "kept")
})

test("usage 余额 401/403 且 profile 也返回 401：标记登录失效", async () => {
  for (const status of [401, 403]) {
    const usage = await usageWithRoutes({
      balance: { status, body: {} },
      profile: { status: 401, body: {} },
    })
    assert.equal(usage.error, "登录态失效，请重新登录")
    assert.equal(usage.signIn, "expired")
  }
})

test("usage 余额 403 且 profile 返回 403：标记登录失效", async () => {
  const usage = await usageWithRoutes({
    balance: { status: 403, body: {} },
    profile: { status: 403, body: {} },
  })
  assert.equal(usage.error, "登录态失效，请重新登录")
  assert.equal(usage.signIn, "expired")
})

test("usage 余额 401/403 且 profile 返回 5xx：暂态失败不误标登录失效", async () => {
  for (const status of [401, 403]) {
    const usage = await usageWithRoutes({
      balance: { status, body: {} },
      profile: { status: 500, body: {} },
    })
    assert.match(usage.error, new RegExp(`HTTP ${status}`))
    assert.match(usage.error, /登录态复核暂时失败/)
    assert.equal(usage.signIn, "kept")
  }
})

test("usage 余额 403 且 profile 网络错误：暂态失败不误标登录失效", async () => {
  const usage = await usageWithRoutes({
    balance: { status: 403, body: {} },
    profile: { throws: new Error("network down") },
  })
  assert.match(usage.error, /HTTP 403/)
  assert.match(usage.error, /登录态复核暂时失败：network down/)
  assert.equal(usage.signIn, "kept")
})

test("usage 余额 403 且 profile 响应缺少账号数据：暂态失败不误标登录失效", async () => {
  const usage = await usageWithRoutes({
    balance: { status: 403, body: {} },
    profile: { status: 200, body: {} },
  })
  assert.match(usage.error, /HTTP 403/)
  assert.match(usage.error, /登录态复核暂时失败/)
  assert.equal(usage.signIn, "kept")
})

test("usage 余额 403 且 profile 返回 UserUnauthorized 错误码：标记登录失效", async () => {
  const usage = await usageWithRoutes({
    balance: { status: 403, body: {} },
    profile: { status: 200, body: { code: "UserUnauthorized" } },
  })
  assert.equal(usage.error, "登录态失效，请重新登录")
  assert.equal(usage.signIn, "expired")
})
