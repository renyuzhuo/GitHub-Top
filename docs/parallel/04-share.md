# 04 微信分享与海报

**交付目标**：收件人知道分享的是哪个项目、为什么值得看。卡片打开原项目，海报不暗示固定二维码能定位具体项目。

## 可写文件

- `src/service/repoShare.js`（新增）
- `src/components/repo/painter.js`
- `src/components/repo/painter.less`

## 开发顺序

1. 对照 [Top](../../src/pages/top/)、[共享详情组件](../../src/components/repo/) 和 [相册授权](../../src/components/repo/painter.js)，用 [00 的 Pick 样例](00-contracts.md) 核对或补齐纯函数 `shareMessage`、`posterData`。先产出文案和 Painter 数据，接入时使用 02 的 `repoName`、`repoPath` 和 `repoLink`。
2. 微信卡片首选「仓库全名 + 简短推荐标题」，无推荐则回退到仓库简介或全名，不拼空值和泛化宣传语。仅当推荐与仓库匹配时附 `pickId`，保留 `share=true` 及 `from=share`。私有或未确认公开的项目返回 `null`。
3. 把两页重复的绘图配置归并到 `posterData`。保留完整仓库名和链接，控制长文本行数，去掉无关随机语录。沿用现有 `code.png`，明确写「进入 GitHub Top」，不承诺扫码直达项目。
4. Painter 保持原 `data`、`save`、`onPainterFinished` 接口。只有明确点击「保存海报」才能申请相册权限；已授权直接保存，首次授权成功只保存一次。拒绝、取消、绘制失败、写入失败都可退出或重试，完成回调只发一次。

**边界**：不改 `top.js`、`repo.js` 或底层 `src/components/painter/`。07、09 负责移除本页重复绘图逻辑、分享回调及 `share_intent` 事件；09 负责收件人落地。无需等 03 的实际实现即可用样例开发。

## 验收

- [ ] 同名不同 owner 的两个项目生成不同路径和可区分的标题。分享 A 后 Top 换 B，原卡片仍指向 A。
- [ ] 无推荐、失配推荐、无简介、超长名称、未加载和私有项目均不泄露错误信息。
- [ ] 首次授权、已授权、拒绝、失败各模拟一次；收藏和复制不调用相册，保存成功只出现一张图。
- [ ] 将卡片路径、海报预览与模拟保存调用次数交给 07、09、[11](11-integration.md)。实际扫码结果未验证时明确标注。
