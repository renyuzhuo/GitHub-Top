/* global wx */
import getCloud from './cloud'

let sequence = 0

export function sceneRepoId(scene) {
  if (typeof scene !== 'string') return null
  try {
    const match = /^r([1-9]\d{0,15})$/.exec(decodeURIComponent(scene))
    const id = match && Number(match[1])
    return Number.isSafeInteger(id) ? id : null
  } catch (error) {
    return null
  }
}

export async function createRepoCode(repo) {
  if (!repo || repo.private !== false || !Number.isSafeInteger(repo.id) || repo.id < 1) {
    throw new Error('Invalid public repository')
  }
  const response = getCloud().callFunction({ name: 'repoCode', data: { id: repo.id } })
  let timer
  const deadline = new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(new Error('Code timeout')), 15000)
  })
  try {
    const { result } = await Promise.race([response, deadline])
    if (!result || result.code !== 'OK' || !/^(?:\/9j\/|iVBORw0KGgo)/.test(result.image)) {
      throw new Error('Missing repository code')
    }
    const extension = result.image.startsWith('/9j/') ? '.jpg' : '.png'
    const filePath = wx.env.USER_DATA_PATH + '/repo-code-' + Date.now() + '-' + (++sequence) + extension
    const fs = wx.getFileSystemManager()
    await new Promise((resolve, reject) => {
      fs.writeFile({ filePath, data: result.image, encoding: 'base64', success: resolve, fail: reject })
    })
    return { filePath, remove: () => fs.unlink({ filePath, fail: () => {} }) }
  } finally {
    clearTimeout(timer)
  }
}
