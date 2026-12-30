// Exercise the Taro page without network, a real account or the WeChat runtime.
const assert = require('node:assert/strict')
const test = require('node:test')
const babel = require('babel-core')
const path = require('node:path')

function load(file, modules) {
  const { code } = babel.transformFileSync(path.resolve(__dirname, '..', file), {
    babelrc: false,
    plugins: ['transform-class-properties', 'transform-object-rest-spread',
      'transform-react-jsx', 'transform-es2015-modules-commonjs']
  })
  const exports = {}
  new Function('require', 'exports', code)(name => modules[name], exports)
  return exports
}

const wx = {
  Component: class {
    setState(next) { Object.assign(this.state, next) }
  },
  getStorageSync: () => wx.cache,
  setStorageSync: (key, data) => { wx.cache = data },
  stopPullDownRefresh: () => { wx.stopped++ },
  navigateTo: ({ url }) => { wx.path = url },
  stopped: 0
}
const modules = { '@tarojs/taro': wx }
const trending = load('src/service/trending.js', modules)
modules['../../service/trending'] = trending
const Page = load('src/pages/trending/trending.js', modules).default
const flush = () => new Promise(resolve => setImmediate(resolve))
const board = {
  schema_version: 1, period: 'daily', fetched_at: '2026-12-30T15:00:00Z',
  items: Array.from({ length: 21 }, (_, i) => ({
    rank: i + 1, full_name: 'org/name-' + i, stars_today: i
  }))
}
function issue(data = board) {
  return {
    number: 42, state: 'open', title: '[Trending] GitHub Daily',
    user: { login: 'github-actions[bot]' }, labels: [{ name: 'Trending' }],
    body: JSON.stringify(data)
  }
}

test('only unique open bot-owned Trending Issues with valid snapshots are accepted', () => {
  const good = trending.parseIssues([issue()])
  assert.equal(good.board.items[0].stars_today, 0)
  assert.equal(good.board.items[0].stargazers_count, null)
  for (const patch of [
    { labels: [{ name: 'Hot' }] }, { pull_request: {} }, { body: '{' },
    { state: 'closed' }, { number: 43 }, { user: { login: 'other' } },
    issue({ ...board, period: 'weekly' }), issue({ ...board, items: [] }),
    issue({ ...board, fetched_at: '2025-12-30T10:00:00Z' }),
    issue({ ...board, items: [{ rank: 1, full_name: 'a/x' }, { rank: 2, full_name: 'A/X' }] })
  ]) assert.throws(() => trending.parseIssues([{ ...issue(), ...patch }], good))
  assert.throws(() => trending.parseIssues([]))
  assert.throws(() => trending.parseIssues([issue(), issue()]))
})

test('repository links always target GitHub', () => {
  for (const name of ['org/..', 'org/../repo', 'https://example.org/x', 'org/x?token', 'o/x\n']) {
    assert.throws(() => trending.detailPath(name))
  }
  assert.equal(trending.detailPath('o/test.js'), '/pages/repo/repo?url=https://api.github.com/repos/o/test.js')
})

test('Beijing midnight switches the heading, delayed boards stay dated', () => {
  const now = Date.parse(board.fetched_at)
  assert.equal(trending.boardTime(board, now).updated, '12-30 23:00')
  assert.equal(trending.boardTime(board, now + 3600000).heading, '2026-12-30 热榜')
  assert.equal(trending.boardTime(board, now + 7 * 3600000).delayed, true)
})

test('one public request, progressive display, navigation and refresh failure', async () => {
  let calls = 0
  wx.request = async options => {
    calls++
    assert.equal(options.header, undefined)
    assert.equal(options.data.labels, 'Trending')
    assert.equal(options.url, 'https://api.github.com/repos/renyuzhuo/GitHub-Top/issues')
    return { statusCode: 200, data: [issue()] }
  }
  const page = new Page()
  page.componentDidMount()
  page.onPullDownRefresh()
  await flush()
  assert.equal(page.state.rows.length, 10)
  page.onReachBottom()
  assert.equal(page.state.rows.length, 20)
  page.onReachBottom()
  assert.equal(page.state.rows.length, 21)
  assert.equal(page.state.hasMore, false)
  page.openRepo(page.state.rows[10].full_name)
  assert.equal(wx.path, '/pages/repo/repo?url=https://api.github.com/repos/org/name-10')
  page.componentDidShow()
  assert.equal(calls, 1)
  wx.request = async () => ({ statusCode: 403 })
  page.onPullDownRefresh()
  await flush()
  assert.equal(page.state.rows.length, 21)
  assert.equal(page.state.failed, true)
  assert.equal(wx.stopped, 2)
})

test('offline cache, bad storage and retry', async () => {
  wx.cache = trending.parseIssues([issue()])
  wx.request = async () => { throw Error('offline') }
  const warm = new Page()
  warm.componentDidMount()
  assert.equal(warm.state.rows.length, 10)
  await flush()
  assert.ok(warm.state.failed)
  wx.cache = { number: 42, board: {} }
  const cold = new Page()
  cold.componentDidMount()
  await flush()
  assert.equal(cold.state.rows.length, 0)
  assert.equal(cold.state.loading, false)
  wx.request = async () => ({ statusCode: 200, data: [issue()] })
  cold.refresh()
  await flush()
  assert.equal(cold.state.rows.length, 10)
  assert.equal(cold.state.failed, false)
})
