import Taro, { Component } from '@tarojs/taro'
import { View } from '@tarojs/components'
import { AtTextarea, AtCheckbox } from 'taro-ui'
import { GLOBAL_CONFIG } from '../../constants/globalConfig'
import ThemePage from '../../components/common/themePage'
import { HTTP_STATUS } from '../../constants/status'

import { request } from '../../service/api'
import { issueTarget } from '../../service/issues'
import { issueBody } from '../../service/picks'
import { errorMessage, requireLogin } from '../../utils/feedback'

import './addComment.less'

class AddComment extends Component {

  constructor(props) {
    super(props)
    let checkedList = Taro.getStorageSync('issueEnd')
    this.state = {
      comment: '',
      checkedList: checkedList ? checkedList : ['open']
    }
    this.checkboxOption = [{
      value: 'open',
      label: '末尾自动添加: 提交自 GitHub Top'
    }]
  }

  componentWillMount() {
    this.target = issueTarget(this.$router.params.url, 'comments')
  }

  config = {
    navigationBarTitleText: '发表评论'
  }

  handleTextareaChange(event) {
    this.setState({
      comment: event.target.value
    })
  }

  async handleSubmit() {
    if (this.pending) return
    const { comment, checkedList } = this.state
    if (!this.target) {
      Taro.showToast({ title: '评论地址无效', icon: 'none' })
      return
    }
    if (!comment || !comment.trim()) {
      Taro.showToast({
        title: '评论不可为空',
        icon: 'none'
      })
      return
    }
    if (!requireLogin()) return
    const body = issueBody(comment, [], checkedList.length > 0)
    this.pending = true
    Taro.showLoading({ title: GLOBAL_CONFIG.LOADING_TEXT })
    let message
    try {
      await request(this.target.path, {
        method: 'POST', auth: 'required', data: { body }, accept: [HTTP_STATUS.CREATED]
      })
    } catch (error) {
      message = error.code === 'auth' ? '会话已变化，请重试' : errorMessage(error, '提交失败，请重试')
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

  render() {
    return (
      <ThemePage layout='content'>
        <View className='issue_comment'>
          <View className='form_caption'>评论内容<View className='form_hint'>支持 Markdown</View></View>
          <AtTextarea
            className='input_comment'
            height='300px'
            count={false}
            maxlength={10000}
            value={this.state.comment}
            onChange={this.handleTextareaChange.bind(this)}
            placeholder='写下你的评论'
          />
        </View>
        <View className='issue_comment'>
          <AtCheckbox
            options={this.checkboxOption}
            selectedList={this.state.checkedList}
            onChange={this.onChangeEnd.bind(this)}
          />
        </View>
        <View className='submit' onClick={this.handleSubmit.bind(this)}>
          发表评论
        </View>
      </ThemePage>

    )
  }
}

export default AddComment
