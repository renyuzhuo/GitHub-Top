import Towxml from '../components/towxml/main'
import { parseFragment } from '../components/towxml/lib/parse5'

const PAGE_SIZE = 4500
const MAX_LINES = 180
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

// A page boundary is not a Markdown list boundary. Count only direct items
// of the preceding final list, including when every source marker is "1.".
function continuedOrdinal(source, previous, start, end) {
  if (!previous || source[start - 1] !== '\n') return
  const marker = /^(?:[ \t]*\r?\n)* {0,3}\d{1,9}([.)])(?:[ \t]|\r?\n|$)/.exec(source.slice(start, end))
  if (!marker) return
  const tokens = []
  const text = previous.prefix + source.slice(previous.start, previous.end)
  md.block.parse(text.replace(/\r\n?/g, '\n'), md, {}, tokens)
  const last = tokens[tokens.length - 1]
  if (!last || last.type !== 'ordered_list_close' || last.markup !== marker[1]) return
  let count = 0
  for (let i = tokens.length - 2; i >= 0; i--) {
    const token = tokens[i]
    if (token.type === 'list_item_open' && token.level === 1) count++
    if (token.type === 'ordered_list_open' && token.level === 0) {
      const first = i === 0 && previous.ordinal != null ? previous.ordinal : token.attrGet('start')
      return (first == null ? 1 : Number(first)) + count
    }
  }
}

// Keep source offsets in JS. Only the visible slice is sent through setData.
export function createReadmePaginator(source) {
  const pages = []
  const references = Object.create(null)
  let start = 0
  let fence = ''
  let language = ''
  let table = null
  let previousLimits = null

  function appendPage() {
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
    // A malformed boundary must never cause repeated scans of the same slice.
    if (end <= start) end = limit
    // Merge only the final partial page. Retain the earlier continuation prefix
    // and never let a dense tail force the combined page into plain-text mode.
    const previous = pages[pages.length - 1]
    if (previous && end === source.length && end - start < PAGE_SIZE && lines < MAX_LINES &&
        previousLimits.images + images <= MAX_IMAGES && previousLimits.cells + cells <= MAX_TABLE_CELLS) {
      const combined = { ...previous, end }
      const candidate = { source, pages: [combined], references }
      if (renderReadmePage(candidate, 0, '').data) {
        pages[pages.length - 1] = combined
        start = end
        return
      }
    }
    previousLimits = { images, cells }
    const page = { start, end, prefix }
    if (!prefix) {
      const ordinal = continuedOrdinal(source, previous, start, end)
      if (ordinal != null) page.ordinal = ordinal
    }
    pages.push(page)
    start = end
  }

  return function advance() {
    const deadline = Date.now() + 6
    for (let count = 0; count < 8 && start < source.length; count++) {
      appendPage()
      if (Date.now() >= deadline) break
    }
    return start < source.length ? null : { source, pages, references }
  }
}

export function paginateReadme(source) {
  const advance = createReadmePaginator(source)
  let doc = advance()
  while (!doc) doc = advance()
  return doc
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

// Native <text> displays HTML formatting newlines literally, unlike rich-text.
// Collapse prose whitespace but keep separators between adjacent inline elements.
const blockTag = /^(?:p|div|ul|ol|li|blockquote|pre|h[1-6]|hr|br|table|thead|tbody|tfoot|tr|th|td|details|summary|dl|dt|dd|section|article|figure|figcaption)$/

function proseText(nodes, index) {
  const node = nodes[index]
  const parent = node.parentNode.nodeName
  const block = parent === '#document-fragment' || blockTag.test(parent)
  const before = nodes[index - 1]
  const after = nodes[index + 1]
  let text = node.value.replace(/[ \t\r\n\f]+/g, ' ')
  if (before ? blockTag.test(before.nodeName) : block) text = text.replace(/^ /, '')
  if (after ? blockTag.test(after.nodeName) : block) text = text.replace(/ $/, '')
  return text
}

// Only pass supported elements and presentation attributes to WeChat, never the
// original HTML styles, events or Towxml's full document and audio state.
function richNodes(html, base, continuedStart, continuous) {
  let count = 0
  let images = 0
  function convert(nodes, depth, verbatim = false) {
    const result = []
    for (let index = 0; index < nodes.length; index++) {
      const node = nodes[index]
      const tag = node.nodeName
      const text = tag === '#text' && !verbatim ? proseText(nodes, index) : node.value
      if (tag === '#text' && !text) continue
      if (++count > 800 || depth > 9) throw new Error('Complex Markdown')
      if (tag === '#text') {
        result.push({ type: 'text', text })
        continue
      }
      if (!node.tagName || /^(script|style|iframe|svg|source|noscript)$/.test(tag)) continue
      const raw = Object.create(null)
      for (const attr of node.attrs) raw[attr.name] = attr.value
      if (tag === 'img') {
        const attrs = imageAttrs(raw, base)
        if (attrs.src && ++images <= MAX_IMAGES) result.push({ name: 'img', attrs, linked: true, hasImage: true })
        else if (attrs.alt) result.push({ type: 'text', text: attrs.alt })
        continue
      }
      const children = convert(node.childNodes, depth + 1, verbatim || tag === 'pre' || tag === 'code')
      const name = tags.has(tag) ? tag : aliases[tag]
      if (typeof name !== 'string') {
        result.push(...children)
        continue
      }
      // Empty anchors and spacing-only paragraphs must not create a line box.
      if (continuous && !verbatim && /^(p|div|a|span|strong|b|em|i)$/.test(name) &&
          children.every(child => child.type === 'text' && !child.text.trim())) {
        if (depth && !blockTag.test(name) && children.length) result.push({ type: 'text', text: ' ' })
        continue
      }
      const attrs = { class: 'h2w__' + tag }
      const align = raw.align || (/text-align:\s*(center|right|left)/i.exec(raw.style) || [])[1]
      if (/^(center|right|left)$/i.test(align)) attrs.class += ' align-' + align.toLowerCase()
      if (tag === 'span' && /^hljs-[\w-]+$/.test(raw.class)) attrs.class += ' ' + raw.class
      if (tag === 'a') {
        if (base && raw.href && raw.href.startsWith('#')) {
          attrs.href = base.replace(/^https:\/\/raw\.githubusercontent\.com\/([^/]+\/[^/]+)\//, 'https://github.com/$1/tree/') + raw.href
        } else {
          const url = resolveUrl(raw.href, base)
          attrs.href = url.replace(/^https:\/\/raw\.githubusercontent\.com\/([^/]+\/[^/]+)\//, 'https://github.com/$1/blob/')
        }
      }
      // Native views in the interactive template do not honor HTML ol.start.
      if (tag === 'ol') {
        const continued = !depth && !result.length && continuedStart != null
        let ordinal = continued ? continuedStart : /^\d+$/.test(raw.start) ? Number(raw.start) : 1
        attrs.start = String(ordinal)
        for (const child of children) {
          if (child.name === 'li') {
            child.ordinal = ordinal++
            child.linked = true
          }
        }
      }
      const item = { name, attrs, children }
      // Images need a native tap target even inside a link or a nested block.
      if (children.some(child => child.hasImage)) item.hasImage = true
      if (attrs.href || children.some(child => child.linked)) item.linked = true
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
        result.push({ name: 'div', linked: !!item.linked, attrs: { class: 'table-scroll' }, children: [item] })
      } else {
        result.push(item)
      }
    }
    return result
  }
  return convert(parseFragment(html).childNodes, 0)
}

export function renderReadmePage(doc, index, base, continuous = false) {
  const page = doc.pages[index]
  const text = doc.source.slice(page.start, page.end)
  try {
    const html = md.render(page.prefix + text, { references: doc.references })
    // Repeated references can expand a few KB of Markdown into megabytes of HTML.
    if (html.length > MAX_HTML_SIZE) return { data: null, plain: text }
    const data = []
    for (const node of richNodes(html, base, page.ordinal, continuous)) {
      const last = data[data.length - 1]
      if (node.language) {
        data.push(node)
      } else if (node.linked) {
        data.push({ linked: true, nodes: [node] })
      } else if (last && !last.language && !last.linked) {
        last.nodes.push(node)
      } else {
        data.push({ nodes: [node] })
      }
    }
    // A section containing only whitespace, comments or link definitions is
    // invisible in Markdown. Rendering its source with pre-wrap adds empty rows.
    if (continuous && !data.length) return { data: [], plain: '' }
    if (data.length) {
      // WXSS cannot target an unqualified :first-child inside rich-text.
      const first = data[0].nodes[0]
      const lastNodes = data[data.length - 1].nodes
      const last = lastNodes[lastNodes.length - 1]
      if (first.attrs && (!continuous || index === 0)) first.attrs.class += ' article-start'
      if (last.attrs && (!continuous || index === doc.pages.length - 1)) last.attrs.class += ' article-end'
      return { data, plain: '' }
    }
  } catch (e) {
    // A malformed or exceptionally dense page must not block the rest of the file.
  }
  return { data: null, plain: text }
}
