# 变更提案：词单内查词页点 ✕ 清空后未重新弹起键盘（#027）

## 元信息

| 项 | 值 |
|----|----|
| 编号 | `#027` |
| 目录 | `changes/027-wordlist-search-clear-focus/` |
| slug | `wordlist-search-clear-focus` |
| 级别 | L1（单页 2 文件：JS 统一聚焦状态与清理定时器、WXML 简化 `focus` 绑定；不改接口、不改样式） |
| 状态 | verified |
| 负责人 | lead |
| 日期 | 2026-12-08 |
| 涉及能力 | `word-search`（AC-WS-22 在词单内查词页的落地对齐，保持 AC-WS-15 不回归） |
| 关联 | `#016`（进页自动聚焦）、`#019`（点 ✕ 清空重聚焦）；用户反馈 2026-12-08「词单-》查词，点x清空了内容但没有弹起键盘」 |

## 1. 问题（Why）

**现在发生了什么？**

从「词单 → 词单详情 → 点『＋ 添加单词』」进入词单内查词页（`pages/wordlist-add-search`）后，输入关键词，再点输入框右侧的清除图标 `✕`：
关键词被清空了，但**软键盘没有重新弹起（输入框未重新获得焦点）**；而在首页（`pages/home`）与查词结果页（`pages/search-result`）点 `✕` 可以正常弹起键盘。

**根因（源码事实）**

| 页面 | `textarea` 的 `focus` 绑定 | 进页聚焦 | 点 `✕`（`clearKeyword`） | 实际发生的状态变化 |
|------|----------------------------|----------|--------------------------|-------------------|
| `pages/home` | `focus="{{searchFocus}}"` | 无 | `searchFocus: false` → 300ms 后 `true` | `false → true`（触发聚焦弹键盘） |
| `pages/search-result` | `focus="{{searchFocus}}"` | 无 | `searchFocus: false` → 300ms 后 `true` | `false → true`（触发聚焦弹键盘） |
| `pages/wordlist-add-search` | `focus="{{searchAutoFocus \|\| searchFocus}}"` | `onReady` 300ms 后置 `searchAutoFocus: true`（**永不置回 `false`**） | 仅把 `searchFocus` 置 `false` → 300ms 后置 `true` | `true \|\| false === true` → `true \|\| true === true`（**值始终为 `true`，无跳变**） |

微信原生 `<textarea>` 的 `focus` 属性只在值发生 `false → true` 跳变时才会主动聚焦并拉起软键盘（`#016` / `#019` 已验证）。
`pages/wordlist-add-search` 中 `searchAutoFocus` 在首次进页置 `true` 后从未复位，导致 `searchAutoFocus || searchFocus` 表达式恒为 `true`，`clearKeyword()` 无法产生 `false → true` 跳变，键盘因此不会重新弹起。

另外，`pages/wordlist-add-search/wordlist-add-search.js` 的 `onUnload()` 清理了 `_autoFocusTimer` 和 `_scrollCorrectTimer`，但遗漏了 `_searchFocusTimer`（`home.js` 与 `search-result.js` 均有清理），若用户在点 `✕` 后 300ms 内退出页面会向已卸载页面调用 `setData`。

**谁受影响？** 所有从词单进入「添加单词」查词页并点击 `✕` 重新输入的用户。

**有多疼？** 点 `✕` 清空后不能直接打字，必须再手动点一次输入框才能弹键盘，连续查词加词的流畅度被打断；与首页/结果页行为不一致。

## 2. 目标（What）

> 一句话：让词单内查词页（`pages/wordlist-add-search`）点 `✕` 清空输入后，与首页、结果页一样稳定产生 `focus: false → true` 跳变并重新弹起输入法键盘，同时保持进页自动聚焦（`#016`）与详情返回不重弹键盘（AC-WS-15）不回归。

## 3. 非目标（Out of Scope）★

- 本次**不做**：修改 `pages/home` 或 `pages/search-result` 的聚焦与清空逻辑（两页已正常）。
- 本次**不做**：修改 `pages/wordlist-add-search` 的样式、布局、占位符、`✕` 图标位置与尺寸（`#022` 已定型）。
- 本次**不做**：改变点 `✕` 不发请求、不清结果列表、不弹提示、不清最近查询、消除查询失败态的既有行为（AC-WS-23 / AC-WS-27）。
- 本次**不做**：改变进页 300ms 后自动聚焦一次的时机，也不让从详情返回列表（`backToResults`）或用户手动收起键盘后自动弹键盘（AC-WS-15）。
- 本次**不做**：新增任何可见界面元素、修改接口或新增依赖（宪法 C-08 / C-12）。

## 4. 用户与场景

| 角色 | 场景 | 现在怎么做 | 期望怎么做 |
|------|------|-----------|-----------|
| 词单加词用户 | 进入词单内查词页，输入词后点 `✕` 清空（无论键盘当时是否收起） | 内容清空但键盘不弹起，需再点输入框 | 内容清空且输入框重新获焦、键盘自动弹起，可直接继续打字 |
| 词单加词用户 | 查完一次并点 `✕` 清空再输入，随后再次点 `✕` | 每次点 `✕` 均无法弹起键盘 | 连续多次点 `✕` 都能重新弹起键盘 |
| 词单加词用户 | 首次进入词单内查词页（`#016`） | 自动弹起键盘 | 保持不变（≤1s 自动弹出） |
| 词单加词用户 | 点某条结果进详情再点返回列表（`backToResults`） | 不重新弹键盘 | 保持不变（不自动弹键盘） |

## 5. 成功标准

| 类型 | 标准 | 怎么观测 |
|------|------|----------|
| 功能 | 词单内查词页有内容时点 `✕`，关键词清空且搜索框重新聚焦、键盘弹起（首次与连续多次点 `✕` 均生效） | 真机预览实测；代码层确认 `focus` 绑定可稳定发生 `true → false → true` 跳变 |
| 回归 | 首次进入词单内查词页仍自动聚焦弹键盘（`#016` AC-WS-15） | 真机进入页面即可直接打字 |
| 回归 | 从详情态 `backToResults` 返回列表、或手动收起键盘后停留本页，均不自动弹键盘 | 真机实测 + 检查 `backToResults` 不改写 `searchFocus` |
| 回归 | 点 `✕` 不发请求、不清结果、不刷新最近查询、收起查询失败提示 | 开发者工具 Network + 界面目视 |
| 工程 | `node --check pages/wordlist-add-search/wordlist-add-search.js` 与 `node scripts/spec.js check` 无 error | 命令输出 |

## 6. 风险与未知

| 风险 / 未知 | 影响 | 处理方式 |
|------------|------|----------|
| 统一为单字段 `searchFocus` 后，`onReady` 延迟（300ms）与点 `✕`（极快操作）可能存在定时器竞争 | `onReady` 定时器可能提前打断或覆盖 | `clearKeyword()` 同时清掉未触发的 `_autoFocusTimer`，保证只有一个焦点定时器生效 |
| 模拟器无法完整呈现真机软键盘弹出动画 | 需真机最终确认软键盘弹起 | 代码层检查 `focus` 状态跳变 + 提请用户在真机复核 |

**待确认问题**

（无歧义：与首页、结果页及 AC-WS-22 既定行为完全对齐，无需额外产品决策。）

## 7. 决策记录

| 日期 | 决策 | 理由 | 被否决的备选 |
|------|------|------|-------------|
| 2026-12-08 | 统一 `searchAutoFocus` 与 `searchFocus` 为单字段 `searchFocus`（`onReady` 置 `true`，`clearKeyword` 先置 `false` 再 300ms 后置 `true`），并在 `onUnload` 清理 `_searchFocusTimer` | 消除布尔或表达式 `searchAutoFocus \|\| searchFocus` 导致的恒 `true` 锁死，使三处搜索页聚焦机制完全一致（`#019` design.md 已预留此方案）；改动最小、最易维护 | ① 保留两字段、仅在 `clearKeyword` 顺便置 `searchAutoFocus: false`（留存冗余状态，且字段名"auto"语义反而失真）② 监听 `bindblur` 每次失焦回写 `searchFocus: false`（会增加额外 `setData` 次数，且若用户收起键盘后仍须点 `✕` 才有意义，不如统一单字段直接对齐 `home.js` / `search-result.js`） |

## 8. 验收摘要

- AC-01：词单内查词页点 `✕` 清空关键词后，搜索框重新获得焦点并弹起系统软键盘（含连续多次点 `✕`）。
- AC-02：进页自动聚焦（`onReady` 300ms）与详情返回不重聚焦（`backToResults`）保持与 `#016` / AC-WS-15 一致。
- AC-03：点 `✕` 不发请求、不清结果、不弹提示、清除失败态（AC-WS-23 / AC-WS-27 不回归）。
- AC-04：不新增可见元素，页面退出时清理全部聚焦定时器。

## 9. 审批记录

| 日期 | 审批人 | 审核内容 | 结论 | 备注 |
|------|--------|----------|------|------|
| 2026-12-08 | 用户 | proposal + spec | 通过 | 用户原话：**「批准」** |
| 2026-12-08 | 用户 | 验收（AC-01 ~ AC-04） | 通过 | 用户原话：**「验收通过」** |

---

## 影响文件

| 文件 | 改动 |
|------|------|
| `pages/wordlist-add-search/wordlist-add-search.wxml` | `<textarea>` 的 `focus="{{searchAutoFocus \|\| searchFocus}}"` 改为 `focus="{{searchFocus}}"` |
| `pages/wordlist-add-search/wordlist-add-search.js` | 移除 `searchAutoFocus` 字段，`onReady` 改为置 `searchFocus: true`；`clearKeyword` 清理 `_autoFocusTimer` 并走 `searchFocus: false → true`；`onUnload` 补齐 `_searchFocusTimer` 清理 |
| `specs/capabilities/word-search/spec.md` | 验收后更新 `last_reviewed` 与变更历史（若行为口径已覆盖 AC-WS-22，则记录已对齐，不改既有规范语义） |

**不改**：`pages/home/*`、`pages/search-result/*`、`pages/wordlist-add-search/wordlist-add-search.wxss`、`utils/*`、`app.json`、后端接口。
