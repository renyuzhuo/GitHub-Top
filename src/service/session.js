import Taro from '@tarojs/taro'
import store from '../store'
import { USERINFO } from '../constants/user'
import { baseUrl } from './config'

export function clearSession() {
  for (const key of ['Authorization', 'login', 'myId', 'lastNoticeId']) {
    Taro.removeStorageSync(key)
  }
  store.dispatch({ type: USERINFO, payload: { data: null } })
}

// 候选凭证只发给 GitHub。校验成功前不覆盖现有会话，也不放进 Redux。
export async function verifyToken(token) {
  if (!/^[A-Za-z0-9_.-]{1,1024}$/.test(token)) throw new Error('INVALID_TOKEN')
  const res = await Taro.request({
    url: baseUrl + '/user',
    method: 'GET',
    timeout: 10000,
    header: { Authorization: 'token ' + token }
  })
  if (res.statusCode === 401) throw new Error('INVALID_TOKEN')
  if (res.statusCode === 403 || res.statusCode === 429) throw new Error('FORBIDDEN')
  if (res.statusCode !== 200 || !res.data || !res.data.id || !res.data.login) throw new Error('GITHUB')
  return res.data
}

export function startSession(token, user) {
  try {
    Taro.setStorageSync('login', user.login)
    Taro.setStorageSync('myId', user.id)
    Taro.setStorageSync('Authorization', 'token ' + token)
  } catch (error) {
    clearSession()
    throw new Error('STORAGE')
  }
  store.dispatch({ type: USERINFO, payload: { data: user } })
  Taro.eventCenter.trigger('login_success')
}
