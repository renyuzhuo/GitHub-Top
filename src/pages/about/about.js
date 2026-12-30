import Taro, { Component } from '@tarojs/taro'
import { View, Navigator, Image, Text, Button } from '@tarojs/components'
import ThemePage from '../../components/common/themePage'

import { clearSession } from '../../service/session'
import './about.less'

class About extends Component {

  config = {
    navigationBarTitleText: 'About'
  }

  logout() {
    Taro.showModal({
      title: '你确定要退出登录吗',
      content: '本机登录信息将被清除。已关联微信的 Token 会保留，可在登录页恢复。',
      showCancel: true,
      cancelText: '再想想',
      cancelColor: '#7f7f7f',
      confirmText: '退出',
      confirmColor: '#ef5350',
      success(res) {
        if (res.confirm) {
          clearSession()
          Taro.reLaunch({ url: '/pages/account/account' })
        }
      }
    })
  }

  render() {
    let api = 'https://api.github.com/repos/renyuzhuo/GitHub-Top'
    let url = '/pages/repo/repo?url=' + encodeURI(api)
    return (
      <ThemePage layout='content'>
        <Image mode='aspectFit'
          className='logo'
          src={require('../../assets/images/logo.png')}
        />
        <Text className='version'>
          GitHub Top V1.1.2
        </Text>
        <Navigator url={url}>
          <Text className='link'>
            https://github.com/renyuzhuo/GitHub-Top
          </Text>
        </Navigator>
        <View className='logout' onClick={this.logout.bind(this)}>退出</View>
        <Button className='contact' openType='contact'>与我联系</Button>
      </ThemePage>
    )
  }
}

export default About
