import Taro, { Component } from '@tarojs/taro'
import { View, Text, Button, Navigator } from '@tarojs/components'
import { AtIcon } from 'taro-ui'
import { repoPath } from '../../service/repository'
import { PICK_REPO, serializeRecommendation } from '../../service/picks'
import { posterData } from '../../service/repoShare'
import { isSaved, setSaved } from '../../service/library'
import { track } from '../../service/discoveryMetrics'
import { copyRepoLink, libraryItem } from '../../utils/repoPage'
import GithubActions from './githubActions'
import PickIntro from './pickIntro'
import Painter from './painter'
import './repoDetail.less'

export default class RepoDetail extends Component {
  static defaultProps = {
    repo: { owner: {} },
    pick: null,
    from: 'other',
    isShare: false,
    refreshKey: 0
  }

  constructor(props) {
    super(props)
    this.state = { stars: null, poster: null, saved: false }
  }

  componentDidMount() {
    this.syncSaved(this.props.repo)
  }

  componentWillReceiveProps(next) {
    const { repo } = this.props
    const changed = next.repo.full_name !== repo.full_name || next.repo.private !== repo.private
    if (changed || next.refreshKey !== this.props.refreshKey) this.syncSaved(next.repo)
    if (changed || next.repo.stargazers_count !== repo.stargazers_count) {
      this.setState({ stars: null })
    }
    if (changed) this.setState({ poster: null })
  }

  static options = { addGlobalClass: true }

  syncSaved(repo) {
    this.setState({ saved: repo.private === false && isSaved(repo.full_name) })
  }

  toggleSaved() {
    const { repo, pick, from } = this.props
    if (repo.private !== false) return
    const wanted = !this.state.saved
    const result = setSaved(libraryItem(repo, pick), wanted)
    if (wanted && (!result.ok || result.changed)) {
      track('save', { from, result: result.ok ? 'ok' : 'error' })
    }
    if (!result.ok) {
      const title = result.reason === 'full' ? '收藏已满，请先移除部分项目' : '更新收藏失败，请重试'
      Taro.showToast({ title, icon: 'none' })
      return
    }
    this.setState({ saved: wanted })
    Taro.showToast({ title: wanted ? '已收藏到本机' : '已取消收藏', icon: 'none' })
  }

  onStarChange(wanted) {
    const stars = this.state.stars === null ? this.props.repo.stargazers_count : this.state.stars
    if (Number.isFinite(stars)) this.setState({ stars: Math.max(0, stars + (wanted ? 1 : -1)) })
  }

  copyLink() {
    const { repo, from } = this.props
    return copyRepoLink(repo.full_name, repo.private === false ? from : null)
  }

  copyHomepage() {
    Taro.setClipboardData({ data: this.props.repo.homepage })
  }

  copyJson() {
    Taro.setClipboardData({ data: serializeRecommendation(this.props.repo) })
  }

  savePoster() {
    if (this.state.poster) return
    const { repo, pick } = this.props
    const { stars } = this.state
    const poster = posterData(stars === null ? repo : { ...repo, stargazers_count: stars }, pick)
    if (!poster) return
    Taro.showLoading({ title: '生成海报中...' })
    this.setState({ poster })
  }

  onPainterFinished() {
    this.setState({ poster: null })
  }

  goHome() {
    Taro.switchTab({ url: '/pages/trending/trending' })
  }

  render() {
    const { repo, pick, from, isShare, refreshKey } = this.props
    const { poster, stars, saved } = this.state
    const project = stars === null ? repo : { ...repo, stargazers_count: stars }
    const name = repo.full_name
    const description = repo.description || (pick && pick.description) || ''
    const owner = repo.owner.type === 'Organization' ? 'organitionInfo' : 'developerInfo'
    const authorUrl = '/pages/account/' + owner + '?username=' + repo.owner.login
    const parentUrl = repo.fork && repo.parent && repoPath(repo.parent.full_name)
    const publicRepo = repo.private === false
    const canPublish = publicRepo && from !== 'top' && Taro.getStorageSync('myId') === 7275046
    const showIssues = repo.has_issues !== false && (pick ? pick.isShowIssues : canPublish && name === PICK_REPO)
    return (
      <View className='repo-detail'>
        <View className='repo_bg_view'>
          <Text className='repo_info_title'>{name}</Text>
          {parentUrl &&
            <Navigator className='fork' url={parentUrl}>
              <AtIcon prefixClass='ion' value='ios-git-network' size='15' color='#fff' />
              <Text className='fork_title'>{repo.parent.full_name}</Text>
            </Navigator>}
          <Text className='repo_info_desc'>{description || '暂无描述'}</Text>
        </View>
        <View className='repo_number_view'>
          <GithubActions repo={project} from={from} refreshKey={refreshKey} onStarChange={this.onStarChange.bind(this)} />
          <View className='share_item_view'>
            {publicRepo &&
              <Button className={saved ? 'action_button saved' : 'action_button'} onClick={this.toggleSaved}>
                <AtIcon prefixClass='ion' value='md-bookmarks' size='22' color={saved ? 'var(--accent)' : 'var(--text)'} />
                <Text className='action_button_title'>{saved ? '已收藏' : '收藏'}</Text>
              </Button>}
            <Button className='action_button' onClick={this.copyLink}>
              <AtIcon prefixClass='ion' value='ios-link' size='23' color='var(--text)' />
              <Text className='action_button_title'>复制链接</Text>
            </Button>
            {publicRepo &&
              <Button className='action_button' openType='share'>
                <AtIcon prefixClass='ion' value='ios-share-alt' size='25' color='var(--text)' />
                <Text className='action_button_title'>分享</Text>
              </Button>}
            {publicRepo &&
              <Button className='action_button' onClick={this.savePoster}>
                <AtIcon prefixClass='ion' value='md-images' size='22' color='var(--text)' />
                <Text className='action_button_title'>保存海报</Text>
              </Button>}
          </View>
        </View>
        {pick && <PickIntro pick={pick} shownDescription={description} />}
        <View className='repo_info_list_view'>
          <Navigator className='repo_info_list' url={authorUrl}>
            <Text className='list_title'>Author</Text>
            <View className='list_content'>
              <Text className='list_content_title'>{repo.owner.login}</Text>
              <AtIcon prefixClass='ion' value='ios-arrow-forward' size='18' color='var(--muted)' />
            </View>
          </Navigator>
          <Navigator className='repo_info_list' url={'/pages/code/folder?repo=' + name}>
            <Text className='list_title'>Code</Text>
            <AtIcon prefixClass='ion' value='ios-arrow-forward' size='18' color='var(--muted)' />
          </Navigator>
          {repo.homepage &&
            <View className='repo_info_list' onClick={this.copyHomepage}>
              <Text className='list_title'>Homepage</Text>
              <View className='list_content'>
                <Text className='list_content_title'>{repo.homepage}</Text>
              </View>
            </View>}
          <View className='repo_info_list'>
            <Text className='list_title'>License</Text>
            <View className='list_content'>
              <Text className='list_content_title'>{(repo.license && repo.license.spdx_id) || '--'}</Text>
            </View>
          </View>
        </View>
        <View className='repo_info_list_view'>
          {showIssues &&
            <Navigator className='repo_info_list' url={'/pages/issue/issues?url=/repos/' + name + '/issues&repo=' + name}>
              <Text className='list_title'>Issues</Text>
              <View className='list_content'>
                {repo.open_issues_count > 0 && <View className='tag'>{repo.open_issues_count}</View>}
                <AtIcon prefixClass='ion' value='ios-arrow-forward' size='18' color='var(--muted)' />
              </View>
            </Navigator>}
          <Navigator className='repo_info_list' url={'/pages/repo/repoEvents?url=/repos/' + name + '/events'}>
            <Text className='list_title'>Events</Text>
            <AtIcon prefixClass='ion' value='ios-arrow-forward' size='18' color='var(--muted)' />
          </Navigator>
          <Navigator className='repo_info_list' url={'/pages/repo/contributors?url=/repos/' + name + '/contributors'}>
            <Text className='list_title'>Contributors</Text>
            <AtIcon prefixClass='ion' value='ios-arrow-forward' size='18' color='var(--muted)' />
          </Navigator>
          {canPublish &&
            <View className='repo_info_list' onClick={this.copyJson}>
              <Text className='list_title'>Copy Json</Text>
              <AtIcon prefixClass='ion' value='ios-arrow-forward' size='18' color='var(--muted)' />
            </View>}
        </View>
        {isShare &&
          <View className='home_view' onClick={this.goHome}>
            <AtIcon prefixClass='ion' value='ios-home' size='30' color='#fff' />
          </View>}
        {poster && <Painter style='position:fixed;top:-9999rpx' data={poster} save onPainterFinished={this.onPainterFinished.bind(this)} />}
      </View>
    )
  }
}
