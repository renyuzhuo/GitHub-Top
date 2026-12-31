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
    navigationBarTitleText: 'Search'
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
        title: 'Please input content',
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
    this.openResults(item.name)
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
        {
          history.length > 0 &&
          <View className='search-history-bg'>
            <View className='search-history'>
              <SearchHistory items={history} onTagClick={this.onTagClick.bind(this)} />
            </View>
            <View className='clear' onClick={this.clear_history.bind(this)}>Clear All</View>
          </View>
        }
      </ThemePage>
    )
  }
}

export default Index
