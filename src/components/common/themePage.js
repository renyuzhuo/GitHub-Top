import Taro, { Component } from '@tarojs/taro'
import { View } from '@tarojs/components'
import { applyWindowTheme, getTheme, THEME_CHANGE } from '../../service/theme'

export default class ThemePage extends Component {
  static defaultProps = { layout: '' }

  constructor(props) {
    super(props)
    this.state = { nightMode: getTheme().nightMode }
  }

  componentDidMount() {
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

  render() {
    const { nightMode } = this.state
    const { layout } = this.props
    return (
      <View className={'theme-page ' + layout + (nightMode ? ' theme-dark' : '')}>
        {this.props.children}
      </View>
    )
  }
}
