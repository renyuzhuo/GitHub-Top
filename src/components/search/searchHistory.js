import Taro, { Component } from '@tarojs/taro'
import PropTypes from 'prop-types'
import { View } from '@tarojs/components'

import './searchHistory.less'

export default class SearchHistory extends Component {
  static propTypes = {
    items: PropTypes.array,
    onTagClick: PropTypes.func
  }

  static defaultProps = {
    items: [],
    onTagClick: () => {}
  }

  render() {
    const { items, onTagClick } = this.props
    const entries = items.map(name => ({ name }))
    return (
      <View className='tag-view'>
        {entries.map(entry => (
          <View key={entry.name} className='tag-item' hoverClass='pressed' onClick={onTagClick.bind(this, entry.name)}>{entry.name}</View>
        ))}
      </View>
    )
  }
}
