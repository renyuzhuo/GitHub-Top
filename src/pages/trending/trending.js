import Taro, { Component } from '@tarojs/taro'
import { View, Text } from '@tarojs/components'
import { AtIcon } from 'taro-ui'
import ThemePage from '../../components/common/themePage'
import { boardTime, fetchBoard, readCachedBoard } from '../../service/trending'
import { getLibrary, isSaved, setSaved } from '../../service/library'
import { repoPath } from '../../service/repository'
import { track } from '../../service/discoveryMetrics'
import './trending.less'

const PAGE_SIZE = 10

function savedNames() {
  return new Set(getLibrary().saved.map(item => item.full_name.toLowerCase()))
}

function boardRows(board, limit, saved) {
  const ranks = {}
  if (board.previous_day) {
    board.previous_day.names.forEach((name, index) => {
      ranks[name.toLowerCase()] = index + 1
    })
  }
  return board.items.slice(0, limit).map(item => {
    const id = item.full_name.toLowerCase()
    const change = ranks[id] ? ranks[id] - item.rank : null
    let movement = ''
    if (board.previous_day && change === null) movement = '新上榜'
    if (change > 0) movement = '上升 ' + change + ' 位'
    if (change < 0) movement = '下降 ' + (-change) + ' 位'
    return {
      ...item,
      description: item.description_zh || item.description,
      movement,
      falling: change < 0,
      saved: saved.has(id)
    }
  })
}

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
    this.saved = savedNames()
    this.snapshot = readCachedBoard()
    if (this.snapshot) this.display(this.snapshot, PAGE_SIZE)
    this.refresh()
  }

  componentWillUnmount() {
    this.disposed = true
  }

  componentDidShow() {
    if (this.saved) this.saved = savedNames()
    if (this.snapshot) this.display(this.snapshot, Math.max(this.state.rows.length, PAGE_SIZE))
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
    const rows = boardRows(snapshot.board, limit, this.saved)
    this.setState({
      ...boardTime(snapshot.board),
      rows,
      loading: false,
      failed: false,
      hasMore: rows.length < snapshot.board.items.length
    })
    this.reportBoard('ok')
  }

  reportBoard(result) {
    if (this.boardResult === result) return
    this.boardResult = result
    track('board_visible', { from: 'trending', result })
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
    if (!this.snapshot) this.setState({ loading: true, failed: false })
    fetchBoard(this.snapshot).then(next => {
      if (!this.disposed) {
        this.display(next, Math.max(this.state.rows.length, PAGE_SIZE))
      }
    }).catch(() => {
      if (this.disposed || this.snapshot) return
      this.setState({ loading: false, failed: true })
      this.reportBoard('error')
    }).then(() => {
      this.pending = false
      if (!this.disposed) Taro.stopPullDownRefresh()
    })
  }

  openRepo(name) {
    const url = repoPath(name, { from: 'trending' })
    if (url) Taro.navigateTo({ url })
  }

  toggleSaved(name) {
    const { rows } = this.state
    const item = rows.find(row => row.full_name === name)
    if (!item || item.private) return
    const wanted = !item.saved
    const result = setSaved({ full_name: name, private: false, description: item.description }, wanted)
    if (wanted && (!result.ok || result.changed)) {
      track('save', { from: 'trending', result: result.ok ? 'ok' : 'error' })
    }
    if (!result.ok) {
      const title = result.reason === 'full' ? '收藏已满，请到 Me 移除部分项目' : '更新收藏失败，请重试'
      Taro.showToast({ title, icon: 'none' })
      return
    }
    const saved = result.changed ? wanted : isSaved(name)
    if (saved) this.saved.add(name.toLowerCase())
    else this.saved.delete(name.toLowerCase())
    this.setState({ rows: rows.map(row => row === item ? { ...row, saved } : row) })
    if (result.changed) Taro.showToast({ title: saved ? '已收藏到本机' : '已取消收藏', icon: 'none' })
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
        {delayed && <View className='board-note'>榜单更新延迟，下拉可刷新</View>}
        {rows.length === 0 &&
          <View className='board-empty'>
            <Text>{loading ? '正在获取热榜…' : '暂时无法获取热榜'}</Text>
            {failed && <View className='retry' hoverClass='pressed' onClick={this.refresh.bind(this)}>重新加载</View>}
          </View>}
        {rows.map(item => (
          <View className='entry' key={item.full_name}>
            <View className='entry-head'>
              <View className='entry-title' hoverClass='pressed' onClick={this.openRepo.bind(this, item.full_name)}>
                <Text className={item.rank <= 3 ? 'rank lead' : 'rank'}>{item.rank}</Text>
                <Text className='entry-name'>{item.full_name}</Text>
              </View>
              {!item.private &&
                <View className={item.saved ? 'entry-save saved' : 'entry-save'} hoverClass='pressed' onClick={this.toggleSaved.bind(this, item.full_name)}>
                  <AtIcon prefixClass='ion' value='md-bookmarks' size='18' color={item.saved ? 'var(--accent)' : 'var(--secondary)'} />
                  <Text className='entry-save-label'>{item.saved ? '已收藏' : '收藏'}</Text>
                </View>}
            </View>
            <View className='entry-body' hoverClass='pressed' onClick={this.openRepo.bind(this, item.full_name)}>
              {item.description && <View className='description'>{item.description}</View>}
              <View className='metrics'>
                {item.movement && <Text className={item.falling ? 'movement down' : 'movement'}>{item.movement}</Text>}
                {item.language && <Text className='language'>{item.language}</Text>}
                {item.stargazers_count !== null && <Text>★ {item.stargazers_count}</Text>}
                {item.stars_today !== null && <Text className='gain'>{period} +{item.stars_today} ★</Text>}
              </View>
            </View>
          </View>
        ))}
        {rows.length > 0 && !hasMore && <View className='board-end'>已显示全部 {rows.length} 个项目</View>}
      </ThemePage>
    )
  }
}
