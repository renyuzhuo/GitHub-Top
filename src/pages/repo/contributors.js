import Taro, { Component } from '@tarojs/taro'
import { View } from '@tarojs/components'
import FollowItem from '../../components/account/followItem'
import LoadMore from '../../components/common/loadMore'
import ThemePage from '../../components/common/themePage'
import { listPage } from '../../service/api'
import { createPager, initialPage } from '../../utils/pagination'

import '../code/folder.less'

export default class Contributors extends Component {

  constructor(props) {
    super(props)
    this.state = initialPage()
  }

  componentDidMount() {
    const { url } = this.$router.params
    const load = async page => {
      const { items, hasMore } = await listPage(url, page)
      return { items: items.filter(item => item && item.login), hasMore }
    }
    this.pager = createPager(load, state => this.setState(state))
    this.pager.refresh()
  }

  componentWillUnmount() {
    this.pager.dispose()
  }

  config = {
    navigationBarTitleText: 'Contributors',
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
