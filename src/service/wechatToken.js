/* global wx */
import nacl from './nacl.generated'
import { cloudEnv } from './config'

let initialized = false

async function call(data) {
  if (!initialized) {
    wx.cloud.init(cloudEnv ? { env: cloudEnv } : {})
    initialized = true
  }
  const { result } = await wx.cloud.callFunction({ name: 'githubToken', data })
  const code = result && result.code
  if (code === 'OK') {
    if (data.action !== 'restore' && !result.id) throw new Error('DEPLOY')
    return result
  }
  if (code === 'NO_IDENTITY' || code === 'KEY_CONFIG') throw new Error(code)
  if (code === 'DATABASE_AUTH' || (code === 'INVALID' && data.action === 'identity')) throw new Error('DEPLOY')
  if (data.action === 'restore' && code === 'INVALID') throw new Error('RELINK')
  if (data.action === 'key') throw new Error('KEY_UNAVAILABLE')
  throw new Error('UNAVAILABLE')
}

// 使用微信客户端身份，只访问「仅创建者可读写」集合中的当前用户记录。
async function withCollection(operation) {
  try {
    return await operation(wx.cloud.database().collection('github_token_sync'))
  } catch (error) {
    if (error.errCode === -502005) throw new Error('NO_COLLECTION')
    if (error.errCode === -502003) throw new Error('PERMISSION')
    throw error
  }
}

function randomBytes(length) {
  return new Promise((resolve, reject) => {
    wx.getRandomValues({
      length,
      success: res => {
        const bytes = new Uint8Array(res.randomValues)
        if (bytes.length === length) resolve(bytes)
        else reject(new Error('UNAVAILABLE'))
      },
      fail: reject
    })
  })
}

function encode(bytes) {
  // box 可能是子视图，只发送视图内的数据。
  return wx.arrayBufferToBase64(new Uint8Array(bytes).buffer)
}

function decode(value) {
  return new Uint8Array(wx.base64ToArrayBuffer(value))
}

async function temporaryKeys() {
  const secret = await randomBytes(nacl.box.secretKeyLength)
  return nacl.box.keyPair.fromSecretKey(secret)
}

export async function saveToken(token) {
  const server = await call({ action: 'key' })
  const keys = await temporaryKeys()
  const nonce = await randomBytes(nacl.box.nonceLength)
  const bytes = new Uint8Array(token.length)
  for (let i = 0; i < token.length; i++) bytes[i] = token.charCodeAt(i)
  const box = nacl.box(bytes, nonce, decode(server.publicKey), keys.secretKey)
  const data = { publicKey: encode(keys.publicKey), nonce: encode(nonce), box: encode(box) }
  await withCollection(collection => collection.doc(server.id).set({ data }))
}

export async function restoreToken() {
  const { id } = await call({ action: 'identity' })
  const { data } = await withCollection(collection => collection.where({ _id: id }).limit(1).get())
  if (!data.length) throw new Error('EMPTY')
  const { publicKey, nonce, box } = data[0]
  const keys = await temporaryKeys()
  const result = await call({ action: 'restore', publicKey: encode(keys.publicKey), record: { publicKey, nonce, box } })
  const bytes = nacl.box.open(decode(result.box), decode(result.nonce), decode(result.publicKey), keys.secretKey)
  if (!bytes) throw new Error('INVALID')
  return String.fromCharCode.apply(null, bytes)
}

export async function removeToken() {
  const { id } = await call({ action: 'identity' })
  await withCollection(collection => collection.doc(id).remove())
}
