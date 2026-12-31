# 01 本机收藏、最近浏览与 Me

**交付目标**：游客收藏一个公开项目，关闭小程序后从 Me 找回它。收藏、浏览记录和 GitHub Star 彼此独立。先交存储接口，页面不用等 Me 完成。

## 可写文件

- `src/service/library.js`（新增）
- `src/pages/account/account.js`
- `src/pages/account/account.less`
- `src/components/account/localLibrary.js`（新增）
- `src/components/account/localLibrary.less`（新增）

## 开发顺序

1. 阅读 [Me 页面](../../src/pages/account/account.js) 的游客、账号加载失败和已登录分支，以及 [退出清理范围](../../src/service/session.js)。按 [00 的本机项目库接口](00-contracts.md) 实现存储，先用虚构公开项目验证并把接口交给 06、07、09。
2. 使用独立键 `library_saved_v1`、`library_recent_v1`。收藏最多 200 条，满时提示管理，不能静默淘汰；最近浏览最多 50 条，重复访问置顶。以全名忽略大小写去重，按白名单保存字段。校验损坏数据，禁止全局清存储。
3. 在 Me 内展示「本机收藏」「最近浏览」，无需新路由。游客可以直接查看列表和移除条目，保留 GitHub 登录入口。已登录状态保留原个人信息、Starred Repos、通知、微信关联、主题和退出路径。单列清空前确认。
4. 对接 02 的 `repoPath`，按列表传 `from=saved` 或 `recent` 和已有 `pickId`。返回时重新读取状态。空列表不显示错误，账号请求失败时本机项目仍可用。

**边界**：不改 `session.js`、GitHub Star 列表、登录或云同步。06、07、09 自行接收藏按钮，07、09 写浏览记录。01 不记录点击为“已找回”，由 09 确认原项目可读。

## 验收

- [ ] 游客收藏 `demo/pack`，重复保存 `Demo/Pack` 仍为一条；取消、重启、重新收藏结果正确。
- [ ] 浏览 A、B、A 后顺序为 A、B；删除浏览不删除收藏，取消收藏不影响 GitHub Star。
- [ ] 模拟读写失败、满容量、私有或未知可见性，不误报成功，不覆盖旧收藏。
- [ ] 登录、切换账号、退出后仅公开本机数据可见；不动热榜缓存和主题。弱网和深色模式下能从两个分组重开详情。

按 [调度表](README.md) 回报存储与页面两次交付。对改动 JS 运行本地 ESLint，按 [11](11-integration.md) 验证微信构建和退出回归。
