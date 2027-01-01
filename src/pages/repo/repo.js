import Taro, { Component } from '@tarojs/taro'
import { View, Navigator, Text } from '@tarojs/components'
import ThemePage from '../../components/common/themePage'
import RepoDetail from '../../components/repo/repoDetail'
import Readme from '../../components/repo/readme'
import { sceneRepoId } from '../../service/repoCode'
import { loadRepo, loadSharedRepo, repoName } from '../../service/repository'
import { loadPick } from '../../service/picks'
import { getLibrary } from '../../service/library'
import { copyRepoLink, createRepoPage, initialDetail } from '../../utils/repoPage'
import './repo.less'

const SOURCES = ['trending', 'top', 'history', 'saved', 'recent', 'share']

function routeName(params) {
  const value = params.url || params.name
  if (typeof value !== 'string') return null
  try {
    const encoded = /^https%3a%2f%2f/i.test(value) || /^[a-z0-9-]+%2f/i.test(value)
    return repoName(encoded ? decodeURIComponent(value) : value)
  } catch (error) {
    return null
  }
}

function savedDescription(name) {
  const { recent, saved } = getLibrary()
  const item = recent.concat(saved).find(row => row.full_name.toLowerCase() === name.toLowerCase() && row.description)
  return item ? item.description : ''
}

export default class Repo extends Component {
  constructor(props) {
    super(props)
    this.state = { ...initialDetail(), scanId: null, name: '', from: 'other', isShare: false, offline: '' }
  }

  componentDidMount() {
    const params = this.$router.params || {}
    const scanId = sceneRepoId(params.scene)
    const name = params.scene == null ? routeName(params) : null
    const from = scanId ? 'share' : SOURCES.includes(params.from) ? params.from : 'other'
    const isShare = params.scene != null || params.share === 'true' || from === 'share'
    const pickId = /^[1-9]\d*$/.test(params.pickId) ? Number(params.pickId) : null
    this.setState({ scanId, name, from, isShare, offline: name ? savedDescription(name) : '' })
    this.detail = createRepoPage(async () => {
      if (scanId) return { repo: await loadSharedRepo(scanId), pick: null }
      const [repo, pick] = await Promise.all([
        loadRepo(name),
        Number.isSafeInteger(pickId) ? loadPick(pickId, name) : null
      ])
      return { repo, pick }
    }, state => {
      if (scanId && state.repo) state.name = state.repo.full_name
      const unavailable = ['auth', 'forbidden', 'missing', 'invalid'].includes(state.errorCode)
      this.setState(state.repo || unavailable ? { ...state, offline: '' } : state)
    }, from)
    if (name || scanId) this.detail.refresh()
    else this.setState({ error: '项目地址无效' })
  }

  componentWillUnmount() {
    this.detail.dispose()
  }

  componentDidShow() {
    if (this.detail) this.detail.show()
  }

  config = { navigationBarTitleText: '', enablePullDownRefresh: true }

  onPullDownRefresh() {
    if (this.state.name || this.state.scanId) this.detail.refresh()
    else Taro.stopPullDownRefresh()
  }

  onPageScroll(event) {
    if (this.detail) this.detail.scroll(event.scrollTop)
  }

  onShareAppMessage() {
    return this.detail.share()
  }

  copyLink() {
    if (!this.state.hidePreview) return copyRepoLink(this.state.name)
  }

  goHome() {
    Taro.switchTab({ url: '/pages/trending/trending' })
  }

  render() {
    const { repo, name, scanId, pick, from, offline, hidePreview, isShare, refreshKey, error, readmeUrl, readmePath, baseUrl, revision } = this.state
    return (
      <ThemePage layout='content'>
        {!repo && name && !hidePreview &&
          <View className='repo-preview'>
            <Text className='repo-name'>{name}</Text>
            {offline && <Text className='repo-snapshot'>本机离线摘要 · {offline}</Text>}
            <View className='repo-link' onClick={this.copyLink}>复制仓库链接</View>
          </View>}
        {!repo && !error && <View className='repo-message'>正在获取项目...</View>}
        {error && (name || scanId) && <View className='repo-message' onClick={this.onPullDownRefresh}>{error} · 点击重试</View>}
        {error && !name && !scanId && <View className='repo-message'>{error}</View>}
        {error && isShare && <View className='repo-link' onClick={this.goHome}>返回热榜</View>}
        {repo && <RepoDetail repo={repo} pick={pick} from={from} isShare={isShare} refreshKey={refreshKey} />}
        {readmeUrl &&
          <View id='readme' className='markdown'>
            <Navigator className='md_title' url={readmePath} hoverClass='md_pressed'>
              <Text>README</Text>
              <Text className='md_open'>整页阅读 ›</Text>
            </Navigator>
            <Readme url={readmeUrl} base={baseUrl} revision={revision} />
          </View>}
      </ThemePage>
    )
  }
}
