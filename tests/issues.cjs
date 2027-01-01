// Run after the WeChat build. All GitHub traffic is intercepted in memory.
const assert = require('node:assert/strict')
const { test } = require('node:test')
require('regenerator-runtime/runtime')

function Component() {}
Component.prototype._constructor = function () {}
Component.prototype.setState = function (patch) { Object.assign(this.state, patch) }
global.Component = () => {}
const requests = []
const events = []
const repository = { isArchived: false, isDisabled: false, hasIssuesEnabled: true,
  viewerPermission: 'WRITE', viewerCanCreateIssues: true }
const permissions = { repository, viewerCanUpdate: true, viewerCanLabel: true, viewerCanClose: true, viewerCanReopen: true }
let node = permissions
const taro = {
  Component, RefsArray: Array, createComponent() {},
  getStorageSync: key => key === 'Authorization' ? 'mock' : 42,
  showModal: async () => ({ confirm: true }),
  showToast() {},
  eventCenter: { trigger: (...args) => events.push(args) },
  request: async options => {
    if (options.data && /^query (Issue|Repo)Access/.test(options.data.query)) {
      return { statusCode: 200, data: { data: { node, repository } } }
    }
    requests.push(options)
    return { statusCode: options.url.endsWith('/issues') && options.method === 'POST' ? 201 : 200, data: taro.response }
  }
}
function stub(path, value) {
  require.cache[require.resolve('../dist/' + path)] = { loaded: true, exports: value }
}
stub('npm/@tarojs/taro-weapp/index.js', { __esModule: true, default: taro, Component })
stub('store/index.js', { dispatch() {} })
const Detail = require('../dist/pages/issue/issueDetail').default
const { issueTarget, loadLabels } = require('../dist/service/issues')
async function detail(repo = 'a/b') {
  const page = new Detail()
  page._constructor({})
  page.target = issueTarget('/repos/' + repo + '/issues/7', 'issue')
  page.state.issue = { number: 7, node_id: 'node', title: 'test', state: 'open', body: '', labels: [] }
  await page.refreshAccess(page.state.issue)
  return page
}
test('close, reopen, cancel and reject a concurrent double tap', async () => {
  const page = await detail()
  const before = requests.length
  for (const state of ['CLOSED', 'OPEN']) {
    taro.response = { data: { updateIssue: { issue: { ...page.state.issue, state } } } }
    await Promise.all([page.changeState(), page.changeState()])
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(page.state.issue.state, state.toLowerCase())
    assert.deepEqual(requests.at(-1).data.variables.input, { id: 'node', state })
    assert.equal(events.at(-1)[0], 'issue_updated')
  }
  const modal = taro.showModal
  taro.showModal = async () => ({ confirm: false })
  await page.changeState()
  taro.showModal = modal
  assert.equal(requests.length, before + 2)
})
test('preserve draft on GraphQL failure and submit changed fields only', async () => {
  const page = await detail()
  page.togglePanel('edit')
  page.changeBody({ detail: { value: 'updated' } })
  taro.response = { errors: [{ type: 'SERVER' }] }
  await page.saveEdit()
  assert.equal(page.state.panel, 'edit')
  assert.equal(page.state.issue.body, '')
  assert.equal(page.state.saving, false)
  taro.response = { data: { updateIssue: { issue: { ...page.state.issue, state: 'OPEN', body: 'updated' } } } }
  await page.saveEdit()
  assert.deepEqual(requests.at(-1).data.variables.input, { id: 'node', body: 'updated' })
  assert.equal(page.state.issue.body, 'updated')
  assert.equal(page.state.panel, '')
})
test('empty labels, special characters, removal and recommendation restrictions', async () => {
  const page = await detail()
  taro.response = []
  assert.deepEqual(await loadLabels('a/b', 1), { items: [], hasMore: false })
  const name = '问题 / #1?'
  taro.response = [{ name }]
  await page.toggleLabel(name)
  assert.deepEqual(requests.at(-1).data.labels, [name])
  assert.equal(page.state.issue.labels[0].name, name)
  taro.response = []
  await page.toggleLabel(name)
  assert.equal(requests.at(-1).method, 'DELETE')
  assert.ok(requests.at(-1).url.endsWith('/labels/' + encodeURIComponent(name)))
  assert.deepEqual(page.state.issue.labels, [])
  const before = requests.length
  const pick = await detail('renyuzhuo/GitHub-Top')
  await pick.toggleLabel('top')
  assert.equal(requests.length, before)
})

test('create with ordinary Top label, warn once when ignored, refresh affected list', async () => {
  const Create = require('../dist/pages/issue/addIssue').default
  const List = require('../dist/pages/issue/issues').default
  const page = new Create()
  page._constructor({})
  page.$router = { params: { repo: 'a/b' } }
  await page.componentWillMount()
  page.setState({ title: 'test', comment: 'plain text', selectedLabels: ['Top'], checkedList: [] })
  const modals = []
  taro.showModal = async options => modals.push(options)
  taro.showLoading = taro.hideLoading = taro.navigateBack = () => {}
  taro.response = { number: 8, labels: [] }
  const before = requests.length
  await Promise.all([page.handleSubmit(), page.handleSubmit()])
  assert.equal(requests.length, before + 1)
  assert.equal(requests.at(-1).data.body, 'plain text')
  assert.deepEqual(requests.at(-1).data.labels, ['Top'])
  assert.equal(modals.length, 1)
  const [, target] = events.at(-1)
  assert.equal(target.path, '/repos/a/b/issues/8')
  const list = new List()
  list._constructor({})
  list.$router = { params: { url: '/repos/a/b/issues' } }
  taro.eventCenter.on = taro.eventCenter.off = taro.pageScrollTo = () => {}
  taro.response = []
  list.componentDidMount()
  list.onTabChange(2)
  assert.equal(requests.at(-1).data.state, 'all')
  list.onIssueUpdated(target)
  assert.equal(list.pagers.length, 0)
  list.componentDidShow()
  assert.equal(requests.at(-1).data.state, 'all')
  list.componentWillUnmount()
  page.componentWillUnmount()
})

test('independent issue permissions, no privileges from authorship, session change and denied reads', async () => {
  node = { repository: { ...repository, viewerPermission: 'READ' }, viewerCanClose: true, locked: true }
  const page = await detail()
  assert.equal(page.state.access.changeState, true)
  assert.equal(page.state.access.comment, false)
  assert.equal(page.state.access.edit, false)
  assert.equal(page.state.access.labels, false)
  const before = requests.length
  page.togglePanel('edit')
  await page.toggleLabel('bug')
  assert.equal(page.state.panel, '')
  page.state.issue.state = 'closed'
  await page.refreshAccess(page.state.issue)
  assert.equal(page.state.access.changeState, false)
  await page.changeState()
  assert.equal(requests.length, before)
  node = { repository, viewerCanLabel: true }
  await page.refreshAccess(page.state.issue)
  assert.equal(page.state.access.labels, true)
  assert.equal(page.state.access.edit, false)
  const get = taro.getStorageSync
  taro.getStorageSync = () => ''
  page.componentDidShow()
  assert.deepEqual(page.state.access, {})
  taro.getStorageSync = get
  node = null
  await page.refreshAccess(page.state.issue)
  assert.deepEqual(page.state.access, {})
  node = permissions
})

test('special account policy cannot grant GitHub permissions or expose protected actions', async () => {
  const page = await detail('renyuzhuo/GitHub-Top')
  page.state.issue.labels = [{ name: 'Hot' }]
  await page.refreshAccess(page.state.issue)
  assert.equal(page.state.access.edit, false)
  assert.equal(page.state.access.changeState, false)
  assert.equal(page.state.access.restrictPicks, true)
  node = { ...permissions, repository: { ...repository, isArchived: true } }
  await page.refreshAccess(page.state.issue)
  assert.deepEqual(page.state.access, {})
  node = permissions
})

test('a failed permission query or a late reply from the previous login cannot expose controls', async () => {
  const page = await detail()
  const request = taro.request
  const get = taro.getStorageSync
  try {
    taro.request = async () => { throw new Error('offline') }
    await page.refreshAccess(page.state.issue)
    assert.deepEqual(page.state.access, {})
    let reply
    taro.request = () => new Promise(resolve => { reply = resolve })
    const pending = page.refreshAccess(page.state.issue)
    taro.getStorageSync = key => key === 'Authorization' ? 'other' : 21
    reply({ statusCode: 200, data: { data: { node: permissions } } })
    await pending
    assert.deepEqual(page.state.access, {})
    assert.equal(page.state.issue.title, 'test')
  } finally {
    taro.request = request
    taro.getStorageSync = get
  }
})
