import Taro, { Component } from '@tarojs/taro'
import { View, Text, Image } from '@tarojs/components'
import Readme from '../../components/repo/readme'
import ThemePage from '../../components/common/themePage'
import api from '../../service/api'
import { fileTarget } from '../../utils/fileTarget'

import './file.less'

class File extends Component {
  constructor(props) {
    super(props)
    this.state = { url: null, name: '', readmeBase: null, image: null, text: '', message: '', error: '' }
  }

  componentWillMount() {
    this.setState(fileTarget(this.$router.params) || { message: '文件地址无效' })
  }

  componentDidMount() {
    const { url, name, readmeBase, image } = this.state
    if (!url) return
    Taro.setNavigationBarTitle({ title: name })
    if (!readmeBase && !image) this.getFile()
  }

  config = {
    navigationBarTitleText: 'Code'
  }

  async getFile() {
    if (/\.(?:pdf|zip|gz|rar|7z|xz|tar|woff2?|ttf|otf|mp[34]|webm|mov|avi|exe|dmg|apk|bin|wasm|docx?|xlsx?|pptx?)$/i.test(this.state.name)) {
      this.setState({ message: '暂不支持预览此文件类型' })
      return
    }
    this.setState({ message: '正在加载文件…', error: '' })
    try {
      const { data, statusCode } = await api.baseOptions({ url: this.state.url, raw: true, auth: 'optional' })
      if (statusCode === 404) {
        this.setState({ message: '', error: '文件不存在或无权访问' })
      } else if (statusCode !== 200 || typeof data !== 'string') {
        this.setState({ message: '', error: '文件加载失败' })
      } else if (data.includes('\0') || data.length > 200000) {
        this.setState({ message: '暂不支持预览二进制文件或超大文本' })
      } else {
        this.setState({ text: data, message: data ? '' : '文件为空' })
      }
    } catch (error) {
      this.setState({ message: '', error: '文件加载失败' })
    }
  }

  imageFailed() {
    this.setState({ message: '图片加载失败' })
  }

  render() {
    const { url, readmeBase, image, text, message, error } = this.state
    if (readmeBase) {
      return (
        <ThemePage>
          <View id='readme' className='readme-file'>
            <Readme url={url} base={readmeBase} continuous />
          </View>
        </ThemePage>
      )
    }
    return (
      <ThemePage layout='content'>
        {message && <View>{message}</View>}
        {error && <View onClick={this.getFile}>{error} · 点击重试</View>}
        {image && !message && <Image className='file-image' src={image} mode='widthFix' onError={this.imageFailed} />}
        {text && <Text className='file-text' selectable>{text}</Text>}
      </ThemePage>
    )
  }
}

export default File
