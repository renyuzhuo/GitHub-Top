import { listPage, request, requestError } from './api'
import { baseUrl } from './config'
import { repoName } from './repository'

// Routes can carry either an absolute GitHub API URL or its relative path.
export function issueTarget(url, kind) {
  if (typeof url !== 'string') return null
  const path = url.startsWith(baseUrl + '/') ? url.slice(baseUrl.length) : url
  if (kind === 'list' && path === '/user/issues') return { path, repo: null }
  const match = /^\/repos\/([^/]+\/[^/]+)\/issues(?:\/([1-9]\d*)(\/comments)?)?$/.exec(path)
  if (!match || !repoName(match[1])) return null
  const type = match[3] ? 'comments' : match[2] ? 'issue' : 'list'
  return type === kind ? { path, repo: match[1] } : null
}

function normalize(item) {
  return {
    ...item,
    user: item.user || { login: 'unknown', avatar_url: '' },
    labels: Array.isArray(item.labels) ? item.labels.filter(Boolean) : [],
    body: typeof item.body === 'string' ? item.body : ''
  }
}

export async function loadIssues(target, state, page) {
  if (!target) throw requestError('invalid')
  const params = target.repo ? { state } : { state, filter: 'all' }
  const { items, hasMore } = await listPage(target.path, page, params, target.repo ? 'optional' : 'required')
  return { items: items.filter(Boolean).map(normalize), hasMore }
}

export async function loadIssue(target) {
  if (!target) throw requestError('invalid')
  const { data } = await request(target.path)
  if (!data || !Number.isSafeInteger(data.number) || data.number < 1 || typeof data.title !== 'string') {
    throw requestError('invalid')
  }
  return normalize(data)
}

export async function loadComments(target, page) {
  const { items, hasMore } = await listPage(target.path + '/comments', page)
  return { items: items.filter(Boolean).map(normalize), hasMore }
}
