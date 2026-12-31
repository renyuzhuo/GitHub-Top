import Taro from '@tarojs/taro'
import { GLOBAL_CONFIG } from '../constants/globalConfig'
import { baseUrl } from './config'
import { clearSession } from './session'

export function requestError(code) {
  const error = new Error(code)
  error.code = code
  return error
}

function responseError({ statusCode, header = {}, data }) {
  if (statusCode === 401) return requestError('auth')
  if (statusCode === 404) return requestError('missing')
  if (statusCode === 403) {
    const limited = Object.keys(header || {}).some(key =>
      key.toLowerCase() === 'retry-after' ||
      (key.toLowerCase() === 'x-ratelimit-remaining' && String(header[key]) === '0'))
    if (!limited && !/rate limit/i.test(data && data.message)) return requestError('forbidden')
    return requestError('limited')
  }
  return requestError(statusCode === 429 ? 'limited' : 'server')
}

const api = {
  baseOptions(params, method = 'GET') {
    const { url, data, auth } = params
    if (!url || typeof url !== 'string') return Promise.reject(requestError('invalid'))
    const target = url.startsWith('/') ? baseUrl + url : url
    const header = { 'content-type': params.contentType || 'application/json' }
    if (params.raw) header.Accept = 'application/vnd.github.raw+json'
    const authorization = auth !== 'none' && target.startsWith(baseUrl + '/') && Taro.getStorageSync('Authorization')
    if ((auth === 'required' || method !== 'GET') && !authorization) return Promise.reject(requestError('auth'))
    if (authorization) header.Authorization = authorization
    let task = Taro.request({
      url: target,
      data,
      method,
      dataType: params.raw ? 'text' : 'json',
      timeout: 10000,
      header
    })
    // Only an optional read can be retried anonymously. Never repeat a write.
    let aborted = false
    const result = task.then(res => {
      if (aborted) throw requestError('network')
      if (!res || typeof res.statusCode !== 'number') throw requestError('invalid')
      if (!authorization) return res
      const current = Taro.getStorageSync('Authorization')
      if (res.statusCode === 401) {
        if (current === authorization) clearSession()
        if (method === 'GET' && auth === 'optional' && (!current || current === authorization)) {
          task = api.baseOptions({ ...params, auth: 'none' })
          return task
        }
      } else if (auth && current !== authorization) {
        throw requestError('auth')
      }
      return res
    })
    result.abort = () => {
      aborted = true
      if (task.abort) task.abort()
    }
    return result
  },
  get(url, data = '') {
    let option = { url, data }
    return this.baseOptions(option)
  },
  post: function (url, data, contentType) {
    let params = { url, data, contentType }
    return this.baseOptions(params, 'POST')
  },
  put(url, data = '') {
    let option = { url, data }
    return this.baseOptions(option, 'PUT')
  },
  delete(url, data = '') {
    let option = { url, data }
    return this.baseOptions(option, 'DELETE')
  }
}

// Keep the raw response API for callers that handle status codes themselves.
export default api

export async function request(url, { method = 'GET', data, auth = 'optional', accept = [200] } = {}) {
  let response
  try {
    response = await api.baseOptions({ url, data, auth }, method)
  } catch (error) {
    if (error && (error.code === 'auth' || error.code === 'invalid')) throw error
    throw requestError('network')
  }
  if (!accept.includes(response.statusCode)) throw responseError(response)
  return response
}

export async function listPage(url, page, params = {}, auth = 'optional') {
  const data = { per_page: GLOBAL_CONFIG.PER_PAGE, ...params, page }
  const response = await request(url, { data, auth })
  const items = url.startsWith('/search/') ? response.data && response.data.items : response.data
  if (!Array.isArray(items)) throw requestError('invalid')
  return { items, hasMore: items.length >= data.per_page }
}
