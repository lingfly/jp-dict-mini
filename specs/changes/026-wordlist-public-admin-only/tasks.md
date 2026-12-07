# 任务清单：词单「公开」开关仅管理员可见（合规临时限制 · 可还原）（#026）

> 拆任务的唯一标准：每个任务都能独立做完、独立验证、独立回滚。
> 任务只用复选框格式；脚本按此统计进度。
>
> **本 change 是合规临时限制**：全部代码改动必须集中在 T01 一处，以便按 `proposal.md` §10 还原。
> T02/T03 只读核对，不改代码。

## 元信息

| 项 | 值 |
|----|----|
| 关联 | `proposal.md` / `spec.md` |
| 任务数 | 3（其中仅 T01 改代码） |
| 预估总时长 | 1 小时内（改动为 1 个属性） |
| 级别 | L1 |

## 任务

- [x] **T01** `pages/wordlist/wordlist.wxml` 给「公开词单」行加一个显隐条件，使该行仅在当前用户为管理员时渲染（复用页面已有的管理员状态，不新增 data 字段、不新增 WXSS、不改 JS、不改请求体）。同一行内加代码注释，注释逐字包含 `合规 #026`。· 覆盖 AC-01, AC-02, AC-03, AC-04, AC-05, AC-06 · 验证：① 非管理员打开创建/编辑弹窗无该行且无空白占位 ② 管理员打开弹窗该行位置/文案/开关行为与改动前逐字一致 ③ `git diff --stat` 只有 `pages/wordlist/wordlist.wxml` 一个文件 ④ `grep -rn "合规 #026" pages/ utils/` 只命中这一处 · 文件：`pages/wordlist/wordlist.wxml`
- [x] **T02** 只读核对还原可行性：确认本次改动**没有**新增 data 字段、WXSS 规则、`utils/api.js` 方法或请求参数、storage key；确认 `wordlist.js` 的提交链路与 `utils/api.js` 的 `create / update` 逐字未变（`git diff` 中不出现这些文件）。· 覆盖 AC-06, AC-07 · 验证：`git diff --name-only` 结果仅 1 个文件；删除该条件后弹窗形态与改动前一致（可用 `git stash` 对照）· 文件：无（只读核对）
- [ ] **T03** 回归走查：创建/编辑弹窗的名称、描述、分类校验与提示文案、提交成功/失败提示与改动前一致；非管理员编辑已有公开词单并保存后其公开状态不变；非管理员新建词单为不公开。· 覆盖 AC-05, AC-07 · 验证：开发者工具 / 真机各走一遍创建与编辑（失败场景可断网模拟）· 文件：无（走查）

## 执行约定

1. **一次只做一个任务。** 做完 → 验证 → 勾选 → 提交，再开始下一个。
2. **提交信息带编号**：`feat(wordlist): 公开开关仅管理员可见（合规临时限制）[#026]`。
3. **发现新问题不顺手改**：记到 `TODO.md`，必要时新建 change。
4. **不得扩大改动面**：本 change 的价值在于"改动唯一、还原便宜"。任何"顺手统一一下"的想法一律记 `TODO.md`。
5. **每个任务结束时自问**：这条改动，三个月后的我能看懂为什么吗？（尤其是"为什么只有这一处"）

## 还原任务（不在本次执行，仅登记）

> 监管解除后由**新 change** 承接（`AGENTS.md` §4：需求变了就退回 draft 重新批准，不直接改本 change 状态）。

- 删除 `pages/wordlist/wordlist.wxml` 中带 `合规 #026` 标记的那一处界面条件（或 `git revert` 本次提交）。
- 不回滚数据（监管期内非管理员未建成公开词单，无需处理）。
- `specs/capabilities/wordlist-group/spec.md` 中本次新增的 AC 标记为「已撤销」，保留编号与原文（编号永不复用）。

## 验收记录

> 静态核对（T01/T02）已通过；真机 / 开发者工具走查（T03）需用户在本环境外执行。

| AC | 结论 | 证据 | 备注 |
|----|------|------|------|
| AC-01 | 静态通过 | `wordlist.wxml:193` 加 `wx:if="{{isAdmin}}"`；`wx:if` 为假时整行不渲染、不占高度 | 真机目视待 T03 |
| AC-02 | 静态通过 | 同上；`openEditDialog()`（`wordlist.js:390-411`）的 `createIsPublic` 初值取自词单自身状态，非管理员无法触达 `togglePublic()`，保存即维持原状 | 真机目视待 T03 |
| AC-03 | 静态通过 | 仅新增 `wx:if` 属性，节点结构、`class`、`bindtap`、`checked`、`color` 逐字未变；管理员 `isAdmin === true` 时渲染结果与改动前一致 | 真机目视待 T03 |
| AC-04 | 静态通过 | `data.isAdmin` 初值 `false`（`wordlist.js:29`）；`checkAdmin()` 失败/未登录时保持 `false` → 不渲染 | |
| AC-05 | 静态通过 | `wordlist.js` 提交链路与 `utils/api.js` 的 `create / update` **零改动**（`git diff --name-only` 中不出现）；创建弹窗 `onCreateTap()` 固定重置 `createIsPublic: false`（`wordlist.js:471`） | |
| AC-06 | 通过 | `git diff --name-only` 仅 `pages/wordlist/wordlist.wxml`（+ 台账/规范文档）；未新增 data 字段、WXSS 规则、接口方法、请求参数、storage key | 还原 = 删该 `wx:if`（或 `git revert`） |
| AC-07 | 静态通过 | 校验与提示逻辑全在 `wordlist.js`（`submitCreate` 515-536），本次未改；WXML 输入框、picker、按钮、文案逐字未变 | 真机走查待 T03 |

**遗留问题**

| 问题 | 影响 | 后续处理 |
|------|------|----------|
| 后端是否已拦截非管理员建公开词单未知；本次按用户选择只做 UI 隐藏、不加兜底 | 非管理员仍可抓包改 `isPublic` 建公开词单 | 用户已接受；如监管要求服务端强校验，另开 L3 change（已记入 `specs/compliance.md` C-01 的「已知缺口」） |

## 归档前检查

- [ ] 所有任务已勾选
- [ ] 每条 AC 都有验收结论
- [ ] 状态已由用户验收后改为 `verified`（不是 `approved`）
- [ ] 能力规范已更新（`specs/capabilities/wordlist-group/spec.md` 的 `last_reviewed` 与变更历史，AC 保留「合规临时限制 · 可还原」标注）
- [ ] `node scripts/spec.js check` 无错误
- [ ] 没有把调试代码留在仓库
