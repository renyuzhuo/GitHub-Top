import Taro, { Component } from '@tarojs/taro'
import { View } from '@tarojs/components'
import ActivityItem from '../../components/activity/activityItem'
import LoadMore from '../../components/common/loadMore'
import ThemePage from '../../components/common/themePage'
import { listPage, requestError } from '../../service/api'
import { requireLogin } from '../../utils/feedback'
import { createPager, initialPage } from '../../utils/pagination'

import './activity.less'

export default class Activity extends Component {

  constructor(props) {
    super(props)
    this.state = initialPage()
  }

  componentDidMount() {
    const load = async page => {
      const login = Taro.getStorageSync('login')
      if (!requireLogin() || !login) throw requestError('auth')
      const { items, hasMore } = await listPage('/users/' + login + '/received_events', page, {}, 'required')
      const events = items.filter(item => {
        if (!item || !item.actor || !item.payload) return false
        if (item.type === 'FollowEvent') return item.payload.target
        return item.repo && (item.type !== 'ForkEvent' || item.payload.forkee)
      })
      return { items: events, hasMore }
    }
    this.pager = createPager(load, state => this.setState(state))
    Taro.eventCenter.on('login_success', this.onLoginSuccess, this)
    this.pager.refresh()
  }

  componentWillUnmount() {
    Taro.eventCenter.off('login_success', this.onLoginSuccess, this)
    this.pager.dispose()
  }

  config = {
    navigationBarTitleText: 'Activity',
    enablePullDownRefresh: true
  }

  onLoginSuccess() {
    this.pager.refresh()
  }

  onPullDownRefresh() {
    this.pager.refresh(true)
  }

  onReachBottom() {
    this.pager.more()
  }

  render() {
    const { items, status, error } = this.state
    return (
      <ThemePage layout='content'>
        {items.map(item => (
          <View key={item.id} className='list_view'>
            <ActivityItem item={item} />
          </View>
        ))}
        <LoadMore status={status} error={error} empty={!items.length} onMore={this.onReachBottom.bind(this)} />
      </ThemePage>
    )
  }
}
