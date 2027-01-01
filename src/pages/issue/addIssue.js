import Taro, { Component } from '@tarojs/taro'
import { View } from '@tarojs/components'
import { AtInput, AtTextarea, AtCheckbox } from 'taro-ui'
import { GLOBAL_CONFIG } from '../../constants/globalConfig'
import ThemePage from '../../components/common/themePage'
import LoadMore from '../../components/common/loadMore'
import { REFRESH_STATUS } from '../../constants/status'
import { createPager, initialPage } from '../../utils/pagination'
import { issueTarget, loadLabels } from '../../service/issues'
import { loadRepoAccess } from '../../service/issueAccess'
import { request } from '../../service/api'
import { issueBody, PICK_REPO } from '../../service/picks'
import { repoName } from '../../service/repository'
import { errorMessage, requireLogin } from '../../utils/feedback'

import './addIssue.less'

function isPickRepo(repo) {
  return repo && repo.toLowerCase() === PICK_REPO.toLowerCase()
}

function canPublishPick(repo) {
  return isPickRepo(repo) && Taro.getStorageSync('myId') === 7275046
}

function emptySelection() {
  return { checkedListHot: [], checkedListTop: [], selectedLabels: [], labelsOpen: false, labelPage: initialPage() }
}

class AddIssue extends Component {

  constructor(props) {
    super(props)
    let checkedList = Taro.getStorageSync('issueEnd')
    this.state = {
      repo: null,
      title: '',
      comment: '',
      checkedList: checkedList ? checkedList : ['open'],
      ...emptySelection(),
      accessStatus: 'loading',
      canLabel: false,
      canPublish: false
    }

    this.checkboxOption = [{
      value: 'open',
      label: '末尾自动添加: 提交自 GitHub Top'
    }]
    this.checkboxOptionHot = [{
      value: 'hot',
      label: 'Hot'
    }]
    this.checkboxOptionTop = [{
      value: 'top',
      label: 'Top'
    }]
  }

  componentWillMount() {
    this.repo = repoName(this.$router.params.repo)
    this.setState({ repo: this.repo })
    return this.refreshAccess()
  }

  componentWillUnmount() {
    this.accessCheck = null
    if (this.labelPager) this.labelPager.dispose()
  }

  componentDidShow() {
    if (this.repo && this.accountChanged()) this.refreshAccess()
  }

  accountChanged() {
    return this.authorization !== Taro.getStorageSync('Authorization') || this.account !== Taro.getStorageSync('myId')
  }

  async refreshAccess() {
    const repo = this.repo
    if (this.labelPager) this.labelPager.dispose()
    this.labelsRequested = false
    this.authorization = Taro.getStorageSync('Authorization')
    this.account = Taro.getStorageSync('myId')
    const check = {}
    this.accessCheck = check
    this.access = null
    this.setState({
      ...emptySelection(), canLabel: false, canPublish: false,
      accessStatus: !repo ? 'invalid' : this.authorization ? 'loading' : 'guest'
    })
    if (!repo || !this.authorization) return
    let access
    try {
      access = await loadRepoAccess(repo)
    } catch (error) {
      if (this.accessCheck !== check) return
      if (this.accountChanged()) return this.refreshAccess()
      this.setState({ accessStatus: 'error' })
      return
    }
    if (this.accessCheck !== check) return
    if (this.accountChanged()) return this.refreshAccess()
    this.access = access
    const canLabel = access.create && access.labels
    this.setState({
      accessStatus: access.create ? 'allowed' : 'denied',
      canLabel,
      canPublish: canLabel && canPublishPick(repo)
    })
    if (!canLabel) return
    this.labelPager = createPager(async page => {
      const { items, hasMore } = await loadLabels(repo, page)
      const options = items.filter(item => !isPickRepo(repo) || !/^(hot|top)$/i.test(item.name))
        .map(item => ({ value: item.name, label: item.name }))
      return { items: options, hasMore }
    }, labelPage => {
      if (this.accountChanged()) this.refreshAccess()
      else this.setState({ labelPage })
    }, 'value')
  }

  login() {
    Taro.navigateTo({ url: '/pages/login/login' })
  }

  toggleLabels() {
    if (this.accountChanged()) return this.refreshAccess()
    if (!this.state.canLabel) return
    const { labelsOpen } = this.state
    this.setState({ labelsOpen: !labelsOpen })
    if (!this.labelsRequested) {
      this.labelsRequested = true
      this.labelPager.refresh()
    }
  }

  moreLabels() {
    if (this.state.canLabel) this.labelPager.more()
  }

  onChangeLabels(selectedLabels) {
    this.setState({ selectedLabels })
  }

  config = {
    navigationBarTitleText: '新建 Issue'
  }

  handleChange(value) {
    this.setState({
      title: value
    })
  }

  handleTextareaChange(event) {
    this.setState({
      comment: event.target.value
    })
  }

  async handleSubmit() {
    if (this.pending) return
    if (this.accountChanged()) return this.refreshAccess()
    if (!this.access || !this.access.create) return
    const { repo, title, comment, checkedList, checkedListHot, checkedListTop } = this.state
    if (!repo) {
      Taro.showToast({ title: '仓库地址无效', icon: 'none' })
      return
    }
    if (!title.trim()) {
      Taro.showToast({ title: '请输入标题', icon: 'none' })
      return
    }
    const labels = this.state.selectedLabels.slice()
    if (checkedListHot.length) labels.push('Hot')
    if (checkedListTop.length) labels.push('Top')
    if (labels.length && !this.access.labels) return
    const picks = isPickRepo(repo) ? labels.filter(name => /^(hot|top)$/i.test(name)) : []
    if (picks.length && !canPublishPick(repo)) {
      Taro.showToast({ title: '当前账号无法发布推荐', icon: 'none' })
      return
    }
    let body
    try {
      body = issueBody(comment, picks, checkedList.length > 0)
    } catch (error) {
      Taro.showToast({ title: '请检查推荐 JSON 和仓库地址', icon: 'none' })
      return
    }
    if (!requireLogin()) return
    this.pending = true
    Taro.showLoading({ title: GLOBAL_CONFIG.LOADING_TEXT })
    let message
    let response
    try {
      response = await request('/repos/' + repo + '/issues', {
        method: 'POST', auth: 'required', data: { title, body, labels }, accept: [201]
      })
    } catch (error) {
      if (error.code === 'auth' || error.code === 'forbidden') this.refreshAccess()
      message = errorMessage(error, '提交失败，请重试')
    } finally {
      Taro.hideLoading()
    }
    if (message) {
      this.pending = false
      Taro.showToast({ title: message, icon: 'none' })
      return
    }
    const issue = response.data
    const target = issue && issueTarget('/repos/' + repo + '/issues/' + issue.number, 'issue')
    if (target) Taro.eventCenter.trigger('issue_updated', target, issue)
    const applied = issue && Array.isArray(issue.labels) ? issue.labels : []
    const missing = labels.filter(name => !applied.some(item =>
      item && typeof item.name === 'string' && item.name.toLowerCase() === name.toLowerCase()))
    if (missing.length) {
      await Taro.showModal({
        title: 'Issue 已创建',
        content: '以下标签未添加，请检查仓库权限后在详情页补充：' + missing.join('、'),
        showCancel: false
      })
    }
    Taro.navigateBack()
  }

  onChangeEnd(value) {
    Taro.setStorageSync('issueEnd', value)
    this.setState({
      checkedList: value
    })
  }

  onChangeTop(value) {
    this.setState({
      checkedListTop: value
    })
  }

  onChangeHot(value) {
    this.setState({
      checkedListHot: value
    })
  }

  render() {
    const { accessStatus, canLabel, canPublish, checkedListHot, checkedListTop } = this.state
    const { labelPage, labelsOpen, selectedLabels } = this.state
    const labelsDone = labelPage.status === REFRESH_STATUS.NO_MORE_DATA
    const recommendation = checkedListHot.length || checkedListTop.length
    return (
      <ThemePage layout='content'>
        {this.state.repo && <View className='form_repo'>{this.state.repo}</View>}
        <View className='issue_title'>
          <View className='form_caption'>标题</View>
          <AtInput
            className='input_title'
            name='title'
            title=''
            type='text'
            placeholder='简要概括问题或建议'
            value={this.state.title}
            border={false}
            onChange={this.handleChange.bind(this)}
          />
        </View>
        <View className='issue_comment'>
          <View className='form_caption'>描述<View className='form_hint'>支持 Markdown</View></View>
          <AtTextarea
            className='input_comment'
            height='300px'
            count={false}
            maxlength={10000}
            value={this.state.comment}
            onChange={this.handleTextareaChange.bind(this)}
            placeholder='补充背景、复现步骤或预期效果'
          />
        </View>
        <View className='issue_comment'>
          {!recommendation &&
            <AtCheckbox
              options={this.checkboxOption}
              selectedList={this.state.checkedList}
              onChange={this.onChangeEnd.bind(this)}
            />}
          {
            canPublish &&
            <AtCheckbox
              options={this.checkboxOptionHot}
              selectedList={this.state.checkedListHot}
              onChange={this.onChangeHot.bind(this)}
            />
          }
          {
            canPublish &&
            <AtCheckbox
              options={this.checkboxOptionTop}
              selectedList={this.state.checkedListTop}
              onChange={this.onChangeTop.bind(this)}
            />
          }
        </View>
        {canLabel &&
          <View className='issue_comment'>
            <View className='label_toggle' onClick={this.toggleLabels.bind(this)}>
              <View>仓库标签（已选 {selectedLabels.length}）</View>
              <View>{labelsOpen ? '收起' : '选择'}</View>
            </View>
            {labelsOpen && labelPage.items.length > 0 &&
              <AtCheckbox options={labelPage.items} selectedList={selectedLabels} onChange={this.onChangeLabels.bind(this)} />}
            {labelsOpen && !labelsDone &&
              <LoadMore status={labelPage.status} error={labelPage.error} onMore={this.moreLabels.bind(this)} />}
            {labelsOpen && labelsDone && !labelPage.items.length &&
              <View className='label_empty'>暂无可选标签</View>}
          </View>}
        {accessStatus === 'allowed' && <View className='submit' onClick={this.handleSubmit.bind(this)}>创建 Issue</View>}
        {accessStatus === 'guest' && <View className='submit' onClick={this.login.bind(this)}>登录 GitHub</View>}
        {accessStatus === 'invalid' && <View className='label_empty'>仓库地址无效</View>}
        {accessStatus === 'denied' && <View className='label_empty'>当前账号无法在此仓库创建 Issue</View>}
        {accessStatus === 'error' &&
          <View className='label_empty' onClick={this.refreshAccess.bind(this)}>无法确认仓库权限，点击重试</View>}
      </ThemePage>
    )
  }
}

export default AddIssue
