import Taro, { Component } from '@tarojs/taro'
import { View, Text } from '@tarojs/components'
import { AtIcon } from 'taro-ui'
import ThemePage from '../../components/common/themePage'
import IssueCommentItem from '../../components/account/issueCommentItem'
import IssueLabels from '../../components/account/issueLabels'
import LoadMore from '../../components/common/loadMore'
import Markdown from '../../components/repo/markdown'
import { issueTarget, loadIssue, loadComments } from '../../service/issues'
import { createPager, initialPage } from '../../utils/pagination'

import './issueDetail.less'

export default class IssueDetail extends Component {

  constructor(props) {
    super(props)
    this.state = {
      issue: null,
      ...initialPage()
    }
  }

  componentDidMount() {
    this.target = issueTarget(this.$router.params.url, 'issue')
    this.pager = createPager(page => this.loadPage(page), result => {
      const section = this.pendingIssue ? 'Issue' : '评论'
      this.setState({ ...result, error: result.error ? section + '：' + result.error : '' })
    })
    this.refreshIssue()
  }

  componentWillUnmount() {
    this.pendingIssue = null
    this.pager.dispose()
  }

  config = {
    navigationBarTitleText: 'Issue Detail',
    enablePullDownRefresh: true
  }

  onPullDownRefresh() {
    this.refreshIssue(true)
  }

  onReachBottom() {
    this.pager.more()
  }

  refreshIssue(pullDown = false) {
    // Only the current refresh may publish the Issue. A comment retry skips this step.
    this.pendingIssue = {}
    this.pager.refresh(pullDown)
  }

  async loadPage(page) {
    const pending = this.pendingIssue
    if (pending) {
      const issue = await loadIssue(this.target)
      if (pending !== this.pendingIssue) return
      this.pendingIssue = null
      this.setState({ issue })
    }
    return loadComments(this.target, page)
  }

  addComment() {
    if (!this.state.issue) return
    Taro.navigateTo({
      url: '/pages/issue/addComment?url=' + this.target.path + '/comments'
    })
  }

  render() {
    const { issue, items, status, error } = this.state
    return (
      <ThemePage layout='content'>
        {issue &&
          <View className='title_view'>
            <Text className='title'>{'#' + issue.number + ' ' + issue.title}</Text>
            {issue.labels.length > 0 &&
              <View className='labels'>
                <IssueLabels items={issue.labels} />
              </View>}
            {issue.body ? (
              <View className='markdown'>
                <View className='md'>
                  <Markdown md={issue.body} />
                </View>
              </View>
            ) : (
              <Text className='description'>no description</Text>
            )}
          </View>}
        {items.map(item => (
          <IssueCommentItem item={item} key={item.id} />
        ))}
        <LoadMore status={status} error={error} empty={!items.length} onMore={this.onReachBottom.bind(this)} />
        {issue &&
          <View className='add_comment' onClick={this.addComment.bind(this)}>
            <AtIcon prefixClass='ion' value='ios-add' size='40' color='#fff' />
          </View>}
      </ThemePage>
    )
  }
}
