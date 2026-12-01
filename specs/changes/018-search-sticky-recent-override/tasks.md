# 任务清单：#018 吸顶与位置记忆 / 共用最近查询 / 管理员覆盖

> 全部任务在状态变为 `approved` 之前**保持未勾选**（draft 阶段不得开始写业务代码）。
> 2026-11-30 已批准（proposal 状态 `approved`），开始实施。勾选表示**代码已落地**，
> 真机/开发者工具的人工验证结论见文末「验收记录」。

## 元信息

| 项 | 值 |
|----|----|
| 关联 | `proposal.md` / `spec.md` / `design.md` |
| 任务数 | 7 |
| 预估总时长 | 约 2 天 |
| 外部依赖 | 后端 `jp-dict-java` #016（`existingInDictionary` 字段）——T06 / T07 需要它；T01~T05 不依赖，可先做 |

## 任务

- [x] **T01** 新增 `utils/recentSearch.js`：`rawList()` / `list()` / `push()` / `labelOf()`；上限 10 条、去重置顶；`SAMPLE_KEYWORDS` 4 条初始记录**在首次读取时写入存储**（之后即普通记录：参与去重、占名额、可被挤出）；区分「从未初始化」与「空数组」；读写异常各自 `console.error` 并降级 · 覆盖 AC-10, AC-12, AC-13, AC-15, AC-16 · 验证：**Node 桩测 11 项全 PASS**（首次读取落盘 4 条、已有记录不覆盖、空数组不重新种入、初始记录参与去重置顶、占名额被挤出、写入失败不抛）· 文件：`utils/recentSearch.js`

- [x] **T02** 首页接入共用最近查询：`recentSearches` 改为 `{keyword,label}` 对象数组，`data-keyword` 用完整 `keyword`、渲染用 `label`；普通查词与 AI 查词成功后走 `push()`；`onShow` 重读以保证与词单页同步；移除页面内硬编码数组 · 覆盖 AC-10, AC-11, AC-14, AC-15 · 验证：`node --check` 通过；WXML 事件绑定齐全（脚本核验 MISSING: none）；真机验证待做 · 文件：`pages/home/home.js`、`pages/home/home.wxml`

- [x] **T03** 词单内查词页接入同一份最近查询（与 T02 同一模块、同一展示规则） · 覆盖 AC-10, AC-14, AC-15 · 验证：同上（`node --check` + 绑定核验通过）· 文件：`pages/wordlist-add-search/wordlist-add-search.js`、`pages/wordlist-add-search/wordlist-add-search.wxml`

- [x] **T04** 两页搜索栏吸顶：用 `{{!wordDetail && searchResults.length > 0 && !loading}}` 驱动吸顶类（**只在结果列表态**），`top` 由 `statusBarHeight + 44` 内联给出；吸顶态 `z-index:120`（低于 `.custom-nav` 的 150）、背景 `#F5F7FA` 不透明 · 覆盖 AC-01, AC-02, AC-03, AC-04 · 验证：样式与绑定已落地；**滚动实测与 iOS textarea 层级需真机确认** · 文件：`pages/home/home.wxml`、`pages/home/home.wxss`、`pages/wordlist-add-search/wordlist-add-search.wxml`、`pages/wordlist-add-search/wordlist-add-search.wxss`

- [x] **T05** 两页位置记忆改「先量后切」：把切视图逻辑抽成 `openWordDetail(word, index)` 并移进 `scrollOffset` 回调；返回时按 `_pendingScrollTop` 恢复；`handleSearch` / `clearSearch` 清零 · 覆盖 AC-05, AC-06, AC-07, AC-08, AC-09 · 验证：`node --check` 通过，`savedScrollTop` 残留已全部清除；**滚动恢复需真机确认** · 文件：`pages/home/home.js`、`pages/wordlist-add-search/wordlist-add-search.js`

- [x] **T06** 首页底部覆盖按钮：`canOverride = isAdmin && _fromAi && _logId && existingInDictionary === true`；`.word-actions` 内「不符合预期」与「符合预期并加入词库」之间插入「覆盖」；样式照抄审核页 `.btn-warning`（橙 `#E6A23C` 底、白字、600 字重，边框同色）并加 `has-override` 3 按钮态收窄（内边距 12→8、字号 13→12，≤330px 屏 10px）；二次确认文案照抄审核页；`overriding` 守卫 + loading；成功后重拉详情并同步 `searchResults` 同项；失败只 `console.error`（请求层已 toast） · 覆盖 AC-17, AC-18, AC-19, AC-20, AC-21, AC-22, AC-23 · 验证：代码已落地、绑定核验通过；**三按钮不截断需 375pt/320pt 实测** · 文件：`pages/home/home.js`、`pages/home/home.wxml`、`pages/home/home.wxss`

- [x] **T07** 词单内查词页底部覆盖按钮：`.single-action-bar` 内改 `.single-action-row`，「加入当前词单」在左保持主色 `#5B8C7D`/44px/圆角 22px，「覆盖」在右**同高同圆角**、橙 `#E6A23C` 实心白字 600（照抄审核页 `.btn-warning` 配色字重），两者 `flex:1` 等分；`canOverride` 为假时不渲染且「加入当前词单」恢复全宽单按钮；`.member-tip` 仍在按钮上方独占一行 · 覆盖 AC-17, AC-19, AC-22, AC-23 · 验证：代码已落地；**两按钮/单按钮两种形态需真机确认** · 文件：`pages/wordlist-add-search/wordlist-add-search.js`、`pages/wordlist-add-search/wordlist-add-search.wxml`、`pages/wordlist-add-search/wordlist-add-search.wxss`

## 执行约定

1. **一次只做一个任务。** 做完 → 验证 → 勾选 → 提交，再开始下一个。
2. **提交信息带编号**：`feat(home): 搜索栏吸顶 [#018]`。
3. **发现新问题不顺手改**：记到 `TODO.md`，必要时新建 change。
4. **每个任务结束时自问**：这条改动，三个月后的我能看懂为什么吗？
5. 依赖关系：T01 → T02 → T03；T04 / T05 独立；T06 → T07（T07 照抄 T06 的菜单与守卫）。
6. **T06 / T07 需等后端 `jp-dict-java` #016 的字段可用**；未就绪前 `canOverride` 恒为假，页面不会报错。

## 验收记录

> 全部任务完成后填写。

| AC | 结论 | 证据 | 备注 |
|----|------|------|------|
| AC-01 | 待验收 | | |
| AC-02 | 待验收 | | |
| AC-03 | 待验收 | | |
| AC-04 | 待验收 | | |
| AC-05 | 待验收 | | |
| AC-06 | 待验收 | | |
| AC-07 | 待验收 | | |
| AC-08 | 待验收 | | |
| AC-09 | 待验收 | | |
| AC-10 | 待验收 | | |
| AC-11 | 待验收 | | |
| AC-12 | 待验收 | | |
| AC-13 | 待验收 | | |
| AC-14 | 待验收 | | |
| AC-15 | 待验收 | | |
| AC-16 | 待验收 | | |
| AC-17 | 待验收 | | |
| AC-18 | 待验收 | | |
| AC-19 | 待验收 | | |
| AC-20 | 待验收 | | |
| AC-21 | 待验收 | | |
| AC-22 | 待验收 | | |
| AC-23 | 待验收 | | |

**遗留问题**

| 问题 | 影响 | 后续处理 |
|------|------|----------|
| 覆盖会顺带加入默认收藏夹（后端既有语义） | 用户可能注意到收藏夹多词 | 记入能力规范已知限制，本次不改 |
| 10 字符按 UTF-16 码元计，生僻字占 2 | 极端字显示偏短 | 接受，记入已知限制 |
| 覆盖入口准确性依赖后端标记的实时性 | 标记后词被别处删除 → 覆盖失败并提示 | 按 AC-22 兜底，属正常异常路径 |
| 首页 3 按钮态字号降为 12px（≤330px 屏 10px） | 与既有 2 按钮态的 13px 不一致，肉眼可辨 | 已核算为不截断的最小代价；若后续评估不可接受，可改为「不符合预期」换行或改短文案（新 change） |
| **真机/开发者工具人工验证未做** | AC-01~AC-04（吸顶滚动）、AC-06/AC-07（位置恢复）、AC-21（覆盖后刷新）、AC-23（三按钮不截断）只有代码级验证 | **需在微信开发者工具 + 真机跑一遍**，结论回填「验收记录」表 |

## 验证中发现的缺陷与修复（2026-11-30）

### 缺陷：列表未滚动时，返回列表沿用了详情页的滚动位置

**现象**（用户实测反馈）：列表本身没有滚动过，但在单词详情里往下读了一段，返回列表时停在
详情页的那个滚动高度上 —— 表现为「按单词详情的滚动位置展示列表」。

**根因**：`backToResults()` 里保留了旧代码的守卫：

```js
if (savedScrollTop > 0) { wx.pageScrollTo(...) }   // ← 错误
```

列表未滚动时 `_pendingScrollTop === 0`，`pageScrollTo` **根本不执行**；
而小程序 `setData` 换内容后不会自动重置滚动位置，详情页那个 scrollTop 依然有效
（列表通常比详情更长，越界值本来就会被截断，所以停得住）。
于是只有"列表滚动过"的情况被修好，"列表没滚动"的情况恰好漏掉。

**修复**：两个页面的 `backToResults()` 改为**无条件** `wx.pageScrollTo`，包含 `scrollTop: 0`。
`pageScrollTo` 自身会把越界值截断到最大可滚高度，AC-07 仍然成立。

**追加（布局收敛）**：`setData` 回调时列表节点已替换，但页面高度可能仍在收敛，
首次滚动可能被当时的最大可滚高度截断。因此参照仓库既有做法
（`pages/wordlist-detail/wordlist-detail.js:586-589` 滚动后多次校正），
在 60ms 后再补一次同样的 `pageScrollTo`；`onUnload` 里清理该定时器，避免页面销毁后执行。

**回归验证**（Node 桩，三组场景 × 两页 = 12 项断言，全 PASS）：

| 场景 | 断言 | home | add-search |
|---|---|---|---|
| A 列表滚动过（520） | 进入详情滚到 0 | PASS | PASS |
| A | 返回首次滚到 520 | PASS | PASS |
| A | 60ms 后有二次校正 | PASS | PASS |
| B 列表**未滚动**（0） | 返回也调用滚动（**核心缺陷**） | PASS | PASS |
| B | 目标为 0（回顶部） | PASS | PASS |
| C 生命周期 | `onUnload` 清理滚动校正定时器 | PASS | PASS |

**为什么原来没测出来**：我之前的桩测把 `scrollTop` 桩成 `420`（列表滚过的场景），
只验证了"记录下来的值能被恢复"，没有覆盖 `0` 这个分支，正好绕过了缺陷。
这是测试用例设计的疏漏，已补。

## 已完成的自验证（非真机）

| 验证项 | 方式 | 结果 |
|---|---|---|
| 三个 JS 文件语法 | `node --check` | EXIT=0 |
| `utils/recentSearch.js` 行为 | Node 桩测 11 项（首次读取落盘 4 条、已有记录不覆盖、空数组不重新种入、初始记录参与去重置顶、占名额被挤出、写入失败不抛异常、labelOf 等） | 全 PASS |
| 两页 data 初始化与关键方法 | 最小 `Page` 桩加载，24 项断言 | 全 PASS |
| `canOverride` 七种组合 | 桩测：非管理员 / 普通结果 / 无 logId / 标记 false / null / 缺失 / 全满足 | 全 PASS |
| 「管理员身份晚到」时序 | 桩测：先渲染详情再 `checkAdmin` | 修复后 PASS（原先会卡死） |
| 先量后切 | 桩测：`selectWord` 后 `_pendingScrollTop` 正确、已进详情；`clearSearch` 清零 | 全 PASS |
| WXML 事件绑定完整性 | 脚本比对 WXML 的 `bind*` 与 JS 方法定义 | 两页 MISSING: none |
| `api.js` 导出 | Node 桩 `require` + 断言 | `aiAuditApi.approveOverride` 等全部存在 |
| `existingInDictionary` 透传 | 检查 `processSearchResults` 的 `...item` 展开 | PASS（后端字段会带到详情） |
| C-01 检查 | `grep wx.request` / `https://` 仅命中注释 | 无违规 |

## 归档前检查

- [ ] 所有任务已勾选
- [ ] 每条 AC 都有验收结论
- [ ] 状态已由人执行 `verify` 改为 `verified`（不是 `approved`）
- [ ] 能力规范已更新（`specs/capabilities/<能力>/spec.md` 的 `last_reviewed`）
- [ ] `node scripts/spec.js check` 通过
- [ ] 没有把调试代码（`console.log`、临时开关）留在仓库
