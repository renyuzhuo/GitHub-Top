# 如何填写一条精选推荐

一条推荐对应 `renyuzhuo/GitHub-Top` 的一个开放 Issue。用 Issue 标题概括项目能解决的问题，正文只放一个 JSON 对象，不带代码围栏、注释或签名。以下项目均为虚构示例。

## 旧版：只填仓库地址

Issue 标题：**构建体积对比**

```json
{
  "url": "https://api.github.com/repos/demo/pack"
}
```

这是最小可用正文。小程序从地址读出 `demo/pack`，沿用 Issue 标题和创建日期。历史正文末尾由小程序添加的旧签名仍可识别，无需逐条修改。

## 新版：写清用途、理由和限制

```json
{
  "url": "https://api.github.com/repos/demo/pack",
  "full_name": "demo/pack",
  "headline": "哪张图片让安装包变大了？",
  "description": "对比两次构建的体积变化",
  "why": "发布前可先排查新增资源",
  "limit": "不能定位引入变化的提交",
  "tags": ["Android"],
  "publishedAt": "2026-12-30",
  "isShowIssues": false
}
```

正文只有 `url` 必填。其余字段按需填写，文案以普通文本显示。无法核实的维护状态、性能、体验或推荐时间留空。

| 字段 | 填写规则 |
| --- | --- |
| `url` | 填公开仓库的 `https://api.github.com/repos/owner/repo`，不要填网页链接、子路径、查询参数或凭证。 |
| `full_name` | 填 `owner/repo`，与地址按不区分大小写比较。不一致时整条推荐无效。 |
| `headline` | 优先展示的标题。留空用 Issue 标题，再没有则用仓库全名。 |
| `description` | 一句话说明项目的用途，不必重复标题。 |
| `why`、`limit` | 分别写适用场景和已知局限。任一项缺失时隐藏对应行。 |
| `tags` | 字符串数组，例如 `["Android", "构建工具"]`。这是内容标签，不决定推荐出现在哪一页。 |
| `publishedAt` | 推荐日期，建议用 `YYYY-MM-DD`，也支持 ISO 时间戳。缺失或无效时取 Issue 创建日期，两者都不可用则隐藏。 |
| `isShowIssues` | 布尔值，默认 `true`。填 `false` 可隐藏本期的 Issues 入口，不要加引号。仓库已关闭 Issues 时不能强制开启。 |

## 选对 Issue 标签

- `Top`：当期精选，只取第一条。保持一条开放的 Top，首条正文损坏时不会从往期补位。
- `Hot`：往期精选，每页读取 10 条。当前推荐也可以同时带 `Top` 和 `Hot`。

换期时，旧推荐保留开放状态和 `Hot`，只移除 `Top`。旧分享按 Issue 编号和仓库全名找回原推荐，不要把旧 Issue 改成另一个项目。关闭 Issue 或去掉两个标签后，旧分享只保留普通仓库详情。

## 本地预览

1. 在本地模拟中使用 [公共样例](parallel/00-contracts.md#推荐联调样例) 的 Issue 对象。分别把上面两份 JSON 作为对象传给 `JSON.stringify`，用得到的字符串替换 `issue.body`。不要提交真实 Issue。
2. 在 Top 页预览。仓库名和简介只在页头展示一次。[推荐导语](../src/components/repo/pickIntro.js) 在操作区下方补充不同的标题、简介、推荐理由、限制和标签。如果标题只是 `pack` 或 `demo/pack`，简介也与仓库相同，且没有其他补充内容，就不单独显示日期。新版样例还应隐藏 Issues 入口。
3. 只保留 `Hot`，确认本地模拟的往期和原分享仍可读。再改错 `full_name`，确认解析返回 `null`，同页其他推荐不受影响。
