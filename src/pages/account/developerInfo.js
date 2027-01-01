import Taro, { Component } from '@tarojs/taro'
import { Text, View, Button } from '@tarojs/components'
import { AtAvatar, AtIcon } from 'taro-ui'
import { GLOBAL_CONFIG } from '../../constants/globalConfig'
import ThemePage from '../../components/common/themePage'
import { NAVIGATE_TYPE } from '../../constants/navigateType'
import { hasLogin } from '../../utils/common'
import { request, requestError } from '../../service/api'
import { errorMessage, requireLogin } from '../../utils/feedback'

import './developerInfo.less'

class DeveloperInfo extends Component {

  constructor(props) {
    super(props)
    this.state = {
      username: '',
      developerInfo: null,
      error: '',
      isFollowed: null,
      isShare: false,
      isMe: false
    }
  }

  componentWillMount() {
    let params = this.$router.params
    this.setState({
      username: params.username,
      isShare: params.share
    })
  }

  componentDidMount() {
    Taro.showLoading({title: GLOBAL_CONFIG.LOADING_TEXT})
    this.getDeveloperInfo()
  }

  componentDidShow() {
    if (this.state.developerInfo && this.account !== Taro.getStorageSync('myId')) this.checkFollowing()
  }

  config = {
    navigationBarTitleText: '',
    enablePullDownRefresh: true
  }

  onPullDownRefresh() {
    this.getDeveloperInfo()
  }

  async getDeveloperInfo() {
    const { username } = this.state
    try {
      const { data } = await request('/users/' + username)
      if (!data || !data.id || !data.login) throw requestError('invalid')
      this.setState({ developerInfo: data, error: '' }, () => this.checkFollowing())
    } catch (error) {
      this.setState({ error: errorMessage(error, '资料加载失败') })
    } finally {
      Taro.hideLoading()
      Taro.stopPullDownRefresh()
    }
  }

  async checkFollowing() {
    if (this.followPending) return
    const { username, developerInfo } = this.state
    this.account = Taro.getStorageSync('myId')
    const isMe = developerInfo.id === this.account
    this.setState({ isMe, isFollowed: null })
    if (isMe || !hasLogin()) return
    const check = {}
    this.followCheck = check
    try {
      const { statusCode } = await request('/user/following/' + username, {
        auth: 'required', accept: [204, 404]
      })
      if (this.followCheck === check) this.setState({ isFollowed: statusCode === 204 })
    } catch (error) {
      if (this.followCheck === check && error.code !== 'auth') {
        Taro.showToast({ title: errorMessage(error, '无法获取关注状态'), icon: 'none' })
      }
    } finally {
      if (this.followCheck === check) this.followCheck = null
    }
  }

  async handleFollow() {
    if (this.followPending || this.followCheck || !requireLogin()) return
    const { isFollowed, username } = this.state
    if (isFollowed === null || this.account !== Taro.getStorageSync('myId')) {
      return this.checkFollowing()
    }
    this.followPending = true
    try {
      await request('/user/following/' + username, {
        method: isFollowed ? 'DELETE' : 'PUT', auth: 'required', accept: [204]
      })
      this.setState({ isFollowed: !isFollowed })
    } catch (error) {
      this.setState({ isFollowed: null })
      const title = error.code === 'auth' ? '会话已变化，请重试' : errorMessage(error, '操作失败，请重试')
      Taro.showToast({ title, icon: 'none' })
    } finally {
      this.followPending = false
    }
  }

  handleNavigate(type) {
    const { developerInfo } = this.state
    switch (type) {
      case NAVIGATE_TYPE.REPOS: {
        Taro.navigateTo({
          url: '/pages/repo/repoList?url=' + encodeURI(developerInfo.repos_url)
        })
      }
        break
      case NAVIGATE_TYPE.FOLLOWERS: {
        Taro.navigateTo({
          url: '/pages/account/follow?type=followers&username=' + developerInfo.login
        })
      }
        break
      case NAVIGATE_TYPE.FOLLOWING: {
        Taro.navigateTo({
          url: '/pages/account/follow?type=following&username=' + developerInfo.login
        })
      }
        break
      case NAVIGATE_TYPE.STARRED_REPOS: {
        Taro.navigateTo({
          url: '/pages/repo/starredRepo?username=' + developerInfo.login
        })
      }
        break
      case NAVIGATE_TYPE.ISSUES: {
        Taro.navigateTo({
          url: '/pages/issue/issues?url=/user/issues'
        })
      }
        break
      default: {

      }
    }
  }
  onShareAppMessage() {
    const { developerInfo } = this.state
    if (!developerInfo) return
    return {
      title: (developerInfo.name || developerInfo.login) + ' - GitHub',
      path: '/pages/account/developerInfo?username=' + developerInfo.login + '&share=true'
    }
  }

  onClickedHome () {
    Taro.reLaunch({
      url: '/pages/top/top'
    })
  }

  onClickBlog() {
    const { developerInfo } = this.state
    if (!developerInfo || !developerInfo.blog) {
      return
    }
    Taro.setClipboardData({
      data: developerInfo.blog
    })
  }

  onClickEmail() {
    const { developerInfo } = this.state
    if (!developerInfo || !developerInfo.email) {
      return
    }
    Taro.setClipboardData({
      data: developerInfo.email
    })
  }

  render() {
    const { developerInfo, isFollowed, isShare, isMe, error } = this.state
    // Taro 1 evaluates component props and computed text before the template branch.
    const blog = (developerInfo && developerInfo.blog) || '--'
    if (!developerInfo) return (
      <ThemePage layout='content'>
        {error && <View className='profile_retry' onClick={this.onPullDownRefresh}>{error} · 点击重试</View>}
      </ThemePage>
    )
    return (
      <ThemePage layout='content'>
        {error && <View className='profile_retry' onClick={this.onPullDownRefresh}>{error} · 点击重试</View>}
        <View className='user_info'>
          <View className='identity'>
            <AtAvatar circle image={developerInfo && developerInfo.avatar_url} />
            <View className='identity_text'>
              <Text className='username'>{developerInfo.name || developerInfo.login}</Text>
              <View className='login_name'>@{developerInfo.login}</View>
            </View>
          </View>
          {developerInfo.bio && <View className='bio'>{developerInfo.bio}</View>}
        </View>
        <View className='info_view'>
          <View className='item_view'>
            <View className='item' onClick={this.handleNavigate.bind(this, NAVIGATE_TYPE.REPOS)}>
              <View className='title'>{developerInfo.public_repos}</View>
              <View className='desc'>Repos</View>
            </View>
            <View className='line' />
            <View className='item' onClick={this.handleNavigate.bind(this, NAVIGATE_TYPE.FOLLOWERS)}>
              <View className='title'>{developerInfo.followers}</View>
              <View className='desc'>Followers</View>
            </View>
            <View className='line' />
            <View className='item' onClick={this.handleNavigate.bind(this, NAVIGATE_TYPE.FOLLOWING)}>
              <View className='title'>{developerInfo.following}</View>
              <View className='desc'>Following</View>
            </View>
          </View>
          <View className='button_view'>
            {
              developerInfo.type === 'User' && !isMe &&
              <Button className={isFollowed ? 'button secondary' : 'button'} onClick={this.handleFollow.bind(this)}>
                {isFollowed ? 'Unfollow' : 'Follow'}
              </Button>
            }
            <Button className='button secondary' openType='share'>Share</Button>
          </View>
        </View>
        <View className='list_view'>
          <View className='list' onClick={this.handleNavigate.bind(this, NAVIGATE_TYPE.STARRED_REPOS)}>
            <View className='list_title'>Starred Repos</View>
            <AtIcon prefixClass='ion' value='ios-arrow-forward' size='20' color='var(--muted)' />
          </View>
          {/*<View className='list' onClick={this.handleNavigate.bind(this, NAVIGATE_TYPE.EVENTS)}>*/}
            {/*<View className='list_title'>Events</View>*/}
            {/*<AtIcon prefixClass='ion' value='ios-arrow-forward' size='20' color='#7f7f7f' />*/}
          {/*</View>*/}
        </View>
        <View className='list_view'>
          <View className='list'>
            <View className='list_title'>Email</View>
            <View className='list_content' onClick={this.onClickEmail.bind(this)}>{developerInfo.email || '--'}</View>
          </View>
          <View className='list'>
            <View className='list_title'>Blog</View>
            <View className='list_content' onClick={this.onClickBlog.bind(this)}>{blog}</View>
          </View>
          <View className='list'>
            <View className='list_title'>Company</View>
            <View className='list_content'>{developerInfo.company || '--'}</View>
          </View>
          <View className='list'>
            <View className='list_title'>Location</View>
            <View className='list_content'>{developerInfo.location || '--'}</View>
          </View>
        </View>
        {
          isShare &&
          <View className='home_view' onClick={this.onClickedHome.bind(this)}>
            <AtIcon prefixClass='ion' value='ios-home' size='30' color='#fff' />
          </View>
        }
      </ThemePage>
    )
  }
}
export default DeveloperInfo
