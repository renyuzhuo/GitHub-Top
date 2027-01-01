import '@tarojs/async-await'
import Taro, { Component } from '@tarojs/taro'
import { Provider } from '@tarojs/redux'
import Index from './pages/trending/trending'

import configStore from './store'
import { initTabs } from './service/tabs'
import { refreshTabConfig } from './service/tabConfig'
import { initTheme } from './service/theme'
import { initNotifications, refreshNotificationDot } from './service/notifications'

import './app.less'
import './assets/ionicons/css/ionicons.subset.css'

const store = configStore

class App extends Component {

  componentDidMount() {
    initTheme()
    initTabs(this.config.tabBar.list)
    initNotifications()
  }

  componentDidShow() {
    refreshTabConfig()
    refreshNotificationDot()
  }

  config = {
    pages: [
      'pages/trending/trending',
      'pages/top/top',
      'pages/history/history',
      'pages/activity/activity',
      'pages/login/login',

      'pages/account/account',

      'pages/about/about',

      'pages/code/file',
      'pages/code/folder',

      'pages/issue/issues',
      'pages/issue/issueDetail',
      'pages/issue/addIssue',
      'pages/issue/addComment',

      'pages/repo/repo',
      'pages/repo/repoList',
      'pages/repo/contributors',
      'pages/repo/starredRepo',
      'pages/repo/repoEvents',

      'pages/account/follow',
      'pages/account/organitionInfo',
      'pages/account/developerInfo',

      'pages/search/index',
      'pages/search/searchResult',

      'pages/notification/notification',
      'pages/contact/contact',
      'pages/hot/hot',
    ],
    darkmode: true,
    themeLocation: 'theme.json',
    window: {
      backgroundColor: '@pageBackground',
      backgroundTextStyle: '@pullDownStyle',
      navigationBarBackgroundColor: '@navigationBackground',
      navigationBarTitleText: 'GitHub Top',
      navigationBarTextStyle: 'white'
    },
    tabBar: {
      custom: true,
      list: [
        {
          pagePath: 'pages/trending/trending',
          text: 'Trending',
          iconPath: './assets/images/tab_trending.png',
          selectedIconPath: './assets/images/tab_trending_s.png'
        },
        {
          pagePath: 'pages/top/top',
          text: 'Top',
          iconPath: './assets/images/tab_trend.png',
          selectedIconPath: './assets/images/tab_trend_s.png'
        },
        {
          pagePath: 'pages/hot/hot',
          text: 'Hot',
          iconPath: './assets/images/tab_hot.png',
          selectedIconPath: './assets/images/tab_hot_s.png'
        },
        {
          pagePath: 'pages/history/history',
          text: 'History',
          iconPath: './assets/images/tab_history.png',
          selectedIconPath: './assets/images/tab_history_s.png'
        },
        {
          pagePath: 'pages/account/account',
          text: 'Me',
          iconPath: './assets/images/tab_me.png',
          selectedIconPath: './assets/images/tab_me_s.png'
        }
      ],
      color: '@tabText',
      selectedColor: '@tabSelected',
      backgroundColor: '@tabBackground',
      borderStyle: '@tabBorder'
    }
  }

  render() {
    return (
      <Provider store={store}>
        <Index />
      </Provider>
    )
  }
}

Taro.render(<App />, document.getElementById('app'))
