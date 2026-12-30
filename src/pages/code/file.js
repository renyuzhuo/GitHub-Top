import Taro, { Component } from '@tarojs/taro'
import { View } from '@tarojs/components'
import { GLOBAL_CONFIG } from '../../constants/globalConfig'
import { base64_decode } from '../../utils/base64'
import Markdown from '../../components/repo/markdown'
import Readme from '../../components/repo/readme'
import ThemePage from '../../components/common/themePage'

import api from '../../service/api'

import './file.less'

class File extends Component {

  config = {
    navigationBarTitleText: 'Code'
  }

  constructor(props) {
    super(props)
    this.state = {
      file: null,
      readmeBase: null,
      url: null
    }
  }

  componentWillReceiveProps (nextProps) {
    console.log(this.props, nextProps)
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

  componentWillUnmount () { }

  componentDidShow () { }

  componentDidHide () { }

  getFile() {
    let that = this
    const { url } = this.state
    Taro.showLoading({title: GLOBAL_CONFIG.LOADING_TEXT})
    api.get(url).then((res)=>{
      that.setState({
        file: res.data
      }, ()=>{
        Taro.setNavigationBarTitle({
          title: that.state.file.name
        })
      })
      Taro.hideLoading()
    })
  }

  render () {
    const { file, url, readmeBase } = this.state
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
