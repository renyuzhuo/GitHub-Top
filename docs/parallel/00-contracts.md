# 00 公共接口与联调样例

[返回调度表](README.md)。以下是本批次目标接口，已有同名实现先复核再补缺。服务使用 JS 具名导出，组件使用 Taro 类组件、默认导出和同名 Less。未写 `Promise` 的接口均同步。只有调度者可调整本文件，变更时通知涉及的两个端点。

## 仓库与路由：02 提供

`src/service/repository.js` 是地址和仓库身份的唯一实现。`name` 指 `owner/repo` 全名；显示保留原大小写，比较和去重转小写，绝不能仅用 `repo` 短名。

| 接口 | 结果 |
| --- | --- |
| `repoName(value)` | 接受合法全名或精确的 `https://api.github.com/repos/owner/repo`，允许末尾一个 `/`；不合法返回 `null` |
| `repoPath(name, { from, pickId, share } = {})` | 返回小程序详情路径，非法名返回 `null`。无选项时与旧 `detailPath` 输出一致 |
| `repoLink(name)` | 返回 `https://github.com/owner/repo`，非法名返回 `null`，不依赖网络 |
| `loadRepo(name)` | `Promise` 成功返回 GitHub 仓库原始对象，含 `full_name`、`private` 等；失败抛有 `code` 的错误 |

详情参数保留 `url`，可选 `from=trending|top|history|saved|recent|share`、`pickId` 为正整数、`share=true`。旧地址无来源归 `other`；页面直接访问 Top 时事件来源为 `top`。禁止把正文、私有数据、凭证塞入路由。示例：

```text
/pages/repo/repo?url=https://api.github.com/repos/demo/pack
/pages/repo/repo?url=https://api.github.com/repos/demo/pack&from=share&pickId=42&share=true
```

`src/components/repo/githubActions.js` 接收 `<GithubActions repo={repo} from={from} refreshKey={refreshKey} onStarChange={handleStarChange} />`。`repo` 是已加载的仓库原始对象，`refreshKey` 是宿主页面每次重新显示时递增的数字。组件展示 Watch、Star、Fork，处理登录、Star 与 Fork；成功后 `onStarChange(wanted)` 通知宿主更新计数，宿主不重复写入。错误码统一为 `invalid`、`auth`、`forbidden`、`limited`、`missing`、`network`、`server`。

若已抽出 `RepoDetail` 共用组件，优先保留工作区实际接口。09 负责组件内部接入，07、09 各自负责页面生命周期、数据和原生分享回调。公共控件、浏览记录和统计每次只能触发一次。

## 本机项目库：01 提供

`src/service/library.js` 只保存公开项目。`item` 必填 `full_name`、`private: false`，可选 `description`、`pickId`。只有校验过的公开 Trending 行或 GitHub 明确返回 `private === false` 的项目可构造；路由和手填 Issue 不证明公开。只持久化列出的必要字段及 `savedAt` 或 `visitedAt`（毫秒），不存整个仓库对象。

| 接口 | 结果与调用者 |
| --- | --- |
| `getLibrary()` | `{ saved: [], recent: [] }`，各自最新在前，01 用于 Me，09 可查找公开快照 |
| `isSaved(name)` | 布尔值；06、07、09 在进入及 `componentDidShow` 时同步 |
| `setSaved(item, wanted)` | 显式设为收藏或取消，幂等。01、06、07、09 在成功后更新 UI |
| `recordVisit(item)` | 07、09 仅在公开详情成功展示后调用，不在列表点击时调用 |
| `removeVisit(name)`、`clearLibrary(kind)` | 01 使用，`kind` 仅 `saved` 或 `recent`，两份数据互不影响 |

写接口返回 `{ ok: true, changed: boolean }` 或 `{ ok: false, reason: 'invalid' | 'private' | 'storage' | 'full' }`。读取失败提供空视图，不得因暂时读失败而写空覆盖原值。写失败不伪造成功状态；浏览记录失败不阻塞阅读。

## 推荐与分享：03、04 提供

03 的 `src/service/picks.js` 统一查询和解析，07、08 只管理各自展示状态，不再直接请求列表。接口如下：

| 接口 | 调用方与结果 |
| --- | --- |
| `parsePick(issue)` | 解析一条开放 Top 或 Hot Issue，返回 `Pick` 或 `null` |
| `loadTop()` | 07 调用，`Promise<Pick>`；空结果为 `missing`，异常正文为 `invalid` |
| `loadHistory(page)` | 08 调用，`Promise<{ items, hasMore, invalidCount }>`。`items` 仅含合法推荐，`hasMore` 依原始条数判断，`invalidCount` 是本页无效条数，未交接该字段前按未知处理 |
| `loadPick(pickId, name)` | 09 仅在带编号时调用，按编号读本项目 Issue，返回 `Promise<Pick 或 null>`；失败、撤回或仓库不匹配时返回 `null` |

`Pick` 固定为 `{ pickId, full_name, title, description, why, limit, tags, publishedAt, isShowIssues }`。标题依次使用 `body.headline`、Issue 标题、仓库全名；日期优先有效 `body.publishedAt`，否则 `issue.created_at`，均无则隐藏。缺少可选文本用空串，标签用空数组。`isShowIssues` 缺省为 `true`，显式 `false` 保留；无匹配推荐时不读旧全局键，沿用普通详情初始策略（隐藏）。仓库明确关闭 Issues 时始终隐藏。`src/components/repo/pickIntro.js` 接收 `<PickIntro pick={pick} />`。

04 的 `src/service/repoShare.js`：`shareMessage(repo, pick)` 返回 `{ title, path }`，`posterData(repo, pick)` 返回现有 Painter 支持的绘图对象。`pick` 可为 `null`；非公开或未加载时返回 `null`，不生成仓库分享信息。07、09 负责绑定页面分享回调和挂载 Painter，04 负责内容及相册授权。

## 日榜协议：05 生产，06 消费

保持 `schema_version: 1`、`period: "daily"`、原顺序和原字段。只增加可选 `items[].description_zh` 及 `previous_day: { date, names }`。`date` 是按北京时间计算的采集日前一天，`names` 按昨日最后一份成功快照的排名排列，数组下标加一就是名次。不是采集日的前一日、缺失、重复或损坏，整组对比作废，不影响当前榜。旧榜无对比、无中文时照常显示。

```json
{
  "schema_version": 1,
  "period": "daily",
  "fetched_at": "2026-12-31T01:00:00Z",
  "previous_day": { "date": "2026-12-30", "names": ["demo/old", "demo/pack", "demo/cli", "demo/ui", "demo/git"] },
  "items": [
    { "rank": 1, "full_name": "demo/pack", "description": "Compare builds", "description_zh": "对比两次构建的体积变化", "language": "Kotlin", "stars_today": 0, "stargazers_count": 400 },
    { "rank": 2, "full_name": "demo/new", "description": "Inspect logs", "stars_today": 12 },
    { "rank": 3, "full_name": "demo/cli" },
    { "rank": 4, "full_name": "demo/ui" },
    { "rank": 5, "full_name": "demo/old" }
  ]
}
```

期望：`pack` 上升 1 位，`new` 较昨日新上榜，`cli` 持平，`old` 下降 4 位。缺失 Star 不显示，真实 0 显示。样例是 Issue 正文，不替代 [现有测试](../../tests/trending.cjs) 中的唯一 Issue、机器人作者、标签与编号校验。

## 推荐联调样例

下方是虚构的 API 响应对象，`body` 是 JSON 字符串。旧数据变体只保留 `url`；异常变体分别替换为无效 JSON、非 GitHub 地址、不同仓库名或关闭状态。仅在本地模拟。

```json
{
  "number": 42,
  "state": "open",
  "title": "构建体积对比",
  "created_at": "2026-12-30T02:00:00Z",
  "labels": [{ "name": "Top" }, { "name": "Hot" }],
  "body": "{\"url\":\"https://api.github.com/repos/demo/pack\",\"full_name\":\"demo/pack\",\"headline\":\"哪张图片让安装包变大了？\",\"description\":\"对比两次构建的体积变化\",\"why\":\"发布前可先排查新增资源\",\"limit\":\"不能定位引入变化的提交\",\"tags\":[\"Android\"],\"isShowIssues\":false}"
}
```

## 行为事件：10 提供

`src/service/discoveryMetrics.js` 的 `track(event, { from, result })` 同步、无返回值、失败不影响页面。`from` 使用上方来源或 `other`，`result` 取 `ok`、`error`、`intent`。具体触发点见 [10 事件表](10-metrics.md)。10 不直接修改页面，消费方自己接入。禁止提交任何真实上报地址或用户标识。
