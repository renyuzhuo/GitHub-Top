import Taro, { Component } from '@tarojs/taro'
import { View } from '@tarojs/components'
import ThemePage from '../../components/common/themePage'
import { REFRESH_STATUS } from '../../constants/status'
import Markdown from '../../components/repo/markdown'
import LoadMore from '../../components/common/loadMore'

import { request, requestError } from '../../service/api'
import { errorMessage } from '../../utils/feedback'

import '../repo/repo.less'
import './hot.less'

export default class Hot extends Component {
  constructor(props) {
    super(props)
    this.state = {
      readme: null,
      status: REFRESH_STATUS.REFRESHING,
      error: ''
    }
  }

  componentDidMount() {
    this.getReadme()
  }

  config = {
    navigationBarTitleText: '今日热点',
    enablePullDownRefresh: true
  }

  onPullDownRefresh() {
    this.getReadme()
  }

  onShareAppMessage() {
    return {
      title: '今日热点',
      path: 'pages/hot/hot'
    }
  }

  async getReadme() {
    if (this.pending) return
    this.pending = true
    this.setState({ status: REFRESH_STATUS.REFRESHING, error: '' })
    const url = 'https://weibo.g.renyuzhuo.cn/hot.md'
    try {
      const { data } = await request(url, { auth: 'none' })
      if (typeof data !== 'string') throw requestError('invalid')
      this.setState({ readme: data || null, status: REFRESH_STATUS.NO_MORE_DATA })
    } catch (error) {
      this.setState({ status: REFRESH_STATUS.ERROR, error: error.code === 'auth' ? '热点加载失败' : errorMessage(error, '热点加载失败') })
    } finally {
      this.pending = false
      Taro.stopPullDownRefresh()
    }
  }

  render() {
    const { readme, status, error } = this.state
    return (
      <ThemePage layout='content'>
        {
          readme &&
          <View className='markdown'>
            <View className='hot_md'>
              <Markdown md={readme} />
            </View>
          </View>
        }
        <official-account></official-account>
        <LoadMore status={status} error={error} empty={!readme} onMore={this.getReadme.bind(this)} />
      </ThemePage>
    )
  }
}
