# 技术设计：查词搜索框改清除图标 + 查词结果独立成页（#019）

## 元信息

| 项 | 值 |
|----|----|
| 关联 AC | AC-01 ~ AC-54（AC-38 已删除，编号不复用） |
| 影响文件 | 见 §2 |
| 是否改接口 | 否（`utils/api.js`、`utils/request.js` 一行不改） |
| 是否改数据契约 | 否 |

## 1. 方案概述

两件事合在一批改动里做，因为它们改的是同一个搜索界面，分开做会把搜索栏的改法写两遍。

**（a）搜索栏**：删掉唯一可见的提交控件（`.search-btn`「查询」），改成条件渲染的清除图标 ✕；
提交改由 `textarea` 的 `confirm-type="search"` 触发既有的 `bindconfirm="handleSearch"`（提交链路一行不改）；
新增 `clearKeyword()` —— 只清 `searchKeyword` 并重新聚焦，**不触碰** `searchResults`；
查询失败时补一个「重试」按钮（失败态出口）；删除结果标题行原有的 `✕`。

**（b）页面拆分**：把 `pages/home/home` 拆成三层：

1. **`pages/home`（保留，瘦身）**：只负责输入关键词。提交后把关键词交给暂存模块，`navigateTo` 结果页，
   然后清空自己的输入框。仍是 Tab 页。
2. **`pages/search-result`（新增）**：承接原来的「结果列表 + AI 查词入口 + 分页 + 吸顶」，
   自己带一个预填关键词、可改词重查的搜索框；用户点选条目后暂存并 `navigateTo` 详情页。
3. **`pages/search-detail`（新增）**：承接原来的「单词详情 + 底部操作栏 + 加入词单弹层 + 覆盖 + AI 反馈 + 删除」。

为什么这么切：小程序**没有 `onBackPress`**，系统返回键的行为固定为"弹出页面栈顶"。
要让「详情 → 结果 → 首页」逐级可退，唯一可靠的办法就是一层一页。
`#018` 的滚动位置补丁（`_pendingScrollTop` + 60ms 二次校正）存在的根因是"两个视图共用一个页面实例"，
拆页后列表页实例始终存活，滚动位置天然保留，补丁可整体删除。

为什么不复用 `pages/word-detail`：该页绑定了 `#017` 的滑动切词（`wordNav` 令牌、四段式手势、预取相邻词），
而查词详情在用户认知里是"我查的那个词"，左右滑到别的词超出预期；合并两页还会同时动到已验证的 `#017` 行为。
按用户决定，**新详情页行为与今天的查词详情完全一致**。

为什么不复用旧 `clearSearch`：它同时清空结果、AI 入口、分页与位置记录，而本次要的是"只清输入框"。
两个语义必须分开，否则点一下 ✕ 列表就没了，与用户答复相反。

## 2. 影响面

| 文件 | 改动类型 | 说明 | 风险 |
|------|----------|------|------|
| `pages/home/home.wxml` | 修改 | 删 `.search-btn`；`textarea` 加 `confirm-type` + `focus`；右侧加条件渲染 ✕；删结果标题行 ✕；**删掉结果列表、详情、底部操作栏、加入词单弹层**（迁往新页）；补失败态与「重试」 | 高 |
| `pages/home/home.js` | 修改 | 新增 `clearKeyword()` / `searchFocus` / 失败态；保留配置加载与最近查询读取；提交改为「暂存 → 跳转 → 清空」；约 900 行迁出；删除 `_pendingScrollTop` / `_scrollCorrectTimer` / `backToResults` 等死代码 | 高 |
| `pages/home/home.wxss` | 修改 | 删 `.search-btn`；新增 `.search-clear` 与失败态样式；结果与详情样式随页面迁出 | 中（漏迁 = 新页无样式） |
| `pages/search-result/*` | 新增 | 结果列表页（js/wxml/wxss/json） | 高（路由必须同步） |
| `pages/search-detail/*` | 新增 | 详情页（js/wxml/wxss/json） | 高 |
| `utils/searchStage.js` | 新增 | 一次性令牌 + 内存暂存（关键词 / 条目对象） | 中（取不到时的降级） |
| `pages/wordlist-add-search/{wxml,wxss,js}` | 修改 | 搜索栏改 ✕ + 失败重试；详情态新增「更多」菜单（四项 + 两条显隐），**不动页面结构与页内切换** | 中（该页已有 `#016` 的 `searchAutoFocus`） |
| `pages/review-list/{wxml,js}` | 修改 | 「更多」菜单去掉「重新学习」、补「删除单词」（仅管理员）+ 删除成功后移出本队列并进下一张；加透明遮罩；接入跨页队列失效信号 | 中（复习队列状态是页面内私有 `this.queue`） |
| `utils/reviewQueueSignal.js` | 新增 | 统一「复习队列已变化」信号（`markChanged` / `hasChangedSince`） | 低 |
| `pages/word-detail/word-detail.js` | 修改 | **仅两处**：删除成功、重置成功后各加一行 `markChanged()`（结构与手势不动） | 低 |
| `app.json` | 修改 | `pages` 数组新增两条 | 高（C-07：漏了跳转白屏） |
| `specs/capabilities/word-search/spec.md` | 修改 | 归档时合并 AC 与 `owned_paths` | 低 |

**不改**：`utils/api.js`、`utils/request.js`、`utils/recentSearch.js`、`utils/wordNav.js`、
`pages/word-detail/*`（菜单样式与行为已是目标形态，本次只做对照基线）、`pages/wordlist/*`（词单卡片菜单）。

## 3. 数据流 / 时序

```text
首页输入关键词 → 键盘「搜索」
  → home.handleSearch()
      → 校验非空（空输入只提示 AC-08）
      → searchStage.stageQuery({ keyword })        [返回短令牌]
      → wx.navigateTo(pages/search-result?t=<token>)
      → 成功后清空自己的 searchKeyword（AC-16）

结果页 onLoad(options.t)
  → 取回关键词（缺失 → toast + navigateBack）
  → 预填搜索框（AC-17）
  → await getApp().waitForLogin()（C-05）
  → wordApi.search()（loading → 有结果 / 无结果 / 失败）
  → 成功：recentSearch.push(keyword)（AC-20）

用户点 ✕（任一处）
  → clearKeyword()
      → setData({ searchKeyword: '', searchFocus: false })
      → setTimeout(() => setData({ searchFocus: true }), 300)
  → 无网络请求、结果列表与失败态不变（AC-03 / AC-04 / AC-10）

结果页点条目
  → searchStage.stageItem({ item, index, keyword, isAiResult, logId })
  → wx.navigateTo(pages/search-detail?t=<token>)

详情页 onLoad(options.t)
  → 取回条目对象（缺失 → 提示「单词信息已失效，请重新查询」+ navigateBack，AC-23）
  → 渲染详情（普通 / AI 两分支）
  → 覆盖成功：更新本页 + 回写上一页实例对应条目（AC-24）
  → 删除成功：回写上一页移除该条 + navigateBack（AC-25）
```

**为什么用内存 + 令牌而不是 URL**

- 关键词上限 2000 字符，URL 长度不可控；
- 条目对象是完整词典数据（嵌套 definitions / examples），URL 完全放不下；
- `eventChannel` 存在"监听注册晚于 emit"的竞态（`utils/wordNav.js` 头部注释已记录该坑），
  令牌 + `onLoad` 同步 `take()` 的顺序是确定的。

**为什么数据由结果页自己查、而不是首页查完传过去**

- 结果页需要重查（AC-17），查询逻辑放在结果页只有一份；
- 首页只做"输入 + 跳转"，职责单一，也让清空交互不与查询耦合。

**关键状态**

| 字段 | 页面 | 类型 | 初始值 | 含义 |
|------|------|------|--------|------|
| `searchKeyword` | home / search-result / wordlist-add-search | String | `''` | 输入内容；驱动 ✕ 的显示 |
| `searchFocus` | home / search-result / wordlist-add-search | Boolean | `false` | 驱动 `focus`，仅 ✕ 后置 `true` |
| `searchFailed` | 同上三页 | Boolean | `false` | 是否展示失败提示与「重试」 |
| `searchResults` | search-result / wordlist-add-search | Array | `[]` | 结果列表（含高亮分段） |
| `loading` / `loadingMore` | 同上 | Boolean | `false` | 首屏 / 分页 |
| `currentPage` / `hasMoreResults` | 同上 | Number / Boolean | `1` / `false` | 分页 |
| `wordDetail` | search-detail / wordlist-add-search | Object\|null | `null` | 当前详情 |
| `showMenu` | search-detail / wordlist-add-search / review-list | Boolean | `false` | 「更多」菜单展开态 |
| `showResetConfirm` / `resetting` | search-detail / wordlist-add-search | Boolean | `false` | 重置二次确认与提交中（**复习页已无此功能**，AC-33） |
| `isAiResult` / `aiStreaming` / `canOverride` | 沿用现状语义 | Boolean | `false` | — |

> 注：`_pendingScrollTop`、`_scrollCorrectTimer` 随 `#018` 的 AC-05~AC-09 一并**删除**。
> 词单内查词页已有 `searchAutoFocus`（`#016`），与 `searchFocus` 用途不同：前者只在 `onReady` 后置一次，
> 后者由 ✕ 触发；二者互不覆盖，或统一为一个字段但不得破坏进页自动聚焦。

## 3.1 「更多」菜单的分流判定

菜单内容不是三份独立实现，而是同一套规则在三处复用：

| 条件 | 数据来源 | 结果 |
|------|----------|------|
| 详情来自 AI 查词 | `wordDetail._fromAi === true` | **整个按钮不渲染**（AC-31） |
| 在用户学习列表 | `wordDetail.fsrsCard != null` | 渲染「重新学习」，重置时传 `fsrsCard.epoch` |
| 不在学习列表 | `wordDetail.fsrsCard == null`（含后端未回填） | **不渲染**「重新学习」（AC-29 的安全降级） |
| 是管理员 | `isAdmin`（`authApi.getCurrentUser().userType === 1`） | 渲染「删除单词」（红色） |
| 不是管理员 | 同上 | **不渲染**「删除单词」（AC-30） |
| 复习页 | 队列项恒有 `fsrsCard` | **不显示**「重新学习」（点「忘记」即可重新学，AC-33） |

**为什么用 `fsrsCard` 而不是布尔字段**：重置接口要 `expectedEpoch` 做乐观锁，它只能来自卡片的 `epoch`。
只给布尔值的话，即使知道"在学"也拿不到 epoch，按钮点了必然 500/3008。
后端 `jp-dict-java` #017 因此在搜索接口按批量方式回填整个 `fsrsCard`（复用 `selectByUserAndWordIds`，1 条 SQL）。

**为什么后端未就绪时不报错**：`fsrsCard` 缺失 → 视为"不在学习列表" → 不显示「重新学习」。
这与 `#018` 的 `existingInDictionary === true` 严格判定同一思路：宁可少一个入口，也不给一个点了必然失败的操作。

**菜单关闭**：三条路径（点项 / 再点按钮 / 点空白遮罩）。遮罩是 `position:fixed` 全屏透明 `view`，
`z-index` 位于菜单之下。`home` 里早有 `closeMenu()` 却从未在 WXML 绑定，正是"点空白关不掉"的根因；
本次把遮罩绑到 `closeMenu`，三个页面统一（AC-39）。

**复习页删除后的队列处理**：`review-list` 的队列是页面内私有 `this.queue`。删除成功后必须先
`this.queue.splice(this.queueIndex, 1)`，再走既有的"下一张"渲染路径；不能只 `queueIndex++`，
否则会跳过被删卡后面那张、且被删卡仍留在数组里。队列长度为 0 时进入既有完成态。

**结果页计数口径（AC-41 ~ AC-45）**

结果标题行的 `N` 来自 `data.totalResults`，初始化时取**服务端返回的 total**（`res.data.total`，全量命中数，
不等于当前已加载条数）。因此删除一条后必须本地 `totalResults - 1`，否则数字与列表持续错位。

| 触发 | 处理 |
|---|---|
| 详情页删除成功 | 回写上一页：`searchResults` 移除该条 **且** `totalResults = Math.max(0, totalResults - 1)`，**同一次 `setData`** |
| 删除后列表为空 | 切无结果态：`searchResults = []`、`showAiSearch = true`，标题行随列表一起不渲染 |
| 删除失败 | 不改任何东西（在 `catch` 里直接返回） |
| AI 结果（标题不含数字） | 只移除该条，不动 `totalResults` |

**为什么用 `setData` 一次写两个字段**：AC-41 要求"不得出现条数变了、数字没变"的中间态。
`setData` 一次调用才是一次视图更新；分两次会有一帧错位（用户滑回列表时可能正好看到）。

**词单内查词页同理**（AC-42）：它是页内切换，删除后直接改自己的 `totalResults` 与 `searchResults`。
但注意该页的列表与详情共用一个 `data`，删除后还要走既有的返回列表流程（清 `wordDetail`）。

**`Math.max(0, ...)` 的必要性**（AC-43）：`totalResults` 是服务端全量总数，本地只减不加；
若服务端返回 0 而列表还有条目（数据不一致），减 1 会变负数并渲染成「找到 -1 个结果」。

**与 `#018` 的关系**：`#018` 覆盖成功后是"替换该条"，不改总数；本次删除是"移除该条"，要改总数。
两者都走同一个"回写上一页"通道，实现时不要合并成一个函数，避免语义混淆。
**跨页队列失效（AC-46 ~ AC-52）**

复习页把当天卡片缓存在 `this.queue`（外加 `queueIndex` / `initialTotal` / `completedCount`）。
别处改动后必须让它失效，否则会拿过期数据：

| 改动来源 | 导致的问题 | 现状 |
|---|---|---|
| 别处删除单词 | 队列里仍留着已删的词；点评分才收到 3001 被静默跳过（`review-list.js:616`） | **没接信号** |
| 别处重置学习卡 | 队列里仍是旧 `epoch` 的卡片；评分时把旧快照写回去，覆盖掉重置结果 | **没接信号** |
| 词单详情页「加入学习」 | 队列少卡 | 已接（`wordlist-detail.js:682` 置 `reviewListChangedAt`） |

**统一信号**：`app.globalData.reviewListChangedAt`（已存在，只是接得不全）。抽成 `utils/reviewQueueSignal.js`：
`markChanged()` 置时间戳、`hasChangedSince(ts)` 比较。三处删除/重置成功处调用 `markChanged()`。

**复习页侧**：`onShow` 里已有
```js
if (!this._booting && app.globalData.reviewListChangedAt > (this._lastQueueRefreshAt || 0)) this.initReview()
```
改为调 `hasChangedSince(this._lastQueueRefreshAt)`，语义不变。满足 AC-47/AC-48（晚于才拉，一次改动只拉一次）。

**复习中重拉不打断**（AC-49）：`initReview()` 首行会 `setData({ loading: true, todayView: null })`，
而 `loading` 为真时 wxml 走的是「加载中...」分支——**这会盖掉正在看的卡片**。
所以重拉时要区分两种情况：队列已有内容（复习中）时**不要置 `loading`**，只在后台换队列；
队列为空（空闲态）时才展示 loading。

> ⚠️ 这是接入时必须处理的细节，否则用户在复习中途切出去又回来会闪一次加载页。

**自身删除不重拉**（AC-50）：复习页删卡走 `_dropCardFromQueue()` 后，若也调 `markChanged()`，
`reviewListChangedAt` 会大于 `_lastQueueRefreshAt`，下次 `onShow` 就白拉一次。
处理：删卡后**先** `markChanged()` **再**把 `_lastQueueRefreshAt = Date.now()`，两者同批赋值，使自己这次改动不触发重拉；
这样别的设备/页面的改动仍能通过后续的时间戳区分出来。

**重拉失败**（AC-52）：`initReview` 的 `catch` 已有 `loadError`，但要保证**不清空 `this.queue`**——
现在 `this.queue` 只在 `try` 内成功路径被赋值，失败时自然保留旧值，符合要求；只需在 catch 里不要额外重置队列字段。

**复习页计数口径（AC-35 ~ AC-37）**

现有计数量的语义必须分清，删除时**只动一个**：

| 量 | 含义 | 删除一张卡后 | 复习完一张（长期记忆毕业）后 |
|---|---|---|---|
| `this.queue.length` | 剩余待处理卡 | 减 1（`splice`） | 减 1（`splice`） |
| `this.initialTotal` | **本次应复习总数** | **减 1** | 不变 |
| `this.completedCount` | **已完成复习数** | **不变** | 加 1 |
| `dueCount`（页面状态） | 剩余数 | `updateBadgeLocally()` 重算 | 同左 |
| tabBar 角标 | 剩余数（iOS >99 显示 `99+`） | `updateBadgeLocally()` 重算 | 同左 |

**「重算」具体指什么**：执行 `updateBadgeLocally()`，它内部做两件事 ——
① `remaining = Math.max(0, queue.length - queueIndex)`；
② `setData({ dueCount: remaining })` 并同步 tabBar 角标（>0 则 `setTabBarBadge`，=0 则 `removeTabBarBadge`）。
**不发网络请求、不重拉队列**（AC-35 ④）。

> ⚠️ `dueCount` 在界面上的唯一渲染点是空闲态兜底分支
> （`review-list.wxml:70`「今日复习 N 个单词待复习」），卡片态渲染不出来。
> 所以删除时用户**当下能看到的**是 tabBar 角标少 1；`dueCount` 的变化在退出复习后生效。

**为什么不给 `completedCount++`**：删除**不是**"复习了一次"。若加 1，内部记录会虚高，
与用户实际完成的复习数不符。

**为什么 `initialTotal` 仍要维护**：它现在是**死数据**——`updateStats()` 算出的 `todayStats` 与
`progressPercent` 在全仓 WXML/WXSS 中**零命中，从未渲染**。本次按用户决定**一并删除**这两个字段与相关计算，
只保留 `initialTotal` 作为"本次应复习总数"的内部记账（`completedCount` 亦同），
避免以后要显示进度时无从取数；**不再由它计算任何百分比**。

> ⚠️ `confirmReset` 现在只 `splice`、不减 `initialTotal`（`review-list.js:790`），
> 导致内部"应复习总数"与实际不符。**本次该代码整体删除**（复习页不再有重置入口，见 AC-33），
> 缺陷随之消失，不需要单独修。

**实现方式**：抽一个私有方法 `_dropCardFromQueue()`，内部做 `splice` + `initialTotal = Math.max(0, initialTotal - 1)`
+ `updateBadgeLocally()`，**只调用一次**（`updateStats()` 随 `todayStats` / `progressPercent` 一并删除）。
之后才 `await this.showCurrentCard()` 渲染下一张——`showCurrentCard` 自身不碰计数（AC-36）。
失败路径（AC-37）在 `try` 的 `catch` 里直接 `return`，不调 `_dropCardFromQueue`，队列与计数天然不变。

**跳过死卡也要刷角标（AC-53）**：`skipCurrentCard()` 现在只调 `updateStats()`，不调 `updateBadgeLocally()`，
所以「首次加载队列时就跳过死卡」这条路径下角标会停在旧值（要等下一次评分或 `onShow`，而 `onShow` 还有 3 秒去重）。
把 `updateStats()` 的五个调用点统一换成 `updateBadgeLocally()` 后，该偏差自动消失。
`completedCount++` 的口径**保持不变**（`#003` AC-RS-10 的静默跳过约定）。

**跨设备不额外检测（AC-54）**：`reviewListChangedAt` 是本地内存值，只能感知本机操作；
他人删词只能靠「重拉队列时服务端过滤」与「评分时 3001 静默跳过」。本次**不**为跨设备新增周期请求。

**复习页不再有「重新学习」**（AC-33）：用户在复习态点「忘记」就能让该词重新进入学习，重置入口是重复的。
因此 `openResetConfirm` / `cancelReset` / `confirmReset`、`showResetConfirm` / `resetting` 两个 data 字段、
以及那段 `reset-ov` 确认弹窗的 WXML/WXSS **一并删除**；`pages/word-detail` 与新的查词详情页仍保留重置能力。

## 4. 接口约定

无新增、无修改。沿用 `utils/api.js` 既有导出：`wordApi.search`、`wordApi.remove`、`audioApi`、
`wordlistApi.favorite/unfavorite/getDefault`、`aiDictApi.submitAsyncQuery/queryAsyncResult/markCorrect/markIncorrect`、
`aiAuditApi.approveOverride`、`userApi.getLearningConfig`、`authApi.getCurrentUser`、`groupSource.fetchJoinLists`。

## 5. 边界与降级

| 情况 | 处理方式 | 用户看到什么 |
|------|----------|-------------|
| 暂存令牌过期/丢失 | `take()` 返回 `null` → 提示 + `navigateBack` | 「单词信息已失效，请重新查询」 |
| 结果页在途请求时用户返回 | 页面实例销毁，回调先判断再 `setData` | 无异常、无报错 toast |
| 重复点击结果项 | `_navigating` 在途守卫 | 只进一次详情 |
| 查询超时/断网 | 页面展示失败提示 +「重试」；`request.js` 仍弹统一 toast | 与现状一致 + 一个明确出口 |
| 覆盖/删除成功但上一页实例已销毁 | 跳过回写，仅 `console.error`（C-06 出口） | 无感知，下次重查即最新 |
| 点 ✕ 后 iOS 未弹键盘 | 输入框仍聚焦，用户可再点一次 | 无报错 |
| 未登录冷启动 | 结果页/详情页 `onLoad` 先 `await waitForLogin()`（C-05） | 与现状一致 |

## 6. 兼容与回滚

- 纯前端页面与交互改动，无接口、无存储键（`searchStage` 是纯内存）、无数据迁移。
- **回滚**：`git revert` 拆页那个提交即可，`app.json` 两条路由一并回退；不存在脏数据。
- **发布顺序**：两件事在同一批改动内完成，不依赖后端，可独立于后端发布。

## 7. 验证手段

| 验证项 | 手段 | 通过标准 |
|--------|------|----------|
| ✕ 三态 | 开发者工具：空 / 非空 / 点 ✕ 后 | 按 AC-01/AC-02 显隐；热区可点 |
| 提交 | 模拟器键盘「搜索」键 | 与旧「查询」结果一致 |
| 空提交 | 空输入按「搜索」 | 提示「请输入查询内容」，无请求 |
| 失败重试 | 断开网络查一次 → 恢复 → 点「重试」 | 重查成功且失败态消失 |
| 请求未发 | Network 面板 | 点 ✕ 后无新请求 |
| 路由完整 | `node scripts/spec.js check` | 27 个页面文件齐全 |
| 绑定完整 | 脚本比对三页 WXML `bind*` 与 JS 方法 | MISSING 为 0 |
| 页面栈 | 开发者工具「页面栈」面板 | 首页(1) → 结果(2) → 详情(3) |
| 返回行为 | 安卓真机实体返回键 / iOS 左缘右滑 | 逐级回退，不越级、不退出 |
| 滚动保留 | 结果页滚到第 12 条 → 进详情 → 返回 | 位置不变 |
| 覆盖/删除回写 | 管理员 + 已存在 AI 结果 / 普通词 | 返回列表看到新释义 / 该条已消失 |
| 回归 | `#018` 的 23 条 AC 重跑 | 全部通过 |

## 8. 备选方案与否决理由

| 方案 | 优点 | 缺点 | 结论 |
|------|------|------|------|
| A 三层拆分 + ✕（采用） | 系统返回逐级可退；滚动位置天然保留；职责清晰 | 需搬迁约 1100 行 | ✅ |
| B 结果页内切详情 | 改动量最小 | 系统返回从详情直接回首页（跳层），正是要解决的问题 | ❌ |
| C 只搬列表、详情复用 `word-detail` | 复用已有页面 | 需把 AI 反馈/覆盖并进 `#017` 滑动页，风险更高，且用户要求行为不变 | ❌ |
| D 保留「查询」按钮并叠加 ✕ | 不改变提交习惯 | 用户明确否决 | ❌ |
| E 图标字体实现 ✕ | 统一 | 违反 C-08 | ❌ 纯 CSS 即可 |
| F 两个 change 分开实施 | 粒度更细 | 搜索栏改法要写两遍（#020 复制到新页），验收也跑两遍 | ❌ 用户选择合并 |

## 9. 宪法对照

- [x] C-01 请求未绕过 `request.js`（页面只调 `utils/api.js`）
- [x] C-02 未改动环境判定
- [x] C-03 ID 保持字符串（暂存与传参全程 `String`）
- [x] C-04 FSRS 字段转换未外溢
- [x] C-05 新页 `onLoad` 中需要 token 的请求已 `await waitForLogin()`
- [x] C-06 每个 catch 都有出口（toast / 注释说明 / `console.error`）
- [x] C-07 路由同步 `app.json`
- [x] C-08 未引入依赖与资源（✕ 用纯样式）
- [x] C-12 未超出非目标（不动 `word-detail`、不拆词单页结构、不改接口）
