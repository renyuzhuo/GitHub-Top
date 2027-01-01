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

function issuePath(target) {
  const parsed = issueTarget(target && target.path, 'issue')
  if (!parsed || parsed.repo !== target.repo) throw requestError('invalid')
  return parsed.path
}

// wx.request does not support PATCH. GraphQL can update just the edited fields over POST.
const UPDATE_ISSUE = `mutation UpdateIssue($input: UpdateIssueInput!) {
  updateIssue(input: $input) {
    issue { number title body state updatedAt closedAt }
  }
}`

export async function updateIssue(target, changes, issue) {
  const path = issuePath(target)
  if (!issue || !issue.node_id || issue.pull_request || !path.endsWith('/' + issue.number) ||
      (issue.url && issue.url !== baseUrl + path) || !changes) throw requestError('invalid')

  const input = { id: issue.node_id }
  if ('state' in changes) {
    if (!['open', 'closed'].includes(changes.state)) throw requestError('invalid')
    input.state = changes.state.toUpperCase()
  }
  if ('title' in changes) {
    if (typeof changes.title !== 'string' || !changes.title.trim()) throw requestError('invalid')
    input.title = changes.title
  }
  if ('body' in changes) {
    if (typeof changes.body !== 'string') throw requestError('invalid')
    input.body = changes.body
  }
  if (Object.keys(input).length === 1) throw requestError('invalid')

  const { data } = await request('/graphql', {
    method: 'POST', auth: 'required', data: { query: UPDATE_ISSUE, variables: { input } }
  })
  // GraphQL can report mutation errors with HTTP 200.
  if (data && data.errors && data.errors.length) {
    const codes = { FORBIDDEN: 'forbidden', NOT_FOUND: 'missing', RATE_LIMITED: 'limited' }
    throw requestError(codes[data.errors[0].type] || 'server')
  }
  const result = data && data.data && data.data.updateIssue
  const saved = result && result.issue
  if (!saved || saved.number !== issue.number || typeof saved.title !== 'string' ||
      !['OPEN', 'CLOSED'].includes(saved.state) || (input.state && input.state !== saved.state)) {
    throw requestError('invalid')
  }
  return normalize({
    ...issue, title: saved.title, body: saved.body, state: saved.state.toLowerCase(),
    updated_at: saved.updatedAt, closed_at: saved.closedAt
  })
}

function validLabel(name) {
  return typeof name === 'string' && name.trim().length > 0
}

function readLabels(items) {
  if (!Array.isArray(items) || !items.every(item => item && validLabel(item.name))) {
    throw requestError('invalid')
  }
  return items
}

export async function loadLabels(repo, page = 1) {
  const name = repoName(repo)
  if (!name || !Number.isSafeInteger(page) || page < 1) throw requestError('invalid')
  const { items, hasMore } = await listPage('/repos/' + name + '/labels', page, { per_page: 100 })
  return { items: readLabels(items), hasMore }
}

export async function addLabels(target, names) {
  if (!Array.isArray(names) || !names.length || !names.every(validLabel)) throw requestError('invalid')
  const { data } = await request(issuePath(target) + '/labels', {
    method: 'POST', auth: 'required', data: { labels: names }
  })
  return readLabels(data)
}

export async function removeLabel(target, name) {
  if (!validLabel(name) || name === '.' || name === '..') throw requestError('invalid')
  const { data } = await request(issuePath(target) + '/labels/' + encodeURIComponent(name), {
    method: 'DELETE', auth: 'required'
  })
  return readLabels(data)
}
