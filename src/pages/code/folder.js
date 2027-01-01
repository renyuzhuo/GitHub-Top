import Taro, { Component } from '@tarojs/taro'
import { View, Text } from '@tarojs/components'
import ThemePage from '../../components/common/themePage'
import { GLOBAL_CONFIG } from '../../constants/globalConfig'
import ContentListItem from '../../components/account/contentListItem'

import { request, requestError } from '../../service/api'
import { repoName } from '../../service/repository'
import { errorMessage } from '../../utils/feedback'

import './folder.less'

class ContentList extends Component {

  constructor(props) {
    super(props)
    this.state = {
      repo: null,
      path: null,
      name: null,
      error: '',
      dataList: []
    }
  }

  componentWillMount() {
    const { repo, path, name } = this.$router.params
    this.setState({ repo: repoName(repo), path, name })
  }

  componentDidMount() {
    const { repo, name } = this.state
    if (repo) Taro.setNavigationBarTitle({ title: name || repo.split('/')[1] })
    this.getContents()
  }

  config = {
    navigationBarTitleText: 'Code'
  }

  async getContents() {
    const { repo, path } = this.state
    if (!repo) {
      this.setState({ error: '仓库地址无效' })
      return
    }
    let url = '/repos/' + repo + '/contents'
    if (path) {
      url = url + '/' + path
    }
    Taro.showLoading({title: GLOBAL_CONFIG.LOADING_TEXT})
    try {
      const { data } = await request(url)
      if (!Array.isArray(data) || data.some(item => !item || !item.name)) throw requestError('invalid')
      this.setState({ dataList: data, error: '' })
    } catch (error) {
      this.setState({ error: error.code === 'auth' ? '目录加载失败' : errorMessage(error, '目录加载失败') })
    } finally {
      Taro.hideLoading()
    }
  }

  handleItemClick(item) {
    if (item.type === 'dir') {
      Taro.navigateTo({
        url: '/pages/code/folder?repo=' + this.state.repo + '&path=' + item.path + '&name=' + item.name
      })
    } else if (item.type === 'file') {
      Taro.navigateTo({
        url: '/pages/code/file?url=' + item.url
      })
    }
  }

  render () {
    const { dataList, error, repo, path } = this.state
    return (
      <ThemePage layout='content'>
        {repo &&
          <View className='folder_path'>
            <Text className='folder_repo'>{repo}</Text>
            {path && <Text className='folder_location'>{' / ' + path}</Text>}
          </View>}
        {error && <View className='folder_retry' onClick={this.getContents.bind(this)}>{error} · 点击重试</View>}
        {
          dataList.map(item => {
            return (
              <View key={item.path} onClick={this.handleItemClick.bind(this, item)}>
                <ContentListItem item={item} />
              </View>
            )
          })
        }
      </ThemePage>
    )
  }
}

export default ContentList
