import Taro, { Component } from '@tarojs/taro'
import { View } from '@tarojs/components'
import ThemePage from '../../components/common/themePage'
import LoadMore from '../../components/common/loadMore'
import Item from '../../components/notification/notificationItem'
import { loadNotifications, notificationsSeen } from '../../service/notifications'
import { requireLogin } from '../../utils/feedback'
import { createPager, initialPage } from '../../utils/pagination'

import './notification.less'

export default class Notification extends Component {
  constructor(props) {
    super(props)
    this.state = initialPage()
  }

  componentDidMount() {
    this.start()
  }

  componentWillUnmount() {
    this.pager.dispose()
  }

  componentDidShow() {
    if (this.pager && this.account !== Taro.getStorageSync('myId')) this.start()
  }

  config = {
    navigationBarTitleText: '未读通知',
    enablePullDownRefresh: true
  }

  start() {
    if (this.pager) this.pager.dispose()
    this.account = Taro.getStorageSync('myId')
    this.pager = createPager(loadNotifications, (state, loadedPage) => {
      this.setState(state)
      if (loadedPage === 1) notificationsSeen(this.account, state.items[0])
    }, 'id', { silentRefresh: true })
    this.pager.refresh()
  }

  onPullDownRefresh() {
    this.pager.refresh(true)
  }

  onReachBottom() {
    this.pager.more()
  }

  onMore() {
    if (requireLogin()) this.pager.more()
  }

  render() {
    const { items, status, error } = this.state
    return (
      <ThemePage layout='content'>
        {items.map(item => <Item key={item.id} item={item} />)}
        <LoadMore status={status} error={error} empty={!items.length} onMore={this.onMore.bind(this)} />
        <View className='bottom' />
      </ThemePage>
    )
  }
}
