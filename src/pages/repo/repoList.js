import Taro, { Component } from '@tarojs/taro'
import { View } from '@tarojs/components'
import RepoItem from '../../components/account/repoItem'
import LoadMore from '../../components/common/loadMore'
import ThemePage from '../../components/common/themePage'
import { listPage, requestError } from '../../service/api'
import { baseUrl } from '../../service/config'
import { repoPath } from '../../service/repository'
import { createPager, initialPage } from '../../utils/pagination'

import './repoList.less'

export default class RepoList extends Component {

  constructor(props) {
    super(props)
    this.state = initialPage()
  }

  componentDidMount() {
    const load = async page => {
      const url = decodeURIComponent(this.$router.params.url || '')
      const path = url.startsWith(baseUrl + '/') ? url.slice(baseUrl.length) : url
      const personal = path === '/user/repos'
      if (!personal && !/^\/(users|orgs)\/[^/]+\/repos$/.test(path)) throw requestError('invalid')
      const params = { type: 'owner', sort: 'updated' }
      const { items, hasMore } = await listPage(url, page, params, personal ? 'required' : 'optional')
      return { items: items.filter(item => item && (item.full_name || item.url)), hasMore }
    }
    this.pager = createPager(load, state => this.setState(state))
    this.pager.refresh()
  }

  componentWillUnmount() {
    this.pager.dispose()
  }

  config = {
    navigationBarTitleText: 'Repos',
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
