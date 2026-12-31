import Taro, { Component } from '@tarojs/taro'
import { View } from '@tarojs/components'
import { AtInput, AtTextarea, AtCheckbox } from 'taro-ui'
import { GLOBAL_CONFIG } from '../../constants/globalConfig'
import ThemePage from '../../components/common/themePage'
import { request } from '../../service/api'
import { issueBody, PICK_REPO } from '../../service/picks'
import { repoName } from '../../service/repository'
import { errorMessage, requireLogin } from '../../utils/feedback'

import './addIssue.less'

function canPublishPick(repo) {
  return repo === PICK_REPO && Taro.getStorageSync('myId') === 7275046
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
      checkedListHot: [],
      checkedListTop: [],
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
    const repo = repoName(this.$router.params.repo)
    this.setState({
      repo,
      canPublish: canPublishPick(repo)
    })
  }

  config = {
    navigationBarTitleText: 'Issue'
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
    const { repo, title, comment, checkedList, checkedListHot, checkedListTop } = this.state
    if (!repo) {
      Taro.showToast({ title: '仓库地址无效', icon: 'none' })
      return
    }
    if (!title.trim()) {
      Taro.showToast({ title: '请输入标题', icon: 'none' })
      return
    }
    const labels = []
    if (checkedListHot.length) labels.push('Hot')
    if (checkedListTop.length) labels.push('Top')
    if (labels.length && !canPublishPick(repo)) {
      Taro.showToast({ title: '当前账号无法发布推荐', icon: 'none' })
      return
    }
    let body
    try {
      body = issueBody(comment, labels, checkedList.length > 0)
    } catch (error) {
      Taro.showToast({ title: '请检查推荐 JSON 和仓库地址', icon: 'none' })
      return
    }
    if (!requireLogin()) return
    this.pending = true
    Taro.showLoading({ title: GLOBAL_CONFIG.LOADING_TEXT })
    let message
    try {
      await request('/repos/' + repo + '/issues', {
        method: 'POST', auth: 'required', data: { title, body, labels }, accept: [201]
      })
    } catch (error) {
      message = errorMessage(error, '提交失败，请重试')
    } finally {
      Taro.hideLoading()
    }
    if (message) {
      this.pending = false
      Taro.showToast({ title: message, icon: 'none' })
      return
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
    const { canPublish, checkedListHot, checkedListTop } = this.state
    const recommendation = checkedListHot.length || checkedListTop.length
    return (
      <ThemePage layout='content'>
        <View className='issue_title'>
          <AtInput
            className='input_title'
            name='title'
            title=''
            type='text'
            placeholder='Title'
            value={this.state.title}
            border={false}
            onChange={this.handleChange.bind(this)}
          />
        </View>
        <View className='issue_comment'>
          <AtTextarea
            className='input_comment'
            height='300px'
            count={false}
            maxlength={10000}
            value={this.state.comment}
            onChange={this.handleTextareaChange.bind(this)}
            placeholder='Leave a comment'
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
        <View className='submit' onClick={this.handleSubmit.bind(this)}>
          提交
        </View>
      </ThemePage>
    )
  }
}

export default AddIssue
