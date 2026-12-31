import Taro, { Component } from '@tarojs/taro'
import { View, Text } from '@tarojs/components'
import LoadMore from '../../components/common/loadMore'
import ThemePage from '../../components/common/themePage'
import { REFRESH_STATUS } from '../../constants/status'
import { requestError } from '../../service/api'
import { loadHistory } from '../../service/picks'
import { repoPath } from '../../service/repository'
import { createPager, initialPage } from '../../utils/pagination'

import './history.less'

function historyRow({ pickId, full_name, title, description, publishedAt }) {
  return {
    pickId,
    full_name,
    title: title.toLowerCase() === full_name.toLowerCase() ? full_name : title,
    description: description === title || description === full_name ? '' : description,
    day: publishedAt && publishedAt.slice(0, 10)
  }
}

export default class History extends Component {

  constructor(props) {
    super(props)
    this.state = { ...initialPage(), invalidCount: 0 }
  }

  componentDidMount() {
    // Keep counts with their request until the pager accepts its result.
    let latest
    const load = async page => {
      const batch = { invalidCount: page === 1 ? 0 : this.state.invalidCount }
      latest = batch
      const { items, hasMore, invalidCount = 0 } = await loadHistory(page).catch(error => {
        // An anonymous read cannot invalidate a session or its previous pages.
        if (error && error.code === 'auth') throw requestError('server')
        throw error
      })
      batch.invalidCount += invalidCount
      return { items: items.map(historyRow), hasMore }
    }
    this.pager = createPager(load, (state, loadedPage) => {
      this.setState(loadedPage ? { ...state, invalidCount: latest.invalidCount } : state)
    }, 'pickId', { silentRefresh: true })
    this.pager.refresh()
  }

  componentWillUnmount() {
    this.pager.dispose()
  }

  config = {
    navigationBarTitleText: 'History',
    enablePullDownRefresh: true
  }

  onPullDownRefresh() {
    this.pager.refresh(true)
  }

  onReachBottom() {
    this.pager.more()
  }

  handleClickedRepoItem(item) {
    const url = repoPath(item.full_name, { from: 'history', pickId: item.pickId })
    if (url) Taro.navigateTo({ url })
  }

  render() {
    const { items, status, error, invalidCount } = this.state
    const empty = !items.length && status === REFRESH_STATUS.NO_MORE_DATA
    return (
      <ThemePage layout='history'>
        <View className='history-header'>往期精选</View>
        {items.map(item => (
          <View className='history-row' hoverClass='history-pressed' key={item.pickId}
            onClick={this.handleClickedRepoItem.bind(this, item)}
          >
            <View className='history-line'>
              <Text className='history-title'>{item.title}</Text>
              {item.day && <Text className='history-date'>{item.day}</Text>}
            </View>
            {item.title !== item.full_name && <View className='history-name'>{item.full_name}</View>}
            {item.description && <View className='history-description'>{item.description}</View>}
          </View>
        ))}
        {invalidCount > 0 &&
          <View className='history-message'>已跳过 {invalidCount} 条无法读取的推荐</View>}
        {empty && !invalidCount && <View className='history-message'>暂无往期精选</View>}
        {!empty && <LoadMore status={status} error={error} onMore={this.onReachBottom.bind(this)} />}
      </ThemePage>
    )
  }
}
