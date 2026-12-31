# 03 精选内容与推荐卡

**交付目标**：同一条人工推荐能被 Top、History 和旧分享复用，不要求维护者重写历史 Issue。旧推荐能读，新推荐能回答用途、理由和限制。

## 可写文件

- `src/service/picks.js`（并行工作区已有实现，交接后按需补齐）
- `src/components/repo/pickIntro.js`（新增）
- `src/components/repo/pickIntro.less`（新增）
- `docs/Pick-Content.md`（新增，维护者填写指南）

## 开发顺序

1. 用 [00 样例](00-contracts.md) 先做 `parsePick`。接入 02 `repoName`，只接受带 Top 或 Hot 标签的开放 Issue，排除 PR。`body` 逐条解析，`url` 必须是合法 GitHub 仓库 API 地址；旧数据无 `full_name` 时从地址推导，有值但不匹配时拒绝。坏条目返回 `null`，不抛到列表层。
2. 保留 Issue 编号、中文标题及发布时间。推荐理由、限制、标签均可选，不臆造维护状态、实测结论或推荐时间。校验字段类型；`isShowIssues: false` 不得被默认值覆盖。所有文案按普通文本显示。
3. 复核 `loadTop()`、`loadHistory(page)`、`loadPick(pickId, name)`。Top 取 1 条，Hot 取 10 条，均为公开只读；History 返回原始分页判断及过滤掉的 `invalidCount`。分享只按正整数编号请求固定的 `/repos/renyuzhuo/GitHub-Top/issues/{number}`，确认编号和仓库匹配；移除 Top 但保留 Hot 的老推荐仍可恢复。保留已有 `issueBody`、`serializeRecommendation` 以及旧正文尾注兼容。
4. `PickIntro` 只负责排版，不发请求、不持久化。优先显示标题和用途，再显示推荐理由和限制；重复标题、空字段不占位。08 只取数据做紧凑列表，不渲染整张卡。
5. 给维护者一份旧版最小正文和一份新版示例，标清必填、选填、预览方式及 Top 与 Hot 的区别。不修改真实 Issue。

**边界**：不改 [Top](../../src/pages/top/)、[History](../../src/pages/history/history.js)、详情或分享标题。07、08 负责列表状态、分页和重试，09 负责详情降级，04 消费 `Pick` 生成分享内容。

## 验收

- [ ] 仅有合法 `url` 的旧正文可用；有中文 Issue 标题而无 `headline` 时显示中文标题。
- [ ] 缺省与显式 `false` 分别得到 `true`、`false`；跨项目无全局状态残留。
- [ ] 无效 JSON、PR、外域、关闭、编号或仓库不匹配均被隔离；合法 Hot 旧推荐可以重开。
- [ ] 长标题、空标签、深色模式排版正常。把两份模拟解析结果交给 04、07、08、09，按 [11](11-integration.md) 验证。
