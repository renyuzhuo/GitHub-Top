import Taro, { Component } from '@tarojs/taro'
import { View, Text, Button, RichText } from '@tarojs/components'
import PropTypes from 'prop-types'
import api from '../../service/api'
import { paginateReadme, renderReadmePage } from '../../utils/readme'
import './readme.less'

export default class Readme extends Component {
  static propTypes = {
    url: PropTypes.string.isRequired,
    base: PropTypes.string,
    revision: PropTypes.number
  }

  constructor(props) {
    super(props)
    this.state = { status: 'loading', data: null, plain: '', page: 0, total: 0 }
  }

  componentDidMount() {
    this.load(this.props)
  }

  componentWillReceiveProps(next) {
    if (next.url !== this.props.url || next.base !== this.props.base || next.revision !== this.props.revision) {
      this.load(next)
    }
  }

  componentWillUnmount() {
    this.cancel()
  }

  cancel() {
    const task = this.request
    this.request = null
    this.document = null
    if (task && task.abort) task.abort()
  }

  load({ url, base }) {
    this.cancel()
    this.setState({ status: 'loading', data: null, plain: '', page: 0, total: 0 })
    const task = api.baseOptions({ url, raw: true, auth: 'optional' })
    this.request = task
    task.then(res => {
      if (this.request !== task) return
      const valid = res.statusCode === 200 && typeof res.data === 'string'
      if (res.statusCode === 404 || (valid && !res.data.trim())) {
        this.setState({ status: 'empty' })
      } else if (valid) {
        this.document = paginateReadme(res.data)
        this.base = base
        this.showPage(1)
      } else {
        this.setState({ status: 'error' })
      }
      this.request = null
    }).catch(() => {
      if (this.request !== task) return
      this.request = null
      this.setState({ status: 'error' })
    })
  }

  retry() {
    this.load(this.props)
  }

  copyCode(index) {
    Taro.setClipboardData({ data: this.state.data[index].code })
  }

  onItemClick(event) {
    const { node } = event.detail
    if (node && node.name === 'a' && node.attrs.href) {
      Taro.setClipboardData({ data: node.attrs.href })
    }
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

  showPage(page) {
    const doc = this.document
    if (!doc || page < 1 || page > doc.pages.length || page === this.state.page) return
    const scroll = this.state.page > 0
    const content = renderReadmePage(doc, page - 1, this.base)
    this.setState({ ...content, status: 'ready', page, total: doc.pages.length }, () => {
      if (scroll && this.document === doc) Taro.pageScrollTo({ selector: '#readme', duration: 0 })
    })
  }

  render() {
    const { status, data, plain, page, total } = this.state
    return (
      <View>
        {status === 'loading' && <View className='message'>正在加载 README…</View>}
        {status === 'empty' && <View className='message'>暂无 README</View>}
        {status === 'error' &&
          <View className='message retry' onClick={this.retry}>README 加载失败，点击重试</View>}
        {data &&
          <View className='h2w'>
            {data.map((part, index) => (
              <View key={index} className={part.language ? 'code-block' : 'prose'}>
                {part.language &&
                  <View className='code-bar'>
                    <Text>{part.language}</Text>
                    <Text className='code-copy' onClick={this.copyCode.bind(this, index)}>复制</Text>
                  </View>}
                <RichText className='article' nodes={part.nodes} userSelect preview onItemClick={this.onItemClick} />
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
