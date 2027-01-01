import Taro, { Component } from '@tarojs/taro'
import { View } from '@tarojs/components'
import { AtIcon } from 'taro-ui'
import { isTabPage } from '../../service/tabs'
import { applyWindowTheme, getTheme, THEME_CHANGE } from '../../service/theme'

const SEARCH_PAGE = 'pages/search/index'

export default class ThemePage extends Component {
  static defaultProps = { layout: '', onSearch: () => {} }

  constructor(props) {
    super(props)
    this.state = { nightMode: getTheme().nightMode, tabPage: false }
  }

  componentDidMount() {
    const pages = Taro.getCurrentPages()
    const page = pages[pages.length - 1]
    if (page && isTabPage(page.route)) this.setState({ tabPage: true })
    Taro.eventCenter.on(THEME_CHANGE, this.updateTheme, this)
    applyWindowTheme()
  }

  componentWillUnmount() {
    Taro.eventCenter.off(THEME_CHANGE, this.updateTheme, this)
  }

  static options = { addGlobalClass: true }

  componentDidShow() {
    applyWindowTheme()
  }

  updateTheme({ nightMode }) {
    this.setState({ nightMode })
  }

  async openSearch() {
    if (this.openingSearch) return
    const pages = Taro.getCurrentPages()
    const current = pages[pages.length - 1]
    const previous = pages[pages.length - 2]
    if (current.route === SEARCH_PAGE) {
      this.props.onSearch()
      return
    }
    this.openingSearch = true
    try {
      const results = current.route === 'pages/search/searchResult'
      if (results && previous && previous.route === SEARCH_PAGE) {
        await Taro.navigateBack({ delta: 1 })
      } else if (results && pages.length >= 10) {
        await Taro.redirectTo({ url: '/' + SEARCH_PAGE })
      } else {
        await Taro.navigateTo({ url: '/' + SEARCH_PAGE })
      }
    } catch (error) {
      const title = pages.length >= 10 ? '页面层级已满，请先返回' : '打开搜索失败，请重试'
      Taro.showToast({ title, icon: 'none' })
    } finally {
      this.openingSearch = false
    }
  }

  render() {
    const { nightMode, tabPage } = this.state
    const { layout } = this.props
    return (
      <View className={'theme-page with-search ' + layout + (tabPage ? ' with-tabs' : '') + (nightMode ? ' theme-dark' : '')}>
        {this.props.children}
        <View className='global-search' hoverClass='global-search-pressed'
          aria-role='button' aria-label='Search All GitHub' onClick={this.openSearch}
        >
          <AtIcon value='search' size='24' color='#fff' />
        </View>
      </View>
    )
  }
}
