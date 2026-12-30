import Taro, { Component } from '@tarojs/taro'
import { View, Text } from '@tarojs/components'
import ThemePage from '../../components/common/themePage'
import { boardTime, detailPath, fetchBoard, readCachedBoard } from '../../service/trending'
import './trending.less'

const PAGE_SIZE = 10

export default class Trending extends Component {
  constructor(props) {
    super(props)
    this.state = {
      rows: [],
      loading: true,
      failed: false,
      heading: 'GitHub 今日热榜',
      updated: '',
      delayed: false,
      period: '今日',
      hasMore: false
    }
  }

  componentDidMount() {
    this.snapshot = readCachedBoard()
    if (this.snapshot) this.display(this.snapshot, PAGE_SIZE)
    this.refresh()
  }

  componentWillUnmount() {
    this.disposed = true
  }

  componentDidShow() {
    if (this.snapshot) this.setState(boardTime(this.snapshot.board))
    if (this.lastAttempt && Date.now() - this.lastAttempt >= 15 * 60000) {
      this.refresh()
    }
  }

  config = {
    navigationBarTitleText: 'Trending',
    enablePullDownRefresh: true
  }

  display(snapshot, limit) {
    this.snapshot = snapshot
    const rows = snapshot.board.items.slice(0, limit)
    this.setState({
      ...boardTime(snapshot.board),
      rows,
      hasMore: rows.length < snapshot.board.items.length
    })
  }

  onReachBottom() {
    if (this.state.hasMore) this.display(this.snapshot, this.state.rows.length + PAGE_SIZE)
  }

  onPullDownRefresh() {
    this.refresh()
  }

  refresh() {
    if (this.pending) return
    this.pending = true
    this.lastAttempt = Date.now()
    this.setState({ loading: true, failed: false })
    fetchBoard(this.snapshot).then(next => {
      if (!this.disposed) {
        const same = this.snapshot && this.snapshot.board.fetched_at === next.board.fetched_at
        this.display(next, same ? Math.max(this.state.rows.length, PAGE_SIZE) : PAGE_SIZE)
      }
    }).catch(() => {
      if (!this.disposed) this.setState({ failed: true })
    }).then(() => {
      this.pending = false
      if (!this.disposed) {
        this.setState({ loading: false })
        Taro.stopPullDownRefresh()
      }
    })
  }

  openRepo(name) {
    Taro.navigateTo({ url: detailPath(name) })
  }

  onShareAppMessage() {
    return { title: this.state.heading, path: '/pages/trending/trending' }
  }

  render() {
    const { heading, updated, rows, delayed, period, loading, failed, hasMore } = this.state
    return (
      <ThemePage layout='trending'>
        <View className='board-header'>
          <Text className='board-title'>{heading}</Text>
          {updated && <Text className='board-time'>{updated} 更新 · 北京时间</Text>}
        </View>
        {failed && rows.length > 0 &&
          <View className='board-note' onClick={this.refresh.bind(this)}>刷新失败，已保留上次榜单 · 点击重试</View>}
        {!failed && delayed && <View className='board-note'>榜单更新延迟，下拉可刷新</View>}
        {rows.length === 0 &&
          <View className='board-empty'>
            <Text>{loading ? '正在获取热榜…' : '暂时无法获取热榜'}</Text>
            {failed && <View className='retry' hoverClass='pressed' onClick={this.refresh.bind(this)}>重新加载</View>}
          </View>}
        {rows.map(item => (
          <View className='entry' key={item.full_name} hoverClass='pressed' onClick={this.openRepo.bind(this, item.full_name)}>
            <View className='entry-head'>
              <Text className={item.rank <= 3 ? 'rank lead' : 'rank'}>{item.rank}</Text>
              <Text className='entry-name'>{item.full_name}</Text>
            </View>
            {item.description && <View className='description'>{item.description}</View>}
            <View className='metrics'>
              {item.language && <Text className='language'>{item.language}</Text>}
              {item.stargazers_count !== null && <Text>★ {item.stargazers_count}</Text>}
              {item.stars_today !== null && <Text className='gain'>{period} +{item.stars_today} ★</Text>}
            </View>
          </View>
        ))}
        {rows.length > 0 && !hasMore && <View className='board-end'>已显示全部 {rows.length} 个项目</View>}
      </ThemePage>
    )
  }
}
