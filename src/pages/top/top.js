import Taro, { Component } from '@tarojs/taro'
import { View, Navigator, Text, Button } from '@tarojs/components'
import { AtIcon } from 'taro-ui'
import ThemePage from '../../components/common/themePage'
import PickIntro from '../../components/repo/pickIntro'
import Readme from '../../components/repo/readme'
import RepoDetail from '../../components/repo/repoDetail'
import { loadTop } from '../../service/picks'
import { loadRepo } from '../../service/repository'
import { copyRepoLink, createRepoPage, initialDetail } from '../../utils/repoPage'
import '../repo/repo.less'
import './top.less'

function loadMessage(pick, error, errorCode) {
  if (!error) return pick ? '正在加载仓库详情...' : '正在获取推荐...'
  if (errorCode === 'missing') return pick ? '未找到仓库或无权访问' : '暂无推荐项目'
  if (errorCode === 'invalid') return pick ? '仓库信息无效' : '本期推荐内容无效'
  if (errorCode === 'server') return pick ? '仓库详情加载失败' : '推荐加载失败'
  return error
}

export default class Top extends Component {
  constructor(props) {
    super(props)
    this.state = initialDetail()
  }

  componentDidMount() {
    this.detail = createRepoPage(async (showPick, retryPick) => {
      const pick = retryPick || await loadTop()
      if (!showPick(pick)) return
      const repo = await loadRepo(pick.full_name)
      return { repo, pick }
    }, state => this.setState(state), 'top')
    this.detail.refresh()
  }

  componentWillUnmount() {
    this.detail.dispose()
  }

  componentDidShow() {
    if (this.detail) this.detail.show()
  }

  config = { navigationBarTitleText: 'Top', enablePullDownRefresh: true }

  onPullDownRefresh() {
    this.detail.refresh()
  }

  retry() {
    if (!this.state.error) return
    if (this.state.pick) this.detail.refresh(this.state.pick)
    else this.detail.refresh()
  }

  copyLink() {
    const { pick, repo } = this.state
    if (pick && !repo) copyRepoLink(pick.full_name)
  }

  onShareAppMessage() {
    return this.detail.share()
  }

  render() {
    const { repo, pick, refreshKey, error, errorCode, readmeUrl, readmePath, baseUrl, revision } = this.state
    const message = loadMessage(pick, error, errorCode)
    return (
      <ThemePage layout='content'>
        {!repo &&
          <View className='top-preview'>
            {pick &&
              <View className='top-heading'>
                <Text className='top-name'>{pick.full_name}</Text>
                {pick.description && <Text className='top-description'>{pick.description}</Text>}
              </View>}
            {pick && <PickIntro pick={pick} shownDescription={pick.description} />}
            <View className='repo-message'>
              <Text>{message}</Text>
              {pick &&
                <Button className='top-action' onClick={this.copyLink}>
                  <AtIcon prefixClass='ion' value='ios-link' size='18' />
                  <Text>复制链接</Text>
                </Button>}
              {error &&
                <Button className='top-action' onClick={this.retry}>
                  {pick ? '重新加载仓库' : '重新获取推荐'}
                </Button>}
            </View>
          </View>}
        {repo && <RepoDetail repo={repo} pick={pick} from='top' refreshKey={refreshKey} />}
        {readmeUrl &&
          <View id='readme' className='markdown'>
            <Navigator className='md_title' url={readmePath} hoverClass='md_pressed'>
              <Text>README</Text>
              <Text className='md_open'>整页阅读 ›</Text>
            </Navigator>
            <Readme url={readmeUrl} base={baseUrl} revision={revision} />
          </View>}
        <official-account></official-account>
      </ThemePage>
    )
  }
}
