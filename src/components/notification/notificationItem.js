import Taro, { Component } from '@tarojs/taro'
import PropTypes from 'prop-types'
import { View } from '@tarojs/components'
import { repoPath } from '../../service/repository'
import { issueTarget } from '../../service/issues'

import './notificationItem.less'

export default class ContentListItem extends Component {
  static propTypes = {
    item: PropTypes.object,
  }

  static defaultProps = {
    item: null,
  }

  onClickItem() {
    const { item } = this.props
    const issue = item.subject.type === 'Issue' && issueTarget(item.subject.url, 'issue')
    const url = issue ? '/pages/issue/issueDetail?url=' + issue.path : repoPath(item.repository.url)
    if (url) Taro.navigateTo({ url })
  }

  render() {
    const { item } = this.props
    if (!item) return <View />
    return (
      <View className='content' onClick={this.onClickItem.bind(this)}>
        <View className='repo_title_view'>
          <View className='repo_title'>{item.repository.name}</View>
        </View>
        <View className='repo_desc'>{item.subject.title}</View>
      </View>
    )
  }
}
