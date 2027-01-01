import Taro from '@tarojs/taro'
import store from '../store'
import { shareMessage } from '../service/repoShare'
import { repoLink } from '../service/repository'
import { isSaved, recordVisit } from '../service/library'
import { track } from '../service/discoveryMetrics'
import { errorMessage } from './feedback'

export function initialDetail() {
  return {
    repo: null, pick: null, error: '', errorCode: '', hidePreview: false,
    refreshKey: 0, revision: 0, readmeUrl: '', readmePath: '', baseUrl: ''
  }
}

function currentAccount() {
  return Taro.getStorageSync('Authorization') ? Taro.getStorageSync('myId') : null
}

export function libraryItem(repo, pick) {
  return {
    full_name: repo.full_name,
    private: repo.private,
    description: (pick && pick.description) || repo.description,
    pickId: pick && pick.pickId
  }
}

export async function copyRepoLink(name, from) {
  const data = repoLink(name)
  if (!data) return
  try {
    await Taro.setClipboardData({ data })
    if (from) track('copy', { from, result: 'ok' })
  } catch (error) {
    if (from) track('copy', { from, result: 'error' })
    Taro.showToast({ title: '复制失败，请重试', icon: 'none' })
  }
}

// Keep the share callback and scroll anchor on the page, not inside a custom component.
export function createRepoPage(load, publish, from = 'other') {
  let version = 0
  let refreshKey = 0
  let current = null
  let title = ''
  let disposed = false
  let visible = ''
  let visited = ''
  let restricted = false
  let account = null

  function clearContent() {
    current = null
    if (title) {
      title = ''
      Taro.setNavigationBarTitle({ title })
    }
  }

  // Star and README requests can expire the session while the page is still visible.
  function checkAccess() {
    if (!current || !restricted || currentAccount() === account) return
    clearContent()
    publish({
      ...initialDetail(), hidePreview: true, refreshKey, revision: version,
      error: '账号已变化，请重新加载项目', errorCode: 'auth'
    })
  }
  const unsubscribe = store.subscribe(checkAccess)

  function markVisible(name) {
    const key = name.toLowerCase()
    if (visible === key) return
    visible = key
    track('detail_visible', { from, result: 'ok' })
  }

  return {
    async refresh(retryPick = null) {
      if (disposed) return
      const revision = ++version
      const requester = currentAccount()
      clearContent()
      publish({ ...initialDetail(), hidePreview: restricted, pick: retryPick, revision, refreshKey })
      let preview = null
      const showPick = pick => {
        if (revision !== version) return false
        preview = pick
        publish({ pick })
        return true
      }
      try {
        const result = await load(showPick, retryPick)
        if (revision !== version) return
        current = result
        const { repo, pick } = result
        account = requester
        restricted = repo.private !== false
        checkAccess()
        if (!current) return
        const branch = encodeURIComponent(repo.default_branch || 'HEAD')
        publish({
          repo, pick, revision, hidePreview: restricted, refreshKey: ++refreshKey,
          readmeUrl: '/repos/' + repo.full_name + '/readme',
          readmePath: '/pages/code/file?readme=1&repo=' + repo.full_name + '&ref=' + branch,
          baseUrl: 'https://raw.githubusercontent.com/' + repo.full_name + '/' + branch + '/'
        })
        if (restricted) return
        const name = repo.full_name
        markVisible(name)
        if (visited !== name.toLowerCase()) {
          visited = name.toLowerCase()
          recordVisit(libraryItem(repo, pick))
          if (from === 'saved' && isSaved(name)) track('saved_reopen', { from, result: 'ok' })
        }
      } catch (error) {
        if (revision !== version) return
        const fallback = error.code === 'missing' ? '未找到项目或无权访问' : '项目加载失败，请重试'
        publish({ error: errorMessage(error, fallback), errorCode: error.code || 'server' })
        if (restricted) return
        if (preview) markVisible(preview.full_name)
        else if (!visible) track('detail_visible', { from, result: 'error' })
      } finally {
        if (!disposed && revision === version) Taro.stopPullDownRefresh()
      }
    },
    show() {
      checkAccess()
      if (current) publish({ refreshKey: ++refreshKey })
    },
    scroll(scrollTop) {
      const next = scrollTop > 0 && current ? current.repo.name : ''
      if (next === title) return
      title = next
      Taro.setNavigationBarTitle({ title })
    },
    share() {
      // The default screenshot can include private content.
      const imageUrl = '/assets/images/logo.png'
      const message = current && shareMessage(current.repo, current.pick)
      if (!message) return { title: 'GitHub Top', path: '/pages/trending/trending', imageUrl }
      track('share_intent', { from, result: 'intent' })
      return { ...message, imageUrl }
    },
    dispose() {
      disposed = true
      current = null
      unsubscribe()
      version++
    }
  }
}
