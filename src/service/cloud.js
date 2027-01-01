/* global wx */
import { cloudEnv } from './config'

let initialized = false

export default function getCloud() {
  if (!initialized) {
    wx.cloud.init(cloudEnv ? { env: cloudEnv } : {})
    initialized = true
  }
  return wx.cloud
}
