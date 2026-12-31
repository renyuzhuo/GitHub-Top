import Taro, { Component } from '@tarojs/taro'
import { Image, Text, View } from '@tarojs/components'
import { AtAvatar, AtIcon } from 'taro-ui'
import { GLOBAL_CONFIG } from '../../constants/globalConfig'
import ThemePage from '../../components/common/themePage'
import { NAVIGATE_TYPE } from '../../constants/navigateType'
import { request, requestError } from '../../service/api'
import { errorMessage } from '../../utils/feedback'

import './organitionInfo.less'

class OrganitionInfo extends Component {

  constructor(props) {
    super(props)
    this.state = {
      username: '',
      organitionInfo: null,
      error: '',
      isShare: false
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
    Taro.showLoading({ title: GLOBAL_CONFIG.LOADING_TEXT })
    this.getOrganitionInfo()
  }

  config = {
    navigationBarTitleText: '',
    enablePullDownRefresh: true
  }

  onPullDownRefresh() {
    this.getOrganitionInfo()
  }

  async getOrganitionInfo() {
    const { username } = this.state
    try {
      const { data } = await request('/users/' + username)
      if (!data || !data.id || !data.login) throw requestError('invalid')
      this.setState({ organitionInfo: data, error: '' })
    } catch (error) {
      this.setState({ error: errorMessage(error, '资料加载失败') })
    } finally {
      Taro.hideLoading()
      Taro.stopPullDownRefresh()
    }
  }

  handleNavigate(type) {
    const { organitionInfo } = this.state
    switch (type) {
      case NAVIGATE_TYPE.REPOS: {
        Taro.navigateTo({
          url: '/pages/repo/repoList?url=' + encodeURI(organitionInfo.repos_url)
        })
      }
        break
      default: {
      }
    }
  }
  onShareAppMessage() {
    const { organitionInfo } = this.state
    if (!organitionInfo) return
    return {
      title: (organitionInfo.name || organitionInfo.login) + ' - GitHub',
      path: '/pages/account/organitionInfo?username=' + organitionInfo.login + '&share=true'
    }
  }

  onClickedHome() {
    Taro.reLaunch({
      url: '/pages/top/top'
    })
  }

  onClickBlog() {
    const { organitionInfo } = this.state
    if (!organitionInfo || !organitionInfo.blog) {
      return
    }
    Taro.setClipboardData({
      data: organitionInfo.blog
    })
  }

  onClickEmail(){
    const { organitionInfo } = this.state
    if (!organitionInfo || !organitionInfo.email) {
      return
    }
    Taro.setClipboardData({
      data: organitionInfo.email
    })
  }

  render() {
    const { organitionInfo, isShare, error } = this.state
    const blog = (organitionInfo && organitionInfo.blog) || '--'
    if (!organitionInfo) return (
      <ThemePage layout='content'>
        {error && <View onClick={this.onPullDownRefresh}>{error} · 点击重试</View>}
      </ThemePage>
    )
    return (
      <ThemePage layout='content'>
        {error && <View onClick={this.onPullDownRefresh}>{error} · 点击重试</View>}
        <Image className='account_bg' src={require('../../assets/images/account_bg.png')} />
        <View className='user_info'>
          <AtAvatar className='avatar' circle image={organitionInfo && organitionInfo.avatar_url} />
          <Text className='username'>
            {organitionInfo.name || organitionInfo.login}
          </Text>
          <View className='login_name'>{organitionInfo.bio && <View className='bio'>{organitionInfo.bio}</View>}</View>
        </View>
        <View className='list_view'>
          <View className='list' onClick={this.handleNavigate.bind(this, NAVIGATE_TYPE.REPOS)}>
            <View className='list_title'>Repos</View>
            <AtIcon prefixClass='ion' value='ios-arrow-forward' size='20' color='var(--muted)' />
          </View>
        </View>
        <View className='list_view'>
          <View className='list'>
            <View className='list_title'>Email</View>
            <View className='list_content' onClick={this.onClickEmail.bind(this)}>{organitionInfo.email || '--'}</View>
          </View>
          <View className='list'>
            <View className='list_title'>Blog</View>
            <View className='list_content' onClick={this.onClickBlog.bind(this)}>{blog.length > 25 ? blog.slice(0, 20) + '...' : blog}</View>
          </View>
          <View className='list'>
            <View className='list_title'>Location</View>
            <View className='list_content'>{organitionInfo.location || '--'}</View>
          </View>
        </View>
        <View className='bottom_view' />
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

export default OrganitionInfo
