import Taro, { Component } from '@tarojs/taro'
import { Navigator, Text, View } from '@tarojs/components'
import ThemePage from '../../components/common/themePage'
import { REFRESH_STATUS } from '../../constants/status'
import Markdown from '../../components/repo/markdown'
import LoadMore from '../../components/common/loadMore'

import { request, requestError } from '../../service/api'
import { PICK_REPO } from '../../service/picks'
import { repoPath } from '../../service/repository'
import { errorMessage } from '../../utils/feedback'

import '../repo/repo.less'
import './hot.less'

const REFRESH_INTERVAL = 15 * 60 * 1000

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

  componentWillUnmount() {
    this.disposed = true
  }

  componentDidShow() {
    if (this.lastAttempt && Date.now() - this.lastAttempt >= REFRESH_INTERVAL) {
      this.getReadme()
    }
  }

  config = {
    navigationBarTitleText: 'Hot',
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
    this.lastAttempt = Date.now()
    this.setState({ status: REFRESH_STATUS.REFRESHING, error: '' })
    const url = 'https://weibo.g.renyuzhuo.cn/hot.md'
    try {
      const { data } = await request(url, { auth: 'none' })
      if (this.disposed) return
      if (typeof data !== 'string') throw requestError('invalid')
      const readme = data.trim() ? data : null
      const next = { readme, status: REFRESH_STATUS.NO_MORE_DATA }
      // Markdown parses on mount. Keep the previous feed until its replacement is ready.
      if (readme && this.state.readme && readme !== this.state.readme) {
        this.setState({ readme: null }, () => {
          if (!this.disposed) this.setState(next)
        })
      } else {
        this.setState(next)
      }
    } catch (error) {
      if (this.disposed) return
      this.setState({ status: REFRESH_STATUS.ERROR, error: error.code === 'auth' ? '热点加载失败' : errorMessage(error, '热点加载失败') })
    } finally {
      this.pending = false
      if (!this.disposed) Taro.stopPullDownRefresh()
    }
  }

  render() {
    const { readme, status, error } = this.state
    const projectUrl = repoPath(PICK_REPO)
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
        <Navigator className='hot-project' url={projectUrl} hoverClass='pressed'>
          <Text className='hot-project-label'>开源项目</Text>
          <Text>{PICK_REPO}</Text>
          <Text className='hot-project-arrow'>›</Text>
        </Navigator>
      </ThemePage>
    )
  }
}
