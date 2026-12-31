# 发现行为：本地事件与验收口径

[事件接口](../src/service/discoveryMetrics.js) 只向当前小程序的 `Taro.eventCenter` 同步发送 `discovery:metric`。不缓存、不补发、不打印参数、不发网络请求，未接入生产统计。`track` 无返回值；参数无效、没有监听器或监听器同步抛错时，页面操作照常继续。

## 接入约定

从页面或组件目录调用，示例为 06 的新增收藏写入成功：

```js
import { track } from '../../service/discoveryMetrics'

if (wanted && write.ok && write.changed) {
  track('save', { from: 'trending', result: 'ok' })
}
```

只发送 `{ event, from, result }`。`from` 取 `trending`、`top`、`history`、`saved`、`recent`、`share`、`other`。Top 直达用 `top`，旧链接无来源由调用方归为 `other`。接口不把非法值改写为合法来源。下表未限制来源的事件适用全部七个来源。

| 事件 | 责任方 | 计数条件 |
| --- | --- | --- |
| `board_visible` | 06 | 仅 `trending`。首次显示可读榜单记 `ok`，缓存后刷新不重复；没有可读内容且请求失败才记 `error`。 |
| `detail_visible` | 07、09 共用逻辑 | 本次进入首次展示有效推荐或公开仓库正文记 `ok`；两者均不可用记 `error`。仅全名占位不算阅读。 |
| `save` | 06、07、09 | 新增本机收藏落盘且确实变更记 `ok`，新增写失败记 `error`。重复保存和取消不计。 |
| `copy` | 07、09 | 按仓库链接的剪贴板回调记 `ok` 或 `error`。不计 README 代码、Homepage 或未确认公开时的占位复制。 |
| `star` | 02 | 公开仓库新增 Star 写入返回 204 记 `ok`，写失败记 `error`。状态查询、取消、登录提示不计。 |
| `saved_reopen` | 09 | 仅 `saved`，确认与本机收藏是同一公开项目且可读，记一次 `ok`。无失败事件。 |
| `share_intent` | 07、09 | 返回有效项目卡片时仅记 `intent`。不代表发送成功；接收端独立判断 `detail_visible`。 |

页面或共用生命周期逻辑负责同次进入去重，操作只由执行方记录一次。接口没有全局时间窗，不合并快速切换的两个项目。调用方须排除确认私有的项目，不传仓库对象；即使误传 `private: true` 也会丢弃该次调用。禁止传入账号、设备标识、凭证、仓库名、链接、文案、剪贴板内容或错误原文。额外字段不会透传。

## 交给 11 的离线验收

使用 [00 的虚构数据](parallel/00-contracts.md) 和模拟回调，不访问实际服务。可在本地验证上下文临时注册以下监听器，验证后只移除自己的回调：

```js
import Taro from '@tarojs/taro'
import { DISCOVERY_METRIC, track } from '../../service/discoveryMetrics'

const seen = []
const record = ({ event, from, result }) => seen.push([event, from, result])
Taro.eventCenter.on(DISCOVERY_METRIC, record)
try {
  track('copy', { from: 'saved', result: 'error' })
  // seen: [['copy', 'saved', 'error']]
} finally {
  Taro.eventCenter.off(DISCOVERY_METRIC, record)
}
```

每行独立验证。下表用 `事件/来源/结果` 表示一次回调，项目 A、B 仅用于模拟页面状态。

| 场景 | 预期顺序 |
| --- | --- |
| 日榜缓存可读，刷新成功，新增 A，重复保存，再取消 | `board_visible/trending/ok` → `save/trending/ok` |
| 日榜无缓存且加载失败；另测新增收藏写失败 | 分别为 `board_visible/trending/error`、`save/trending/error` |
| 从收藏打开 A，公开正文重复更新，复制失败后重试成功 | `detail_visible/saved/ok` → `saved_reopen/saved/ok` → `copy/saved/error` → `copy/saved/ok` |
| Top 先显示 A 推荐，再补仓库，随后换到 B | 两次 `detail_visible/top/ok`，每个项目一次 |
| Top 查询 Star 状态，新增失败，重试返回 204，取消 | `star/top/error` → `star/top/ok` |
| 发送端返回 Top 项目卡片 | 仅 `share_intent/top/intent` |
| 接收端未打开、打开失败、成功阅读（三次独立模拟） | 分别为无事件、`detail_visible/share/error`、`detail_visible/share/ok` |

再检查非法枚举和组合（如 `saved_reopen/top/ok`、`share_intent/top/ok`）无回调，合法调用附加字段后仍只有三个键。移除监听器、换成同步抛错的监听器，操作都应继续；恢复监听后只看到新事件。接口模拟不代表真实页面已经完成去重，也不能用登录恢复测试替代。

## 能统计什么

**当前**只能按三个枚举核对本次监听期间的事件次数，分开计成功、失败、意图。不能从次数推出人数、留存或分享送达率。

**未来**的每周有效发现人数需将同一周内成功新增收藏、复制仓库链接或新增 Star 的访客取并集，同一访客只计一次。七日找回率需以有完整七日观察窗口的成功收藏为分母，核对其中同一访客在七日内从收藏重开同一项目的记录。当前没有关联访客与项目的标识，也没有跨次观察记录，两个指标均不可计算。
