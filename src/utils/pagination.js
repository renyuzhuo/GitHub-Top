import Taro from '@tarojs/taro'
import { REFRESH_STATUS } from '../constants/status'
import { errorMessage } from './feedback'

export function initialPage() {
  return { items: [], status: REFRESH_STATUS.REFRESHING, error: '' }
}

export function createPager(load, publish, key, { silentRefresh = false } = {}) {
  let page = 0
  let settled = initialPage()
  let hasMore = true
  let pending = false
  let refreshing = false
  let failedPage = 0
  let version = 0
  let disposed = false

  async function run(target, pullDown) {
    if (disposed) return
    const current = ++version
    const quiet = silentRefresh && pullDown && page > 0
    const interruptedAppend = pending && !refreshing && page > 0
    pending = true
    if (pullDown) refreshing = true
    if (!quiet) {
      publish({ items: settled.items, status: REFRESH_STATUS.REFRESHING, error: '' })
    } else if (interruptedAppend) {
      // Restore the footer without treating the old rows as a newly loaded page.
      publish(settled)
    }
    try {
      const result = await load(target)
      // A refresh supersedes in-flight appends; only commit a successful page.
      if (current !== version) return
      let items = target === 1 ? result.items : settled.items.concat(result.items)
      if (key) {
        const seen = new Set()
        items = items.filter(item => {
          if (seen.has(item[key])) return false
          seen.add(item[key])
          return true
        })
      }
      page = target
      failedPage = 0
      hasMore = result.hasMore
      settled = { items, status: hasMore ? REFRESH_STATUS.NORMAL : REFRESH_STATUS.NO_MORE_DATA, error: '' }
      publish(settled, target)
    } catch (error) {
      if (current !== version) return
      const expired = error && error.code === 'auth'
      if (quiet && !expired) return
      if (expired) page = 0
      failedPage = expired ? 1 : target
      settled = {
        items: expired ? [] : settled.items,
        status: REFRESH_STATUS.ERROR,
        error: errorMessage(error, '加载失败')
      }
      publish(settled)
    } finally {
      if (current === version) {
        pending = false
        if (refreshing) Taro.stopPullDownRefresh()
        refreshing = false
      }
    }
  }

  return {
    refresh(pullDown = false) {
      return run(1, pullDown)
    },
    more() {
      if (!pending && (failedPage || hasMore)) return run(failedPage || page + 1, false)
    },
    dispose() {
      disposed = true
      version++
    }
  }
}
