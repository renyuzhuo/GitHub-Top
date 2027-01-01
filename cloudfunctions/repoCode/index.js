const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

// Optional server-only path for environments without a CloudBase execution role.
let cached
async function post(path, body) {
  const response = await fetch('https://api.weixin.qq.com/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.timeout(5000)
  })
  if (!response.ok) throw new Error('WeChat request failed')
  return response
}

async function directCode(appid, secret, options) {
  if (!cached || cached.until <= Date.now()) {
    const response = await post('cgi-bin/stable_token', {
      grant_type: 'client_credential', appid, secret, force_refresh: false
    })
    const result = await response.json()
    if (!result.access_token || !Number.isFinite(result.expires_in)) return { code: 'TOKEN_ERROR' }
    cached = { token: result.access_token, until: Date.now() + (result.expires_in - 300) * 1000 }
  }
  const response = await post('wxa/getwxacodeunlimit?access_token=' + encodeURIComponent(cached.token), options)
  if (!/^image\//i.test(response.headers.get('content-type') || '')) {
    const result = await response.json()
    if ([40001, 40014, 42001].includes(result.errcode)) cached = null
    return { code: 'WECHAT_ERROR', errcode: Number(result.errcode) || 0 }
  }
  return { buffer: Buffer.from(await response.arrayBuffer()) }
}

exports.main = async (event) => {
  const { OPENID, APPID } = cloud.getWXContext()
  const id = event && event.id
  if (!OPENID || APPID !== 'wxaec6f747fd3e7171' || !Number.isSafeInteger(id) || id < 1) {
    return { code: 'INVALID' }
  }
  const options = { scene: 'r' + id, page: 'pages/repo/repo', width: 430 }
  let buffer
  try {
    const secret = process.env.MINIPROGRAM_APP_SECRET
    const result = secret
      ? await directCode(APPID, secret, options)
      : await cloud.openapi.wxacode.getUnlimited(options)
    if (secret && result.code) return result
    buffer = result.buffer
  } catch (error) {
    // Do not log request URLs, access tokens or raw SDK error details.
    return { code: /missing secretId/i.test(error.message) ? 'CLOUD_CREDENTIALS_MISSING' : 'CODE_ERROR' }
  }
  if (!Buffer.isBuffer(buffer)) return { code: 'INVALID_IMAGE' }
  const image = buffer.toString('base64')
  if (!/^(?:\/9j\/|iVBORw0KGgo)/.test(image)) return { code: 'INVALID_IMAGE' }
  return { code: 'OK', image }
}
