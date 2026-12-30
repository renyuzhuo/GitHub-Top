// Run after the WeChat build. Exercise the compiled page and crypto with in-memory platform APIs.
const assert = require('node:assert/strict')
const crypto = require('node:crypto')
const { test } = require('node:test')
const { readFileSync } = require('node:fs')
const { createRequire } = require('node:module')
require('regenerator-runtime/runtime')

function harness() {
  const state = {
    openid: 'first', status: 200, confirmed: true, calls: [], db: new Map(),
    local: new Map(), events: [], modals: [], requests: [], offline: false
  }
  const cloud = {
    init() {},
    getWXContext: () => ({ APPID: require('../project.config.json').appid, OPENID: state.openid })
  }
  // 模拟小程序端按 _openid 认领记录。云函数没有数据库权限。
  const db = {
    collection(name) {
      assert.equal(name, 'github_token_sync')
      if (state.dbError) throw state.dbError
      return {
        doc(id) {
          assert.equal(id, state.openid)
          return {
            async set({ data }) {
              assert.deepEqual(Object.keys(data).sort(), ['box', 'nonce', 'publicKey'])
              state.db.set(id, data)
            },
            async remove() { state.db.delete(id) }
          }
        },
        where({ _id }) {
          assert.equal(_id, state.openid)
          return { limit: () => ({ get: async () => ({ data: state.db.has(_id) ? [state.db.get(_id)] : [] }) }) }
        }
      }
    }
  }
  const entry = require.resolve('../cloudfunctions/githubToken')
  const server = {}
  const serverRequire = createRequire(entry)
  const load = name => {
    if (name === 'wx-server-sdk') return cloud
    return serverRequire(name)
  }
  state.env = { GITHUB_TOKEN_KEY: crypto.randomBytes(32).toString('base64') }
  new Function('require', 'exports', 'process', readFileSync(entry, 'utf8'))(load, server, { env: state.env })
  state.invoke = server.main
  global.wx = {
    arrayBufferToBase64: value => Buffer.from(value).toString('base64'),
    base64ToArrayBuffer: value => new Uint8Array(Buffer.from(value, 'base64')).buffer,
    getRandomValues: ({ length, success }) => success({ randomValues: crypto.randomBytes(length).buffer }),
    cloud: {
      init() {},
      database: () => db,
      callFunction: async ({ data }) => {
        if (state.offline) throw new Error('offline')
        const result = await server.main(data)
        state.calls.push({ data, result })
        return { result }
      }
    }
  }

  function Component() {}
  Component.prototype._constructor = function () {}
  Component.prototype.setState = function (next) { Object.assign(this.state, next) }
  global.Component = () => {}
  global.getCurrentPages = () => [{ route: 'pages/account/account' }]
  const taro = {
    Component, RefsArray: Array, createComponent() {},
    getStorageSync: key => state.local.get(key) || '',
    setStorageSync: (key, value) => state.local.set(key, value),
    removeStorageSync: key => state.local.delete(key),
    eventCenter: { trigger: name => state.events.push(name) },
    showModal: async options => {
      state.modals.push(options.title)
      const answer = { confirm: state.confirmed }
      if (options.success) options.success(answer)
      return answer
    },
    showToast() {}, navigateBack() {}, navigateTo() {}, reLaunch() {},
    request: async options => {
      state.requests.push(options)
      if (!state.status) throw new Error('network')
      const res = { statusCode: state.status, data: { login: 'example', id: 17 } }
      if (options.success) options.success(res)
      return res
    }
  }
  function stub(path, value) {
    require.cache[require.resolve('../dist/' + path)] = { loaded: true, exports: value }
  }
  stub('npm/@tarojs/taro-weapp/index.js', { __esModule: true, default: taro, Component })
  stub('store/index.js', { dispatch: action => { state.user = action.payload.data } })
  stub('utils/index.js', { logError() {} })
  for (const path of ['utils/common', 'service/session', 'service/api', 'service/wechatToken',
    'pages/login/login', 'pages/about/about']) delete require.cache[require.resolve('../dist/' + path)]
  const Login = require('../dist/pages/login/login').default
  const About = require('../dist/pages/about/about').default
  state.page = () => {
    const page = new Login()
    page._constructor({})
    return page
  }
  state.logout = () => new About().logout()
  state.api = require('../dist/service/api').default
  state.enter = async (token, sync = false) => {
    const page = state.page()
    page.onTokenInput({ detail: { value: token } })
    page.onSyncChange({ detail: { value: sync } })
    await page.submit('login')
    return page
  }
  return state
}

const candidate = () => crypto.randomBytes(32).toString('hex')

test('missing or invalid server key preserves local login and never uploads credentials', async () => {
  const h = harness()
  const master = h.env.GITHUB_TOKEN_KEY
  delete h.env.GITHUB_TOKEN_KEY
  await h.enter(candidate(), true)
  assert.ok(h.local.has('Authorization'))
  assert.deepEqual(h.calls.map(c => c.data.action), ['key'])
  assert.equal(h.calls[0].result.code, 'KEY_CONFIG')
  h.env.GITHUB_TOKEN_KEY = 'invalid'
  assert.equal((await h.invoke({ action: 'key' })).code, 'KEY_CONFIG')
  assert.equal(h.db.size, 0)
  h.env.GITHUB_TOKEN_KEY = master + '\n'
  await h.page().submit('login')
  assert.equal(h.db.size, 1)
  assert.ok(!JSON.stringify([h.calls, [...h.db]]).includes(master))
  delete h.env.GITHUB_TOKEN_KEY
  await h.page().submit('remove')
  assert.equal(h.db.size, 0)
})

test('collection permissions and unavailable collection preserve login and allow retries', async () => {
  const h = harness()
  await h.enter(candidate())
  for (const [errCode, message] of [[-502003, /集合权限/], [-502005, /初始化/]]) {
    h.dbError = { errCode }
    const page = h.page()
    await page.submit('login')
    assert.match(page.state.error, message)
    assert.equal(h.db.size, 0)
    assert.ok(h.local.has('Authorization'))
  }
  h.dbError = null
  await h.page().submit('login')
  assert.equal(h.db.size, 1)
})

test('same WeChat on a second device restores from private storage without server database access', async () => {
  const first = harness()
  const token = candidate()
  await first.enter(token, true)
  const second = harness()
  second.env.GITHUB_TOKEN_KEY = first.env.GITHUB_TOKEN_KEY
  second.db = first.db
  await second.page().submit('restore')
  assert.ok(second.local.get('Authorization') === 'token ' + token)
  second.db.get('first').box = 'damaged'
  second.logout()
  const page = second.page()
  await page.submit('restore')
  assert.match(page.state.error, /重新关联/)
  assert.equal(second.local.size, 0)
})

test('local login ignores cloud outages, logout preserves unrelated storage', async () => {
  const h = harness()
  h.offline = true
  h.local.set('search', 'history')
  await h.enter(candidate())
  assert.equal(h.local.get('login'), 'example')
  assert.equal(h.user.id, 17)
  assert.deepEqual(h.modals, [])
  assert.deepEqual(h.events, ['login_success'])
  h.logout()
  assert.deepEqual([...h.local.keys()], ['search'])
  assert.equal(h.user, null)
})

test('link an existing session, restore after logout and unlink without logging out', async () => {
  const h = harness()
  const value = candidate()
  await h.enter(value)
  assert.equal(h.calls.length, 0)
  await h.page().submit('login')
  assert.equal(h.db.size, 1)
  assert.deepEqual(h.calls.map(c => c.data.action), ['key'])
  h.logout()
  await h.page().submit('restore')
  assert.ok(h.local.get('Authorization') === 'token ' + value)
  assert.equal(h.local.get('myId'), 17)
  assert.equal(h.requests.length, 3)
  assert.ok(!JSON.stringify([h.calls, [...h.db]]).includes(value))
  await h.page().submit('remove')
  assert.equal(h.db.size, 0)
  assert.ok(h.local.has('Authorization'))
})

test('openid cannot be supplied by the client, ciphertext cannot be transplanted', async () => {
  const h = harness()
  await h.enter(candidate(), true)
  h.logout()
  h.openid = 'second'
  const page = h.page()
  await page.submit('restore')
  assert.match(page.state.error, /还没保存/)
  const second = await h.invoke({ action: 'key', OPENID: 'first' })
  assert.equal(second.id, 'second')
  assert.notEqual(second.publicKey, h.calls[0].result.publicKey)
  h.db.set('second', h.db.get('first'))
  await page.submit('restore')
  assert.equal(h.local.size, 0)
  assert.match(page.state.error, /重新关联/)
  h.openid = ''
  assert.equal((await h.invoke({ action: 'identity', OPENID: 'first' })).code, 'NO_IDENTITY')
  assert.ok(h.db.has('first'))
})

test('cancel, network failure, invalid and expired credentials never establish a session', async () => {
  const h = harness()
  h.confirmed = false
  await h.enter(candidate(), true)
  assert.equal(h.requests.length, 0)
  h.confirmed = true
  h.status = 0
  assert.match((await h.enter(candidate())).state.error, /检查网络/)
  h.status = 401
  assert.match((await h.enter(candidate(), true)).state.error, /过期/)
  assert.equal(h.calls.length, 0)
  h.status = 200
  await h.enter(candidate(), true)
  h.logout()
  h.status = 401
  const page = h.page()
  await page.submit('restore')
  assert.match(page.state.error, /过期/)
  assert.equal(h.local.size, 0)
  assert.equal(page.state.busy, false)
  await page.submit('remove')
  assert.equal(h.db.size, 0)
})

test('failed save preserves local login, third-party requests and 403 never clear it', async () => {
  const h = harness()
  h.offline = true
  await h.enter(candidate(), true)
  assert.ok(h.modals.includes('本机已登录'))
  h.status = 401
  for (const url of ['https://api.github.com.example.org/', 'http://api.github.com/', 'https://api.github.com@example.org/']) {
    await h.api.get(url)
    assert.ok(!h.requests.at(-1).header.Authorization)
  }
  h.status = 403
  await h.api.get('/user')
  assert.ok(h.local.has('Authorization'))
  h.status = 401
  await h.api.get('https://api.github.com/user')
  assert.equal(h.local.size, 0)
})

test('local-only login leaves the previous binding alone and confirmed replacement wins', async () => {
  const h = harness()
  const first = candidate()
  const second = candidate()
  await h.enter(first, true)
  h.logout()
  await h.enter(second)
  h.logout()
  await h.page().submit('restore')
  assert.ok(h.local.get('Authorization') === 'token ' + first)
  h.logout()
  await h.enter(second, true)
  h.logout()
  await h.page().submit('restore')
  assert.ok(h.local.get('Authorization') === 'token ' + second)
  assert.equal(h.db.size, 1)
})

test('cloud and network retries work, double submission creates a single session', async () => {
  const h = harness()
  const page = h.page()
  h.offline = true
  await page.submit('restore')
  assert.match(page.state.error, /微信服务/)
  assert.equal(page.state.busy, false)
  h.offline = false
  page.onTokenInput({ detail: { value: candidate() } })
  page.onSyncChange({ detail: { value: true } })
  await Promise.all([page.submit('login'), page.submit('login')])
  assert.equal(h.events.length, 1)
  h.logout()
  h.status = 0
  const next = h.page()
  await next.submit('restore')
  assert.equal(h.local.size, 0)
  h.status = 200
  await next.submit('restore')
  assert.equal(h.events.length, 2)
  assert.equal(next.state.error, '')
})
