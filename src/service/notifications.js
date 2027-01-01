import Taro from '@tarojs/taro'
import store from '../store'
import { listPage } from './api'

const CHECK_INTERVAL = 5 * 60 * 1000
export const DOT_CHANGE = 'notification_dot_change'
let account = null
let nextCheck = 0
let revision = 0
let dotVisible = false

function currentAccount() {
  return (Taro.getStorageSync('Authorization') && Taro.getStorageSync('myId')) || null
}

export function initNotifications() {
  store.subscribe(() => {
    if (currentAccount() !== account) refreshNotificationDot()
  })
}

export function hasNotificationDot() {
  return dotVisible
}

function setDot(visible) {
  if (dotVisible === visible) return
  dotVisible = visible
  Taro.eventCenter.trigger(DOT_CHANGE)
}

function isNewNotice(item) {
  if (!item || !item.id || item.unread === false) return false
  const seen = Taro.getStorageSync('lastNoticeId')
  if (!seen || seen.account !== account) return true
  if (item.updated_at && seen.updatedAt && item.updated_at !== seen.updatedAt) {
    return item.updated_at > seen.updatedAt
  }
  return item.id !== seen.id
}

export async function refreshNotificationDot() {
  const current = currentAccount()
  if (current !== account) {
    account = current
    revision++
    nextCheck = 0
    if (dotVisible) setDot(false)
  }
  if (!account || Date.now() < nextCheck) return
  const version = ++revision
  nextCheck = Date.now() + CHECK_INTERVAL
  try {
    const { items } = await listPage('/notifications', 1, { all: false, per_page: 1 }, 'required')
    if (version !== revision || current !== currentAccount()) return
    await setDot(isNewNotice(items[0]))
  } catch (error) {
    // Keep the last known state when a background check fails.
  }
}

export async function loadNotifications(page) {
  const { items, hasMore } = await listPage('/notifications', page, { all: false }, 'required')
  return { items: items.filter(item => item && item.id && item.repository && item.subject), hasMore }
}

export function notificationsSeen(owner, latest) {
  if (!owner || owner !== currentAccount()) return
  // An older badge response must not restore the dot after a successful inbox load.
  revision++
  nextCheck = Date.now() + CHECK_INTERVAL
  setDot(false)
  if (!latest) return
  try {
    Taro.setStorageSync('lastNoticeId', { account: owner, id: latest.id, updatedAt: latest.updated_at || '' })
  } catch (error) {
    // An unavailable local cache should not turn a successful page into an error.
  }
}
