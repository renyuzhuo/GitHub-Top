import Taro, { Component } from '@tarojs/taro'
import { View } from '@tarojs/components'
import ThemePage from '../../components/common/themePage'

import SearchBar from '../../components/search/searchBar'
import SearchHistory from '../../components/search/searchHistory'

import './index.less'

class Index extends Component {

  constructor(props) {
    super(props)
    this.state = {
      focused: true,
      history: []
    }
  }

  config = {
    navigationBarTitleText: '搜索 GitHub'
  }

  componentDidShow() {
    this.focusSearch()
    this.loadHistory()
  }

  componentDidHide() {
    this.blurSearch()
  }

  focusSearch() {
    this.setState({ focused: true })
  }

  blurSearch() {
    this.setState({ focused: false })
  }

  loadHistory() {
    let that = this
    Taro.getStorage({
      key: 'search_history',
      success(res) {
        if (res.data.length > 0) {
          that.setState({
            history: res.data
          })
        }
      }
    })
  }

  updateHistory(value) {
    const { history } = this.state
    for (let item of history) {
      if (value === item) {
        history.splice(history.indexOf(item), 1)
        break
      }
    }
    history.unshift(value)
    let that = this
    Taro.setStorage({
      key: 'search_history',
      data: history,
      success() {
        that.loadHistory()
      }
    })
  }

  async openResults(value) {
    if (this.searching) return
    if (!value) {
      Taro.showToast({
        title: '请输入搜索内容',
        icon: 'none'
      })
      return
    }
    this.searching = true
    try {
      this.updateHistory(value)
      const url = '/pages/search/searchResult?value=' + encodeURI(value)
      if (Taro.getCurrentPages().length >= 10) {
        await Taro.redirectTo({ url })
      } else {
        await Taro.navigateTo({ url })
      }
    } catch (error) {
      Taro.showToast({ title: '打开搜索结果失败，请重试', icon: 'none' })
    } finally {
      this.searching = false
    }
  }

  onClickSearch(e) {
    this.openResults(e.detail.value)
  }

  onTagClick(item) {
    this.openResults(item)
  }

  clear_history() {
    Taro.removeStorage({
      key: 'search_history'
    })
    this.setState({
      history: []
    })
  }

  render() {
    const { history, focused } = this.state
    return (
      <ThemePage layout='content' onSearch={this.focusSearch.bind(this)}>
        <View className='search-bar-fixed'>
          <SearchBar focused={focused} onBlur={this.blurSearch.bind(this)} onClickSearch={this.onClickSearch.bind(this)} />
        </View>
        <View className='search-body'>
          {history.length > 0 &&
            <View className='recent'>
              <View className='section-heading'>
                <View>最近搜索</View>
                <View className='clear' onClick={this.clear_history.bind(this)}>清空</View>
              </View>
              <SearchHistory items={history} onTagClick={this.onTagClick.bind(this)} />
            </View>}
          <View className='section-heading'>搜索示例</View>
          <View className='examples'>
            <View className='example' hoverClass='pressed' onClick={this.openResults.bind(this, 'language:Kotlin')}>
              <View className='example-name'>按编程语言查找</View>
              <View className='example-query'>language:Kotlin</View>
            </View>
            <View className='example' hoverClass='pressed' onClick={this.openResults.bind(this, 'topic:machine-learning')}>
              <View className='example-name'>按项目主题查找</View>
              <View className='example-query'>topic:machine-learning</View>
            </View>
            <View className='example' hoverClass='pressed' onClick={this.openResults.bind(this, 'org:github')}>
              <View className='example-name'>浏览组织仓库</View>
              <View className='example-query'>org:github</View>
            </View>
          </View>
        </View>
      </ThemePage>
    )
  }
}

export default Index
