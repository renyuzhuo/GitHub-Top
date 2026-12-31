# GitHub Top 协作指南

GitHub Top 是一个微信小程序，默认打开 Trending 日榜。Top 保留单项目推荐，History 和 Me 保留原有操作。

## 开始工作

- 先运行 `git status --short`，查看目标文件已有的改动。保留用户未提交的工作，避免顺手格式化无关代码。
- 依赖版本以 `package.json` 和 `package-lock.json` 为准。项目使用 Taro 1.3.37、JavaScript、Redux、redux-thunk 和 Less。README 中的 Taro 版本和导航说明已过时。
- 使用 npm 和项目本地的 Taro CLI。全新检出时用 `npm ci` 安装依赖。已有可用的 `node_modules/` 时直接复用，避免无关的锁文件更新。

## 子 Agent 协作

- 对可独立开展的调研、开发或审查，主 Agent 可主动调用子 Agent 并行处理，无需用户逐次指定。简单任务或依赖紧密的步骤由主 Agent 直接完成。
- 主 Agent 分派时明确目标、可写文件和验收标准。同一文件同一时间只由一个 Agent 修改；遇到跨模块依赖或文件冲突，交由主 Agent 协调。
- 执行 `docs/parallel/` 下的计划时，主 Agent 负责调度和集成验收。每个子 Agent 先读 `AGENTS.md`、`docs/parallel/README.md` 和 `docs/parallel/00-contracts.md`，每次只负责一份指定的任务书。
- 子 Agent 回报改动文件、验证结果、未验证项和阻塞问题。主 Agent 复核改动、完成集成验证并统一交付。共用工作区时，由主 Agent 统一安排 Taro 构建或监听，同一目录只运行一个进程。

## 按任务定位代码

| 任务 | 入口与约定 |
| --- | --- |
| 页面与导航 | 在 `src/pages/` 编写页面，在 `src/app.js` 的 `config.pages` 注册路由。当前底部导航为 Trending、Top、History、Me，由 `config.tabBar.list` 定义。 |
| 组件与样式 | 复用 `src/components/` 下的组件。页面和组件使用同名 Less 文件，全局样式在 `src/app.less`。 |
| 请求与鉴权 | 从 `src/service/api.js` 和 `src/service/config.js` 查起。调用方通过响应的 `statusCode` 和 `data` 处理结果。 |
| 共享状态 | 在 `src/actions/`、`src/constants/` 和 `src/reducers/` 中维护。新增 reducer 时在 `src/reducers/index.js` 注册。页面独有的状态留在组件内。 |
| 构建与资源 | `config/index.js` 定义 750 设计宽度、资源复制规则和输出目录。修改源文件，避免直接编辑 `dist/`。 |

## 推荐数据与边界情况

- **Trending** 通过 `src/service/trending.js` 读取唯一的 Trending 标签 Issue。发布脚本、数据约定和测试见 [热榜说明](docs/Trending-Plan.md)。只用模拟数据测试写入。
- **Top** 由 `src/pages/top/top.js` 查询 `renyuzhuo/GitHub-Top` 中带 `Top` 标签的开放 Issue，每次取一条。正文是 JSON，页面根据 `url` 拉取仓库详情，再加载 README 和 Star 状态。修改解析逻辑时兼容缺少 `isShowIssues` 的旧数据，也要保留显式的 `false`。
- **History** 由 `src/pages/history/history.js` 查询带 `Hot` 标签的开放 Issue，每页 10 条。下拉刷新应替换列表，触底加载应追加，最后一页不足 10 条时停止翻页。
- 修改这两条流程时，处理空结果、正文 JSON 无效、网络失败和加载结束。单条异常数据不应阻塞其余项目展示。用本地模拟数据验证异常分支，避免修改线上 Issue。
- 请求封装会附带本地存储的 `Authorization`。使用 Issue 正文提供的绝对 URL 前，先校验协议和目标主机。不要把 GitHub 凭证发给第三方，也不要将凭证写入日志、示例或提交记录。

## 编码与验证

沿用相邻文件的 Taro 类组件和生命周期写法，使用 `setState` 更新组件状态。遵循 `.editorconfig` 和 `.eslintrc`，使用 UTF-8、两个空格缩进和文件末尾换行。

| 命令 | 用途 |
| --- | --- |
| `npm run dev:weapp` | 监听源码变化并重新编译微信小程序。 |
| `npm run build:weapp` | 执行一次微信小程序编译，检查构建结果。 |
| `npm run weapp` | 编译后将 `src/components/towxml/` 复制到产物目录，用于验证 Markdown 渲染。 |
| `./node_modules/.bin/eslint src/pages/top/top.js` | 检查指定文件，按本次改动替换示例路径。 |

`npm run weapp` 用分号串联编译和复制命令。复制成功可能掩盖编译失败，需查看编译日志。微信开发者工具导入仓库根目录，`project.config.json` 已将小程序目录设为 `dist/`。

当前没有配置 `npm test`。按改动范围选择验证方式，交付时说明实际执行的检查和未验证项。

- 修改业务代码后，检查改动文件并执行微信构建。在开发者工具中走通受影响的页面，覆盖正常、空数据和失败重试场景。
- 修改 README 渲染时，检查普通文档、图片和长文档。Top 页对超过 3500 个字符的 README 只展示前 3000 个字符并附提示，调整前先验证真机内存表现。
- 仅修改文档时，核对路径、命令和配置即可。最后查看 `git status --short` 和 `git diff`，另行检查未跟踪的新文件。
