import Taro, { Component } from '@tarojs/taro'
import PropTypes from 'prop-types'
import { View, Text } from '@tarojs/components'

import './issueLabels.less'

export default class IssueLabels extends Component {
  static propTypes = {
    items: PropTypes.array
  }

  static defaultProps = {
    items: []
  }

  render() {
    const { items } = this.props
    const labels = items.map(item => ({
      name: item.name,
      style: /^[0-9a-f]{6}$/i.test(item.color) ? 'background-color:#' + item.color : ''
    }))
    return (
      <View className='label_group'>
        {labels.map(label => (
          <View key={label.name} className='tag'>
            <View className='tag_dot' style={label.style} />
            <Text>{label.name}</Text>
          </View>
        ))}
      </View>
    )
  }
}
