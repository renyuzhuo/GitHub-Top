import Taro, { Component } from '@tarojs/taro'
import PropTypes from 'prop-types';
import { View, Text } from '@tarojs/components'
import { AtAvatar } from 'taro-ui'
import { timeago } from '../../utils/common'
import Markdown from '../repo/markdown'

import './issueCommentItem.less'

export default class IssueCommentItem extends Component {
  static propTypes = {
    item: PropTypes.object
  }

  static defaultProps = {
    item: null
  }

  render() {
    const { item } = this.props
    if (!item) return <View />
    return (
      <View className='comment_card'>
        <View className='info_view'>
          <View className='avatar'>
            <AtAvatar circle size='small' image={item.user.avatar_url} />
          </View>
          <View className='text_view'>
            <Text className='username'>{item.user.login}</Text>
            <Text className='time'>{item.created_at ? timeago(Date.parse(item.created_at)) : ''}</Text>
          </View>
        </View>
        <View className='markdown'>
          <Markdown md={item.body} />
        </View>
      </View>
    )
  }

}
