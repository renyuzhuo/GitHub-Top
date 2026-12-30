/* global wx */
import Taro from '@tarojs/taro'
import colors from '../theme.json'

const STORAGE_KEY = 'githubTopTheme'
export const THEME_CHANGE = 'theme_change'
let preference = 'system'
let systemTheme = 'light'

export function getTheme() {
  const followWechat = preference === 'system'
  return { followWechat, nightMode: (followWechat ? systemTheme : preference) === 'dark' }
}

export function applyWindowTheme() {
  const palette = getTheme().nightMode ? colors.dark : colors.light
  wx.setNavigationBarColor({ frontColor: '#ffffff', backgroundColor: palette.navigationBackground })
  wx.setBackgroundColor({ backgroundColor: palette.pageBackground })
  wx.setBackgroundTextStyle({ textStyle: palette.pullDownStyle })
  wx.setTabBarStyle({
    color: palette.tabText,
    selectedColor: palette.tabSelected,
    backgroundColor: palette.tabBackground,
    borderStyle: palette.tabBorder
  })
}

function notifyThemeChange() {
  applyWindowTheme()
  Taro.eventCenter.trigger(THEME_CHANGE, getTheme())
}

export function initTheme() {
  try {
    const saved = Taro.getStorageSync(STORAGE_KEY)
    if (saved === 'light' || saved === 'dark') preference = saved
  } catch (error) {
    preference = 'system'
  }
  const info = wx.getAppBaseInfo ? wx.getAppBaseInfo() : wx.getSystemInfoSync()
  systemTheme = info.theme === 'dark' ? 'dark' : 'light'
  if (wx.onThemeChange) {
    wx.onThemeChange(({ theme }) => {
      systemTheme = theme
      // WeChat also updates native colors when a manual override is active.
      notifyThemeChange()
    })
  }
}

export function setTheme(mode) {
  preference = mode
  notifyThemeChange()
  try {
    if (mode === 'system') Taro.removeStorageSync(STORAGE_KEY)
    else Taro.setStorageSync(STORAGE_KEY, mode)
  } catch (error) {
    Taro.showToast({ title: '外观设置仅本次生效', icon: 'none' })
  }
}
