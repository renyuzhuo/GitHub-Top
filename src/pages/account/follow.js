import Taro, { Component } from '@tarojs/taro'
import { View } from '@tarojs/components'
import FollowItem from '../../components/account/followItem'
import LoadMore from '../../components/common/loadMore'
import ThemePage from '../../components/common/themePage'
import { listPage, requestError } from '../../service/api'
import { createPager, initialPage } from '../../utils/pagination'

import './follow.less'

export default class Follow extends Component {

  constructor(props) {
    super(props)
    this.state = initialPage()
  }

  componentDidMount() {
    const { type, username } = this.$router.params
    const valid = type === 'followers' || type === 'following'
    if (valid) Taro.setNavigationBarTitle({ title: type === 'followers' ? 'Followers' : 'Following' })
    const user = username ? '/users/' + username : '/user'
    const load = async page => {
      if (!valid) throw requestError('invalid')
      const { items, hasMore } = await listPage(user + '/' + type, page, {}, username ? 'optional' : 'required')
      return { items: items.filter(item => item && item.login), hasMore }
    }
    this.pager = createPager(load, state => this.setState(state))
    this.pager.refresh()
  }

  componentWillUnmount() {
    this.pager.dispose()
  }

  config = {
    enablePullDownRefresh: true
  }

  onPullDownRefresh() {
    this.pager.refresh(true)
  }

  onReachBottom() {
    this.pager.more()
  }

  handleClickedItem(item) {
    Taro.navigateTo({ url: '/pages/account/developerInfo?username=' + item.login })
  }

  render() {
    const { items, status, error } = this.state
    return (
      <ThemePage layout='content'>
        {items.map(item => (
          <View key={item.id} onClick={this.handleClickedItem.bind(this, item)}>
            <FollowItem item={item} />
          </View>
        ))}
        <LoadMore status={status} error={error} empty={!items.length} onMore={this.onReachBottom.bind(this)} />
      </ThemePage>
    )
  }
}
