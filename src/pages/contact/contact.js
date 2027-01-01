import Taro, { Component } from '@tarojs/taro'
import { Button, View, Text } from '@tarojs/components'

import ThemePage from '../../components/common/themePage'

import './contact.less'

class About extends Component {

  config = {
    navigationBarTitleText: '与我联系'
  }

  handleClickEmail(){
    Taro.setClipboardData({
      data: 'renyuzhuo@foxmail.com'
    })
  }

  handleClickWeChat(){
    Taro.setClipboardData({
      data: 'r-saodiseng'
    })
  }

  render() {
    return (
      <ThemePage layout='content'>
        <View className='channels'>
          <View className='heading'>联系方式</View>
          <View className='channel' id='email' onClick={this.handleClickEmail.bind(this)}>
            <View>
              <View className='label'>邮箱</View>
              <Text>renyuzhuo@foxmail.com</Text>
            </View>
            <Text className='copy'>复制</Text>
          </View>
          <View className='channel' id='wechat' onClick={this.handleClickWeChat.bind(this)}>
            <View>
              <View className='label'>微信</View>
              <Text>r-saodiseng</Text>
            </View>
            <Text className='copy'>复制</Text>
          </View>
        </View>
        <Button className='contact' openType='contact'>直接微信发消息</Button>
      </ThemePage>
    )
  }
}

export default About
