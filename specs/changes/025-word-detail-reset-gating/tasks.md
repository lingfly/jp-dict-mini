# 任务清单：词单单词详情页「重新学习」显隐对齐（#025）

> 拆任务的唯一标准：每个任务都能独立做完、独立验证、独立回滚。
> 任务只用复选框格式；脚本按此统计进度。

## 元信息

| 项 | 值 |
|----|----|
| 关联 | `proposal.md` / `spec.md` |
| 任务数 | 3 |
| 预估总时长 | 半天 |

## 任务

- [x] **T01** `pages/word-detail/word-detail.js` 增 `canReset` 派生状态并接入渲染链路：`data` 增 `canReset: false`；`renderDetail` 中按 `detail.fsrsCard != null` 设置（口径与另两页逐字一致）。· 覆盖 AC-01, AC-02, AC-03 · 验证：`grep canReset pages/word-detail/word-detail.js` 命中定义（line 27）与赋值（line 440）· 文件：`pages/word-detail/word-detail.js`
- [x] **T02** `pages/word-detail/word-detail.wxml`「重新学习」菜单项加 `wx:if="{{canReset}}"`，与 `search-detail.wxml:32` / `wordlist-add-search.wxml:137` 逐字一致；确认弹窗节点不动。· 覆盖 AC-01, AC-02 · 验证：静态检查 `wx:if="{{canReset}}"` 存在于 `word-detail.wxml:50`；WXML 标签/mustache 配对未变（仅加一个属性）· 文件：`pages/word-detail/word-detail.wxml`
- [x] **T03** 三页口径比对 + 后端行为只读确认：`word-detail` / `search-detail` / `wordlist-add-search` 的 `canReset` 表达式一致（均为 `fsrsCard != null`）；后端 `FsrsCardService.reset` 对无卡片返回 3001 的路径只读核对（不修改）。· 覆盖 AC-03, AC-04 · 验证：`grep canReset pages` 三页 WXML 均有同款 `wx:if`，JS 均据此派生 · 文件：无（只读核对）

## 执行约定

1. **一次只做一个任务。** 做完 → 验证 → 勾选 → 提交，再开始下一个。
2. **提交信息带编号**：`fix(word-detail): 未学词不显示重新学习 [#025]`。
3. **发现新问题不顺手改**：记到 `TODO.md`，必要时新建 change。
4. **每个任务结束时自问**：这条改动，三个月后的我能看懂为什么吗？

## 验收记录

> 静态检查已全部通过；真机 / 开发者工具走查由用户执行后确认（本环境无微信 IDE 自动化端口）。

| AC | 结论 | 证据 | 备注 |
|----|------|------|------|
| AC-01 | 静态通过 | `word-detail.js:440` 按 `fsrsCard != null` 派生；`word-detail.wxml:50` 加同名 `wx:if` | 真机走查待用户确认 |
| AC-02 | 静态通过 | 未登录 / `fsrsCard` 缺失 → `canReset=false` → 该项不渲染，其余项节点未动 | 真机走查待用户确认 |
| AC-03 | 通过 | `grep canReset pages` 三页表达式逐字相同（另两页含 `!_fromAi`，本页为普通词详情页故无 AI 态） | |
| AC-04 | 通过（只读核对） | 后端 `FsrsCardService.java:368-372` 无卡片 → `3001 DATA_NOT_FOUND`，未改动 | |

**遗留问题**

| 问题 | 影响 | 后续处理 |
|------|------|----------|
| Q1 已由用户答复为 A（从未加入学习），本修复覆盖该场景 | 无 | 已关闭 |

## 归档前检查

- [x] 所有任务已勾选
- [x] 每条 AC 都有验收结论
- [ ] 状态已由人执行 `verify` 改为 `verified`（不是 `approved`）
- [x] 能力规范已更新（`specs/capabilities/word-search/spec.md` 的 AC-WS-41 / `last_reviewed`）
- [x] `node scripts/spec.js check` 无错误
- [x] 没有把调试代码留在仓库
