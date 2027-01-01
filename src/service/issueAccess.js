import Taro from '@tarojs/taro'
import { request, requestError } from './api'
import { repoName } from './repository'
import { PICK_REPO } from './picks'

const repoFields = 'isArchived isDisabled hasIssuesEnabled viewerCanCreateIssues viewerPermission'
const repoQuery = `query RepoAccess($owner: String!, $name: String!) {
  repository(owner: $owner, name: $name) { ${repoFields} }
}`
const issueQuery = `query IssueAccess($id: ID!) {
  node(id: $id) {
    ... on Issue {
      viewerCanUpdate viewerCanClose viewerCanReopen viewerCanLabel locked
      repository { ${repoFields} }
    }
    ... on PullRequest {
      viewerCanLabel locked
      repository { ${repoFields} }
    }
  }
}`

async function queryAccess(query, variables) {
  const { data } = await request('/graphql', {
    method: 'POST', auth: 'required', data: { query, variables }
  })
  if (!data || !data.data || (data.errors && data.errors.length)) throw requestError('invalid')
  return data.data
}

function writable(repo) {
  return repo && repo.isArchived === false && repo.isDisabled === false
}

export async function loadRepoAccess(repo) {
  const valid = repoName(repo)
  if (!valid) throw requestError('invalid')
  const [owner, name] = valid.split('/')
  const { repository } = await queryAccess(repoQuery, { owner, name })
  const create = !!writable(repository) && repository.hasIssuesEnabled === true && repository.viewerCanCreateIssues === true
  // A new issue has no node on which to ask viewerCanLabel yet.
  const labels = create && ['ADMIN', 'MAINTAIN', 'WRITE', 'TRIAGE', 'MODERATE', 'TRIAGE_PLUS'].includes(repository.viewerPermission)
  return { create, labels }
}

export async function loadIssueAccess(target, issue) {
  if (!issue.node_id) return {}
  const { node } = await queryAccess(issueQuery, { id: issue.node_id })
  if (!node || !writable(node.repository)) return {}
  const repo = node.repository
  const restrictPicks = target.repo.toLowerCase() === PICK_REPO.toLowerCase() && Taro.getStorageSync('myId') !== 7275046
  const protectedIssue = restrictPicks && issue.labels.some(label => /^(top|hot)$/i.test(label.name))
  const editable = !issue.pull_request && !protectedIssue && repo.hasIssuesEnabled === true
  const writer = ['ADMIN', 'MAINTAIN', 'WRITE'].includes(repo.viewerPermission)
  return {
    edit: editable && node.viewerCanUpdate === true,
    changeState: editable && (issue.state === 'open' ? node.viewerCanClose === true : node.viewerCanReopen === true),
    labels: node.viewerCanLabel === true,
    restrictPicks,
    comment: writer || (node.locked === false && repo.viewerCanCreateIssues === true)
  }
}
