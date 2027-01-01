import Taro from '@tarojs/taro'
import { validFilePath } from './fileTarget'
import { repoName, repoPath } from '../service/repository'

const reserved = new Set(('about account apps collections contact dashboard discussions enterprise events ' +
  'explore features issues join login logout marketplace new notifications orgs organizations ' +
  'pricing pulls search security settings site sponsors stars topics trending users').split(' '))

function filePath(repo, value) {
  // Raw GitHub URLs sometimes spell out refs/heads or refs/tags.
  const parts = value.replace(/^refs\/(heads|tags)\//, '').split('/')
  if (parts.length < 2) return null
  try {
    const ref = decodeURIComponent(parts.shift())
    const path = parts.map(part => decodeURIComponent(part)).join('/')
    if (!validFilePath(ref, path)) return null
    return '/pages/code/file?repo=' + repo + '&ref=' + encodeURIComponent(ref) + '&path=' + encodeURIComponent(path)
  } catch (error) {
    return null
  }
}

function githubPath(href) {
  const match = /^https?:\/\/((?:www\.)?github\.com|raw\.githubusercontent\.com)\/([^?#]+)/i.exec(href)
  if (!match) return null
  const raw = match[1].toLowerCase() === 'raw.githubusercontent.com'
  const [owner, name, ...rest] = match[2].replace(/\/$/, '').split('/')
  if (!raw && reserved.has(owner.toLowerCase())) return null
  if (name === undefined && !raw && /^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?$/i.test(owner) && !owner.includes('--')) {
    return '/pages/account/developerInfo?username=' + owner
  }
  if (!name) return null
  const repo = repoName(owner + '/' + name)
  if (!repo) return null
  if (raw) return filePath(repo, rest.join('/'))
  if (!rest.length) return repoPath(repo)
  const section = rest.shift()
  if (section === 'blob' || section === 'raw') return filePath(repo, rest.join('/'))
  if (section === 'issues') {
    const target = '/repos/' + repo + '/issues'
    if (!rest.length) return '/pages/issue/issues?url=' + target
    if (rest.length === 1 && /^[1-9]\d*$/.test(rest[0])) {
      return '/pages/issue/issueDetail?url=' + target + '/' + rest[0]
    }
  }
  return null
}

export default function openMarkdownLink(href) {
  if (typeof href !== 'string' || !/^https?:\/\/[^/\s?#][^\s]*$/i.test(href)) {
    Taro.showToast({ icon: 'none', title: '暂不支持此链接' })
    return
  }
  const path = githubPath(href)
  const copy = () => Taro.setClipboardData({
    data: href,
    success: () => Taro.showToast({ icon: 'none', title: '链接已复制，请在浏览器中打开' }),
    fail: () => Taro.showToast({ icon: 'none', title: '复制链接失败，请重试' })
  })
  if (path) Taro.navigateTo({ url: path, fail: copy })
  else copy()
}
