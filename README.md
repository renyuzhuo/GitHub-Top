# GitHub Top

GitHub Top 是一款在微信里发现和阅读 GitHub 项目的小程序。打开首页就能看今天哪些仓库正在走红，也可以切到 **Top**，专心看一个精选项目。

用微信扫描下方小程序码即可进入。浏览公开仓库、阅读 README 和收藏项目都不需要登录。

<img src="./src/assets/images/code.png" width="200" alt="GitHub Top 微信小程序码">

## 从哪里开始

| 页面 | 可以做什么 |
| --- | --- |
| **Trending** | 默认首页。按 GitHub 日榜顺序浏览项目，查看简介、编程语言、当日新增 Star 和累计 Star。有昨日榜单时，还能看到排名变化。 |
| **Top** | 每次推荐一个项目。推荐人可以写明适用场景、推荐理由和使用限制。 |
| **Hot** | 阅读今日热点。登录后显示，访客能否看到由项目配置决定。 |
| **History** | 按时间回看往期精选，点开任意一条进入仓库详情。 |
| **Me** | 查看最近浏览和本机收藏，管理 GitHub 账号、微信关联、通知和夜间模式。 |

想找一个具体项目？点右下角的放大镜，输入关键词即可搜索仓库或用户。仓库可以按最佳匹配、Star 数或 Fork 数排序。

## 阅读、收藏和分享

- **读长文档**。在仓库详情里可以翻页或跳页，点 README 右侧的「整页阅读」即可连续阅读。点图片可预览，代码块可一键复制。
- **顺着链接看源码**。README 里的 GitHub 仓库、文件、Markdown 文档、Issue 和用户主页链接可在小程序内打开。其他网页链接可复制到浏览器查看。
- **稍后再看**。点「收藏」把公开项目保存在当前设备，最多收藏 200 个。Me 默认显示最近浏览的 50 个公开项目。本机收藏与 GitHub Star 分开管理。
- **发给朋友**。在公开仓库详情页点「分享」，好友打开小程序卡片就能直达项目。保存带项目专属小程序码的海报需要额外配置云函数，见下文。

登录 GitHub 后，可根据账号和仓库权限使用 Star、Fork、关注用户、提交 Issue 和评论等功能。仅使用 GitHub Token 登录时，凭证保存在本机。选择「关联当前微信」后，可在其他设备上用同一微信恢复登录。

## 本地开发

项目使用 Taro 1.3.37、JavaScript、Redux、redux-thunk 和 Less。准备好 npm 和微信开发者工具，在仓库根目录执行以下命令。

```sh
npm ci
npm run weapp
```

已有可用的 `node_modules/` 时可跳过安装。构建完成后，在微信开发者工具中导入**仓库根目录**。[project.config.json](./project.config.json) 已将小程序目录设为 `dist/`，云函数目录设为 `cloudfunctions/`。

| 命令 | 用途 |
| --- | --- |
| `npm run dev:weapp` | 开发时监听源码变化 |
| `npm run build:weapp` | 执行一次微信小程序编译 |
| `npm run weapp` | 编译并复制 Towxml 资源，适合验证 Markdown 渲染 |
| `node --test tests/*.cjs` | 构建后运行客户端和云函数测试，部分用例依赖 `dist/` |

`npm run weapp` 会在编译后单独执行资源复制。即使复制成功，也要检查编译日志。旧版 Node Sass 在部分新版 Node.js 或 Apple Silicon 环境下可能无法加载。

### 数据与配置

| 内容 | 来源与维护方式 |
| --- | --- |
| Trending 日榜 | [GitHub Actions](./.github/workflows/update-trending.yml) 定时运行[采集脚本](./scripts/update_trending.py)，将 [GitHub Trending](https://github.com/trending) 快照写入唯一开放的 `Trending` 标签 Issue。客户端优先展示有效缓存。详见[热榜维护说明](./docs/Trending-Plan.md)。 |
| Top 与 History | 分别读取本仓库带 [Top](https://github.com/renyuzhuo/GitHub-Top/issues?q=is%3Aissue+is%3Aopen+label%3ATop) 和 [Hot](https://github.com/renyuzhuo/GitHub-Top/issues?q=is%3Aissue+is%3Aopen+label%3AHot) 标签的开放 Issue。推荐正文格式见[精选推荐指南](./docs/Pick-Content.md)。 |
| Hot 页面 | 独立读取[今日热点 Markdown](https://weibo.g.renyuzhuo.cn/hot.md)。[Issue #77](https://github.com/renyuzhuo/GitHub-Top/issues/77) 的 `show_hot` 字段控制访客入口。 |
| 仓库、用户和通知 | 通过 [GitHub API 请求封装](./src/service/api.js) 获取。只向 GitHub API 发送本机 GitHub 凭证。 |

### 可选的微信云开发功能

在微信开发者工具中打开「云开发」，选择小程序绑定的环境。默认使用当前环境，也可在 [src/service/config.js](./src/service/config.js) 中指定 `cloudEnv`。

- **微信关联**使用 [githubToken](./cloudfunctions/githubToken/)。数据库权限、密钥配置和恢复登录流程见[微信关联部署说明](./docs/WeChat-Login.md)。
- **项目海报**使用 [repoCode](./cloudfunctions/repoCode/)。部署时选择云端安装依赖，并确认云函数有权调用 `wxacode.getUnlimited`。如果环境无法提供云调用凭证，可在该函数的「版本与配置 → 配置 → 高级配置 → 环境变量」中设置 `MINIPROGRAM_APP_SECRET`，由云函数调用微信服务端接口。使用自己的小程序部署时，需同步核对云函数中的 AppID 校验。发布支持扫码入口的客户端后，使用新生成的海报验证能否直达项目。

请勿将 GitHub Token、AppSecret 或云函数密钥写入客户端、日志或仓库。

## 致谢与许可

GitHub Top 基于 [Gitter](https://github.com/huangjianke/Gitter) 二次开发，使用 [Towxml](https://github.com/sbfkcel/towxml) 解析 Markdown。感谢原作者和贡献者。

[许可证](./LICENSE) · [反馈问题](https://github.com/renyuzhuo/GitHub-Top/issues) · [支持项目](https://renyuzhuo.cn/donate)
