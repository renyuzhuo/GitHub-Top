/* global wx */
import Taro, { Component } from '@tarojs/taro'
import { View, Image, Text, Switch } from '@tarojs/components'
import { connect } from '@tarojs/redux'
import { AtAvatar, AtIcon } from 'taro-ui'
import { NAVIGATE_TYPE } from '../../constants/navigateType'
import { GLOBAL_CONFIG } from '../../constants/globalConfig'
import { baseUrl } from '../../service/config'
import store from '../../store'
import { USERINFO } from '../../constants/user'
import { hasLogin } from '../../utils/common'
import ThemePage from '../../components/common/themePage'
import LocalLibrary from '../../components/account/localLibrary'
import { getTheme, setTheme, THEME_CHANGE } from '../../service/theme'

import { request, requestError } from '../../service/api'
import { checkStar, setStar } from '../../service/repository'
import { errorMessage, requireLogin } from '../../utils/feedback'
import './account.less'

// Align the title with WeChat's menu capsule, including devices with a notch.
function headerMetrics() {
  const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()
  const statusHeight = info.statusBarHeight || 0
  const menu = wx.getMenuButtonBoundingClientRect && wx.getMenuButtonBoundingClientRect()
  const titleHeight = menu && menu.height > 0 && menu.top >= statusHeight
    ? menu.height + 2 * (menu.top - statusHeight)
    : 44
  return {
    titleStyle: 'padding-top:' + statusHeight + 'px;line-height:' + titleHeight + 'px',
    spacerStyle: 'height:' + (statusHeight + titleHeight) + 'px'
  }
}

class Index extends Component {

  constructor(props) {
    super(props)
    this.state = {
      ...getTheme(),
      ...headerMetrics(),
      isLogin: false,
      loadingAccount: false,
      libraryKey: 0,
      hasStar: true
    }
  }

  componentDidMount() {
    Taro.eventCenter.on(THEME_CHANGE, this.updateTheme, this)
    this.getUserInfo()
  }

  componentWillUnmount() {
    Taro.eventCenter.off(THEME_CHANGE, this.updateTheme, this)
  }

  onResize() {
    this.setState(headerMetrics())
  }

  updateTheme(theme) {
    this.setState(theme)
  }

  onNightModeChange(event) {
    setTheme(event.detail.value ? 'dark' : 'light')
  }

  followWechatTheme() {
    setTheme('system')
  }

  config = {
    navigationBarTitleText: 'Me',
    navigationStyle: 'custom',
    enablePullDownRefresh: true
  }

  componentDidShow() {
    const isLogin = hasLogin()
    this.setState({ isLogin, libraryKey: this.state.libraryKey + 1 })
    if (isLogin && this.props.userInfo) this.checkStarring()
  }

  onPullDownRefresh() {
    this.setState({ libraryKey: this.state.libraryKey + 1 })
    this.getUserInfo()
  }

  async getUserInfo() {
    const authorization = Taro.getStorageSync('Authorization')
    let message
    try {
      if (!authorization) return
      this.setState({ isLogin: true, loadingAccount: true })
      const { data } = await request('/user', { auth: 'required' })
      if (authorization !== Taro.getStorageSync('Authorization')) return
      if (!data || !data.id || !data.login) throw requestError('invalid')
      store.dispatch({ type: USERINFO, payload: { data } })
      this.checkStarring()
    } catch (error) {
      if (error.code !== 'auth' && authorization === Taro.getStorageSync('Authorization')) {
        message = errorMessage(error, '无法获取账号信息，请稍后重试')
      }
    } finally {
      Taro.stopPullDownRefresh()
      this.setState({ isLogin: hasLogin(), loadingAccount: false })
    }
    if (message) Taro.showToast({ title: message, icon: 'none' })
  }

  async checkStarring() {
    if (!hasLogin()) return
    const id = Taro.getStorageSync('myId')
    try {
      const hasStar = await checkStar('renyuzhuo/GitHub-Top')
      if (id === Taro.getStorageSync('myId')) this.setState({ hasStar })
    } catch (error) {
      if (error.code === 'auth') {
        this.setState({ isLogin: hasLogin() })
      } else if (id === Taro.getStorageSync('myId')) {
        Taro.showToast({ title: errorMessage(error, '无法获取 Star 状态'), icon: 'none' })
      }
    }
  }

  handleNavigate(type) {
    switch (type) {
      case NAVIGATE_TYPE.REPOS: {
        let url = encodeURI(baseUrl + '/user/repos')
        Taro.navigateTo({
          url: '/pages/repo/repoList?url=' + url
        })
      }
        break
      case NAVIGATE_TYPE.FOLLOWERS: {
        Taro.navigateTo({
          url: '/pages/account/follow?type=followers'
        })
      }
        break
      case NAVIGATE_TYPE.FOLLOWING: {
        Taro.navigateTo({
          url: '/pages/account/follow?type=following'
        })
      }
        break
      case NAVIGATE_TYPE.STARRED_REPOS: {
        Taro.navigateTo({
          url: '/pages/repo/starredRepo'
        })
      }
        break
      case NAVIGATE_TYPE.ISSUES: {
        Taro.navigateTo({
          url: '/pages/issue/issues?url=/user/issues'
        })
      }
        break
      case NAVIGATE_TYPE.ABOUT: {
        Taro.navigateTo({
          url: '/pages/about/about'
        })
      }
        break
      case NAVIGATE_TYPE.STAR: {
        this.handleStar()
      }
        break
      case NAVIGATE_TYPE.NOTIFICATION: {
        if (requireLogin()) Taro.navigateTo({ url: '/pages/notification/notification' })
      }
        break
      default: {
      }
    }
  }

  retryOrLogin() {
    if (hasLogin()) {
      if (!this.state.loadingAccount) this.getUserInfo()
    } else {
      this.login()
    }
  }

  login() {
    Taro.navigateTo({
      url: '/pages/login/login'
    })
  }

  async handleStar() {
    if (this.starring || !requireLogin()) return
    this.starring = true
    Taro.showLoading({ title: GLOBAL_CONFIG.LOADING_TEXT })
    let message
    try {
      await setStar('renyuzhuo/GitHub-Top', true)
      this.setState({ hasStar: true })
    } catch (error) {
      this.setState({ isLogin: hasLogin() })
      message = error.code === 'auth' ? '会话已变化，请重试' : errorMessage(error, 'Star 失败，请重试')
    } finally {
      this.starring = false
      Taro.hideLoading()
    }
    if (message) {
      Taro.showToast({ title: message, icon: 'none' })
      return
    }
    Taro.showToast({ title: 'Thank you!', icon: 'success' })
    setTimeout(() => this.getUserInfo(), 1000)
  }

  render() {
    const { isLogin, loadingAccount, hasStar, nightMode, followWechat, libraryKey } = this.state
    const { titleStyle, spacerStyle } = this.state
    const { userInfo } = this.props
    const accountAction = loadingAccount ? '账号加载中' : '重新加载账号'

    let repo_counts = userInfo ? Number(userInfo.public_repos) : 0
    if (userInfo && userInfo.owned_private_repos > 0) {
      repo_counts += Number(userInfo.owned_private_repos)
    }

    return (
      <ThemePage>
        <View className='me-title' style={titleStyle}>Me</View>
        <View style={spacerStyle} />
        {
          isLogin && userInfo ? (
            <View className='content'>
              <Image className='account_bg' src={require('../../assets/images/account_bg.png')} />
              <View className='user_info'>
                <AtAvatar className='avatar' circle image={userInfo ? userInfo.avatar_url : ''} />
                {
                  userInfo.name &&
                  <Text className='username'>{userInfo.name}</Text>
                }
                <View className='login_name'>@{userInfo.login}</View>
              </View>
              <View className='info_view'>
                {userInfo.bio && <View className='bio'>{userInfo.bio}</View>}
                <View className='item_view'>
                  <View className='item' onClick={this.handleNavigate.bind(this, NAVIGATE_TYPE.REPOS)}>
                    <View className='title'>{userInfo ? repo_counts : ''}</View>
                    <View className='desc'>Repos</View>
                  </View>
                  <View className='line' />
                  <View className='item' onClick={this.handleNavigate.bind(this, NAVIGATE_TYPE.FOLLOWERS)}>
                    <View className='title'>{userInfo.followers}</View>
                    <View className='desc'>Followers</View>
                  </View>
                  <View className='line' />
                  <View className='item' onClick={this.handleNavigate.bind(this, NAVIGATE_TYPE.FOLLOWING)}>
                    <View className='title'>{userInfo.following}</View>
                    <View className='desc'>Following</View>
                  </View>
                </View>
              </View>
            </View>
          ) : (
            <View className='content'>
              <View className='guest-header'>
                <Image mode='aspectFit' className='logo' src={require('../../assets/images/octocat.png')} />
                <View className='login_button' onClick={this.retryOrLogin.bind(this)}>
                  {isLogin ? accountAction : '登录 GitHub'}
                </View>
              </View>
              {isLogin && (
                <View className='guest-about' onClick={this.handleNavigate.bind(this, NAVIGATE_TYPE.ABOUT)}>关于与退出登录</View>
              )}
            </View>
          )
        }
        <View className='content'>
          <View className='list_view'>
            <View className='list notification-entry' onClick={this.handleNavigate.bind(this, NAVIGATE_TYPE.NOTIFICATION)}>
              <AtIcon value='bell' size='20' color='var(--text)' />
              <Text className='list_title'>通知</Text>
              <AtIcon prefixClass='ion' value='ios-arrow-forward' size='18' color='var(--muted)' />
            </View>
          </View>
        </View>
        <View className='library-slot'>
          <LocalLibrary refreshKey={libraryKey} />
        </View>
        {
          isLogin && userInfo && (
            <View className='content'>
              {
                !hasStar && (
                  <View className='list_view'>
                    <View className='list' onClick={this.handleNavigate.bind(this, NAVIGATE_TYPE.STAR)}>
                      <View className='list_title'>Star GitHub Top ❤️</View>
                      <AtIcon prefixClass='ion' value='ios-arrow-forward' size='18' color='var(--muted)' />
                    </View>
                  </View>
                )
              }
              <View className='list_view'>
                <View className='list' onClick={this.handleNavigate.bind(this, NAVIGATE_TYPE.STARRED_REPOS)}>
                  <View className='list_title'>Starred Repos</View>
                  <AtIcon prefixClass='ion' value='ios-arrow-forward' size='18' color='var(--muted)' />
                </View>
                <View className='list' onClick={this.handleNavigate.bind(this, NAVIGATE_TYPE.ISSUES)}>
                  <View className='list_title'>Issues</View>
                  <AtIcon prefixClass='ion' value='ios-arrow-forward' size='18' color='var(--muted)' />
                </View>
              </View>
              <View className='list_view'>
                <View className='list'>
                  <View className='list_title'>Email</View>
                  <View className='list_content'>{userInfo.email ? userInfo.email : '--'}</View>
                </View>
                <View className='list'>
                  <View className='list_title'>Blog</View>
                  <View className='list_content'>{userInfo.blog ? userInfo.blog : '--'}</View>
                </View>
                <View className='list'>
                  <View className='list_title'>Company</View>
                  <View className='list_content'>{userInfo.company ? userInfo.company : '--'}</View>
                </View>
                <View className='list'>
                  <View className='list_title'>Location</View>
                  <View className='list_content'>{userInfo.location ? userInfo.location : '--'}</View>
                </View>
              </View>
              <View className='list_view'>
                <View className='list' onClick={this.login.bind(this)}>
                  <View className='list_title'>微信关联</View>
                  <AtIcon prefixClass='ion' value='ios-arrow-forward' size='18' color='var(--muted)' />
                </View>
                <View className='list theme-setting'>
                  <View className='list_title'>夜间模式</View>
                  {followWechat
                    ? <Text className='theme-status'>已跟随微信</Text>
                    : <Text className='theme-reset' onClick={this.followWechatTheme}>跟随微信</Text>}
                  <Switch color='#07a45b' checked={nightMode} onChange={this.onNightModeChange} />
                </View>
                <View className='list' onClick={this.handleNavigate.bind(this, NAVIGATE_TYPE.ABOUT)}>
                  <View className='list_title'>About</View>
                  <AtIcon prefixClass='ion' value='ios-arrow-forward' size='18' color='var(--muted)' />
                </View>
              </View>
            </View>
          )
        }
        <View className='bottom_view' />
      </ThemePage>
    )
  }
}

const mapStateToProps = (state) => {
  return {
    userInfo: state.user.userInfo
  }
}
export default connect(mapStateToProps)(Index)
