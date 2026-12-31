import Taro from '@tarojs/taro'
import { hasLogin } from './common'

const messages = {
  auth: '请重新登录 GitHub',
  forbidden: '没有权限，请检查 GitHub 授权',
  limited: '请求过于频繁，请稍后重试',
  network: '网络连接失败'
}

export function errorMessage(error, fallback = '加载失败，请重试') {
  return (error && messages[error.code]) || fallback
}

export function requireLogin() {
  if (hasLogin()) return true
  Taro.showModal({
    title: '需要登录 GitHub',
    content: '登录后才能执行此操作。',
    confirmText: '去登录',
    success(answer) {
      if (answer.confirm) Taro.navigateTo({ url: '/pages/login/login' })
    }
  })
  return false
}
