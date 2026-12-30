import Towxml from '../components/towxml/main'
import { parseFragment } from '../components/towxml/lib/parse5'

const PAGE_SIZE = 3000
const MAX_LINES = 120
const MAX_IMAGES = 12
const MAX_TABLE_CELLS = 96
const MAX_HTML_SIZE = 48 * 1024
const { md, highlight } = new Towxml().m
md.set({
  breaks: false,
  typographer: false,
  highlight(code, lang) {
    if (code.length > 500 || !lang || !highlight.getLanguage(lang)) return ''
    return highlight.highlight(lang, code, true).value
  }
})
// Towxml's interactive checkboxes are not valid rich-text elements.
md.core.ruler.disable('github-task-lists')

function tableHeader(source, start, next) {
  // Bound the lookahead as well as the header repeated on subsequent pages.
  const sample = source.slice(next, start + 1000)
  const newline = sample.indexOf('\n')
  if (newline < 0) return null
  const separator = sample.slice(0, newline).trim()
  if (!separator.includes('|')) return null
  const cells = separator.replace(/^\||\|$/g, '').split('|')
  if (!cells.every(cell => /^:?-+:?$/.test(cell.trim()))) return null
  return { header: source.slice(start, next + newline + 1), columns: cells.length }
}

// Keep source offsets in JS. Only the visible slice is sent through setData.
export function paginateReadme(source) {
  const pages = []
  const references = Object.create(null)
  let start = 0
  let fence = ''
  let language = ''
  let table = null
  while (start < source.length) {
    const limit = Math.min(start + PAGE_SIZE, source.length)
    let end = start
    let boundary = start
    let lines = 0
    let images = 0
    let cells = 0
    let prefix = fence ? fence + language + '\n' : table ? table.header : ''
    const chunk = source.slice(start, limit)
    while (end < limit && lines < MAX_LINES) {
      const newline = chunk.indexOf('\n', end - start)
      const next = newline < 0 ? limit : start + newline + 1
      if (newline < 0 && limit < source.length && end > start) break
      const line = source.slice(end, next)
      const marker = /^ {0,3}(`{3,}|~{3,})(.*)/.exec(line)
      if (fence) {
        if (marker && marker[1].startsWith(fence) && !marker[2].trim()) {
          fence = ''
          boundary = next
        }
      } else {
        const badges = /\[?!\[|<img\b/gi
        let match
        while ((match = badges.exec(line))) {
          if (++images > MAX_IMAGES) break
        }
        if (images > MAX_IMAGES) {
          // Split a single long badge strip before the next (possibly linked) image.
          if (end === start || !table) end += match.index
          break
        }
        const row = !marker && line.includes('|')
        if (table && !row) {
          table = null
          if (end === start) prefix = ''
        }
        if (marker) {
          boundary = end
          fence = marker[1]
          language = marker[2].trim().split(/\s+/, 1)[0].slice(0, 24)
        } else if (table) {
          if (cells && cells + table.columns > MAX_TABLE_CELLS) break
          cells += table.columns
        } else if (row) {
          const header = tableHeader(source, end, next)
          if (header) {
            if (end + header.header.length > limit || lines + 2 > MAX_LINES) break
            boundary = end
            table = header
            end += table.header.length
            lines += 2
            continue
          }
        } else if (!line.trim()) {
          boundary = next
        } else if (/^#{1,6}\s/.test(line)) {
          boundary = end
        }
        // Reference-style badges often have their definitions at the very end.
        const ref = /^ {0,3}\[([^\]]+)\]:\s*<?([^\s>]+)>?/.exec(line)
        if (ref && md.validateLink(ref[2])) {
          const key = md.utils.normalizeReference(ref[1])
          if (!references[key]) references[key] = { href: ref[2], title: '' }
        }
      }
      end = next
      lines++
    }
    if (end < source.length) {
      // Prefer whole paragraphs and code blocks. Reopen oversized fences on continuation pages.
      if (boundary > start && (fence || table || boundary - start >= (end - start) / 2)) {
        end = boundary
        fence = ''
        table = null
      }
      if (/[\uD800-\uDBFF]/.test(source[end - 1])) end--
    }
    pages.push({ start, end, prefix })
    start = end
  }
  return { source, pages, references }
}

function resolveUrl(src, base) {
  if (!src) return ''
  if (src.startsWith('//')) return 'https:' + src
  if (/^https?:\/\//i.test(src)) return src
  if (!base || /^[a-z][\w+.-]*:/i.test(src)) return ''
  const parts = base.split('/')
  parts.pop()
  if (src.startsWith('/')) parts.length = 6
  for (const part of src.split('/')) {
    if (part === '..') {
      if (parts.length > 6) parts.pop()
    } else if (part && part !== '.') {
      parts.push(part)
    }
  }
  return parts.join('/')
}

function imageAttrs(attrs, base) {
  const src = resolveUrl(attrs.src, base)
    .replace(/^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/(?:blob|raw)\//i, 'https://raw.githubusercontent.com/$1/')
    .replace(/ /g, '%20')
  const badge = /(?:shields\.io\/|badge[s]?[./-]|\/workflows\/.*\.svg)/i.test(src)
  const image = { src, alt: attrs.alt || '', class: badge ? 'h2w__img badge' : 'h2w__img' }
  const width = /^(\d{1,4})(%|px)?$/.exec(attrs.width)
  const height = /^(\d{1,3})(px)?$/.exec(attrs.height)
  if (width) image.style = 'width:' + width[1] + (width[2] || 'px')
  else if (height) image.style = 'height:' + height[1] + 'px'
  return image
}

const tags = new Set('a b blockquote br code del div em h1 h2 h3 h4 h5 h6 hr i ins li ol p pre s span strong sub sup table tbody td th thead tr u ul'.split(' '))
const aliases = { kbd: 'span', mark: 'span', picture: 'span', summary: 'div', details: 'div', 'g-emoji': 'span', strike: 's' }

function textContent(node) {
  if (node.type === 'text') return node.text
  if (node.name === 'img') return node.attrs.alt
  return node.name === 'br' ? '\n' : node.children.map(textContent).join('')
}

// Only pass supported elements and presentation attributes to WeChat, never the
// original HTML styles, events or Towxml's full document and audio state.
function richNodes(html, base) {
  let count = 0
  let images = 0
  function convert(nodes, depth) {
    const result = []
    for (const node of nodes) {
      const tag = node.nodeName
      if (tag === '#text' && !node.value.trim() &&
        (!depth || /^(table|thead|tbody|tr)$/.test(node.parentNode.nodeName))) continue
      if (++count > 800 || depth > 9) throw new Error('Complex Markdown')
      if (tag === '#text') {
        result.push({ type: 'text', text: node.value })
        continue
      }
      if (!node.tagName || /^(script|style|iframe|svg|source|noscript)$/.test(tag)) continue
      const raw = Object.create(null)
      for (const attr of node.attrs) raw[attr.name] = attr.value
      if (tag === 'img') {
        const attrs = imageAttrs(raw, base)
        if (attrs.src && ++images <= MAX_IMAGES) result.push({ name: 'img', attrs })
        else if (attrs.alt) result.push({ type: 'text', text: attrs.alt })
        continue
      }
      const children = convert(node.childNodes, depth + 1)
      const name = tags.has(tag) ? tag : aliases[tag]
      if (typeof name !== 'string') {
        result.push(...children)
        continue
      }
      const attrs = { class: 'h2w__' + tag }
      const align = raw.align || (/text-align:\s*(center|right|left)/i.exec(raw.style) || [])[1]
      if (/^(center|right|left)$/i.test(align)) attrs.class += ' align-' + align.toLowerCase()
      if (tag === 'span' && /^hljs-[\w-]+$/.test(raw.class)) attrs.class += ' ' + raw.class
      if (tag === 'a') {
        const url = resolveUrl(raw.href, base)
        attrs.href = url.replace(/^https:\/\/raw\.githubusercontent\.com\/([^/]+\/[^/]+)\//, 'https://github.com/$1/blob/')
      }
      if (tag === 'ol' && /^\d+$/.test(raw.start)) attrs.start = raw.start
      const item = { name, attrs, children }
      if (tag === 'pre' && !depth) {
        const code = node.childNodes.find(child => child.tagName === 'code')
        const language = code && code.attrs.find(attr => attr.name === 'class')
        const match = language && /\blanguage-([\w.+#-]{1,24})(?:\s|$)/.exec(language.value)
        result.push({
          nodes: [item],
          language: match ? match[1] : 'Code',
          code: textContent(item).replace(/\n$/, '')
        })
        continue
      }
      if (tag === 'table') {
        result.push({ name: 'div', attrs: { class: 'table-scroll' }, children: [item] })
      } else {
        result.push(item)
      }
    }
    return result
  }
  return convert(parseFragment(html).childNodes, 0)
}

export function renderReadmePage(doc, index, base) {
  const page = doc.pages[index]
  const text = doc.source.slice(page.start, page.end)
  try {
    const html = md.render(page.prefix + text, { references: doc.references })
    // Repeated references can expand a few KB of Markdown into megabytes of HTML.
    if (html.length > MAX_HTML_SIZE) return { data: null, plain: text }
    const data = []
    for (const node of richNodes(html, base)) {
      const last = data[data.length - 1]
      if (node.language) {
        data.push(node)
      } else if (last && !last.language) {
        last.nodes.push(node)
      } else {
        data.push({ nodes: [node] })
      }
    }
    if (data.length) {
      // WXSS cannot target an unqualified :first-child inside rich-text.
      const first = data[0].nodes[0]
      const lastNodes = data[data.length - 1].nodes
      const last = lastNodes[lastNodes.length - 1]
      if (first.attrs) first.attrs.class += ' article-start'
      if (last.attrs) last.attrs.class += ' article-end'
      return { data, plain: '' }
    }
  } catch (e) {
    // A malformed or exceptionally dense page must not block the rest of the file.
  }
  return { data: null, plain: text }
}
