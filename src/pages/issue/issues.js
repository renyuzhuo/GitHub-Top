import Taro, { Component } from '@tarojs/taro'
import { View } from '@tarojs/components'
import { AtIcon } from 'taro-ui'
import ThemePage from '../../components/common/themePage'
import IssueList from '../../components/account/issueList'
import Segment from '../../components/index/segment'
import LoadMore from '../../components/common/loadMore'
import { issueTarget, loadIssues } from '../../service/issues'
import { createPager, initialPage } from '../../utils/pagination'

import './issues.less'

export default class Issues extends Component {

  constructor(props) {
    super(props)
    this.state = {
      current: 0,
      repo: null,
      fixed: false,
      open: initialPage(),
      closed: initialPage()
    }
  }

  componentDidMount() {
    const target = issueTarget(this.$router.params.url, 'list')
    this.setState({ repo: target && target.repo })
    this.pagers = ['open', 'closed'].map(state => createPager(
      page => loadIssues(target, state, page),
      result => this.setState({ [state]: result })
    ))
    this.pagers.forEach(pager => pager.refresh())
  }

  componentWillUnmount() {
    this.pagers.forEach(pager => pager.dispose())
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
    this.pagers[this.state.current].refresh(true)
  }

  onReachBottom() {
    this.pagers[this.state.current].more()
  }

  addIssue() {
    const { repo } = this.state
    if (repo) Taro.navigateTo({ url: '/pages/issue/addIssue?repo=' + repo })
  }

  onTabChange(index) {
    this.setState({ current: index })
  }

  render() {
    const { open, closed, repo, fixed, current } = this.state
    const { items, status, error } = current === 0 ? open : closed
    return (
      <ThemePage layout='content'>
        <View className={fixed ? 'segment-fixed' : ''}>
          <Segment tabList={['OPEN', 'CLOSED']} current={current} onTabChange={this.onTabChange.bind(this)} />
        </View>
        {fixed && <View className='segment-placeholder' />}
        {items.length > 0 && <IssueList itemList={items} />}
        <LoadMore status={status} error={error} empty={!items.length} onMore={this.onReachBottom.bind(this)} />
        {repo &&
          <View className='add_issue' onClick={this.addIssue.bind(this)}>
            <AtIcon prefixClass='ion' value='ios-add' size='40' color='#fff' />
          </View>}
      </ThemePage>
    )
  }
}
