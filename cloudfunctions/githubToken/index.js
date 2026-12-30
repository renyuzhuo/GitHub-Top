const cloud = require('wx-server-sdk')
const crypto = require('crypto')
const nacl = require('tweetnacl')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

function decode(value, length) {
  if (typeof value !== 'string' || value.length > 1500) throw new Error('Invalid input')
  const bytes = Buffer.from(value, 'base64')
  if (bytes.toString('base64') !== value || (length && bytes.length !== length)) throw new Error('Invalid input')
  return bytes
}

exports.main = async (event) => {
  const { OPENID, APPID } = cloud.getWXContext()
  if (!OPENID || APPID !== 'wxaec6f747fd3e7171') return { code: 'NO_IDENTITY' }
  if (!event || !['identity', 'key', 'restore'].includes(event.action)) return { code: 'INVALID' }
  // 删除不依赖加密密钥。身份始终取自微信，不接受请求中的用户标识。
  if (event.action === 'identity') return { code: 'OK', id: OPENID }

  let master
  try {
    master = decode((process.env.GITHUB_TOKEN_KEY || '').trim(), 32)
  } catch (error) {
    return { code: 'KEY_CONFIG' }
  }
  const secret = crypto.createHmac('sha256', master).update('githubToken/v2/' + APPID + '/' + OPENID).digest()
  const keys = nacl.box.keyPair.fromSecretKey(secret)
  const publicKey = Buffer.from(keys.publicKey).toString('base64')
  if (event.action === 'key') return { code: 'OK', id: OPENID, publicKey }

  try {
    const record = event.record
    const token = nacl.box.open(decode(record.box), decode(record.nonce, nacl.box.nonceLength),
      decode(record.publicKey, nacl.box.publicKeyLength), keys.secretKey)
    if (!token || !/^[A-Za-z0-9_.-]{1,1024}$/.test(Buffer.from(token).toString('latin1'))) {
      return { code: 'INVALID' }
    }
    // 只向本次登录的临时公钥返回密文，调用日志中不会出现明文 Token。
    const nonce = crypto.randomBytes(nacl.box.nonceLength)
    const recipient = decode(event.publicKey, nacl.box.publicKeyLength)
    const box = nacl.box(token, nonce, recipient, keys.secretKey)
    return { code: 'OK', publicKey, nonce: nonce.toString('base64'), box: Buffer.from(box).toString('base64') }
  } catch (error) {
    return { code: 'INVALID' }
  }
}
