import Taro, { Component } from '@tarojs/taro'
import { View, Text, Button, RichText } from '@tarojs/components'
import PropTypes from 'prop-types'
import openMarkdownLink from '../../utils/markdownLink'
import loadReadme from '../../service/readme'
import { createReadmePaginator, renderReadmePage } from '../../utils/readme'
import './readme.less'

function pageImages(parts) {
  const urls = []
  function visit(node) {
    if (node.name === 'img' && !urls.includes(node.attrs.src)) urls.push(node.attrs.src)
    if (node.children) node.children.forEach(visit)
  }
  for (const part of parts || []) part.nodes.forEach(visit)
  return urls
}

// Separate rich-text components cannot collapse adjacent block margins.
function appendParts(previous, parts, doc, index) {
  if (!previous.length || !parts.length) return previous.concat(parts)
  const tail = previous[previous.length - 1]
  const last = tail.nodes[tail.nodes.length - 1]
  const first = parts[0].nodes[0]
  const page = doc.pages[index]
  const sameBlock = last.name === first.name
  const continuedList = first.name === 'ol' && page.ordinal != null
  const continuedText = /^(p|ul|blockquote)$/.test(first.name) &&
    !/\n[ \t\r]*\n$/.test(doc.source.slice(doc.pages[index - 1].start, page.start)) &&
    !/^[ \t\r]*\n/.test(doc.source.slice(page.start, page.end))
  if (!sameBlock || (!continuedList && !continuedText)) return previous.concat(parts)

  // Copy the old tail so Taro can detect its changed class during setState.
  const nodes = tail.nodes.slice()
  nodes[nodes.length - 1] = { ...last, attrs: { ...last.attrs, class: last.attrs.class + ' article-end' } }
  first.attrs.class += ' article-start'
  return previous.slice(0, -1).concat({ ...tail, nodes }, parts)
}

export default class Readme extends Component {
  static propTypes = {
    url: PropTypes.string.isRequired,
    base: PropTypes.string,
    revision: PropTypes.number,
    continuous: PropTypes.bool
  }

  constructor(props) {
    super(props)
    this.state = { status: 'loading', message: '', data: null, plain: '', page: 0, total: 0 }
  }

  componentDidMount() {
    this.load(this.props)
  }

  componentWillReceiveProps(next) {
    this.load(next)
  }

  componentWillUnmount() {
    this.cancel()
  }

  componentDidHide() {
    this.hidden = true
    if (this.pending) this.cancel()
    clearTimeout(this.appendTimer)
  }

  componentDidShow() {
    this.hidden = false
    this.load(this.props)
    this.scheduleAppend()
  }

  cancel() {
    this.target = null
    this.pending = false
    clearTimeout(this.renderTimer)
    clearTimeout(this.appendTimer)
    this.nextSection = null
    if (this.stopRequest) this.stopRequest()
    this.stopRequest = null
    this.document = null
  }

  load({ url, base, revision, continuous = false }) {
    const previous = this.target
    if (previous && previous.url === url && previous.base === base && previous.revision === revision &&
        previous.continuous === continuous) return
    this.cancel()
    if (!url || this.hidden) return
    const target = { url, base, revision, continuous }
    this.target = target
    this.pending = true
    this.setState({ status: 'loading', message: '', data: null, plain: '', page: 0, total: 0 })
    this.stopRequest = loadReadme(url, result => {
      if (this.target !== target) return
      this.stopRequest = null
      if (!result.source) {
        this.pending = false
        this.setState(result)
        return
      }
      const advance = createReadmePaginator(result.source)
      const processBatch = () => {
        if (this.target !== target) return
        try {
          this.document = advance()
          if (!this.document) {
            this.renderTimer = setTimeout(processBatch, 0)
            return
          }
          this.base = base
          if (continuous) {
            this.nextSection = 0
            this.appendSection()
          } else {
            this.showPage(1)
          }
        } catch (error) {
          this.setState({ status: 'error', message: 'README 解析失败' })
        }
        this.pending = false
      }
      this.renderTimer = setTimeout(processBatch, 0)
    })
  }

  retry() {
    if (this.pending) return
    this.cancel()
    this.load(this.props)
  }

  copyCode(index) {
    Taro.setClipboardData({ data: this.state.data[index].code })
  }

  openLink(event) {
    const { src, href } = event.currentTarget.dataset
    if (!src || event.type === 'longpress') {
      if (href) openMarkdownLink(href)
      return
    }
    const urls = pageImages(this.state.data)
    if (!urls.includes(src)) return
    Taro.previewImage({
      current: src,
      urls,
      fail: () => Taro.showToast({ icon: 'none', title: '图片预览失败，请重试' })
    })
  }

  jump() {
    const doc = this.document
    Taro.showModal({
      title: '跳转到指定页',
      editable: true,
      placeholderText: '输入页码（1–' + this.state.total + '）',
      success: res => {
        if (!res.confirm || this.document !== doc) return
        const page = Number(res.content)
        if (Number.isInteger(page) && page >= 1 && page <= this.state.total) {
          this.showPage(page)
        } else {
          Taro.showToast({ icon: 'none', title: '请输入有效页码' })
        }
      }
    })
  }

  // Append after the previous update reaches the view. Returning from an image
  // preview resumes the same document without jumping back to the first section.
  scheduleAppend() {
    clearTimeout(this.appendTimer)
    if (!this.hidden && this.nextSection !== null && this.document) {
      this.appendTimer = setTimeout(() => this.appendSection(), 16)
    }
  }

  appendSection() {
    const doc = this.document
    const index = this.nextSection
    if (!doc || index === null || this.hidden) return
    const content = renderReadmePage(doc, index, this.base, true)
    const parts = content.data || [{
      nodes: [{ name: 'div', attrs: { class: 'readme-raw' }, children: [{ type: 'text', text: content.plain }] }]
    }]
    this.nextSection = index + 1 < doc.pages.length ? index + 1 : null
    const data = index ? appendParts(this.state.data, parts, doc, index) : parts
    this.setState({ status: 'ready', data }, () => {
      if (doc === this.document) this.scheduleAppend()
    })
  }

  showPage(page) {
    const doc = this.document
    if (!doc || page < 1 || page > doc.pages.length || (page === this.state.page && !this.pending)) return
    const scroll = !this.pending && this.state.page > 0
    const content = renderReadmePage(doc, page - 1, this.base)
    this.setState({ ...content, status: 'ready', page, total: doc.pages.length }, () => {
      if (scroll && this.document === doc) Taro.pageScrollTo({ selector: '#readme', duration: 0 })
    })
  }

  render() {
    const { status, message, data, plain, page, total } = this.state
    return (
      <View>
        {status === 'loading' && <View className='message'>正在加载 README…</View>}
        {status === 'empty' && <View className='message'>暂无 README</View>}
        {status === 'error' &&
          <View className='message retry' onClick={this.retry}>{message} · 点击重试</View>}
        {data &&
          <View className='h2w'>
            <import src='./linkedNodes.wxml' />
            {data.map((part, index) => (
              <View key={index} className={part.language ? 'code-block' : 'prose'}>
                {part.language &&
                  <View className='code-bar'>
                    <Text>{part.language}</Text>
                    <Text className='code-copy' onClick={this.copyCode.bind(this, index)}>复制</Text>
                  </View>}
                {part.linked
                  ? <View className='article' onClick={this.openLink}>
                      {/* eslint-disable-next-line react/forbid-elements */}
                      <template is='linkedNodes0' data='{{nodes: part.nodes}}' />
                    </View>
                  : <RichText className='article' nodes={part.nodes} userSelect preview />}
              </View>
            ))}
          </View>}
        {plain && <Text className='plain' selectable>{plain}</Text>}
        {total > 1 &&
          <View className='pager'>
            <Button className={page === 1 ? 'page-button disabled' : 'page-button'} disabled={page === 1} onClick={this.showPage.bind(this, page - 1)}>上一页</Button>
            <Text className='jump' onClick={this.jump}>{page} / {total} · 跳页</Text>
            <Button className={page === total ? 'page-button disabled' : 'page-button'} disabled={page === total} onClick={this.showPage.bind(this, page + 1)}>下一页</Button>
          </View>}
      </View>
    )
  }
}
