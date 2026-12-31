import Taro, { Component } from '@tarojs/taro'
import PropTypes from 'prop-types';
import { View, Input } from '@tarojs/components'
import { AtIcon } from 'taro-ui'

import './searchBar.less'

export default class SearchBar extends Component {

  static propTypes = {
    focused: PropTypes.bool,
    onBlur: PropTypes.func,
    onClickSearch: PropTypes.func,
  }

  static defaultProps = {
    focused: false,
    onBlur: () => {},
    onClickSearch: () => {}
  }

  render() {
    const { focused, onBlur, onClickSearch } = this.props
    return (
      <View className='content'>
        <View className='search-bar-bg'>
          <AtIcon className='icon' value='search' size='18' color='var(--secondary)' />
          <Input className='search-bar'
            type='text'
            placeholder='Search All GitHub'
            confirmType='search'
            focus={focused}
            onBlur={onBlur.bind(this)}
            onConfirm={onClickSearch.bind(this)}
          />
          <View className='icon' />
        </View>
      </View>
    )
  }
}
