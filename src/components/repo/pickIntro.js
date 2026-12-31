import Taro, { Component } from '@tarojs/taro'
import { View, Text } from '@tarojs/components'
import './pickIntro.less'

function normalize(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : ''
}

export default class PickIntro extends Component {
  static defaultProps = { pick: null, shownDescription: '' }
  static options = { addGlobalClass: true }

  render() {
    const { pick, shownDescription } = this.props
    if (!pick || !pick.full_name) return <View />

    // Older Issues often repeat the short repository name and its GitHub description.
    const shown = [pick.full_name, pick.full_name.split('/')[1], shownDescription].map(normalize)
    const title = shown.includes(normalize(pick.title)) ? '' : pick.title
    const description = shown.concat(normalize(title)).includes(normalize(pick.description)) ? '' : pick.description
    const day = pick.publishedAt && pick.publishedAt.slice(0, 10)
    const tags = (pick.tags || []).join(' · ')
    if (!title && !description && !pick.why && !pick.limit && !tags) return <View />

    return (
      <View className='pick-intro'>
        {title && <Text className='pick-intro-title'>{title}</Text>}
        {description && <Text className='pick-intro-description'>{description}</Text>}
        {pick.why &&
          <View className='pick-intro-note'>
            <Text className='pick-intro-label'>推荐理由</Text>
            <Text className='pick-intro-content'>{pick.why}</Text>
          </View>}
        {pick.limit &&
          <View className='pick-intro-note'>
            <Text className='pick-intro-label'>使用限制</Text>
            <Text className='pick-intro-content'>{pick.limit}</Text>
          </View>}
        {(day || tags) &&
          <View className='pick-intro-meta'>
            {day && <Text className='pick-intro-date'>{day}</Text>}
            {tags && <Text>{tags}</Text>}
          </View>}
      </View>
    )
  }
}
