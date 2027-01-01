import Taro, { Component } from '@tarojs/taro'
import { View, Text } from '@tarojs/components'
import { AtIcon } from 'taro-ui'
import { repoName, checkStar, setStar, forkRepo } from '../../service/repository'
import { track } from '../../service/discoveryMetrics'
import { errorMessage, requireLogin } from '../../utils/feedback'
import './githubActions.less'

// A page refresh can remount the controls before the original write finishes.
const pendingWrites = new Map()

function currentAccount() {
  return Taro.getStorageSync('Authorization') ? Taro.getStorageSync('myId') || null : null
}

function target(repo) {
  const name = repoName(repo && repo.full_name)
  const account = currentAccount()
  return { name, account, key: account + ':' + (name || '').toLowerCase() }
}

export default class GithubActions extends Component {
  static defaultProps = {
    repo: {},
    from: 'other',
    refreshKey: 0,
    onStarChange: () => {}
  }

  constructor(props) {
    super(props)
    this.state = { starred: null, unknown: false, busy: false }
  }

  componentDidMount() {
    Taro.eventCenter.on('login_success', this.onLoginSuccess, this)
    this.sync(this.props)
  }

  componentWillReceiveProps(next) {
    if (!this.current || target(next.repo).key !== this.current.key || next.refreshKey !== this.props.refreshKey) {
      this.sync(next)
    }
  }

  componentWillUnmount() {
    Taro.eventCenter.off('login_success', this.onLoginSuccess, this)
    this.current = null
  }

  static options = { addGlobalClass: true }

  onLoginSuccess() {
    // Invalidate the old session now; the visible page will advance refreshKey.
    this.current = null
    this.setState({ starred: null, unknown: false, busy: false })
  }

  active(context) {
    return this.current === context && context.account === currentAccount()
  }

  async sync(props, retry = false) {
    const context = target(props.repo)
    const pending = pendingWrites.get(context.key)
    if (!pending || this.current !== pending.context) {
      this.current = context
      this.setState({ starred: null, unknown: false, busy: !!pending })
    }
    if (pending) {
      const waiting = this.current
      const refresh = () => {
        if (this.current === waiting) this.sync(this.props)
      }
      return pending.promise.then(refresh, refresh)
    }
    if (!context.name || !context.account) return
    context.checking = true
    try {
      const starred = await checkStar(context.name)
      if (this.active(context)) {
        context.starred = starred
        this.setState({ starred })
      }
    } catch (error) {
      if (this.current !== context) return
      const account = currentAccount()
      if (account === context.account) this.setState({ unknown: true })
      else if (account || error.code !== 'auth') return
      if (retry || error.code === 'forbidden' || error.code === 'limited') {
        Taro.showToast({ title: errorMessage(error, '无法确认 Star 状态，请重试'), icon: 'none' })
      }
    } finally {
      context.checking = false
      if (this.current === context && !this.active(context)) this.sync(this.props)
    }
  }

  async handleAction(action) {
    const context = this.current
    if (!context || !context.name || (action !== 'star' && action !== 'fork')) return
    if (target(this.props.repo).key !== context.key) {
      this.sync(this.props)
      if (!currentAccount()) requireLogin()
      return
    }
    if (pendingWrites.has(context.key) || !requireLogin() || !context.account) return
    if (action === 'star' && typeof context.starred !== 'boolean') {
      if (!context.checking) return this.sync(this.props, true)
      return
    }
    const wanted = action === 'star' && !context.starred
    const record = wanted && this.props.repo.private === false
    const source = this.props.from
    const from = ['trending', 'top', 'history', 'saved', 'recent', 'share'].includes(source) ? source : 'other'
    this.setState({ busy: true })
    let failure
    try {
      const promise = action === 'fork' ? forkRepo(context.name) : setStar(context.name, wanted)
      pendingWrites.set(context.key, { context, promise })
      await promise
    } catch (error) {
      failure = error
    } finally {
      pendingWrites.delete(context.key)
    }
    if (record) track('star', { from, result: failure ? 'error' : 'ok' })
    if (this.current !== context) return
    if (!this.active(context)) {
      if (failure && failure.code === 'auth' && !currentAccount()) {
        Taro.showToast({ title: errorMessage(failure), icon: 'none' })
      }
      return this.sync(this.props)
    }
    this.setState({ busy: false })
    if (failure) {
      if (action === 'star') {
        context.starred = null
        this.setState({ starred: null, unknown: true })
      }
      Taro.showToast({ title: errorMessage(failure, '操作未确认，请刷新后重试'), icon: 'none' })
    } else if (action === 'fork') {
      Taro.showToast({ title: 'Fork 已受理', icon: 'success' })
    } else {
      context.starred = wanted
      this.setState({ starred: wanted })
      this.props.onStarChange(wanted)
    }
  }

  render() {
    const repo = this.props.repo || {}
    const { starred, unknown, busy } = this.state
    return (
      <View className='repo-numbers'>
        <View className='repo-stat'>
          <AtIcon prefixClass='ion' value='ios-eye' size='19' color='var(--secondary)' />
          <Text>{repo.subscribers_count}</Text>
          <Text className='stat-label'>Watch</Text>
        </View>
        <View className={busy ? 'repo-stat busy' : 'repo-stat'} onClick={this.handleAction.bind(this, 'star')}>
          <AtIcon prefixClass='ion' value={starred ? 'ios-star' : 'ios-star-outline'} size='19' color={starred ? 'var(--accent)' : 'var(--secondary)'} />
          <Text>{repo.stargazers_count}</Text>
          <Text className='stat-label'>{unknown ? 'Star 未知' : 'Star'}</Text>
        </View>
        <View className={busy ? 'repo-stat busy' : 'repo-stat'} onClick={this.handleAction.bind(this, 'fork')}>
          <AtIcon prefixClass='ion' value='ios-git-network' size='19' color='var(--secondary)' />
          <Text>{repo.forks_count}</Text>
          <Text className='stat-label'>Fork</Text>
        </View>
      </View>
    )
  }
}
