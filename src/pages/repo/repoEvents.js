import Taro, { Component } from '@tarojs/taro'
import { View } from '@tarojs/components'
import ActivityItem from '../../components/activity/activityItem'
import LoadMore from '../../components/common/loadMore'
import ThemePage from '../../components/common/themePage'
import { listPage } from '../../service/api'
import { createPager, initialPage } from '../../utils/pagination'

import './repoEvents.less'

export default class RepoEvents extends Component {

  constructor(props) {
    super(props)
    this.state = initialPage()
  }

  componentDidMount() {
    const { url } = this.$router.params
    const load = async page => {
      const { items, hasMore } = await listPage(url, page)
      const events = items.filter(item => {
        if (!item || !item.actor || !item.payload) return false
        if (item.type === 'FollowEvent') return item.payload.target
        return item.repo && (item.type !== 'ForkEvent' || item.payload.forkee)
      })
      return { items: events, hasMore }
    }
    this.pager = createPager(load, state => this.setState(state))
    this.pager.refresh()
  }

  componentWillUnmount() {
    this.pager.dispose()
  }

  config = {
    navigationBarTitleText: 'Events',
    enablePullDownRefresh: true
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
          <View key={item.id}>
            <ActivityItem item={item} />
          </View>
        ))}
        <LoadMore status={status} error={error} empty={!items.length} onMore={this.onReachBottom.bind(this)} />
      </ThemePage>
    )
  }
}
