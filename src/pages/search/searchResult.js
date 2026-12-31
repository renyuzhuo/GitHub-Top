import Taro, { Component } from '@tarojs/taro'
import { Text, View } from '@tarojs/components'
import ThemePage from '../../components/common/themePage'
import RepoItem from '../../components/account/repoItem'
import FollowItem from '../../components/account/followItem'
import Segment from '../../components/index/segment'
import LoadMore from '../../components/common/loadMore'
import { listPage } from '../../service/api'
import { repoPath } from '../../service/repository'
import { createPager, initialPage } from '../../utils/pagination'

import './searchResult.less'

const SEARCHES = [
  {
    key: 'repos',
    url: '/search/repositories',
    sorts: [
      { label: 'Best Match', value: '' },
      { label: 'Most Stars', value: 'stars' },
      { label: 'Most Forks', value: 'forks' }
    ]
  },
  {
    key: 'users',
    url: '/search/users',
    sorts: [
      { label: 'Best Match', value: '' },
      { label: 'Most Followers', value: 'followers' },
      { label: 'Most Repositories', value: 'repositories' },
      { label: 'Recently Joined', value: 'joined' }
    ]
  }
]

export default class SearchResult extends Component {

  constructor(props) {
    super(props)
    this.state = {
      current: 0,
      fixed: false,
      repos: initialPage(),
      users: initialPage()
    }
  }

  componentDidMount() {
    const { value = '' } = this.$router.params
    try {
      this.query = decodeURI(value)
    } catch (error) {
      this.query = value
    }
    Taro.setNavigationBarTitle({ title: this.query })
    this.pagers = []
    this.startSearch(0, 0)
    this.startSearch(1, 0)
  }

  componentWillUnmount() {
    this.pagers.forEach(pager => pager.dispose())
    this.pagers = []
  }

  config = {
    enablePullDownRefresh: true
  }

  startSearch(index, sortIndex) {
    const { key, url, sorts } = SEARCHES[index]
    const { label, value } = sorts[sortIndex]
    // A different sort must not inherit rows or a failed page from the old query.
    const previous = this.pagers[index]
    if (previous) {
      previous.dispose()
      if (this.pulling === previous) Taro.stopPullDownRefresh()
    }
    const load = async page => {
      const { items, hasMore } = await listPage(url, page, { q: this.query, sort: value })
      return { items: items.filter(Boolean), hasMore }
    }
    this.pagers[index] = createPager(load, result => this.setState({ [key]: { ...result, sort: label } }))
    this.pagers[index].refresh()
  }

  async onPullDownRefresh() {
    const pager = this.pagers[this.state.current]
    this.pulling = pager
    await pager.refresh(true)
    if (this.pulling === pager) this.pulling = null
  }

  onReachBottom() {
    this.pagers[this.state.current].more()
  }

  handleClickedRepoItem(item) {
    const url = repoPath(item.full_name || item.url)
    if (url) Taro.navigateTo({ url })
  }

  handleClickedUserItem(item) {
    if (item.type === 'User') {
      Taro.navigateTo({
        url: '/pages/account/developerInfo?username=' + item.login
      })
    } else if (item.type === 'Organization') {
      Taro.navigateTo({
        url: '/pages/account/organitionInfo?username=' + item.login
      })
    }
  }

  onPageScroll({ scrollTop }) {
    const fixed = scrollTop > 0
    if (fixed !== this.state.fixed) this.setState({ fixed })
  }

  onTabChange(index) {
    this.setState({ current: index })
  }

  onClickedFilter() {
    const { current } = this.state
    const pager = this.pagers[current]
    const { key, sorts } = SEARCHES[current]
    Taro.showActionSheet({
      itemList: sorts.map(sort => sort.label),
      success: ({ tapIndex }) => {
        if (this.pagers[current] !== pager || this.state.current !== current || !sorts[tapIndex]) return
        if (this.state[key].sort === sorts[tapIndex].label) {
          pager.refresh()
        } else {
          this.startSearch(current, tapIndex)
        }
      }
    })
  }

  render() {
    const { current, repos, users, fixed } = this.state
    const { items, status, error, sort } = current === 0 ? repos : users
    return (
      <ThemePage layout='content'>
        <View className={fixed ? 'search-segment-fixed' : ''}>
          <Segment tabList={['REPO', 'USER']} current={current} onTabChange={this.onTabChange.bind(this)} />
        </View>
        {fixed && <View className='search-segment-placeholder' />}
        {current === 0 ? items.map(item => (
          <View onClick={this.handleClickedRepoItem.bind(this, item)} key={item.id}>
            <RepoItem item={item} />
          </View>
        )) : items.map(item => (
          <View onClick={this.handleClickedUserItem.bind(this, item)} key={item.id}>
            <FollowItem item={item} />
          </View>
        ))}
        <LoadMore status={status} error={error} empty={!items.length} onMore={this.onReachBottom.bind(this)} />
        {(items.length > 0 || (sort && sort !== 'Best Match')) &&
          <View className='filter' onClick={this.onClickedFilter.bind(this)}>
            <Text className='filter-title'>{sort}</Text>
          </View>}
      </ThemePage>
    )
  }
}
