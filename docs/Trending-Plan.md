# GitHub Top 默认首页 Trending 与热榜自动更新

2026-12-30 · 实现说明与部署步骤

**目标**　用户打开 Trending 即可看到 GitHub 近期热门开源项目。小程序通过 GitHub Issues 读取榜单，GitHub Actions 负责定时更新。维护者继续手动管理 Top 和 History，无需手动录入热榜。

## 1. 明确产品边界

底部导航顺序为 **Trending → Top → History → Me**。普通冷启动默认选中 Trending。带指定路径的分享卡片仍直达目标页，从后台返回保留当前页面。原有三个 Tab 的名称、相对顺序、操作和数据来源保持不变。

| Tab | 内容来源 | 本轮处理 |
| --- | --- | --- |
| Trending | 开放的 Trending 标签 Issue | 首个 Tab，普通启动默认显示日榜 |
| Top | 开放的 Top 标签 Issue | 保留单项目推荐，只检查加载和布局 |
| History | 开放的 Hot 标签 Issue | 保留每页 10 条、搜索、刷新和详情跳转 |
| Me | 现有 GitHub 账户数据 | 保留登录、个人资料和全部现有操作 |

旧页面只允许样式、性能、加载反馈和异常处理方面的优化，单独提交并回归。此次不改登录流程，不增加收藏，不改变原有推荐方式，不恢复综合热点页。新榜单不会自动把项目转入 Top 或 History。

## 2. 用户看到什么

- **热度定义**。采用 [GitHub Trending 今日榜](https://github.com/trending)的全球、全部语言、仓库列表，沿用源站顺序。保留成熟项目近期走红的机会。今日新增 Star 用于解释热度，累计 Star 用于了解规模，两者都不参与二次排序。
- **展示**。页头显示「GitHub 今日热榜」和最近成功采集时间（北京时间）。每行显示排名、仓库全名、简介、语言、今日新增 Star、累计 Star。数据缺失时隐藏对应指标，不把缺失显示成 0。
- **交互**。首次显示前 10 条，触底从本次结果追加 10 条，数量以源站实际返回为准。下拉刷新只重新读取 Issue。点击进入现有仓库详情，返回时恢复阅读位置。无需登录。
- **过期和失败**。优先显示上次有效缓存，后台刷新。距成功采集超过 6 小时提示「榜单更新延迟」，跨日期的旧榜明确标明日期，避免显示为今日数据。无缓存且请求失败时提供重试。刷新失败不清空列表。
- **后续范围**。先验证日榜长期稳定，再评估旧页面已有的周榜和月榜控件。首版不增加语言筛选、翻译或自定义热度评分。

## 3. Issue 如何存，如何读

[History](../src/pages/history/history.js)按标签查询开放 Issue，逐条解析正文中的 JSON。Trending 沿用相同仓库、接口、开放状态、标签查询和正文格式。唯一的数据组织差异是 **一个固定 Issue 保存一期完整榜单**。榜单名次需要同时生效，整榜更新可避免批量改写时混排，也不会每天新增大量 Issue。

| 项目 | 约定 |
| --- | --- |
| 仓库 | `renyuzhuo/GitHub-Top` |
| 标签 | 专用 `Trending`，禁止附带 `Top` 或 `Hot` |
| 标题 | `[Trending] GitHub Daily`，保持不变 |
| 读取 | `GET /repos/renyuzhuo/GitHub-Top/issues?state=open&labels=Trending&per_page=10` |
| 更新 | 首次初始化时创建一条，以后只调用 `PATCH /repos/renyuzhuo/GitHub-Top/issues/{issue_number}` 更新正文 |
| 身份 | 工作流可用仓库变量 TRENDING_ISSUE_NUMBER 固定编号。客户端首次校验后将编号与榜单一起缓存，后续拒绝更换编号。排除 PR，校验机器人作者、标签、标题、版本和榜单周期。异常时停止更新 |

正文直接写入 JSON，不加 Markdown 围栏。以下是缩略测试样例，项目和数值均为虚构。

```json
{
  "schema_version": 1,
  "period": "daily",
  "fetched_at": "2026-12-30T02:17:00Z",
  "items": [
    {
      "rank": 1,
      "full_name": "example/demo",
      "description": "用于验证热榜卡片的示例项目",
      "language": "Kotlin",
      "stars_today": 312,
      "stargazers_count": 8240
    }
  ]
}
```

`full_name` 忽略大小写去重。只允许有效的 owner/repo 两段名称，由客户端拼接固定的 GitHub API 地址，不执行正文里的外部地址。详情页参数沿用 `/pages/repo/repo?url=...`。正文时间表示采集成功时刻，和用户刷新的时间分开。

### 日榜可选字段

仍使用同一条 Issue、`schema_version: 1` 和 `period: "daily"`。以下字段彼此独立，不改变原文、顺序、语言或 Star 数。旧榜两项都没有时，直接展示原榜，不标记排名变化。

| 字段 | 含义与缺省行为 |
| --- | --- |
| `items[].description_zh` | 人工核对的中文用途。缺少时使用原始 `description`。 |
| `previous_day` | `{ "date": "2026-12-30", "names": ["demo/old", "demo/pack", "demo/cli", "demo/ui", "demo/git"] }`。`date` 为北京时间的前一日，`names` 按昨日最后一次成功发布的顺序排列，下标加一即名次。 |

只比较新旧 `fetched_at` 转为北京时间后的日期。例如从 `2026-12-30T15:59:59Z` 到 `2026-12-30T16:00:00Z` 是北京时间跨日，取旧榜 `items` 的仓库全名作为 12 月 30 日基准。12 月 31 日内再次更新只沿用该基准，不拿前一次采集代替昨天。首次、漏采整日、日期不符、排名错位、名称非法或重复时省略整组对比。按全名忽略大小写匹配，变化值为昨日名次减当前名次；仅有可信基准且昨日没有该项目时才算新上榜。

**词典维护**　[trending_zh.json](../scripts/trending_zh.json) 是脚本同目录的 UTF-8 JSON 对象。键为小写 `owner/repo`，值为根据项目公开简介核对过的简短单行中文，不写推测或推荐理由。缺项、空值、非文本、含不可打印字符或超过 320 个字符的词条跳过；文件缺失、不可读或格式错误时整榜保留原文，不调用翻译服务。现有 `deploy_trending.sh` 的文件清单不含词典，核对交付内容时需单独确认词典在脚本旁。

**容量与回退**　正文先序列化并转义 `@`、`#`、`<`，再按 UTF-8 计算字节数。超过 60000 字节先去掉 `previous_day`，仍超限再去掉全部 `description_zh`，每次都重新转义计量。原榜仍超限则拒绝写入，不截断榜单。回退本次扩展只需停止生成这两个字段，不创建、覆盖或关闭线上 Issue。离线样例和预览都不代表正式发布。

## 4. GitHub Actions 怎么运行

[工作流](../.github/workflows/update-trending.yml)调用[采集脚本](../scripts/update_trending.py)，采集脚本与小程序的 Taro 构建分离。

1. **定时检查**。每小时第 06、21、36、51 分钟各计划检查一次。按北京时间 00:00、02:00 至 22:00 划分两小时时段，每段有 8 次机会。`scheduled` 按实际执行时间检查 Issue 的 `fetched_at`，本时段已更新就跳过采集和写入。失败或漏跑时由后续检查重试；跨时段只更新当前榜，不补写历史。所有入口共用同一个并发组。
2. **采集**。只读取公开 Trending 页面，解析仓库卡片并沿用原顺序。以超时和有限重试处理临时故障，遇到限流按响应要求等待。页面结构可能变化，保留离线样例做解析回归。
3. **校验**。完整采集后再发布。空榜、缺少关键节点、非法仓库名、重复导致排名异常或正文超出预设大小时不写入。初期将有效项目少于 5 条或较上次骤减超过一半视为异常，人工复核后再调整。可选字段允许为空。
4. **手动操作**。`workflow_dispatch` 默认 `preview`，只读不写。补跑选 `scheduled`，沿用定时检查的去重规则；`update` 强制刷新已有 Issue。推送工作流、采集脚本或对应 Python 测试到 `develop` 也执行 `update`。仅首次部署且不存在目标 Issue 时手动选择 `initialize`，成功后可用仓库变量 `TRENDING_ISSUE_NUMBER` 固定编号。
5. **发布**。使用仓库内置 `GITHUB_TOKEN`，只申请 `contents: read` 和 `issues: write`。采集公开页面不携带该凭证。仅可信默认分支可写。写入前检查目标 Issue 和采集时间，防止旧任务覆盖新数据。一次更新完整正文，再读回核对。内容相同时也更新成功时间，避免误报过期。
6. **恢复**。发布前保存上一版有效正文到工作流产物。采集、解析失败时保留原榜，任务摘要写明失败阶段、有效条数和 Issue 编号。写入结果不确定时先读回核对。若确认发布了错误内容，暂停定时任务，恢复上一版正文及其原始时间，修复后手动预览并补跑。

定时工作流需要合入默认分支 `develop`。GitHub 调度可能延迟或跳过，多个检查时间不能保证准点触发。公开仓库连续 60 天无活动时，定时工作流会自动停用。排查时先看 [schedule 运行记录](https://github.com/renyuzhuo/GitHub-Top/actions/workflows/update-trending.yml?query=event%3Aschedule)，运行标题中的 cron 表示计划时间。无记录时检查工作流是否启用及默认分支；有记录时看摘要，`Skipped` 表示本时段已更新，`Verified` 表示已写入并读回确认。`push` 和 `workflow_dispatch` 成功不代表定时触发正常。

## 5. 小程序改动清单

| 位置 | 改动 |
| --- | --- |
| [src/app.js](../src/app.js) | 将 pages/trending/trending 同时置于 pages 和 tabBar.list 首位。使用现有 tab_trending.png 和 tab_trending_s.png，保留 Top 图标 |
| [Trending 页面](../src/pages/trending/trending.js) | 替换旧的外部 JSON 地址，接入 Issue 正文，增加榜单时间、分页、缓存和错误状态 |
| [Trending 样式](../src/pages/trending/trending.less) | 沿用原项目配色与排版，突出排名和今日增量，处理长仓库名与空简介 |
| [旧列表组件](../src/components/index/itemList.js) | 保留原组件，在 Trending 页面独立渲染排名和增量，不改动 History 卡片 |
| [热榜服务](../src/service/trending.js) | 封装固定 GitHub 地址的公开只读请求、数据校验和独立缓存。避免公共请求限流触发现有账号退出逻辑 |

## 6. 部署与验收

在仓库根目录执行以下命令。部署脚本通过 SSH 克隆远端 `develop` 到临时目录，只推送工作流、采集脚本和 Python 测试，不会提交本地其他代码。需要可写入该分支及工作流的 GitHub 账号。若远端同名文件有差异会停止，避免覆盖。已经通过常规合并流程部署时无需再运行。

```sh
bash scripts/deploy_trending.sh
```

1. 打开 [Actions 运行记录](https://github.com/renyuzhuo/GitHub-Top/actions/workflows/update-trending.yml)，核对目标 Issue 编号和最近一次成功采集时间。若尚未初始化，按上面的首次部署说明操作。执行被拒绝时检查仓库是否启用 Actions、Issues 及工作流写入 Issues 的权限。
2. 写入测试只用本地模拟数据。线上可用 `preview` 只读检查采集结果，观察连续两个时段的 `schedule` 记录和同一条 Issue 的 `fetched_at`，确认定时更新与时段内去重。
3. 确认 Issue 可被公开读取后再发布小程序。首次打开若没有有效 Issue 和缓存，将显示重试入口。体验版验证普通启动默认选中 Trending、详情返回、触底分页、断网重试和旧分享链接。回归 Top 推荐、History 搜索及分页、Me 登录态。检查连续两轮定时任务。
4. 如需回退，先停用该工作流，从最后一次有效产物恢复 Issue 正文。客户端可将 Top 恢复为默认页并移除 Trending 入口。

## 7. 本地验证

采集测试使用离线 HTML 和模拟的 GitHub API。页面测试通过项目现有 Babel 和模拟的微信接口运行。最后一条预览命令需要联网，只读公开榜单。工作流使用 Python 3 和 `beautifulsoup4==4.13.4`。

```sh
python3 -B -m unittest discover -s tests -p 'test_trending.py'
node --test tests/trending.cjs
./node_modules/.bin/eslint src/app.js src/pages/trending/trending.js src/service/trending.js
python3 -B scripts/update_trending.py --mode preview
```

## 参考资料

- [GitHub Trending](https://github.com/trending)
- [仓库与默认分支](https://github.com/renyuzhuo/GitHub-Top)
- [Actions 定时触发条件和限制](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)
- [GitHub Issues 查询与更新 API](https://docs.github.com/en/rest/issues/issues)
