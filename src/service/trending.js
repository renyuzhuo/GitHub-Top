import Taro from '@tarojs/taro'
import { repoName, repoPath } from './repository'

const CACHE_KEY = 'trending_daily_v1'
const ISSUES_URL = 'https://api.github.com/repos/renyuzhuo/GitHub-Top/issues'
const TITLE = '[Trending] GitHub Daily'
const MAX_ITEMS = 100

function validName(name) {
  return typeof name === 'string' && repoName(name) === name
}

function count(value) {
  return Number.isSafeInteger(value) && value >= 0 ? value : null
}

function previousDay(board) {
  const previous = board.previous_day
  if (!previous || !Array.isArray(previous.names) || previous.names.length < 5 ||
      previous.names.length > MAX_ITEMS) return null
  const yesterday = chinaTime(Date.parse(board.fetched_at) - 24 * 3600000).slice(0, 10)
  if (previous.date !== yesterday) return null

  // Skipping a bad name would change the rank of every item after it.
  const seen = new Set()
  for (const name of previous.names) {
    if (!validName(name) || seen.has(name.toLowerCase())) return null
    seen.add(name.toLowerCase())
  }
  return { date: yesterday, names: previous.names.slice() }
}

function validate(board) {
  if (!board || board.schema_version !== 1 || board.period !== 'daily' ||
      !Array.isArray(board.items) || !board.items.length || board.items.length > MAX_ITEMS ||
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(board.fetched_at) ||
      !Number.isFinite(Date.parse(board.fetched_at))) {
    throw new Error('Invalid Trending snapshot')
  }
  const seen = {}
  const items = board.items.map((item, index) => {
    if (!item || item.rank !== index + 1 || !validName(item.full_name) ||
        seen[item.full_name.toLowerCase()]) {
      throw new Error('Invalid Trending repository')
    }
    seen[item.full_name.toLowerCase()] = true
    const row = {
      rank: item.rank,
      full_name: item.full_name,
      description: typeof item.description === 'string' ? item.description.slice(0, 320) : '',
      language: typeof item.language === 'string' ? item.language.slice(0, 64) : '',
      stars_today: count(item.stars_today),
      stargazers_count: count(item.stargazers_count)
    }
    const zh = typeof item.description_zh === 'string' ? item.description_zh.trim() : ''
    if (zh && zh.length <= 320 && !/[\x00-\x1f\x7f-\x9f\u2028\u2029]/.test(zh)) row.description_zh = zh
    // Public board rows normally omit visibility. A contrary flag must survive cache reads.
    if (item.private !== undefined && item.private !== false) row.private = true
    return row
  })
  const result = { schema_version: 1, period: 'daily', fetched_at: board.fetched_at, items }
  const previous = previousDay(board)
  if (previous) result.previous_day = previous
  return result
}

export function readCachedBoard() {
  try {
    const cache = Taro.getStorageSync(CACHE_KEY)
    if (cache && Number.isSafeInteger(cache.number) && cache.number > 0) {
      return { number: cache.number, board: validate(cache.board) }
    }
  } catch (e) {
    // Ignore damaged or unavailable local storage.
  }
  return null
}

export function parseIssues(issues, previous) {
  if (!Array.isArray(issues) || issues.length !== 1) {
    throw new Error('Expected a unique Trending Issue')
  }
  const issue = issues[0]
  if (!issue || issue.pull_request || issue.state !== 'open' || issue.title !== TITLE ||
      !issue.user || issue.user.login !== 'github-actions[bot]' ||
      !Array.isArray(issue.labels) || issue.labels.length !== 1 || issue.labels[0].name !== 'Trending' ||
      !Number.isSafeInteger(issue.number) || issue.number < 1 ||
      (previous && previous.number !== issue.number)) {
    throw new Error('Unexpected Trending Issue')
  }
  const board = validate(JSON.parse(issue.body))
  if (previous && board.fetched_at < previous.board.fetched_at) {
    throw new Error('Outdated Trending snapshot')
  }
  return { number: issue.number, board }
}

export function fetchBoard(previous) {
  // Anonymous public read. A rate limit must not affect the user's GitHub session.
  return Taro.request({
    url: ISSUES_URL,
    data: { state: 'open', labels: 'Trending', per_page: 10 },
    timeout: 10000
  }).then(res => {
    if (res.statusCode !== 200) throw new Error('Trending unavailable')
    const next = parseIssues(res.data, previous)
    try {
      Taro.setStorageSync(CACHE_KEY, next)
    } catch (e) {
      // Storage can be full while the network result is still usable.
    }
    return next
  })
}

export function detailPath(name) {
  if (!validName(name)) throw new Error('Invalid repository name')
  return repoPath(name)
}

function chinaTime(time) {
  return new Date(time + 8 * 3600000).toISOString()
}

export function boardTime(board, now = Date.now()) {
  const time = Date.parse(board.fetched_at)
  const local = chinaTime(time)
  const date = local.slice(0, 10)
  const isToday = chinaTime(now).slice(0, 10) === date
  return {
    heading: isToday ? 'GitHub 今日热榜' : date + ' 热榜',
    updated: local.slice(5, 16).replace('T', ' '),
    delayed: now - time > 6 * 3600000,
    period: isToday ? '今日' : '当日'
  }
}
