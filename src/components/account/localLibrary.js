import Taro, { Component } from '@tarojs/taro'
import { View, Text } from '@tarojs/components'
import { AtIcon } from 'taro-ui'
import { clearLibrary, getLibrary, removeVisit, restoreRemoved, setSaved } from '../../service/library'
import { repoPath } from '../../service/repository'
import './localLibrary.less'

const PAGE_SIZE = 5

export default class LocalLibrary extends Component {
  static defaultProps = { refreshKey: 0 }

  constructor(props) {
    super(props)
    this.state = {
      kind: 'recent', savedCount: 0, recentCount: 0,
      rows: [], page: 1, pages: 1, undoLabel: ''
    }
  }

  componentDidMount() {
    this.refresh()
  }

  componentWillReceiveProps(next) {
    if (next.refreshKey !== this.props.refreshKey) this.refresh()
  }

  refresh(kind = this.state.kind, page = this.state.page, undo = null) {
    const library = getLibrary()
    const items = library[kind]
    const pages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
    const current = Math.min(pages, Math.max(1, page))
    this.removed = undo
    this.setState({
      kind, page: current, pages,
      savedCount: library.saved.length,
      recentCount: library.recent.length,
      rows: items.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE),
      undoLabel: undo ? undo.label : ''
    })
  }

  selectList(kind) {
    if (kind !== this.state.kind) this.refresh(kind, 1)
  }

  turnPage(direction) {
    const { kind, page, pages } = this.state
    const next = page + (direction === 'next' ? 1 : -1)
    if (next >= 1 && next <= pages) this.refresh(kind, next)
  }

  openRepo(name) {
    const { kind, rows } = this.state
    const item = rows.find(row => row.full_name === name)
    const url = item && repoPath(name, { from: kind, pickId: item.pickId })
    if (url) Taro.navigateTo({ url })
  }

  applyChange(result, undo, page = this.state.page) {
    if (!result.ok) {
      const title = result.reason === 'full' ? '列表已满，请先移除其他项目' : '本机存储不可用，请重试'
      Taro.showToast({ title, icon: 'none' })
      return
    }
    this.refresh(this.state.kind, page, result.changed ? undo : null)
  }

  remove(name) {
    const { kind, rows, page } = this.state
    const item = rows.find(row => row.full_name === name)
    if (!item) return
    const result = kind === 'saved' ? setSaved(item, false) : removeVisit(name)
    this.applyChange(result, { items: [item], label: '已移除 ' + name, page })
  }

  async confirmClear() {
    if (this.confirming) return
    const { kind, page } = this.state
    const items = getLibrary()[kind]
    if (!items.length) return
    const label = kind === 'saved' ? '本机收藏' : '最近浏览'
    this.confirming = true
    try {
      const answer = await Taro.showModal({
        title: '清空' + label + '？',
        content: '将移除此列表中的全部 ' + items.length + ' 个项目，不影响其他列表和 GitHub Star。',
        confirmText: '清空',
        confirmColor: '#ef5350'
      })
      if (!answer.confirm || kind !== this.state.kind) return
      this.applyChange(clearLibrary(kind), { items, label: '已清空' + label, page })
    } catch (error) {
      Taro.showToast({ title: '未能清空，请重试', icon: 'none' })
    } finally {
      this.confirming = false
    }
  }

  undo() {
    if (!this.removed) return
    const { items, page } = this.removed
    this.applyChange(restoreRemoved(this.state.kind, items), null, page)
  }

  render() {
    const { kind, savedCount, recentCount, rows, page, pages, undoLabel } = this.state
    return (
      <View className='local-library'>
        <View className='library-tabs'>
          <View className={kind === 'recent' ? 'library-tab active' : 'library-tab'} onClick={this.selectList.bind(this, 'recent')}>
            最近浏览<Text className='library-count'>{recentCount}</Text>
          </View>
          <View className={kind === 'saved' ? 'library-tab active' : 'library-tab'} onClick={this.selectList.bind(this, 'saved')}>
            本机收藏<Text className='library-count'>{savedCount}</Text>
          </View>
        </View>
        {undoLabel &&
          <View className='library-undo'>
            <Text className='library-label'>{undoLabel}</Text>
            <View className='library-action' onClick={this.undo.bind(this)}>撤销</View>
          </View>}
        {rows.length === 0 && !undoLabel &&
          <View className='library-empty'>{kind === 'saved' ? '暂无本机收藏' : '暂无浏览记录'}</View>}
        {rows.map(item => (
          <View className='library-row' key={item.full_name}>
            <View className='library-project' hoverClass='pressed' onClick={this.openRepo.bind(this, item.full_name)}>
              <View className='library-name'>{item.full_name}</View>
              {item.description && <View className='library-description'>{item.description}</View>}
            </View>
            <View className='library-icon' aria-label='移除' hoverClass='pressed' onClick={this.remove.bind(this, item.full_name)}>
              <AtIcon value='trash' size='18' color='var(--muted)' />
            </View>
          </View>
        ))}
        {rows.length > 0 &&
          <View className='library-footer'>
            {pages > 1 &&
              <View className='library-pages'>
                <View className={page === 1 ? 'library-icon disabled' : 'library-icon'} aria-label='上一页' onClick={this.turnPage.bind(this, 'prev')}>
                  <AtIcon value='chevron-left' size='18' color='var(--secondary)' />
                </View>
                <Text>{page} / {pages}</Text>
                <View className={page === pages ? 'library-icon disabled' : 'library-icon'} aria-label='下一页' onClick={this.turnPage.bind(this, 'next')}>
                  <AtIcon value='chevron-right' size='18' color='var(--secondary)' />
                </View>
              </View>}
            <View className='library-action' onClick={this.confirmClear.bind(this)}>清空</View>
          </View>}
      </View>
    )
  }
}
