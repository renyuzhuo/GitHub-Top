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
import { getTheme, setTheme, THEME_CHANGE } from '../../service/theme'

import api from '../../service/api'
import './account.less'

class Index extends Component {

  constructor(props) {
    super(props)
    this.state = {
      ...getTheme(),
      isLogin: false,
      hasStar: true
    }
  }

  componentDidMount() {
    Taro.eventCenter.on(THEME_CHANGE, this.updateTheme, this)
    Taro.showLoading({ title: GLOBAL_CONFIG.LOADING_TEXT })
    this.getUserInfo()
  }

  componentWillUnmount() {
    Taro.eventCenter.off(THEME_CHANGE, this.updateTheme, this)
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
    navigationBarTitleText: '',
    enablePullDownRefresh: true
  }

  componentDidShow() {
    this.setState({ isLogin: hasLogin() })
    if (hasLogin() && this.props.userInfo) this.checkStarring()
  }

  onPullDownRefresh() {
    this.getUserInfo()
  }

  async getUserInfo() {
    const authorization = Taro.getStorageSync('Authorization')
    if (!authorization) {
      Taro.hideLoading()
      Taro.stopPullDownRefresh()
      return
    }
    try {
      const res = await api.get('/user')
      if (authorization !== Taro.getStorageSync('Authorization')) return
      if (res.statusCode !== 200 || !res.data || !res.data.id) {
        Taro.showToast({ title: '无法获取账号信息，请稍后重试', icon: 'none' })
        return
      }
      store.dispatch({ type: USERINFO, payload: { data: res.data } })
      this.checkStarring()
    } catch (error) {
      Taro.showToast({ title: '请检查网络后重试', icon: 'none' })
    } finally {
      Taro.hideLoading()
      Taro.stopPullDownRefresh()
      this.setState({ isLogin: hasLogin() })
    }
  }

  checkStarring() {
    if (hasLogin()) {
      const id = Taro.getStorageSync('myId')
      let url = '/user/starred/renyuzhuo/GitHub-Top'
      api.get(url).then((res) => {
        if (id === Taro.getStorageSync('myId')) {
          this.setState({ hasStar: res.statusCode === 204 })
        }
      }).catch(() => Taro.showToast({ title: '无法获取 Star 状态', icon: 'none' }))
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
      case NAVIGATE_TYPE.NOTIFICATION:{
        Taro.navigateTo({
          url: '/pages/notification/notification'
        })
      }
      break
      default: {
      }
    }
  }

  retryOrLogin() {
    if (hasLogin()) {
      Taro.showLoading({ title: GLOBAL_CONFIG.LOADING_TEXT })
      this.getUserInfo()
    } else {
      this.login()
    }
  }

  login() {
    Taro.navigateTo({
      url: '/pages/login/login'
    })
  }

  handleStar() {
    Taro.showLoading({ title: GLOBAL_CONFIG.LOADING_TEXT })
    let url = '/user/starred/renyuzhuo/GitHub-Top'
    api.put(url).then((res) => {
      Taro.hideLoading()
      if (res.statusCode === 204) {
        Taro.showToast({
          title: 'Thank you!',
          icon: 'success'
        })
        setTimeout(() => {
          this.getUserInfo()
        }, 1000)
      }
    })
  }

  render() {
    const { isLogin, hasStar, nightMode, followWechat } = this.state
    const { userInfo } = this.props

    let repo_counts = userInfo ? Number(userInfo.public_repos) : 0
    if (userInfo && userInfo.owned_private_repos > 0) {
      repo_counts += Number(userInfo.owned_private_repos)
    }

    return (
      <ThemePage>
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
                <View className='list' onClick={this.handleNavigate.bind(this, NAVIGATE_TYPE.NOTIFICATION)}>
                  <View className='list_title'>Notifications</View>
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
              <View className='bottom_view' />
            </View>
          ) : (
              <View className='content'>
                <Image mode='aspectFit'
                  className='logo'
                  src={require('../../assets/images/octocat.png')}
                />
                <View className='login_button'
                  onClick={this.retryOrLogin.bind(this)}
                >
                  {isLogin ? '重新加载账号' : '登录 GitHub'}
                </View>
                {isLogin && (
                  <View onClick={this.handleNavigate.bind(this, NAVIGATE_TYPE.ABOUT)}>关于与退出登录</View>
                )}
              </View>
            )
        }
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
