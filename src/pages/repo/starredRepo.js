import Taro, { Component } from '@tarojs/taro'
import { View } from '@tarojs/components'
import RepoItem from '../../components/account/repoItem'
import LoadMore from '../../components/common/loadMore'
import ThemePage from '../../components/common/themePage'
import { listPage } from '../../service/api'
import { repoPath } from '../../service/repository'
import { createPager, initialPage } from '../../utils/pagination'

import './starredRepo.less'

export default class StarredRepo extends Component {

  constructor(props) {
    super(props)
    this.state = initialPage()
  }

  componentDidMount() {
    const { username } = this.$router.params
    const url = username ? '/users/' + username + '/starred' : '/user/starred'
    const load = async page => {
      const { items, hasMore } = await listPage(url, page, {}, username ? 'optional' : 'required')
      return { items: items.filter(item => item && (item.full_name || item.url)), hasMore }
    }
    this.pager = createPager(load, state => this.setState(state))
    this.pager.refresh()
  }

  componentWillUnmount() {
    this.pager.dispose()
  }

  config = {
    navigationBarTitleText: 'Starred Repos',
    enablePullDownRefresh: true
  }

  onPullDownRefresh() {
    this.pager.refresh(true)
  }

  onReachBottom() {
    this.pager.more()
  }

  handleClickedItem(item) {
    const url = repoPath(item.full_name || item.url)
    if (url) Taro.navigateTo({ url })
  }

  render() {
    const { items, status, error } = this.state
    return (
      <ThemePage layout='content'>
        {items.map(item => (
          <View onClick={this.handleClickedItem.bind(this, item)} key={item.id}>
            <RepoItem item={item} />
          </View>
        ))}
        <LoadMore status={status} error={error} empty={!items.length} onMore={this.onReachBottom.bind(this)} />
      </ThemePage>
    )
  }
}
