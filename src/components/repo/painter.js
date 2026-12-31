import Taro, { Component } from '@tarojs/taro'
import PropTypes from 'prop-types'
import { View } from '@tarojs/components'

import './painter.less'

const ALBUM = 'scope.writePhotosAlbum'

export default class Painter extends Component {
  static propTypes = {
    data: PropTypes.object,
    save: PropTypes.bool,
    onPainterFinished: PropTypes.func
  }

  static defaultProps = {
    data: null,
    save: false,
    onPainterFinished: () => {}
  }

  componentDidMount() {
    if (this.props.data && !this.handled) {
      this.drawTimer = setTimeout(() => this.onImgErr(), 15000)
    }
  }

  componentWillUnmount() {
    this.disposed = true
    clearTimeout(this.drawTimer)
    if (!this.handled && this.props.data) Taro.hideLoading()
  }

  config = {
    usingComponents: {
      'painter': '../painter/painter'
    }
  }

  onImgOK(event) {
    return this.handleResult(event && event.detail && event.detail.path)
  }

  onImgErr() {
    return this.handleResult()
  }

  async allowAlbum() {
    const { authSetting } = await Taro.getSetting()
    if (this.disposed) return false
    if (authSetting[ALBUM] === true) return true
    if (authSetting[ALBUM] === undefined) {
      await Taro.authorize({ scope: ALBUM })
      return true
    }
    const { confirm } = await Taro.showModal({
      title: '需要相册权限',
      content: '要保存海报，请在设置中允许写入相册。',
      confirmText: '去设置',
      confirmColor: '#ef5350'
    })
    if (!confirm || this.disposed) return false
    const settings = await Taro.openSetting()
    return settings.authSetting[ALBUM] === true
  }

  async handleResult(filePath) {
    // RepoDetail mounts a new Painter for each save. Ignore late redraw events.
    if (this.handled || this.disposed) return
    this.handled = true
    clearTimeout(this.drawTimer)
    Taro.hideLoading()
    try {
      if (typeof filePath !== 'string' || !filePath.trim()) {
        Taro.showToast({ title: '海报生成失败，请重试', icon: 'none' })
        return
      }
      if (!this.props.data || this.props.save !== true || !(await this.allowAlbum()) || this.disposed) return
      await Taro.saveImageToPhotosAlbum({ filePath })
      if (!this.disposed) Taro.showToast({ title: '已保存到相册', icon: 'success' })
    } catch (error) {
      if (!this.disposed && !/cancel/i.test(error && error.errMsg)) {
        const denied = /deny|denied/i.test(error && error.errMsg)
        Taro.showToast({ title: denied ? '未获相册权限，海报未保存' : '海报保存失败，请重试', icon: 'none' })
      }
    } finally {
      if (!this.disposed) this.props.onPainterFinished()
    }
  }

  render() {
    const { data } = this.props
    if (!data) return <View />
    return (
      <View>
        <painter palette={data} dirty onImgOK={this.onImgOK} onImgErr={this.onImgErr} />
      </View>
    )
  }
}
