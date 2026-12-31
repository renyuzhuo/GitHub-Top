import { listPage, request, requestError } from './api'
import { baseUrl } from './config'
import { repoName } from './repository'

export const PICK_REPO = 'renyuzhuo/GitHub-Top'
export const ISSUE_FOOTER = '[**提交自 GitHub Top 小程序**](https://github.com/renyuzhuo/GitHub-Top)'
const ISSUES = '/repos/' + PICK_REPO + '/issues'

function text(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function date(value) {
  const source = text(value)
  if (!/^\d{4}-\d{2}-\d{2}(?:T.+)?$/.test(source) || !Number.isFinite(Date.parse(source))) return ''
  // Date.parse can silently roll a date such as February 30 into March.
  const day = source.slice(0, 10)
  return new Date(day).toISOString().slice(0, 10) === day ? source : ''
}

function parseBody(body) {
  let source = text(body)
  // Old versions could append the ordinary Issue signature to a recommendation.
  if (source.endsWith(ISSUE_FOOTER)) source = source.slice(0, -ISSUE_FOOTER.length).trim()
  const data = JSON.parse(source)
  const name = data && repoName(data.url)
  if (!name || !/^https:\/\/api\.github\.com\/repos\//i.test(data.url) ||
      (data.full_name != null && text(data.full_name).toLowerCase() !== name.toLowerCase())) {
    throw requestError('invalid')
  }
  return { ...data, full_name: name, url: baseUrl + '/repos/' + name }
}

export function serializeRecommendation(repo) {
  const { name, full_name, owner, description } = repo
  return JSON.stringify({
    name, full_name, owner: { login: owner.login, type: owner.type },
    description: text(description), url: baseUrl + '/repos/' + full_name
  })
}

export function issueBody(comment, labels, appendFooter) {
  if (labels.includes('Top') || labels.includes('Hot')) return JSON.stringify(parseBody(comment))
  return appendFooter ? [comment, ISSUE_FOOTER].filter(Boolean).join('\n\n') : comment
}

function parseLabeledPick(issue, labels) {
  if (!issue || issue.pull_request || issue.state !== 'open' ||
      !Number.isSafeInteger(issue.number) || issue.number < 1 || !Array.isArray(issue.labels) ||
      !issue.labels.some(label => label && labels.includes(label.name))) return null
  try {
    const data = parseBody(issue.body)
    return {
      pickId: issue.number,
      full_name: data.full_name,
      title: text(data.headline) || text(issue.title) || data.full_name,
      description: text(data.description),
      why: text(data.why),
      limit: text(data.limit),
      tags: Array.isArray(data.tags) ? data.tags.map(text).filter(Boolean) : [],
      publishedAt: date(data.publishedAt) || date(issue.created_at),
      isShowIssues: data.isShowIssues !== false
    }
  } catch (error) {
    return null
  }
}

export function parsePick(issue) {
  return parseLabeledPick(issue, ['Top', 'Hot'])
}

export async function loadTop() {
  const { items } = await listPage(ISSUES, 1, { labels: 'Top', state: 'open', per_page: 1 }, 'none')
  if (!items.length) throw requestError('missing')
  const pick = parseLabeledPick(items[0], ['Top'])
  if (!pick) throw requestError('invalid')
  return pick
}

export async function loadHistory(page) {
  const { items, hasMore } = await listPage(ISSUES, page, { labels: 'Hot', state: 'open', per_page: 10 }, 'none')
  // A malformed Issue must not change the server's pagination boundary.
  const picks = items.map(issue => parseLabeledPick(issue, ['Hot'])).filter(Boolean)
  return { items: picks, hasMore, invalidCount: items.length - picks.length }
}

export async function loadPick(pickId, name) {
  const expectedName = repoName(name)
  if (!Number.isSafeInteger(pickId) || pickId < 1 || !expectedName) return null
  try {
    const { data } = await request(ISSUES + '/' + pickId, { auth: 'none' })
    const pick = parsePick(data)
    return pick && pick.pickId === pickId && pick.full_name.toLowerCase() === expectedName.toLowerCase() ? pick : null
  } catch (error) {
    return null
  }
}
