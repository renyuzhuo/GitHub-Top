# 07 Top 单项目精选

**交付目标**：先让读者看懂这一期为什么值得看，再提供仓库操作和 README。推荐与日榜第一名相同时，Top 仍提供额外信息。

## 可写文件

- `src/pages/top/top.js`
- `src/pages/top/top.less`

## 开发顺序

1. 检查 [Top 目录](../../src/pages/top/) 的 `top.js` 和 [00 样例](00-contracts.md)。调用 03 的 `loadTop()`，保留对 `renyuzhuo/GitHub-Top` 的 `state=open`、`labels=Top`、`page=1`、`per_page=1` 查询。不重复解析，不改成取 Trending 第一名，也不扫描 History 补空缺。
2. 先展示 `PickIntro`、仓库全名与复制入口，再通过 02 `loadRepo` 独立加载仓库。推荐可读但仓库失败时仍可复制并单独重试；未得到有效推荐、空结果和断网都给出明确状态，结束 loading 和下拉刷新。
3. 去掉跨仓库的 `isShowIssues` 存储写入，只按当期推荐和仓库设置显示。保留通知、作者、Code、Homepage、License、Issues、Events、Contributors、README 及其已有分页和重试。无许可证、无简介时不解引用空对象。
4. 公开仓库成功后接 01 `recordVisit`、`setSaved` 和 02 `GithubActions`。本机收藏、复制仓库链接、分享、保存海报语义分开。接 04 的 `shareMessage`、`posterData`，移除本页重复绘图与 Star、Fork 请求。保留原生分享；返回 `null` 时仅提供不含仓库信息的公共首页分享。
5. 接 [10](10-metrics.md) 的 `detail_visible`、`save`、`copy`、`share_intent`，来源 `top`。切期时同时清除旧项目的异步结果、操作状态和 README；返回时同步收藏和 `refreshKey`。

**边界**：`../repo/repo.less`、`RepoDetail` 和 `src/utils/repoPage.js` 由 09 负责。复用 `createRepoPage` 和共享组件，已由共享层处理的展示、动作与事件不要再触发一次。新增布局只在 `top.less` 的 Top 专属根类下生效。不要改路由、共用组件、通知页或 README 解析器。

## 验收

- [ ] 只有 `url` 的旧推荐、含完整文案的新推荐、`isShowIssues: false` 三种展示正确。
- [ ] 首条坏 JSON、非法主机、空结果、仓库 404、README 失败分别可恢复；项目未就绪时不触发仓库写入。
- [ ] 交错返回 A、B 两次请求，页面只操作 B。收藏能在 Me 找回，海报只保存一次。
- [ ] 使用 04 的 A 卡片，切到 B 后由 09 还原 A。按 [11](11-integration.md) 回归普通、图片和长 README，不改变渲染策略。
