import Taro from '@tarojs/taro'
import { HTTP_STATUS } from '../constants/status'
import { baseUrl } from './config'
import { logError } from '../utils'
import { getCurrentPageUrl } from '../utils/common'
import { clearSession } from './session'

export default {
  baseOptions(params, method = 'GET') {
    const { url, data } = params
    const target = url.startsWith('/') ? baseUrl + url : url
    const header = { 'content-type': params.contentType || 'application/json' }
    if (params.raw) header.Accept = 'application/vnd.github.raw+json'
    // Issue 和页面参数可能携带绝对地址，第三方请求不得携带 GitHub 凭证。
    const authorization = target.startsWith(baseUrl + '/') && Taro.getStorageSync('Authorization')
    if (authorization) header.Authorization = authorization
    return Taro.request({
      url: target,
      data,
      method,
      dataType: params.raw ? 'text' : 'json',
      timeout: 10000,
      header,
      success(res) {
        if (res.statusCode === HTTP_STATUS.NOT_FOUND) {
          return logError('api', '请求资源不存在')
        } else if (res.statusCode === HTTP_STATUS.BAD_GATEWAY) {
          return logError('api', '服务端出现了问题')
        } else if (res.statusCode === HTTP_STATUS.FORBIDDEN) {
          return logError('api', '权限不足或请求受限')
        } else if (res.statusCode === HTTP_STATUS.AUTHENTICATE && authorization &&
          authorization === Taro.getStorageSync('Authorization')) {
          clearSession()
          if (getCurrentPageUrl() !== 'pages/login/login') {
            Taro.navigateTo({ url: '/pages/login/login' })
          }
          return logError('api', '需要鉴权')
        }
      }
    })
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
