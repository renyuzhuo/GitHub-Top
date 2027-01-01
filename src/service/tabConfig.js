import Taro from '@tarojs/taro'
import { request } from './api'

export const TAB_CONFIG_CHANGE = 'tab_config_change'
let showHot = false
let forceHidden = false
let pending = false
let nextCheck = 0

export function guestShowHot() {
  return showHot
}

export function mustHideHot() {
  return forceHidden
}

export async function refreshTabConfig() {
  if (pending || Date.now() < nextCheck) return
  pending = true
  try {
    const { data } = await request('/repos/renyuzhuo/GitHub-Top/issues/77', { auth: 'none' })
    const config = JSON.parse(data.body)
    if (!config) return
    const { show_hot: guestVisible, must_hide_hot: hidden = false } = config
    if (typeof hidden !== 'boolean' || (!hidden && typeof guestVisible !== 'boolean')) return
    nextCheck = Date.now() + 5 * 60 * 1000
    if (showHot !== (guestVisible === true) || forceHidden !== hidden) {
      showHot = guestVisible === true
      forceHidden = hidden
      Taro.eventCenter.trigger(TAB_CONFIG_CHANGE)
    }
  } catch (error) {
    // Keep the last valid setting until the next foreground refresh.
  } finally {
    pending = false
  }
}
