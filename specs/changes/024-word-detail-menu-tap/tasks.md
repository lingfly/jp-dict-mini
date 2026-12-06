# 任务清单：词单入口详情页「更多」菜单项可点中（#024）

> 每个任务都能独立做完、独立验证、独立回滚。任务只用复选框格式（脚本按此统计进度）。
> **draft 阶段所有任务保持未勾选**；拿到用户明确批准后才开始实施。

## 元信息

| 项 | 值 |
|----|----|
| 关联 | `proposal.md` + `spec.md`（L1） |
| 任务数 | 3 |

## 任务

- [x] **T01** 把 `pages/word-detail/word-detail.wxml` 中页面级 `.menu-mask`（`bindtap="closeMenu"`）从 `.page-root` 下（`<scroll-view class="detail-scroll">` 的兄弟）移到 `.detail-page` 内、`.word-detail` 卡片之后，使遮罩与卡片处于同一层叠上下文 · 覆盖 AC-01, AC-02, AC-03, AC-04 · 验证：`tagscan2.js` 标签配平通过（`unclosed: []`）；命中探针 `.jointest/024-word-detail-menu-tap/hit-test.html` 复现缺陷并验证修复（修复前四项全 `BLOCKED(#maskOut)`、修复后四项全 `ITEM`） · 文件：`pages/word-detail/word-detail.wxml`

- [ ] **T02** 开发者工具 + 真机走查：从「词单 → 分组 → 点单词」进入详情页，展开「更多」后逐项点击（重新学习 / 单词纠错 / 释义纠错 / 删除单词，删除走二次确认后点「取消」，避免污染数据），确认每项动作触发且菜单收起原因是点中了该项；再点卡片内空白、卡片外留白、再次点「更多」按钮，确认都能收起菜单；确认菜单展开时左右滑动不切词、收起后正常切词 · 覆盖 AC-01, AC-02, AC-03, AC-04 · 验证：**待用户在开发者工具/真机执行**（本机微信 IDE 自动化端口 9420 未启动，CLI 存在但无法预览；静态命中探针已 PASS） · 文件：无

- [x] **T03** 合并能力规范 `specs/capabilities/word-search/spec.md`：AC-WS-45 补「遮罩与菜单必须处于同一层叠上下文」的可观测判据；补变更历史与 `last_reviewed` · 覆盖 AC-04 · 验证：`node scripts/spec.js check` 无 error · 文件：`specs/capabilities/word-search/spec.md`

## 执行约定

1. 一次只做一个任务；做完 → 验证 → 勾选。
2. 提交信息：`fix(detail): 修复词单入口详情页「更多」菜单项跨层叠上下文点不动 [#024]`。
3. **不要顺手改业务逻辑**：`goCorrection` / `goDefinitionCorrection` / `deleteWord` / `openResetConfirm` 一行都不动（宪法 C-12）。
4. 真机若仍点不动，先按 `proposal.md` §6 的第二嫌疑（`wordId` 缺失导致 handler 静默 return）排查，不要继续加 z-index 魔法数。
