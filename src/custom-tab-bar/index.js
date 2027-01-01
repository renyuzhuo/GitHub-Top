import Taro, { Component } from '@tarojs/taro'
import { View, Image, Text } from '@tarojs/components'
import store from '../store'
import { isTabPage, visibleTabs } from '../service/tabs'
import { guestShowHot, mustHideHot, TAB_CONFIG_CHANGE } from '../service/tabConfig'
import { getTheme, THEME_CHANGE } from '../service/theme'
import { hasNotificationDot, DOT_CHANGE } from '../service/notifications'
import colors from '../theme.json'
import './index.less'

export default class TabBar extends Component {
  constructor(props) {
    super(props)
    this.state = { tabs: [], palette: colors.light }
  }

  componentDidMount() {
    this.unsubscribe = store.subscribe(() => this.syncTabs())
    Taro.eventCenter.on(THEME_CHANGE, this.syncTabs, this)
    Taro.eventCenter.on(DOT_CHANGE, this.syncTabs, this)
    Taro.eventCenter.on(TAB_CONFIG_CHANGE, this.syncTabs, this)
    this.syncTabs()
  }

  componentWillUnmount() {
    if (this.unsubscribe) this.unsubscribe()
    Taro.eventCenter.off(THEME_CHANGE, this.syncTabs, this)
    Taro.eventCenter.off(DOT_CHANGE, this.syncTabs, this)
    Taro.eventCenter.off(TAB_CONFIG_CHANGE, this.syncTabs, this)
  }

  componentDidShow() {
    this.syncTabs()
  }

  syncTabs() {
    // WeChat keeps a separate tab bar alive for each cached page.
    if (!this.tabRoute) {
      const pages = Taro.getCurrentPages()
      const page = pages[pages.length - 1]
      if (!page || !isTabPage(page.route)) return
      this.tabRoute = page.route
    }
    const loggedIn = !!Taro.getStorageSync('Authorization')
    const palette = getTheme().nightMode ? colors.dark : colors.light
    const tabs = visibleTabs(this.tabRoute, loggedIn, hasNotificationDot(), guestShowHot(), mustHideHot())
    this.setState({ tabs, palette })
  }

  switchPage(path) {
    if (this.switching || !this.state.tabs.some(tab => tab.path === path && !tab.selected)) return
    this.switching = true
    Taro.switchTab({
      url: '/' + path,
      complete: () => {
        this.switching = false
      }
    })
  }

  render() {
    const { tabs, palette } = this.state
    return (
      <View className='tab-bar' style={{ backgroundColor: palette.tabBackground }}>
        {tabs.map(tab => (
          <View key={tab.path} className='tab' onClick={this.switchPage.bind(this, tab.path)}
            style={{ color: tab.selected ? palette.tabSelected : palette.tabText }}
            aria-role='button' aria-label={tab.text}
          >
            <View className='tab-icon'>
              <Image className='tab-image' src={tab.icon} mode='aspectFit' />
              {tab.dot && <View className='dot' />}
            </View>
            <Text className='tab-label'>{tab.text}</Text>
          </View>
        ))}
      </View>
    )
  }
}
