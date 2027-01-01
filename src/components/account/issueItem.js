import Taro, { Component } from '@tarojs/taro'
import PropTypes from 'prop-types'
import { View, Text } from '@tarojs/components'
import { AtIcon } from 'taro-ui'
import { timeago } from '../../utils/common'
import IssueLabels from './issueLabels'

import './issueItem.less'

export default class IssueItem extends Component {
  static propTypes = {
    item: PropTypes.object
  }

  static defaultProps = {
    item: null
  }

  onClickRepo(e) {
    e.stopPropagation()
    const { item } = this.props
    const url = '/pages/repo/repo?url=' + encodeURI(item.repository.url)
    Taro.navigateTo({
      url: url
    })
  }

  render() {
    const { item } = this.props
    if (!item) return <View />
    const created = item.created_at ? timeago(Date.parse(item.created_at)) : ''
    return (
      <View className='issue_card' hoverClass='issue_pressed'>
        <View className='issue_header'>
          <AtIcon prefixClass='ion'
            value={item.state === 'open' ? 'ios-information-circle-outline' : 'ios-checkmark-circle-outline'}
            size='19'
            color={item.state === 'open' ? '#239764' : '#9667d7'}
          />
          <Text className='issue_number'>{'#' + item.number}</Text>
          {item.repository &&
            <Text className='issue_repo' onClick={this.onClickRepo.bind(this)}>
              {item.repository.full_name}
            </Text>}
          {item.comments > 0 &&
            <View className='issue_count'>
              <Text>{item.comments + ' 条评论'}</Text>
            </View>}
        </View>
        <Text className='issue_title'>{item.title}</Text>
        {item.labels.length > 0 && <IssueLabels items={item.labels} />}
        <View className='issue_meta'>
          <Text className='issue_author'>{'@' + item.user.login}</Text>
          <Text>{created}</Text>
        </View>
      </View>
    )
  }
}
