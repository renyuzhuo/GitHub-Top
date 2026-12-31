import Taro, { Component } from '@tarojs/taro'
import PropTypes from 'prop-types'
import { View } from '@tarojs/components'
import { AtActivityIndicator } from 'taro-ui'
import { REFRESH_STATUS } from '../../constants/status'
import Empty from '../index/empty'

import './loadMore.less'

export default class LoadMore extends Component {
  static propTypes = {
    status: PropTypes.number,
    error: PropTypes.string,
    empty: PropTypes.bool,
    onMore: PropTypes.func
  }

  static defaultProps = {
    status: REFRESH_STATUS.NORMAL,
    error: '',
    empty: false,
    onMore: () => {}
  }

  render() {
    const { status, error, empty, onMore } = this.props
    return (
      <View className='content'>
        {status === REFRESH_STATUS.REFRESHING &&
          <View className='loading'>
            <AtActivityIndicator size={15} color='#ef5350' content='加载中...' />
          </View>}
        {status === REFRESH_STATUS.NO_MORE_DATA && empty && <Empty />}
        {status === REFRESH_STATUS.NO_MORE_DATA && !empty &&
          <View className='no-more-data'>-- No More Data --</View>}
        {status === REFRESH_STATUS.NORMAL &&
          <View className='load-action' onClick={onMore}>加载更多</View>}
        {status === REFRESH_STATUS.ERROR &&
          <View className='load-action' onClick={onMore}>{error} · 点击重试</View>}
      </View>
    )
  }

}
