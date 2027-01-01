const test = require('node:test')
const assert = require('node:assert/strict')
const babel = require('babel-core')
const path = require('node:path')

function load(file, modules, wx) {
  const { code } = babel.transformFileSync(path.resolve(__dirname, '../src/service/' + file + '.js'), {
    babelrc: false,
    plugins: ['transform-es2015-modules-commonjs']
  })
  const exports = {}
  new Function('require', 'exports', 'wx', code)(name => modules[name], exports, wx)
  return exports
}

const repo = { id: 1296269, full_name: 'octocat/Hello-World', owner: { login: 'octocat' }, private: false }
const calls = []
let data = repo
const repository = load('repository', {
  './config': { baseUrl: 'https://api.github.com' },
  './api': {
    request: async url => { calls.push(url); return { data } },
    requestError: code => new Error(code)
  }
})
const { posterData, shareMessage } = load('repoShare', { './repository': repository })
const { sceneRepoId } = load('repoCode', {})

test('cloud code and scanner agree on a fixed route and a positive GitHub id', async () => {
  let options
  const cloud = {
    init() {},
    getWXContext: () => ({ OPENID: 'viewer', APPID: require('../project.config.json').appid }),
    openapi: { wxacode: { getUnlimited: async value => {
      options = value
      return { buffer: Buffer.from([255, 216, 255, 217]) }
    } } }
  }
  const fn = {}
  new Function('require', 'exports', 'process', require('node:fs').readFileSync(require.resolve('../cloudfunctions/repoCode'), 'utf8'))(() => cloud, fn, { env: {} })
  assert.equal((await fn.main({ id: -1 })).code, 'INVALID')
  assert.equal(options, undefined)
  assert.equal((await fn.main({ id: repo.id, page: 'other' })).code, 'OK')
  assert.equal(options.page, 'pages/repo/repo')
  assert.equal(sceneRepoId(options.scene), repo.id)
  assert.equal(sceneRepoId('%721296269'), repo.id)
  for (const value of [null, 'r0', 'r1?url=x', '%zz', 'r9007199254740992']) assert.equal(sceneRepoId(value), null)
  assert.equal(await repository.loadSharedRepo(repo.id), repo)
  assert.deepEqual(calls, ['/repositories/1296269'])
  data = { ...repo, private: true }
  await assert.rejects(repository.loadSharedRepo(repo.id), /missing/)
  data = { ...repo, id: 2 }
  await assert.rejects(repository.loadSharedRepo(repo.id), /missing/)
})

test('only public repositories can make posters and a project code is required', async () => {
  const files = []
  const writes = []
  const wx = {
    env: { USER_DATA_PATH: 'wxfile://usr' },
    getFileSystemManager: () => ({
      writeFile(opts) { files.push(opts.filePath); opts.success() },
      unlink(opts) { assert.equal(opts.filePath, files.pop()) }
    })
  }
  const { createRepoCode } = load('repoCode', {
    './cloud': () => ({ async callFunction(args) {
      writes.push(args)
      return { result: { code: 'OK', image: '/9j/2Q==' } }
    } })
  }, wx)
  await assert.rejects(createRepoCode({ ...repo, private: true }))
  assert.equal(posterData(repo), null)
  const code = await createRepoCode(repo)
  assert.deepEqual(writes, [{ name: 'repoCode', data: { id: repo.id } }])
  const image = posterData(repo, null, code.filePath).views.find(item => item.type === 'image')
  assert.equal(image.url, files[0])
  assert.ok(image.required)
  assert.match(shareMessage(repo).path, /octocat\/Hello-World&from=share&share=true$/)
  code.remove()
  assert.equal(files.length, 0)
})

test('server-only WeChat API path uses a stable token and never returns it', async () => {
  const cloud = {
    init() {},
    getWXContext: () => ({ OPENID: 'viewer', APPID: require('../project.config.json').appid })
  }
  let tokens = 0
  const fetch = async (url, options) => {
    const body = JSON.parse(options.body)
    if (url.endsWith('/stable_token')) {
      tokens++
      assert.equal(body.force_refresh, false)
      assert.equal(body.secret, 'mock-only')
      return Response.json({ access_token: 'mock-token', expires_in: 7200 })
    }
    assert.equal(url, 'https://api.weixin.qq.com/wxa/getwxacodeunlimit?access_token=mock-token')
    assert.equal(body.page, 'pages/repo/repo')
    assert.equal(body.scene, 'r1296269')
    return new Response(Buffer.from([255, 216, 255, 217]), { headers: { 'Content-Type': 'image/jpeg' } })
  }
  const fn = {}
  const source = require('node:fs').readFileSync(require.resolve('../cloudfunctions/repoCode'), 'utf8')
  new Function('require', 'exports', 'process', 'fetch', source)(() => cloud, fn, {
    env: { MINIPROGRAM_APP_SECRET: 'mock-only' }
  }, fetch)
  for (let i = 0; i < 2; i++) {
    assert.deepEqual(await fn.main({ id: repo.id }), { code: 'OK', image: '/9j/2Q==' })
  }
  assert.equal(tokens, 1)
})
