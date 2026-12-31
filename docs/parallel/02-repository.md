# 02 仓库地址与 GitHub 操作

**交付目标**：Top 和详情共用一套仓库读取、Star、Fork 行为。恶意地址不发请求，未登录不发送写请求，失败后能重试。先交无页面依赖的地址和读取接口。

## 可写文件

- `src/service/repository.js`（并行工作区已有实现，交接后按需补齐）
- `src/components/repo/githubActions.js`（新增）
- `src/components/repo/githubActions.less`（新增）

## 开发顺序

1. 参考 [Trending 仓库校验](../../src/service/trending.js)、[请求封装](../../src/service/api.js) 和 [仓库组件](../../src/components/repo/)。按 [00](00-contracts.md) 核对 `repoName`、`repoPath`、`repoLink`、`loadRepo`。优先复用工作区已有 `checkStar`、`setStar`、`forkRepo` 和 `src/utils/feedback.js`。服务文件不要导入组件或统计，方便 01、03、04、06、07、08、09 立即使用。
2. 限定 HTTPS、精确主机和两段合法仓库名；拒绝非标准端口、用户信息、查询串、片段、额外路径、路径穿越和编码绕过。仅从通过校验的全名构造 API 路径。校验响应状态及 `full_name`，不自行保存凭证，不把 API 原始错误透传给用户。
3. 复核或补齐 `GithubActions`。组件展示 Watch、Star、Fork，向宿主回调 `onStarChange(wanted)`。未登录时说明需要 GitHub 身份，用户确认后才到原登录页。返回只重查状态，不自动代用户执行写入。
4. 按 `repo.full_name`、账号变化和 `refreshKey` 刷新 Star 状态。状态查询 204 为已 Star、404 为未 Star；异常标未知，不能误作未 Star。写 Star 或取消以 204 确认，Fork 以 202 确认已受理。防连点，所有分支释放忙碌状态；迟到响应不得覆盖另一项目或账号。
5. 使用 [10](10-metrics.md) 的 `star` 事件。复用现有 401 会话处理，不重复跳转；403 权限不足和 403/429 限流分别提示，不清登录。README 失败不影响操作。

**边界**：不动 `api.js`、`session.js`、登录页、Me 和两个宿主页。由 07、09 移除各自重复逻辑。组件不能依赖父页面的 Less 或写全局样式。

## 验收

- [ ] 旧详情链接、带点的仓库名和大小写正常；外域、伪装子域、`demo/..`、非法编码不触发网络。
- [ ] 游客取消登录零写入；登录返回后重新点才执行。双击只产生一笔模拟请求。
- [ ] 模拟成功、401、403、429、断网、切换账号和切换项目，核对状态、反馈和可重试性。
- [ ] 将 00 的两个路径示例和组件参数交给消费者，按 [11](11-integration.md) 跑静态和接入回归。只模拟 Star、Fork，禁止真写。
