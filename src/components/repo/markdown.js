import Taro, { Component } from '@tarojs/taro'
import PropTypes from 'prop-types'
import { View, Text } from '@tarojs/components'
import { AtActivityIndicator } from 'taro-ui'

import './markdown.less'

import Towxml from '../towxml/main'
import openMarkdownLink from '../../utils/markdownLink'

const render = new Towxml()

// Towxml exposes the tapped element through data-_el, including nested images.
function prepareLinks(node, href) {
  if (node.tag === 'navigator') {
    node.tag = 'view'
    href = node.attr && node.attr.href
  }
  if (href && node.node === 'element') node.linkHref = href
  if (node.child) node.child.forEach(child => prepareLinks(child, href))
  return node
}

export default class Markdown extends Component {
  static propTypes = {
    md: PropTypes.string,
    cache: PropTypes.bool,
    cacheKey: PropTypes.string
  }

  static defaultProps = {
    md: null,
    cache: false,
    cacheKey: null
  }

  constructor(props) {
    super(props)
    this.state = {
      data: null,
      fail: false
    }
  }

  componentDidMount() {
    const { cache, cacheKey } = this.props
    if (cache) {
      let that = this
      Taro.getStorage({
        key: cacheKey,
        complete(res) {
          if (res.data) {
            that.setState({
              fail: false,
              data: prepareLinks(res.data)
            })
          } else {
            that.parseReadme()
          }
        }
      })
    } else {
      this.parseReadme()
    }
  }

  parseReadme() {
    this.setState({
      data: prepareLinks(render.toJson(this.props.md, 'markdown'))
    })
  }

  onTap(e) {
    const node = e.target.dataset && e.target.dataset._el
    if (!node) return
    if (node.linkHref) {
      openMarkdownLink(node.linkHref)
    } else if (node.tag === 'image' && node.attr.src) {
      Taro.previewImage({ urls: [node.attr.src] })
    }
  }

  render() {
    const { data, fail } = this.state
    if (fail) {
      return (
        <View className='fail' onClick={this.parseReadme.bind(this)}>
          <Text className='text'>load failed, try it again?</Text>
        </View>
      )
    }
    return (
      <View>
        {
          data ? (
            <View onClick={this.onTap}>
              <import src='../towxml/entry.wxml' />
              {/* eslint-disable-next-line react/forbid-elements */}
              <template is='entry' data='{{...data}}' />
            </View>
          ) : (
              <View className='loading'>
                <AtActivityIndicator size={20} color='#ef5350' content='loading...' />
              </View>
            )
        }
      </View>
    )
  }
}
