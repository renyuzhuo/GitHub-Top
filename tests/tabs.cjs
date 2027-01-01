// Exercise the built WeChat tab configuration and session-dependent presentation.
const assert = require('node:assert/strict')
const { test } = require('node:test')
const { existsSync } = require('node:fs')
const { tabBar } = require('../dist/app.json')
const { initTabs, visibleTabs, isTabPage } = require('../dist/service/tabs')
initTabs(tabBar.list)

test('Hot defaults to the third tab after login, with matching routes and icons', () => {
  assert.equal(tabBar.custom, true)
  for (const signedIn of [false, true, false]) {
    const tabs = visibleTabs('pages/history/history', signedIn, true)
    assert.deepEqual(tabs.map(tab => tab.text), signedIn
      ? ['Trending', 'Top', 'Hot', 'History', 'Me']
      : ['Trending', 'Top', 'History', 'Me'])
    assert.deepEqual(tabs.filter(tab => tab.selected).map(tab => tab.text), ['History'])
    assert.deepEqual(tabs.filter(tab => tab.dot).map(tab => tab.text), signedIn ? ['Me'] : [])
    for (const tab of tabs) {
      assert.ok(isTabPage(tab.path))
      assert.ok(existsSync(__dirname + '/../dist' + tab.icon))
    }
  }
  assert.equal(isTabPage('pages/login/login'), false)
})

test('Hot uses the existing feed, leaving the unread badge off after reading', () => {
  const tabs = visibleTabs('pages/hot/hot', true, false)
  assert.equal(tabs[2].path, 'pages/hot/hot')
  assert.equal(tabs[2].selected, true)
  assert.equal(tabs[2].icon, '/assets/images/tab_hot_s.png')
  assert.ok(!tabs.some(tab => tab.dot))
})

test('only Me draws its own borderless title and all tabs retain shared colors', () => {
  const { window } = require('../dist/app.json')
  assert.equal(window.navigationStyle ?? 'default', 'default')
  assert.equal(window.navigationBarTextStyle, 'white')
  assert.equal(window.navigationBarBackgroundColor, '@navigationBackground')
  for (const tab of tabBar.list) {
    const page = require('../dist/' + tab.pagePath + '.json')
    assert.equal(page.navigationBarTitleText, tab.text, tab.pagePath)
    assert.equal(page.navigationStyle, tab.pagePath === 'pages/account/account' ? 'custom' : undefined)
    for (const key of ['navigationBarTextStyle', 'navigationBarBackgroundColor']) {
      assert.equal(page[key], undefined, tab.pagePath + ' overrides ' + key)
    }
  }
})

test('show_hot controls guest Hot only, keeping Top and route selection stable', () => {
  for (const loggedIn of [true, false]) {
    for (const showHot of [true, false, undefined, 'true']) {
      const tabs = visibleTabs('pages/account/account', loggedIn, true, showHot)
      assert.equal(tabs[1].text, 'Top')
      assert.equal(tabs.findIndex(tab => tab.text === 'Hot'), loggedIn || showHot === true ? 2 : -1)
      assert.deepEqual(tabs.filter(tab => tab.selected).map(tab => tab.text), ['Me'])
      assert.equal(tabs.some(tab => tab.dot), loggedIn)
    }
  }
})

test('must_hide_hot overrides both login and show_hot without affecting other tabs', () => {
  for (const loggedIn of [false, true]) {
    for (const showHot of [false, true]) {
      const tabs = visibleTabs('pages/history/history', loggedIn, true, showHot, true)
      assert.deepEqual(tabs.map(tab => tab.text), ['Trending', 'Top', 'History', 'Me'])
      assert.equal(tabs[2].selected, true)
      assert.equal(tabs[3].dot, loggedIn)
    }
  }
})

test('Issue 77 refresh retains valid config on errors and notifies on changes', async () => {
  require('regenerator-runtime/runtime')
  let body
  let now = 0
  const events = []
  const calls = []
  const config = {}
  const load = path => {
    if (path.includes('taro-weapp')) return { eventCenter: { trigger: name => events.push(name) } }
    if (path.endsWith('/api.js')) return { request: async (url, options) => {
      calls.push([url, options])
      if (!body) throw new Error('offline')
      return { data: { body } }
    } }
    throw new Error(path)
  }
  const source = require('node:fs').readFileSync(require.resolve('../dist/service/tabConfig'), 'utf8')
  new Function('exports', 'require', 'Date', source)(config, load, { now: () => now })
  await config.refreshTabConfig()
  assert.equal(config.guestShowHot(), false)
  assert.deepEqual(calls[0], ['/repos/renyuzhuo/GitHub-Top/issues/77', { auth: 'none' }])
  body = '{"show_hot":true}'
  await Promise.all([config.refreshTabConfig(), config.refreshTabConfig()])
  await config.refreshTabConfig()
  assert.equal(calls.length, 2)
  now += 300000
  for (body of ['invalid', '{}', '{"show_hot":"false"}', null]) {
    await config.refreshTabConfig()
    assert.equal(config.guestShowHot(), true)
  }
  body = '{"show_hot":false}'
  await config.refreshTabConfig()
  assert.equal(config.guestShowHot(), false)
  assert.deepEqual(events, [config.TAB_CONFIG_CHANGE, config.TAB_CONFIG_CHANGE])

  for (const mustHide of [true, false, true, undefined]) {
    now += 300000
    body = JSON.stringify({ show_hot: false, must_hide_hot: mustHide })
    const before = events.length
    await config.refreshTabConfig()
    assert.equal(config.mustHideHot(), mustHide === true)
    assert.deepEqual(events.slice(before), [config.TAB_CONFIG_CHANGE])
    const tabs = visibleTabs('pages/top/top', true, false, config.guestShowHot(), config.mustHideHot())
    assert.equal(tabs.findIndex(tab => tab.text === 'Hot'), mustHide ? -1 : 2)
  }
})
