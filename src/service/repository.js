import { request, requestError } from './api'
import { baseUrl } from './config'

const NAME = /^[a-z0-9][a-z0-9-]{0,38}\/[a-z0-9_.-]{1,100}$/i
const PREFIX = baseUrl + '/repos/'

export function repoName(value) {
  if (typeof value !== 'string' || /\s/.test(value)) return null
  let name = value.replace(/\/$/, '')
  if (name.slice(0, baseUrl.length).toLowerCase() === baseUrl) {
    if (!name.startsWith('/repos/', baseUrl.length)) return null
    name = name.slice(PREFIX.length)
  }
  return NAME.test(name) && !/\/\.{1,2}$/.test(name) ? name : null
}

function requireName(value) {
  const name = repoName(value)
  if (!name) throw requestError('invalid')
  return name
}

export function repoPath(value, { from, pickId, share } = {}) {
  const name = repoName(value)
  if (!name) return null
  let path = '/pages/repo/repo?url=' + PREFIX + name
  if (['trending', 'top', 'history', 'saved', 'recent', 'share'].includes(from)) path += '&from=' + from
  if (Number.isSafeInteger(pickId) && pickId > 0) path += '&pickId=' + pickId
  if (share === true) path += '&share=true'
  return path
}

export function repoLink(value) {
  const name = repoName(value)
  return name ? 'https://github.com/' + name : null
}

export async function loadSharedRepo(id) {
  if (!Number.isSafeInteger(id) || id < 1) throw requestError('invalid')
  const { data } = await request('/repositories/' + id)
  if (!data || data.id !== id || data.private !== false) throw requestError('missing')
  return validateRepo(data, requireName(data.full_name))
}

export async function loadRepo(value) {
  const name = requireName(value)
  const { data } = await request(PREFIX + name)
  return validateRepo(data, name)
}

function validateRepo(data, name) {
  const fullName = data && data.full_name
  const owner = data && data.owner && data.owner.login
  if (!fullName || repoName(fullName) !== fullName || fullName.toLowerCase() !== name.toLowerCase() ||
      typeof owner !== 'string' || owner.toLowerCase() !== name.split('/')[0].toLowerCase()) {
    throw requestError('invalid')
  }
  return data
}

export async function checkStar(value) {
  const name = requireName(value)
  const res = await request('/user/starred/' + name, { auth: 'required', accept: [204, 404] })
  return res.statusCode === 204
}

export async function setStar(value, wanted) {
  const name = requireName(value)
  if (typeof wanted !== 'boolean') throw requestError('invalid')
  return request('/user/starred/' + name, {
    auth: 'required', method: wanted ? 'PUT' : 'DELETE', accept: [204]
  })
}

export async function forkRepo(value) {
  const name = requireName(value)
  return request('/repos/' + name + '/forks', { auth: 'required', method: 'POST', accept: [202] })
}
