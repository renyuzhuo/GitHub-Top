import Taro, { Component } from '@tarojs/taro'
import { View } from '@tarojs/components'
import { AtIcon } from 'taro-ui'
import ThemePage from '../../components/common/themePage'
import IssueList from '../../components/account/issueList'
import Segment from '../../components/index/segment'
import LoadMore from '../../components/common/loadMore'
import { issueTarget, loadIssues } from '../../service/issues'
import { loadRepoAccess } from '../../service/issueAccess'
import { createPager, initialPage } from '../../utils/pagination'

import './issues.less'

const filters = ['open', 'closed', 'all']

export default class Issues extends Component {

  constructor(props) {
    super(props)
    this.state = {
      current: 0,
      repo: null,
      canCreate: false,
      fixed: false,
      open: initialPage(),
      closed: initialPage(),
      all: initialPage()
    }
  }

  componentDidMount() {
    this.target = issueTarget(this.$router.params.url, 'list')
    this.setState({ repo: this.target && this.target.repo })
    this.pagers = []
    Taro.eventCenter.on('issue_updated', this.onIssueUpdated, this)
    this.loadTab(this.state.current)
    this.checkCreate()
  }

  componentWillUnmount() {
    this.check = null
    Taro.eventCenter.off('issue_updated', this.onIssueUpdated, this)
    this.pagers.forEach(pager => pager.dispose())
  }

  componentDidShow() {
    if (this.pagers) {
      this.loadTab(this.state.current)
      this.checkCreate()
    }
  }

  async checkCreate() {
    const check = {}
    this.check = check
    this.setState({ canCreate: false })
    if (!this.target || !this.target.repo || !Taro.getStorageSync('Authorization')) return
    try {
      const { create } = await loadRepoAccess(this.target.repo)
      if (this.check === check) this.setState({ canCreate: create })
    } catch (error) {
      // Keep the list readable when GitHub cannot confirm create access.
    }
  }

  onIssueUpdated(target) {
    if (!this.target || !target || !target.repo) return
    if (this.target.repo && this.target.repo.toLowerCase() !== target.repo.toLowerCase()) return
    // A state change shifts page boundaries. Reload each filter only when it becomes visible.
    this.pagers.forEach(pager => pager.dispose())
    this.pagers = []
  }

  loadTab(index) {
    if (this.pagers[index]) return
    const state = filters[index]
    const pager = createPager(
      page => loadIssues(this.target, state, page),
      result => this.setState({ [state]: result }),
      'id'
    )
    this.pagers[index] = pager
    pager.refresh()
  }

  config = {
    navigationBarTitleText: 'Issues',
    enablePullDownRefresh: true
  }

  onPageScroll({ scrollTop }) {
    const fixed = scrollTop > 0
    if (fixed !== this.state.fixed) this.setState({ fixed })
  }

  onPullDownRefresh() {
    const pager = this.pagers[this.state.current]
    this.checkCreate()
    if (pager) pager.refresh(true)
    else Taro.stopPullDownRefresh()
  }

  onReachBottom() {
    const pager = this.pagers[this.state.current]
    if (pager) pager.more()
  }

  addIssue() {
    const { repo } = this.state
    if (repo && this.state.canCreate) Taro.navigateTo({ url: '/pages/issue/addIssue?repo=' + repo })
  }

  onTabChange(index) {
    if (index === this.state.current) return
    this.loadTab(index)
    this.setState({ current: index })
    Taro.pageScrollTo({ scrollTop: 0, duration: 0 })
  }

  render() {
    const { open, closed, all, repo, fixed, current } = this.state
    const { items, status, error } = [open, closed, all][current]
    return (
      <ThemePage layout='content'>
        <View className={fixed ? 'segment-fixed' : ''}>
          <Segment tabList={['OPEN', 'CLOSED', 'ALL']} current={current} onTabChange={this.onTabChange.bind(this)} />
        </View>
        {fixed && <View className='segment-placeholder' />}
        {items.length > 0 && <IssueList itemList={items} />}
        <LoadMore status={status} error={error} empty={!items.length} onMore={this.onReachBottom.bind(this)} />
        {repo && this.state.canCreate &&
          <View className='add_issue' onClick={this.addIssue.bind(this)}>
            <AtIcon prefixClass='ion' value='ios-add' size='40' color='#fff' />
          </View>}
      </ThemePage>
    )
  }
}
