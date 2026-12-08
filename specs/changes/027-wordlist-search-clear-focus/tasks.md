# 任务清单：词单内查词页点 ✕ 清空后未重新弹起键盘（#027）

> 每个任务都能独立做完、独立验证、独立回滚。任务只用复选框格式（脚本按此统计进度）。
> **draft 阶段所有任务保持未勾选**；拿到用户明确批准后才开始实施。

## 元信息

| 项 | 值 |
|----|----|
| 关联 | `proposal.md` + `spec.md`（L1） |
| 任务数 | 3 |

## 任务

- [x] **T01** 统一 `pages/wordlist-add-search` 搜索框聚焦状态并修复 `clearKeyword` 重聚焦与 `onUnload` 定时器清理：`wordlist-add-search.wxml` 将 `focus="{{searchAutoFocus || searchFocus}}"` 改为 `focus="{{searchFocus}}"`；`wordlist-add-search.js` 移除 `searchAutoFocus`、`onReady` 改为置 `searchFocus: true`、`clearKeyword` 清理 `_autoFocusTimer` 并执行 `searchFocus: false` → 300ms 后 `true`、`onUnload` 补齐清理 `_searchFocusTimer` · 覆盖 AC-01, AC-02, AC-03, AC-04 · 验证：`node --check pages/wordlist-add-search/wordlist-add-search.js` 通过；与 `home.js` / `search-result.js` 对齐，确认无其余 `searchAutoFocus` 残留 · 文件：`pages/wordlist-add-search/wordlist-add-search.wxml`, `pages/wordlist-add-search/wordlist-add-search.js`

- [x] **T02** 开发者工具 + 真机走查：从「词单 → 详情 → ＋ 添加单词」进入词单内查词页，确认① 进页自动弹键盘（AC-02）；② 输入后点 `✕` 清空并重新弹起键盘（含连续两次点 `✕`、查出结果后点 `✕`）（AC-01）；③ 点 `✕` 不发请求、不清结果、不弹提示（AC-03）；④ 进详情再返回列表不重新弹键盘（AC-02） · 覆盖 AC-01, AC-02, AC-03, AC-04 · 验证：2026-12-08 用户回复「验收通过」 · 文件：无

- [x] **T03** 更新能力规范 `specs/capabilities/word-search/spec.md` 变更历史与 `last_reviewed`（记录 `#027` 修复词单内查词页点 `✕` 清空重聚焦，对齐 AC-WS-22） · 覆盖 AC-01, AC-02, AC-03, AC-04 · 验证：`node scripts/spec.js check` 无 error · 文件：`specs/capabilities/word-search/spec.md`

## 执行约定

1. 一次只做一个任务；做完 → 验证 → 勾选。
2. 提交信息：`fix(wordlist-add-search): 修复点 ✕ 清空后未重新聚焦弹键盘 [#027]`。
3. **不要顺手改无关逻辑**：不改 `pages/home`、`pages/search-result`、样式文件与任何查词/加词业务逻辑（宪法 C-12）。
