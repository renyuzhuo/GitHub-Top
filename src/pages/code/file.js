import Taro, { Component } from '@tarojs/taro'
import { View } from '@tarojs/components'
import { GLOBAL_CONFIG } from '../../constants/globalConfig'
import { base64_decode } from '../../utils/base64'
import Markdown from '../../components/repo/markdown'
import Readme from '../../components/repo/readme'
import ThemePage from '../../components/common/themePage'

import { request, requestError } from '../../service/api'
import { errorMessage } from '../../utils/feedback'

import './file.less'

class File extends Component {

  constructor(props) {
    super(props)
    this.state = {
      file: null,
      error: '',
      readmeBase: null,
      url: null
    }
  }

  componentWillMount() {
    const { url } = this.$router.params
    const match = /^(?:https:\/\/api\.github\.com)?\/repos\/([\w.-]+\/[\w.-]+)\/contents\/((?:[^?#]*\/)?)(readme(?:\.[\w.-]+)?)(?:\?|$)/i.exec(url)
    this.setState({
      url,
      readmeBase: match ? 'https://raw.githubusercontent.com/' + match[1] + '/HEAD/' + match[2] : null
    })
  }

  componentDidMount() {
    if (this.state.readmeBase) {
      Taro.setNavigationBarTitle({ title: this.state.url.split('?')[0].split('/').pop() })
    } else {
      this.getFile()
    }
  }

  config = {
    navigationBarTitleText: 'Code'
  }

  async getFile() {
    const { url } = this.state
    Taro.showLoading({title: GLOBAL_CONFIG.LOADING_TEXT})
    try {
      const { data } = await request(url)
      if (!data || !data.name || typeof data.content !== 'string') throw requestError('invalid')
      this.setState({ file: data, error: '' })
      Taro.setNavigationBarTitle({ title: data.name })
    } catch (error) {
      this.setState({ error: error.code === 'auth' ? '文件加载失败' : errorMessage(error, '文件加载失败') })
    } finally {
      Taro.hideLoading()
    }
  }

  render () {
    const { file, url, readmeBase, error } = this.state
    if (readmeBase) {
      return (
        <ThemePage>
          <View id='readme' className='readme-file'>
            <Readme url={url} base={readmeBase} />
          </View>
        </ThemePage>
      )
    }
    // Taro 1 must finish generating the README component ID even when file is null.
    const md = file && file.content ? base64_decode(file.content) : ''
    return (
      <ThemePage layout='content'>
        {error && <View onClick={this.getFile.bind(this)}>{error} · 点击重试</View>}
        {
          md.length > 0 &&
          <View className='markdown'>
            <View className='md'>
              <Markdown md={md} />
            </View>
          </View>
        }
      </ThemePage>
    )
  }
}

export default File
