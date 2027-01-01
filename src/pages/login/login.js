import Taro, { Component } from '@tarojs/taro'
import { View, Image, Text, Input, Switch, Button } from '@tarojs/components'
import ThemePage from '../../components/common/themePage'
import { hasLogin } from '../../utils/common'
import { startSession, verifyToken } from '../../service/session'
import { saveToken, restoreToken, removeToken } from '../../service/wechatToken'

import './login.less'

const messages = {
  EMPTY: '当前微信还没保存 Token，请先用 Token 登录并关联微信。',
  NO_IDENTITY: '未能确认微信身份，请重新打开小程序后重试。',
  NO_COLLECTION: '微信关联服务尚未初始化，请联系管理员。',
  DEPLOY: '微信关联服务尚未更新，请联系管理员部署新版云函数。',
  KEY_CONFIG: '微信关联服务尚未配置加密密钥，请联系管理员。',
  PERMISSION: '微信关联记录无法读写，请联系管理员检查集合权限。',
  RELINK: '无法恢复已保存的 Token，请用 Token 登录后重新关联微信。',
  KEY_UNAVAILABLE: '微信关联服务暂不可用，本次未上传 Token，请稍后重试。',
  INVALID_TOKEN: 'Token 无效或已过期，请使用新的 Token。',
  FORBIDDEN: 'GitHub 暂时限制了访问，请检查权限或稍后重试。',
  STORAGE: '无法保存本机登录信息，请检查存储空间。',
  GITHUB: 'GitHub 暂时无法验证账号，请稍后重试。'
}

class Login extends Component {
  constructor(props) {
    super(props)
    this.state = {
      managing: hasLogin(),
      login: Taro.getStorageSync('login'),
      sync: false,
      busy: false,
      error: ''
    }
    this.token = ''
  }

  componentDidMount() {
    if (this.state.managing) Taro.setNavigationBarTitle({ title: '微信关联' })
  }

  componentWillUnmount() {
    this.closed = true
    this.token = ''
  }

  config = {
    navigationBarTitleText: 'GitHub 登录'
  }

  onTokenInput(event) {
    this.token = event.detail.value.trim()
  }

  onSyncChange(event) {
    this.setState({ sync: event.detail.value })
  }

  async submit(action) {
    if (this.pending) return
    const { managing, sync } = this.state
    const restoring = action === 'restore'
    const removing = action === 'remove'
    const saving = !restoring && !removing && (managing || sync)
    const local = Taro.getStorageSync('Authorization') || ''
    let token = managing ? local.replace(/^token /, '') : this.token
    if (!restoring && !removing && !token) {
      this.setState({ error: '请先输入 GitHub Token。' })
      return
    }

    this.pending = true
    this.setState({ busy: true, error: '' })
    let failure = '微信服务暂时不可用，请稍后重试或直接用 Token 登录。'
    try {
      if (saving || removing) {
        const answer = await Taro.showModal({
          title: removing ? '删除微信关联？' : '关联当前微信？',
          content: removing
            ? '将删除当前微信保存的 GitHub Token，已登录的设备仍可使用。'
            : 'Token 会加密保存到云端，并替换当前微信之前保存的 Token。同一微信可在其他设备恢复登录。',
          confirmText: removing ? '删除' : '保存',
          confirmColor: removing ? '#ef5350' : '#07834b'
        })
        if (!answer.confirm || this.closed) return
      }
      if (removing) {
        failure = '未能确认删除成功，请稍后重试。'
        await removeToken()
        if (this.closed) return
        Taro.showToast({ title: '已删除云端副本', icon: 'none' })
        return
      }
      if (restoring) token = await restoreToken()
      if (this.closed) return
      failure = '无法连接 GitHub，请检查网络后重试。'
      const user = await verifyToken(token)
      if (this.closed) return
      if (local !== (Taro.getStorageSync('Authorization') || '')) {
        this.setState({ error: '登录状态已变化，请返回后重试。' })
        return
      }
      if (!managing) startSession(token, user)
      if (saving) {
        try {
          await saveToken(token)
        } catch (error) {
          if (this.closed) return
          const reason = messages[error.message] || '未能确认云端保存成功，请稍后重试。'
          if (managing) {
            this.setState({ error: reason })
          } else {
            await Taro.showModal({
              title: '本机已登录',
              content: reason,
              showCancel: false
            })
            if (!this.closed) Taro.navigateBack()
          }
          return
        }
      }
      if (!this.closed) {
        if (saving) Taro.showToast({ title: '已关联微信', icon: 'success' })
        Taro.navigateBack()
      }
    } catch (error) {
      if (!this.closed) this.setState({ error: messages[error.message] || failure })
    } finally {
      this.pending = false
      if (!this.closed) this.setState({ busy: false })
    }
  }

  copyTokenAddress() {
    Taro.setClipboardData({ data: 'https://github.com/settings/personal-access-tokens/new' })
  }

  render() {
    const { managing, login, busy, error, sync } = this.state
    return (
      <ThemePage layout='content'>
        <View className='logo_bg'>
          <Image mode='aspectFit' className='logo' src={require('../../assets/images/octocat.png')} />
        </View>
        <View className='login_content'>
          {managing ? (
            <View className='title'>@{login}</View>
          ) : (
            <View>
              <View className='title'>登录 GitHub</View>
              <Input className='token_input' password maxlength={1024} disabled={busy}
                placeholder='粘贴 GitHub Token' onInput={this.onTokenInput.bind(this)}
              />
              <View className='sync_row'>
                <Text>关联当前微信</Text>
                <Switch color='#07a45b' checked={sync} disabled={busy} onChange={this.onSyncChange.bind(this)} />
              </View>
            </View>
          )}
          {error && <View className='error'>{error}</View>}
          <Button className='login_button' disabled={busy} onClick={this.submit.bind(this, 'login')}>
            {managing ? '关联当前微信' : 'Token 登录'}
          </Button>
          {!managing && (
            <Button className='wechat_button' disabled={busy} onClick={this.submit.bind(this, 'restore')}>
              用微信恢复登录
            </Button>
          )}
          {busy && <Text className='progress'>处理中…</Text>}
        </View>
        <View className='info_view'>
          <View className='info_heading'>登录与隐私</View>
          <Text>仅用 Token 登录时，凭证只保存在本机并用于访问 GitHub。</Text>
          <Text>关联后，退出只清除本机登录信息。使用同一微信可恢复登录，恢复时会重新验证 Token。</Text>
          {!managing && (
            <View className='token_address' onClick={this.copyTokenAddress.bind(this)}>
              复制 GitHub Token 创建地址
            </View>
          )}
          <Button className='remove_button' disabled={busy} onClick={this.submit.bind(this, 'remove')}>
            删除微信保存的 Token
          </Button>
        </View>
      </ThemePage>
    )
  }
}

export default Login
