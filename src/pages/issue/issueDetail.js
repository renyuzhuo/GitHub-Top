import Taro, { Component } from '@tarojs/taro'
import { View, Text, Input, Textarea } from '@tarojs/components'
import { AtIcon } from 'taro-ui'
import ThemePage from '../../components/common/themePage'
import IssueCommentItem from '../../components/account/issueCommentItem'
import IssueLabels from '../../components/account/issueLabels'
import LoadMore from '../../components/common/loadMore'
import Markdown from '../../components/repo/markdown'
import { issueTarget, loadIssue, loadComments, loadLabels, addLabels, removeLabel, updateIssue } from '../../service/issues'
import { loadIssueAccess } from '../../service/issueAccess'
import { errorMessage, requireLogin } from '../../utils/feedback'
import { PICK_REPO, issueBody } from '../../service/picks'
import { REFRESH_STATUS } from '../../constants/status'
import { createPager, initialPage } from '../../utils/pagination'

import './issueDetail.less'

export default class IssueDetail extends Component {

  constructor(props) {
    super(props)
    this.state = {
      issue: null,
      access: {},
      panel: '',
      saving: false,
      draftTitle: '',
      draftBody: '',
      labelPage: initialPage(),
      ...initialPage()
    }
  }

  componentDidMount() {
    this.target = issueTarget(this.$router.params.url, 'issue')
    this.labelPager = createPager(page => loadLabels(this.target.repo, page),
      labelPage => this.setState({ labelPage }), 'name')
    this.pager = createPager(page => this.loadPage(page), result => {
      const section = this.pendingIssue ? 'Issue' : '评论'
      this.setState({ ...result, error: result.error ? section + '：' + result.error : '' })
    })
    this.refreshIssue()
  }

  componentWillUnmount() {
    this.pendingIssue = null
    this.disposed = true
    this.labelPager.dispose()
    this.pager.dispose()
  }

  componentDidShow() {
    if (this.state.issue && !this.pendingIssue && !this.writing && (!this.state.panel || !this.sameUser())) {
      this.refreshAccess(this.state.issue)
    }
  }

  async refreshAccess(issue) {
    const check = {}
    this.accessCheck = check
    this.account = Taro.getStorageSync('myId')
    this.authorization = Taro.getStorageSync('Authorization')
    this.setState({ access: {}, panel: '' })
    if (!this.account || !this.authorization) return
    try {
      const access = await loadIssueAccess(this.target, issue)
      if (this.accessCheck === check && this.sameUser()) this.setState({ access })
    } catch (error) {
      // Read access is independent of the permission query.
    }
  }

  sameUser() {
    return !this.disposed && this.account && this.account === Taro.getStorageSync('myId') &&
      this.authorization && this.authorization === Taro.getStorageSync('Authorization')
  }

  allowed(action) {
    return this.sameUser() && this.state.access[action] === true
  }

  config = {
    navigationBarTitleText: 'Issue 详情',
    enablePullDownRefresh: true
  }

  onPullDownRefresh() {
    if (this.writing || this.state.panel === 'edit') {
      Taro.stopPullDownRefresh()
      return
    }
    this.refreshIssue(true)
  }

  onReachBottom() {
    this.pager.more()
  }

  refreshIssue(pullDown = false) {
    // Only the current refresh may publish the Issue. A comment retry skips this step.
    this.accessCheck = null
    this.setState({ access: {}, panel: '' })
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
      this.refreshAccess(issue)
    }
    return loadComments(this.target, page)
  }

  togglePanel(panel) {
    if (this.writing || this.pendingIssue || !this.allowed(panel)) return
    const { issue } = this.state
    if (this.state.panel === panel) {
      this.setState({ panel: '' })
    } else if (panel === 'edit') {
      this.setState({ panel, draftTitle: issue.title, draftBody: issue.body })
    } else {
      this.setState({ panel })
      this.labelPager.refresh()
    }
  }

  moreLabels() {
    this.labelPager.more()
  }

  changeTitle(event) {
    this.setState({ draftTitle: event.detail.value })
  }

  changeBody(event) {
    this.setState({ draftBody: event.detail.value })
  }

  validatePick(names, body, removing = false) {
    if (this.target.repo.toLowerCase() !== PICK_REPO.toLowerCase()) return true
    const picks = names.filter(name => /^(top|hot)$/i.test(name)).map(name => name.toLowerCase() === 'top' ? 'Top' : 'Hot')
    if (!picks.length) return true
    if (Taro.getStorageSync('myId') !== 7275046) {
      Taro.showToast({ title: '当前账号无法修改推荐', icon: 'none' })
      return false
    }
    if (removing) return true
    try {
      issueBody(body, picks)
      return true
    } catch (error) {
      Taro.showToast({ title: '请检查推荐 JSON 和仓库地址', icon: 'none' })
      return false
    }
  }

  saveEdit() {
    if (!this.allowed('edit')) return
    const { issue, draftTitle, draftBody } = this.state
    const title = draftTitle.trim()
    if (!title) return Taro.showToast({ title: '请输入标题', icon: 'none' })
    const changes = {}
    if (title !== issue.title) changes.title = title
    if (draftBody !== issue.body) changes.body = draftBody
    if (!Object.keys(changes).length) return this.setState({ panel: '' })
    if (!this.validatePick(issue.labels.map(label => label.name), draftBody)) return
    return this.writeIssue('', () => updateIssue(this.target, changes, issue))
  }

  changeState() {
    if (!this.allowed('changeState')) return
    const { issue } = this.state
    const closing = issue.state === 'open'
    if (!this.validatePick(issue.labels.map(label => label.name), issue.body, closing)) return
    const state = closing ? 'closed' : 'open'
    return this.writeIssue(closing ? '关闭 Issue' : '重新打开 Issue',
      () => updateIssue(this.target, { state }, issue))
  }

  toggleLabel(name) {
    if (!this.allowed('labels')) return
    const { issue } = this.state
    const remove = issue.labels.some(item => item.name === name)
    if (!this.validatePick([name], issue.body, remove)) return
    return this.writeIssue((remove ? '移除标签 ' : '添加标签 ') + name, async () => {
      const labels = remove ? await removeLabel(this.target, name) : await addLabels(this.target, [name])
      if (labels.some(label => label.name.toLowerCase() === name.toLowerCase()) === remove) {
        throw new Error('Label change was not applied')
      }
      return { ...issue, labels }
    })
  }

  async writeIssue(action, submit) {
    if (this.writing || this.pendingIssue || !requireLogin()) return
    this.writing = true
    try {
      if (action) {
        const answer = await Taro.showModal({ title: '确认操作', content: action + '？' })
        if (!answer.confirm || !this.sameUser()) return
      }
      this.setState({ saving: true })
      const previous = this.state.issue
      const issue = await submit()
      Taro.eventCenter.trigger('issue_updated', this.target, issue)
      if (this.disposed) return
      this.setState({ issue, panel: this.state.panel === 'edit' ? '' : this.state.panel })
      if (previous.state !== issue.state) this.refreshAccess(issue)
      Taro.showToast({ title: '已更新', icon: 'success' })
    } catch (error) {
      if (!this.disposed && (error.code === 'auth' || error.code === 'forbidden')) {
        this.setState({ access: {}, panel: '' })
      }
      if (!this.disposed) Taro.showToast({ title: errorMessage(error, '更新失败，请刷新后重试'), icon: 'none' })
    } finally {
      this.writing = false
      if (!this.disposed) this.setState({ saving: false })
    }
  }

  addComment() {
    if (!this.state.issue || !this.allowed('comment')) return
    Taro.navigateTo({
      url: '/pages/issue/addComment?url=' + this.target.path + '/comments'
    })
  }

  render() {
    const { issue, items, status, error, panel, saving, draftTitle, draftBody,
      labelPage, access } = this.state
    const assigned = issue ? issue.labels.map(label => label.name) : []
    const options = assigned.concat(labelPage.items.map(label => label.name).filter(name => !assigned.includes(name)))
      .filter(name => !access.restrictPicks || !/^(top|hot)$/i.test(name))
      .map(name => ({ name, action: assigned.includes(name) ? '移除' : '添加' }))
    return (
      <ThemePage layout='content'>
        {issue &&
          <View className='title_view'>
            <View className='issue_meta'>{'#' + issue.number + ' · @' + issue.user.login}</View>
            <Text className='title'>{issue.title}</Text>
            {issue.labels.length > 0 &&
              <View className='labels'>
                <IssueLabels items={issue.labels} />
              </View>}
            <View className='issue_actions'>
              <Text className={'issue_state ' + issue.state}>{issue.state === 'open' ? '进行中' : '已关闭'}</Text>
              {saving ? <Text>保存中…</Text> : (
                <View className='issue_tools'>
                  {access.edit && panel !== 'labels' &&
                    <Text onClick={this.togglePanel.bind(this, 'edit')}>{panel === 'edit' ? '取消编辑' : '编辑'}</Text>}
                  {access.labels && panel !== 'edit' &&
                    <Text onClick={this.togglePanel.bind(this, 'labels')}>{panel === 'labels' ? '收起标签' : '管理标签'}</Text>}
                  {access.changeState && !panel &&
                    <Text className='state_action' onClick={this.changeState.bind(this)}>{issue.state === 'open' ? '关闭' : '重新打开'}</Text>}
                </View>
              )}
            </View>
            {access.labels && panel === 'labels' &&
              <View className='issue_panel label_panel'>
                {options.map(option => (
                  <View className='label_option' key={option.name} onClick={this.toggleLabel.bind(this, option.name)}>
                    <Text>{option.name}</Text>
                    <Text>{option.action}</Text>
                  </View>
                ))}
                {labelPage.status !== REFRESH_STATUS.NO_MORE_DATA &&
                  <LoadMore status={labelPage.status} error={labelPage.error} onMore={this.moreLabels.bind(this)} />}
                {labelPage.status === REFRESH_STATUS.NO_MORE_DATA && !options.length &&
                  <View className='empty_note'>暂无可管理的标签</View>}
              </View>}
            {access.edit && panel === 'edit' ? (
              <View className='issue_panel'>
                <Input value={draftTitle} disabled={saving} maxlength={-1} placeholder='标题' onInput={this.changeTitle.bind(this)} />
                <Textarea value={draftBody} disabled={saving} maxlength={-1} placeholder='正文（支持 Markdown）' onInput={this.changeBody.bind(this)} />
                <View className='panel_action' onClick={this.saveEdit.bind(this)}>保存修改</View>
              </View>
            ) : issue.body ? (
              <View className='markdown'>
                <Markdown md={issue.body} />
              </View>
            ) : (
              <Text className='description'>暂无描述</Text>
            )}
          </View>}
        {issue && <View className='comments_heading'>{'评论 · ' + (issue.comments || items.length)}</View>}
        {items.map(item => (
          <IssueCommentItem item={item} key={item.id} />
        ))}
        {status !== REFRESH_STATUS.NO_MORE_DATA &&
          <LoadMore status={status} error={error} onMore={this.onReachBottom.bind(this)} />}
        {issue && status === REFRESH_STATUS.NO_MORE_DATA && !items.length &&
          <View className='comments_empty'>暂无评论</View>}
        {issue && access.comment && !panel &&
          <View className='add_comment' onClick={this.addComment.bind(this)}>
            <AtIcon prefixClass='ion' value='ios-add' size='40' color='#fff' />
          </View>}
      </ThemePage>
    )
  }
}
