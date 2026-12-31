# 09 仓库详情与分享落地

**交付目标**：从热榜、往期、Me、分享或既有 GitHub 列表进入，始终围绕用户点开的仓库。即使仓库详情暂时失败，仍可复制校验后的地址。

## 可写文件

- `src/pages/repo/repo.js`
- `src/pages/repo/repo.less`
- `src/components/repo/repoDetail.js`（仅在共享组件已经抽出并交接后接手）
- `src/components/repo/repoDetail.less`（仅在共享组件已经抽出并交接后接手）
- `src/utils/repoPage.js`（并行工作区已有共享生命周期工具，交接后按需补齐）

## 开发顺序

1. 在[仓库页面目录](../../src/pages/repo/) 的 `repo.js` 兼容旧 `url`、`share=true` 以及 [00 新参数](00-contracts.md)。容错处理解码，避免重复解码；先调用 02 `repoName`，非法路径不发请求，不把参数原样回显。`from` 只取白名单，不能作为公开性证明。
2. 先显示通过校验的仓库全名和 02 `repoLink` 复制入口。从 01 `getLibrary` 可取匹配的本机公开摘要，标明离线内容。收到私有、失效或不可访问的明确结果后收起旧摘要，不复用为公开分享依据。
3. 并行读取 02 `loadRepo` 和可选的 03 `loadPick`。合法推荐才显示 `PickIntro`，撤回、编号失配或推荐请求失败仍显示原仓库。移除对全局 `isShowIssues` 的读取，按 00 控制 Issues。不回退到当前 Top 替代原项目。
4. 仅在确认公开后写 01 浏览记录、允许本机收藏，返回时同步收藏。按仓库加载状态挂载 02 `GithubActions`，独立处理 README 加载。保留作者、代码、Homepage、许可证、事件、贡献者、已有受限的维护者入口及账号内仓库阅读路径。
5. 接入 04 分享和海报，移除重复绘图及 Star、Fork 实现。分享访问的首页按钮用 `Taro.switchTab` 到 `/pages/trending/trending`，普通返回栈不变。分享信息为空时不得暴露未确认公开的仓库。
6. 接 [10](10-metrics.md) 的 `detail_visible`、`save`、`copy`、`saved_reopen`、`share_intent`。从收藏打开并确认同一公开项目可读才记找回；只展示占位或请求失败不算。

**边界**：先核对共享 `RepoDetail` 和 `createRepoPage`。交接后由 09 独占内部接入并把 `repo`、`pick`、`from`、`isShare`、`refreshKey` 等参数及事件及时发给 07。保留两页现有 `refresh`、`show`、`share`、`dispose` 调用方式，确保分阶段展示不会把上期仓库附在新推荐上。检查 [Top](../../src/pages/top/) 和 [旧 Hot 页](../../src/pages/hot/hot.js) 对共享样式的引用，保留既有选择器，新样式限定在详情专用根类。不要改 `src/app.js`、README 组件或其他来源页面。

## 验收

- [ ] 旧收藏链接、全站搜索、账号仓库、历史推荐、新分享均能进目标仓库。非法地址、坏编码和陌生来源安全降级。
- [ ] 分享 A 后换期 B，打开仍为 A；推荐撤回仍是 A；无关联项目不继承 A 的 Issues 配置。首页按钮回 Trending。
- [ ] 断网时合法链接仍可复制；私有项目不入本机库、不生成公开分享；无许可证、README 失败和 Star 失败相互独立。
- [ ] 按 [11](11-integration.md) 回归深浅主题、长名称、长 README、重复进入与 Top、Hot 样式，记录未能验证的设备项。
