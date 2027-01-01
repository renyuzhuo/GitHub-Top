// Exercise the Taro page without network, a real account or the WeChat runtime.
const assert = require('node:assert/strict')
const test = require('node:test')
const babel = require('babel-core')
const path = require('node:path')

function load(file, modules) {
  const { code } = babel.transformFileSync(path.resolve(__dirname, '..', file), {
    babelrc: false,
    plugins: ['transform-class-properties', 'transform-object-rest-spread',
      'transform-react-jsx', 'transform-es2015-modules-commonjs']
  })
  const exports = {}
  new Function('require', 'exports', code)(name => modules[name], exports)
  return exports
}

const readme = load('src/utils/readme.js', {
  '../components/towxml/main': require('../src/components/towxml/main'),
  '../components/towxml/lib/parse5': require('../src/components/towxml/lib/parse5')
})

const { paginateReadme, renderReadmePage } = readme
test('keep ordinary prose and code intact and expose nested links for tapping', () => {
  const doc = paginateReadme('Intro\n\n- **[docs](docs/start.md)**\n\n[![badge](badge.png)](https://example.org)\n\n```js\nfoo()\n```')
  const { data } = renderReadmePage(doc, 0, 'https://raw.githubusercontent.com/o/r/main/')
  assert.equal(data[0].linked, undefined)
  assert.equal(data[1].linked, true)
  let node = data[1].nodes[0]
  while (!node.attrs.href) node = node.children.find(child => child.linked)
  assert.equal(node.attrs.href, 'https://github.com/o/r/blob/main/docs/start.md')
  assert.equal(data[2].nodes[0].children[0].children[0].name, 'img')
  assert.equal(data[3].code, 'foo()')
})

const repository = load('src/service/repository.js', {
  './config': { baseUrl: 'https://api.github.com' }
})
const files = load('src/utils/fileTarget.js', { '../service/repository': repository })

function click(href) {
  let result
  const open = load('src/utils/markdownLink.js', {
    '@tarojs/taro': {
      navigateTo: options => { result = options.url },
      setClipboardData: options => { result = options.data },
      showToast: () => { result = 'toast' }
    },
    './fileTarget': files,
    '../service/repository': repository
  }).default
  open(href)
  return result
}

function file(href) {
  const route = click(href)
  assert.ok(route.startsWith('/pages/code/file?'))
  const params = Object.fromEntries(route.split('?')[1].split('&').map(pair => pair.split('=')))
  return files.fileTarget(params)
}

test('open repository, user and issue pages without forwarding query parameters', () => {
  assert.equal(click('https://github.com/o/r/'), '/pages/repo/repo?url=https://api.github.com/repos/o/r')
  assert.equal(click('https://github.com/Octo-Cat?tab=repositories'), '/pages/account/developerInfo?username=Octo-Cat')
  assert.equal(click('https://github.com/o/r/issues/'), '/pages/issue/issues?url=/repos/o/r/issues')
  assert.equal(click('https://github.com/o/r/issues/123?x=2#issuecomment-1'), '/pages/issue/issueDetail?url=/repos/o/r/issues/123')
})

test('follow relative document links on the same revision', () => {
  const target = file('https://github.com/o/r/blob/feat%2Fa/docs/中文%20指南.md#intro')
  assert.equal(target.name, '中文 指南.md')
  const doc = paginateReadme('[next](../guide/next.markdown)')
  const { data } = renderReadmePage(doc, 0, target.readmeBase)
  const next = file(data[0].nodes[0].children[0].attrs.href)
  assert.equal(next.url, '/repos/o/r/contents/guide/next.markdown?ref=feat%2Fa')
  assert.equal(next.readmeBase, 'https://raw.githubusercontent.com/o/r/feat%2Fa/guide/next.markdown')
})

test('handle raw links, source code, images and existing folder navigation', () => {
  const source = file('https://raw.githubusercontent.com/o/r/refs/heads/main/src/a%26b.js#L4')
  assert.equal(source.url, '/repos/o/r/contents/src/a%26b.js?ref=main')
  assert.equal(source.readmeBase, null)
  assert.equal(file('https://github.com/o/r/raw/v1/img.png').image, 'https://raw.githubusercontent.com/o/r/v1/img.png')
  assert.equal(files.fileTarget({ url: 'https://api.github.com/repos/o/r/contents/doc.md' }).url,
    '/repos/o/r/contents/doc.md?ref=HEAD')
})

test('keep unrecognized destinations out of native routes', () => {
  for (const href of ['https://github.com.example.org/o/r', 'https://github.com/settings',
    'https://github.com/o/r/issues/0', 'https://github.com/o/r/blob/main/%2E%2E/file',
    'https://github.com/o/r/blob/main/%zz', 'https://github.com@evil.org/o/r']) {
    assert.equal(click(href), href)
  }
  assert.equal(click('javascript:alert(1)'), 'toast')
  assert.equal(files.fileTarget({ repo: 'o/r', path: '..%2Fx', ref: 'main' }), null)
})

test('file page supports retry, empty text and binary fallback', async () => {
  const replies = [null, 'hello 世界', '', 'a\0b']
  const File = load('src/pages/code/file.js', {
    '@tarojs/taro': { Component: class {
      setState(change) { Object.assign(this.state, change) }
    } },
    '../../service/api': { async baseOptions() {
      const data = replies.shift()
      if (data === null) throw Error('offline')
      return { data, statusCode: 200 }
    } }
  }).default
  const page = new File()
  await page.getFile()
  assert.ok(page.state.error)
  await page.getFile()
  assert.equal(page.state.error, '')
  assert.equal(page.state.text, 'hello 世界')
  await page.getFile()
  assert.equal(page.state.message, '文件为空')
  await page.getFile()
  assert.match(page.state.message, /二进制/)
})

test('paginate long documents in batches while retaining late references', () => {
  const { createReadmePaginator } = readme
  const source = '[go][end]\n\n' + 'hello\n'.repeat(15000) + '\n[end]: https://github.com/o/r'
  const advance = createReadmePaginator(source)
  assert.equal(advance(), null)
  let doc
  do { doc = advance() } while (!doc)
  assert.equal(doc.pages.map(p => source.slice(p.start, p.end)).join(''), source)
  assert.equal(renderReadmePage(doc, 0).data[0].linked, true)
})

test('deduplicate, cancel stale loads, retry transient failures and bound stalled requests', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const requests = []
  const api = { baseOptions({ url }) {
    const item = { url }
    const result = new Promise(resolve => { item.resolve = resolve })
    result.abort = () => { item.aborted = true; throw Error("unsupported") }
    requests.push(item)
    return result
  } }
  const service = load('src/service/readme.js', { './api': api })
  const Readme = load('src/components/repo/readme.js', {
    '@tarojs/taro': { Component: class {
      constructor(props) { this.props = props }
      setState(change) { Object.assign(this.state, change) }
    } },
    'prop-types': require('prop-types'),
    '../../service/readme': service,
    '../../utils/readme': readme
  }).default
  const page = new Readme({ url: '/repos/o/r/readme' })
  page.componentDidMount()
  page.componentDidShow()
  page.componentWillReceiveProps({ ...page.props })
  t.mock.timers.tick(100)
  assert.equal(requests.length, 1)
  page.componentDidHide()
  assert.ok(requests[0].aborted)
  page.componentDidShow()
  t.mock.timers.tick(100)
  requests[0].resolve({ statusCode: 200, data: 'stale' })
  requests[1].resolve({ statusCode: 503 })
  await Promise.resolve()
  t.mock.timers.tick(501)
  assert.equal(requests.length, 3)
  requests[2].resolve({ statusCode: 200, data: '# title' })
  await Promise.resolve()
  t.mock.timers.tick(1)
  assert.equal(page.state.status, 'ready')
  assert.equal(page.document.source, '# title')
  page.componentDidHide()
  page.componentDidShow()
  t.mock.timers.tick(100)
  assert.equal(requests.length, 3)
  page.componentWillReceiveProps({ ...page.props, revision: 2 })
  for (const delay of [100, 11000, 500, 11000]) t.mock.timers.tick(delay)
  assert.equal(page.state.status, 'error')
  assert.ok(requests[4].aborted)
  page.retry()
  t.mock.timers.tick(100)
  requests[5].resolve({ statusCode: 404 })
  await Promise.resolve()
  assert.equal(page.state.status, 'empty')
  page.componentWillUnmount()
})

function renderedText(node) {
  if (node.type === 'text') return node.text
  if (node.name === 'img') return node.attrs.alt || ''
  if (node.name === 'br') return '\n'
  return node.children.map(renderedText).join('')
}

test('linked lists and blockquotes omit formatting whitespace between blocks', () => {
  const doc = paginateReadme('- [one](one.md)\n- [two](two.md)\n\n> [first](first.md)\n>\n> second')
  const { data } = renderReadmePage(doc, 0, 'https://raw.githubusercontent.com/o/r/main/')
  const [list, quote] = data.flatMap(part => part.nodes)
  assert.deepEqual(list.children.map(renderedText), ['one', 'two'])
  assert.deepEqual(quote.children.map(renderedText), ['first', 'second'])
})

test('linked prose wraps naturally, keeps spaces between links and breaks only once at br', () => {
  const doc = paginateReadme('Start\nwith [one](one.md) [two](two.md)  \nnext<br>last')
  const { data } = renderReadmePage(doc, 0, 'https://raw.githubusercontent.com/o/r/main/')
  const paragraph = data[0].nodes[0]
  assert.equal(renderedText(paragraph), 'Start with one two\nnext\nlast')
  assert.equal(paragraph.children.filter(node => node.name === 'br').length, 2)
})

test('code keeps indentation and intentional blank lines after linked prose', () => {
  const code = 'function demo() {\n\n  return 1\n}'
  const doc = paginateReadme('[demo](demo.js)\n\n```js\n' + code + '\n```')
  const { data } = renderReadmePage(doc, 0, 'https://raw.githubusercontent.com/o/r/main/')
  assert.equal(data[1].code, code)
  assert.equal(renderedText(data[1].nodes[0]), code + '\n')
})

test('long linked lists have one item per entry across page boundaries', () => {
  const labels = Array.from({ length: 420 }, (_, i) => 'entry-' + i)
  const doc = paginateReadme(labels.map(label => '- [' + label + '](guide.md)').join('\n'))
  assert.ok(doc.pages.length > 1)
  const entries = doc.pages.flatMap((page, index) => {
    const { data } = renderReadmePage(doc, index, 'https://raw.githubusercontent.com/o/r/main/')
    return data.flatMap(part => part.nodes.flatMap(list => list.children.map(renderedText)))
  })
  assert.deepEqual(entries, labels)
})

test('longer README pages fit regular prose and short lines without losing content', () => {
  for (const source of ['正文'.repeat(2200), 'short line\n'.repeat(170)]) {
    const doc = paginateReadme(source)
    assert.equal(doc.pages.length, 1)
    assert.ok(renderReadmePage(doc, 0, '').data)
  }
  const source = 'a'.repeat(4499) + '🌱' + 'b'.repeat(5000)
  const { pages } = paginateReadme(source)
  assert.equal(pages[0].end, 4499)
  assert.equal(pages.map(page => source.slice(page.start, page.end)).join(''), source)
})

test('longer pages keep code fences, table headers and image limits', () => {
  const code = paginateReadme('```js\n' + 'const example = 123\n'.repeat(410) + '```')
  assert.equal(code.pages[1].prefix, '```js\n')
  const header = '| A | B |\n| --- | --- |\n'
  const table = paginateReadme(header + '| 1 | 2 |\n'.repeat(65))
  assert.equal(table.pages[1].prefix, header)
  const images = paginateReadme('![badge](https://example.org/badge.png)\n'.repeat(13))
  assert.equal(images.pages.length, 2)
})

test('only the final partial README page merges, including the two-page case', () => {
  for (const [size, lengths] of [[4501, [4501]], [8999, [8999]], [9000, [4500, 4500]],
    [9001, [4500, 4501]], [13499, [4500, 8999]]]) {
    const source = 'x'.repeat(size)
    const { pages } = paginateReadme(source)
    assert.deepEqual(pages.map(p => p.end - p.start), lengths)
    assert.equal(pages.map(p => source.slice(p.start, p.end)).join(''), source)
  }
  assert.equal(paginateReadme('line\n'.repeat(181)).pages.length, 1)
  assert.equal(paginateReadme('line\n'.repeat(360)).pages.length, 2)
})

test('merged code keeps a single fence and dense lists retain rich rendering', () => {
  const body = 'const a = 1\n'.repeat(230)
  const code = paginateReadme('```js\n' + body + '```')
  assert.equal(code.pages.length, 1)
  assert.equal(renderReadmePage(code, 0, '').data[0].code, body.trimEnd())
  const list = paginateReadme('- [a](b)\n'.repeat(300))
  assert.equal(list.pages.length, 2)
  list.pages.forEach((_, index) => assert.ok(renderReadmePage(list, index, '').data))
})

function previewFixture() {
  const previews = []
  const links = []
  const Readme = load('src/components/repo/readme.js', {
    '@tarojs/taro': {
      Component: class {
        setState(change, done) {
          Object.assign(this.state, change)
          if (done) done()
        }
      },
      pageScrollTo() {},
      previewImage({ current, urls }) {
        previews.push({ current, urls: [...urls] })
        return Promise.resolve()
      }
    },
    'prop-types': require('prop-types'),
    '../../utils/markdownLink': href => links.push(href),
    '../../utils/readme': readme
  }).default
  const page = new Readme({})
  const base = 'https://raw.githubusercontent.com/o/r/main/'
  const first = '![first](one.png)\n\n- [![linked](two.png)](https://example.org)\n- ![duplicate](one.png)\n\n[docs](guide.md)\n'
  const second = '<img src="three.png" alt="last">'
  page.base = base
  page.document = {
    source: first + second,
    references: {},
    pages: [{ start: 0, end: first.length, prefix: '' }, { start: first.length, end: first.length + second.length, prefix: '' }]
  }
  page.showPage(1)
  const press = (dataset, type = 'tap') => page.openLink({ type, currentTarget: { dataset } })
  return { page, press, previews, links, base }
}

test('preview starts at the tapped image and lists unique images from only the current page', async () => {
  const { page, press, previews, links, base } = previewFixture()
  const first = base + 'one.png'
  const linked = base + 'two.png'
  const last = base + 'three.png'
  await press({ src: linked, href: 'https://example.org' })
  page.showPage(2)
  await press({ src: last })
  page.showPage(1)
  await press({ src: first })
  assert.deepEqual(previews, [
    { current: linked, urls: [first, linked] },
    { current: last, urls: [last] },
    { current: first, urls: [first, linked] }
  ])
  assert.deepEqual(links, [])
})

test('long-pressing linked images and tapping text links still opens their destinations', async () => {
  const { press, previews, links, base } = previewFixture()
  const href = 'https://example.org'
  const guide = 'https://github.com/o/r/blob/main/guide.md'
  await press({ src: base + 'two.png', href }, 'longpress')
  await press({ href: guide })
  assert.deepEqual(links, [href, guide])
  assert.deepEqual(previews, [])
})

test('full-page README uses the repository endpoint and preserves the branch for relative links', () => {
  const params = { readme: '1', repo: 'o/r', ref: 'docs%2Fv2' }
  assert.deepEqual(files.fileTarget(params), {
    name: 'README',
    url: '/repos/o/r/readme',
    readmeBase: 'https://raw.githubusercontent.com/o/r/docs%2Fv2/'
  })
  assert.equal(files.fileTarget({ ...params, repo: 'https://example.org/r' }), null)
  assert.equal(files.fileTarget({ ...params, ref: '..%2Fmain' }), null)
})

function longReader(t, mode, input) {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const base = 'https://raw.githubusercontent.com/o/r/main/'
  const paragraphs = Array.from({ length: 24 }, (_, i) => 'section-' + i + ' ' + 'x'.repeat(950))
  const source = input || ['![first](first.png)', ...paragraphs, '```js\nrun()\n```', '![last](last.png)'].join('\n\n')
  const scrolls = []
  const copies = []
  const previews = []
  const lengths = []
  const Readme = load('src/components/repo/readme.js', {
    '@tarojs/taro': {
      Component: class {
        constructor(props) { this.props = props }
        setState(change, done) {
          Object.assign(this.state, change)
          if (this.state.data) lengths.push(this.state.data.length)
          if (done) done()
        }
      },
      pageScrollTo(options) { scrolls.push(options) },
      setClipboardData({ data }) { copies.push(data) },
      previewImage({ current, urls }) { previews.push({ current, urls }) }
    },
    'prop-types': require('prop-types'),
    '../../service/readme': (url, complete) => {
      const timer = setTimeout(() => complete({ source }), 1)
      return () => clearTimeout(timer)
    },
    '../../utils/readme': readme
  }).default
  const page = new Readme({ url: '/repos/o/r/readme', base, ...mode })
  page.componentDidMount()
  for (let i = 0; i < 40; i++) t.mock.timers.tick(50)
  assert.equal(page.state.status, 'ready')
  return { page, base, paragraphs, copies, previews, scrolls, lengths }
}

test('continuous README appends the complete document in order without scrolling or paging', t => {
  const { page, base, paragraphs, copies, previews, scrolls, lengths } = longReader(t, { continuous: true })
  assert.equal(page.state.total, 0)
  assert.ok(lengths[0] > 0 && lengths[0] < lengths.at(-1))
  const parts = page.state.data
  const text = parts.flatMap(part => part.nodes.map(renderedText)).filter(value => value.startsWith('section-'))
  assert.deepEqual(text, paragraphs)
  page.copyCode(parts.findIndex(part => part.language))
  assert.deepEqual(copies, ['run()'])
  page.openLink({ type: 'tap', currentTarget: { dataset: { src: base + 'last.png' } } })
  assert.deepEqual(previews, [{ current: base + 'last.png', urls: [base + 'first.png', base + 'last.png'] }])
  assert.deepEqual(scrolls, [])
  page.componentWillUnmount()
})

test('embedded README still shows only one page at a time by default', t => {
  const { page, scrolls } = longReader(t)
  assert.ok(page.state.total > 1)
  assert.equal(page.state.page, 1)
  assert.ok(!page.state.data.some(part => part.language))
  page.showPage(page.state.total)
  assert.ok(page.state.data.some(part => part.code === 'run()'))
  assert.equal(scrolls.length, 1)
  page.componentWillUnmount()
})

function orderedLists(doc) {
  return doc.pages.flatMap((_, index) => {
    const { data } = renderReadmePage(doc, index, 'https://raw.githubusercontent.com/o/r/main/', true)
    assert.ok(data, 'section ' + index + ' should render as Markdown')
    return data.flatMap(part => part.nodes.filter(node => node.name === 'ol'))
  })
}

function ordinals(list) {
  return list.children.filter(child => child.name === 'li').map(item => item.ordinal)
}

test('continuous reading numbers all 420 linked items across sections even with repeated 1. markers', () => {
  const rows = Array.from({ length: 420 }, (_, i) => '1. [entry-' + i + '](guide.md)')
  const doc = paginateReadme(rows.join('\n'))
  assert.ok(doc.pages.length > 1)
  assert.deepEqual(orderedLists(doc).flatMap(ordinals), rows.map((_, i) => i + 1))
})

test('ordered lists honor a non-default start across sections and reset after a heading', () => {
  const rows = Array.from({ length: 400 }, (_, i) => (i ? '1' : '7') + '. item-' + i)
  const doc = paginateReadme(rows.join('\n') + '\n\n## Next\n\n1. new\n1. again')
  assert.ok(doc.pages.length > 1)
  const lists = orderedLists(doc)
  assert.deepEqual(ordinals(lists.pop()), [1, 2])
  assert.deepEqual(lists.flatMap(ordinals), rows.map((_, i) => i + 7))
})

test('nested lists have independent counters and fenced code cannot add list items', () => {
  const doc = paginateReadme('7. parent\n   1. [nested](a.md)\n   1. child\n1. sibling\n\n```md\n1. example\n2. example\n```\n\n1. fresh')
  const lists = orderedLists(doc)
  assert.deepEqual(lists.map(ordinals), [[7, 8], [1]])
  const nested = lists[0].children[0].children.find(node => node.name === 'ol')
  assert.deepEqual(ordinals(nested), [1, 2])
})

test('continuous lists do not add paragraph margins at the 180th item', t => {
  const source = '1. [item](guide.md)\n'.repeat(420)
  const { page } = longReader(t, { continuous: true }, source)
  const lists = page.state.data.flatMap(part => part.nodes)
  assert.equal(lists[0].children.at(-1).ordinal, 180)
  assert.equal(lists[1].children[0].ordinal, 181)
  assert.match(lists[0].attrs.class, /article-end/)
  assert.match(lists[1].attrs.class, /article-start/)
  assert.equal(lists.flatMap(ordinals).length, 420)
})

test('continuous prose suppresses only artificial gaps, keeping separate paragraphs', t => {
  const source = 'a'.repeat(9000) + '\n\n' + 'b'.repeat(9000)
  const { page } = longReader(t, { continuous: true }, source)
  const nodes = page.state.data.flatMap(part => part.nodes)
  assert.equal(nodes.map(renderedText).join(''), source.replace(/\n/g, ''))
  assert.match(nodes[0].attrs.class, /article-end/)
  assert.match(nodes[1].attrs.class, /article-start/)
  assert.doesNotMatch(nodes[1].attrs.class, /article-end/)
  assert.doesNotMatch(nodes[2].attrs.class, /article-start/)
})

test('empty continuous sections and empty HTML wrappers leave no rows', t => {
  const source = 'first\n\n' + '\n'.repeat(650) +
    '<p></p>\n<p>&nbsp;</p>\n<p><a id="anchor"></a></p>\n\nlast<br>line\n\n```\na\n\nb\n```'
  const { page } = longReader(t, { continuous: true }, source)
  const nodes = page.state.data.flatMap(part => part.nodes)
  assert.deepEqual(nodes.map(renderedText), ['first', 'last\nline', 'a\n\nb\n'])
})
