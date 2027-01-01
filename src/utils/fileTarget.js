import { repoName } from '../service/repository'

export function validFilePath(ref, path) {
  const invalid = part => !part || part === '.' || part === '..' || /[\\\x00-\x1f\x7f]/.test(part)
  return !ref.split('/').some(invalid) && !path.split('/').some(invalid)
}

export function fileTarget(params) {
  // Folder navigation supplies the Contents API URL, Markdown supplies individual fields.
  const legacy = /^(?:https:\/\/api\.github\.com)?\/repos\/([\w.-]+\/[\w.-]+)\/contents\/([^?#]+)(?:\?ref=([^&#]+))?$/i.exec(params.url)
  try {
    const repo = repoName(legacy ? legacy[1] : decodeURIComponent(params.repo || ''))
    const ref = decodeURIComponent(legacy ? legacy[3] || 'HEAD' : params.ref || '')
    // Use GitHub's canonical README endpoint, including repos without a root README.md.
    if (params.readme === '1' && !params.url && !params.path) {
      if (!repo || !validFilePath(ref, 'README')) return null
      return {
        name: 'README',
        url: '/repos/' + repo + '/readme',
        readmeBase: 'https://raw.githubusercontent.com/' + repo + '/' + encodeURIComponent(ref) + '/'
      }
    }
    const path = decodeURIComponent(legacy ? legacy[2] : params.path || '')
    if (!repo || !validFilePath(ref, path)) return null
    const file = path.split('/').map(encodeURIComponent).join('/')
    const revision = encodeURIComponent(ref)
    const name = path.split('/').pop()
    const base = 'https://raw.githubusercontent.com/' + repo + '/' + revision + '/' + file
    return {
      name,
      url: '/repos/' + repo + '/contents/' + file + '?ref=' + revision,
      readmeBase: /^(?:readme|.+\.(?:md|mdx|markdown|mdown|mkd))$/i.test(name) ? base : null,
      image: /\.(?:png|jpe?g|gif|webp|bmp)$/i.test(name) ? base : null
    }
  } catch (error) {
    return null
  }
}
