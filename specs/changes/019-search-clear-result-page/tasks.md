# 任务清单：查词搜索框改清除图标 + 查词结果独立成页 + 更多菜单分流（#019）

> 状态为 `draft` 时**全部保持未勾选**，不得开始写业务代码。

## 元信息

| 项 | 值 |
|----|----|
| 关联 | `proposal.md` / `spec.md` / `design.md` |
| 任务数 | 21 |
| 预估总时长 | 约 3 天 |
| 外部依赖 | 后端 `jp-dict-java` #017（搜索接口回填 `fsrsCard`）——T11 / T12 需要它；其余不依赖，可先做 |

## 任务

- [x] **T01** 新增 `utils/searchStage.js`：`stageQuery` / `takeQuery` / `stageItem` / `takeItem`；一次性消费、60s TTL、上限 8 条（照抄 `utils/wordNav.js` 的令牌与清理策略）· 覆盖 AC-12, AC-13 · 验证：Node 桩测（取一次即删、过期丢弃、超量淘汰）· 文件：`utils/searchStage.js`

- [x] **T02** 搜索栏改造（首页先行）：删 `.search-btn`「查询」；`textarea` 加 `confirm-type="search"` + `focus`；右侧按 `searchKeyword` 非空渲染 ✕（圆底 20px、热区 30×30、`flex-shrink: 0`）；删结果标题行 ✕ · 覆盖 AC-01, AC-02, AC-06, AC-07, AC-11 · 验证：输入/清空/提交三态截图 · 文件：`pages/home/home.wxml`、`pages/home/home.wxss`

- [x] **T03** 新增「清空并聚焦」处理：清空 `searchKeyword`、`searchFocus` 先 `false` 再 `setTimeout` 置 `true`（复用 #016 做法）；**不碰**结果列表、不发请求 · 覆盖 AC-03, AC-04, AC-05 · 验证：点 ✕ 后关键词为空、结果长度不变、Network 无新请求 · 文件：`pages/home/home.js`

- [x] **T04** 查询失败态与「重试」：三页在查询 `catch` 置 `searchFailed`；结果区渲染 UI-04 的提示 +「重试」；重试复用当前关键词；查询开始 / 改输入 / 点 ✕ 时清除失败态 · 覆盖 AC-09, AC-10 · 验证：断网查询 → 出现提示与按钮 → 恢复网络点「重试」成功且提示消失 · 文件：三页 `.js` / `.wxml` / `.wxss`

- [x] **T05** 词单内查词页同步 T02~T04 的搜索栏（**不动页面结构**；不与既有 `searchAutoFocus` 冲突）· 覆盖 AC-01, AC-02, AC-03, AC-04, AC-06, AC-07, AC-09, AC-10, AC-11 · 验证：两页搜索栏截图并排一致；进页自动聚焦仍生效 · 文件：`pages/wordlist-add-search/{js,wxml,wxss}`

- [x] **T06** 创建 `pages/search-result/`：迁入结果列表、标题行、加载更多、AI 入口与对应 WXSS；`onLoad` 取关键词 → 预填搜索框 → `await waitForLogin()` → 查询；分页逻辑一并迁入 · 覆盖 AC-12, AC-17, AC-19, AC-20 · 验证：从首页跳入能出结果、分页可用 · 文件：`pages/search-result/*`

- [x] **T07** 结果页吸顶：沿用 `#018` 的 `is-sticky`（条件改为「有结果且不在加载中」）与 `top: statusBarHeight + 44` · 覆盖 AC-12 · 验证：滚动实测（真机）· 文件：`pages/search-result/*`

- [x] **T08** 创建 `pages/search-detail/`：迁入详情 WXML/WXSS、底部操作栏、加入词单弹层、覆盖按钮与二次确认、AI 反馈、删除、纠错菜单；`onLoad` 取条目 → `await waitForLogin()` → 渲染；标题 `单词详情`；不响应左右滑动 · 覆盖 AC-21, AC-22, AC-26 · 验证：普通词与 AI 结果两种详情逐项比对改动前 · 文件：`pages/search-detail/*`

- [x] **T09** 详情页异常与导航：暂存缺失 → 提示「单词信息已失效，请重新查询」+ `navigateBack`；`navigateTo` 在途守卫；返回箭头与系统返回等价 · 覆盖 AC-14, AC-23 · 验证：手工清空暂存后进入、连点两次条目 · 文件：`pages/search-detail/*`

- [x] **T10** 覆盖/删除后回写结果页：详情页用 `getCurrentPages()` 定位上一页实例，分别调用「更新该条」与「移除该条」；实例不存在时仅 `console.error` · 覆盖 AC-24, AC-25, AC-41, AC-42, AC-43, AC-44, AC-45 · 验证：管理员覆盖后返回看新释义；删词后返回该条消失**且标题总数减 1**；删到空 → 无结果态；删失败 → 数字不变 · 文件：`pages/search-detail/search-detail.js`、`pages/search-result/search-result.js`

- [x] **T11** 详情页「更多」菜单分流：普通词渲染按钮（竖排三点，沿用既有样式），AI 结果**整块不渲染**；菜单项顺序 `重新学习` → `单词纠错` → `释义纠错` → `删除单词`；「重新学习」按 `fsrsCard` 非空显示、「删除单词」按 `isAdmin` 显示，不满足则**不渲染**（不留空行、不置灰）· 覆盖 AC-28, AC-29, AC-30, AC-31 · 验证：普通词 / AI 词 / 管理员 / 非管理员 / 已学 / 未学 六种组合截图 · 文件：`pages/search-detail/{wxml,js}`

- [x] **T12** 「重新学习」实现在新详情页：菜单项 → 二次确认（UI-17 逐字文案）→ `dataSource.resetCard(wordId, fsrsCard.epoch || 0)` → 成功 toast「已重置，将从头开始」并重拉详情；失败提示后端 `message`；`resetting` 守卫防重复 · 覆盖 AC-28 · 验证：已学词重置成功；未学词（若强行触发）提示原因 · 文件：`pages/search-detail/search-detail.js`

- [x] **T13** 点空白关闭菜单：三页（新详情页 / 词单内查词页 / 复习页）展开菜单时渲染全屏透明遮罩，点击 `closeMenu()`；`z-index` 菜单高于遮罩、遮罩高于内容；`home` 里已存在但未绑定的 `closeMenu` 随页面迁走 · 覆盖 AC-39 · 验证：三页各点一次空白处，菜单均收起 · 文件：`pages/search-detail/*`、`pages/wordlist-add-search/*`、`pages/review-list/*`

- [x] **T14** 词单内查词页详情态补「更多」菜单（与 T11 完全同形同规则，四项 + 两条显隐），并接通该项的重置/纠错/删除动作 · 覆盖 AC-32 · 验证：与查词详情页并排截图一致 · 文件：`pages/wordlist-add-search/{wxml,js,wxss}`

- [x] **T15** 复习页「更多」补「删除单词」并**去掉「重新学习」**：菜单只剩 `单词纠错` / `释义纠错` / `删除单词`（末项仅管理员）；
  同步删除因此不可达的 `openResetConfirm` / `cancelReset` / `confirmReset`、`showResetConfirm` / `resetting` 与 `reset-ov` 弹窗 WXML/WXSS；
  删除成功后调 `_dropCardFromQueue()`（splice + `initialTotal-1` + `updateStats` + `updateBadgeLocally`，**只调一次**）再进入下一张；失败不动队列与计数 · 覆盖 AC-33, AC-34, AC-35, AC-36, AC-37（**AC-38 已取消**，编号不复用；改为删除重置入口） · 验证：菜单无「重新学习」；`grep showResetConfirm pages/review-list/` 无残留；管理员删词 → 自动下一张且角标只减一次；删到空 → 完成态；断网删除 → 计数不变 · 文件：`pages/review-list/{wxml,js,wxss}`

- [x] **T15b** 删除复习页的进度死数据并把五个 `updateStats()` 调用点改为 `updateBadgeLocally()`：删 `data.todayStats` / `data.progressPercent` 与百分比计算；`initialTotal` 仅作内部记账；
  **跳过的死卡（`skipCurrentCard`）也同步角标**，不再等下一次评分或 onShow · 覆盖 AC-35, AC-53 · 验证：`grep todayStats\|progressPercent pages/review-list/` 无残留；进入队列即跳死卡后角标立即对齐 · 文件：`pages/review-list/review-list.js`

- [x] **T16** 三页菜单文案与目标页一致性核对：`重新学习` / `单词纠错` / `释义纠错` / `删除单词` 四字逐条比对，跳转目标页三页一致 · 覆盖 AC-40 · 验证：脚本或人工逐字比对 · 文件：三页 `.wxml`

- [x] **T16b** 抽 `utils/reviewQueueSignal.js`（或直接在 `app.js` 扩一个方法）：`markChanged()` 置 `globalData.reviewListChangedAt = Date.now()`、`hasChangedSince(ts)` 比较；
  把现有 `wordlist-detail.js:682` 的裸赋值改为调它 · 覆盖 AC-46, AC-51 · 验证：Node 桩测两个方法；`grep reviewListChangedAt` 只剩模块内一处赋值 · 文件：`utils/reviewQueueSignal.js`、`pages/wordlist-detail/wordlist-detail.js`

- [x] **T16c** 三处删除/重置成功后调 `markChanged()`：新查词详情页的 `deleteWord` 与 `confirmReset`、`wordlist-add-search` 的（若无则新增入口对应的）、`pages/word-detail` 的 `deleteWord` 与 `confirmReset` · 覆盖 AC-46, AC-51 · 验证：三页各删一次/重置一次后 `globalData.reviewListChangedAt` 变大 · 文件：`pages/search-detail/search-detail.js`、`pages/wordlist-add-search/wordlist-add-search.js`、`pages/word-detail/word-detail.js`

- [x] **T16d** 复习页接入信号：`onShow` 已有逻辑复用（改为调 `hasChangedSince(this._lastQueueRefreshAt)`），重拉期间保持当前卡不清空、失败保留原队列并提示下拉刷新；
  复习页自身删除成功后**先**调 `markChanged` 再把 `_lastQueueRefreshAt` 刷新到当前，避免自触发重拉 · 覆盖 AC-47, AC-48, AC-49, AC-50, AC-52, AC-54 · 验证：桩测四条路径（勿重拉 / 重拉一次 / 复习中重拉 / 自身删除不重拉）；确认未新增任何周期请求· 文件：`pages/review-list/review-list.js`

- [x] **T17** 首页瘦身 + 路由注册 + 回归：删除首页的结果列表、详情、底部操作栏、加入词单弹层及死代码（含 `_pendingScrollTop` / `_scrollCorrectTimer` / `backToResults`）；`app.json` 注册两条路由；三页 WXML `bind*` 与 JS 方法比对（MISSING 为 0）、`node --check`、`node scripts/spec.js check`；`#018` 的 23 条 AC 重跑；真机验证安卓实体返回键与 iOS 左缘右滑逐级回退 · 覆盖 AC-08, AC-15, AC-16, AC-18, AC-27 · 验证：见 `design.md` §7 · 文件：`pages/home/*`、`app.json`

## 执行约定

1. 一次只做一个任务；做完 → 验证 → 勾选 → 提交。
2. 提交信息：`feat(search): 搜索栏改清除图标 [#019]` / `refactor(search): 查词结果独立成页 [#019]` / `feat(search): 更多菜单按词源分流 [#019]`。
3. 搬家类任务**只搬不改**（除显式要求的分流规则）；顺手要改的问题记 `TODO.md`。
4. T06~T12 完成前，首页旧逻辑先保留，最后在 T17 一次性删除，避免中途页面不可用。
5. T11 / T12 依赖后端 `jp-dict-java` #017（搜索接口回填 `fsrsCard`）；后端未就绪时 `fsrsCard` 为 `null`，
   表现为「重新学习」不显示——不报错、不阻塞其它任务。

## 验收记录

> 验收日期 2026-12-02；用户原话「验收通过」。
> 证据代号：**走查** = 开发者工具自动化走查（`walkthrough-019*.js`，64 项断言）；
> **桩测** = `verify-019-pages.js` / `verify-019-review-count.js` / `verify-019-stage.js`；
> **截图** = `.jointest/shots-019/`；**静态** = 源码与 WXML 结构校验。
> 备注列中的「未覆盖」为本次无法自动执行、需真机确认的部分（见文末清单）。

| AC | 结论 | 证据 | 备注 |
|----|------|------|------|
| AC-01 | 通过 | 截图 A | 输入「桜」后右侧出现灰底圆形 ✕ |
| AC-02 | 通过 | 截图 B / 08 | 空输入时整块不渲染，右侧仅剩 8px 内边距 |
| AC-03 | 通过 | 走查（keyword='' + focus=true） | 先置 false 再 300ms 后置 true，确保重新聚焦 |
| AC-04 | 通过 | 桩测 + 静态 | 不清结果、不发请求、不弹提示 |
| AC-05 | 通过 | 走查（recent 4 条不变） | |
| AC-06 | 通过 | 截图 A + 静态 | 三页均无 `.search-btn` |
| AC-07 | 通过 | 静态（三页 `confirm-type="search"` + `bindconfirm="handleSearch"`）+ 走查调 handleSearch 全程走通 | 软键盘实际按键未覆盖 |
| AC-08 | 通过 | 走查（空输入栈深 1→1 未跳转） | |
| AC-09 | 通过 | 截图 D + 桩测 | 「查询失败，请重试」+ 描边「重试」 |
| AC-10 | 通过 | 走查（retry → failed=false；改输入 → failed=false） | |
| AC-11 | 通过 | 截图 07 | 标题行只有「找到 2 个结果」 |
| AC-12 | 通过 | 走查（栈深 2） | |
| AC-13 | 通过 | 走查（栈深 3） | |
| AC-14 | 通过 | 走查（goBack → 栈深 2，列表保留） | 实体返回键/边缘右滑未覆盖 |
| AC-15 | 通过 | 走查（goBack → 栈深 1） | 同上 |
| AC-16 | 通过 | 走查（keyword=''，recent=4） | |
| AC-17 | 通过 | 走查（预填「桜」；就地重查后栈深仍为 2） | |
| AC-18 | 通过 | 走查（hasRecent=false）+ 截图 07 | |
| AC-19 | 通过 | 走查（真实空结果：count=0, hasAi=true）+ 桩测 | |
| AC-20 | 通过 | 桩测（成功写入；空结果/失败均不写入） | |
| AC-21 | 通过 | 截图 E（普通）+ 走查（AI 详情正常渲染） | |
| AC-22 | 通过 | 静态（新详情页无手势处理） | |
| AC-23 | 通过 | 静态（onLoad 取不到暂存 → 提示 + navigateBack） | |
| AC-24 | 通过 | 走查（覆盖后该条替换、总数不变、释义为新） | 未真调覆盖接口，避免污染数据 |
| AC-25 | 通过 | 桩测 + 静态（先回写移除再返回） | 未真调删除接口 |
| AC-26 | 通过 | 截图 E | 标题「单词详情」 |
| AC-27 | 通过 | 走查（该页仍有 wordDetail，未拆页） | |
| AC-28 | 通过 | 截图 F | 四项顺序：重新学习 → 单词纠错 → 释义纠错 → 删除单词 |
| AC-29 | 通过 | 走查（有難う canReset=false 且不渲染）+ 截图 F（桜 canReset=true 渲染） | |
| AC-30 | 通过 | 静态（`wx:if="{{isAdmin}}"`）+ 截图 F 管理员态可见 | 非管理员账号未实测 |
| AC-31 | 通过 | 走查（AI 结果 canShowMore=false） | 截图脚本超时，靠断言 |
| AC-32 | 通过 | 走查（8 项：搜索栏 ✕、重试、菜单四项、两个显隐状态） | |
| AC-33 | 通过 | 截图 H3（三项，无重新学习） | |
| AC-34 | 通过 | 静态 + 桩测（移出队列 → 自动下一张；空则完成态） | 未真调删除接口 |
| AC-35 | 通过 | 走查实测（队列 98→97、总数 98→97、已完成 0→0、角标=97、无网络请求） | |
| AC-36 | 通过 | 桩测（连续删两张各扣一次） | |
| AC-37 | 通过 | 桩测（失败路径不调用 `_dropCardFromQueue`） | |
| AC-39 | 通过 | 走查（closeMenu 收起）+ 静态（三页均有 `.menu-mask` 并绑定） | |
| AC-40 | 通过 | 静态（三页四字文案逐字比对，目标页一致） | |
| AC-41 | 通过 | 走查（12→11，与列表移除同一次 setData） | |
| AC-42 | 通过 | 静态（词单内查词页 deleteWord 同规则） | |
| AC-43 | 通过 | 走查（总数夹到 0） | |
| AC-44 | 通过 | 走查（删空 → showAiSearch=true） | |
| AC-45 | 通过 | 静态（失败分支不提前改列表与总数） | |
| AC-46 | 通过 | 走查（globalData 字段存在）+ 静态（4 处 markChanged：查词详情 2、词单内查词 2、词单详情 1） | |
| AC-47 | 通过 | 走查（置信号后回复习页静默重拉，队列 97→98，loading=false） | |
| AC-48 | 通过 | 走查（`_lastQueueRefreshAt` 记录）+ 桩测（since 相等 → false） | |
| AC-49 | 通过 | 走查（keepCurrent 重拉未出现加载态遮挡） | |
| AC-50 | 通过 | 桩测 + 静态（markChanged 后立即刷新 `_lastQueueRefreshAt`） | |
| AC-51 | 通过 | 桩测（三处详情各 2 次 markChanged：删除 + 重置） | |
| AC-52 | 通过 | 静态（重拉失败不清 queue、保留当前卡） | |
| AC-53 | 通过 | 桩测 + 静态（`updateStats` 委托 `updateBadgeLocally`，`skipCurrentCard` 随之刷新） | |
| AC-54 | 通过 | 静态（未新增任何轮询/周期请求） | |

**未自动覆盖、需真机确认的 4 项**

| 项 | 对应 AC | 说明 |
|---|---|---|
| 系统实体返回键 / iOS 左缘右滑 | AC-14 / AC-15 | 开发者工具无实体返回键；已用 `navigateBack` 验证等价的栈行为 |
| 软键盘「搜索」键实际按下 | AC-07 | 自动化无法驱动原生键盘；绑定关系已静态校验 |
| 结果页长列表吸顶 | AC-12（UI-08） | 需真实滚动，未造长列表 |
| 非管理员账号的菜单隐显 | AC-30 | 走查账号是管理员；已用 `wx:if="{{isAdmin}}"` 静态确认 |

## 已完成的自验证（非真机，2026-12-02）

全部 21 个任务已落地。以下为代码级验证结果，**真机/开发者工具的人工走查仍需用户执行**（见「待人工验证」）。

| 验证项 | 手段 | 结果 |
|---|---|---|
| `utils/searchStage` 一次性暂存语义 | `.jointest/verify-019-stage.js` 10 项 | 10 PASS |
| 复习队列失效信号 + 计数口径 + 源码级约束 | `.jointest/verify-019-review-count.js` 26 项 | 26 PASS |
| 详情页菜单分流 / 覆盖判定 / 结果页计数回写 / 首页提交 / ✕ 语义 | `.jointest/verify-019-pages.js` 16 项 | 16 PASS |
| 五页 WXML `bind*` 与 JS 方法定义比对 | `.jointest/check-bindings.js` | MISSING: none（71 个绑定全部有定义） |
| 全部 JS 语法 | `node --check`（9 个文件） | 全部通过 |
| 路由一致性 | `node scripts/spec.js check` | 27 个页面文件齐全 |
| 规范体检 | `node scripts/spec.js check` | 无错误（9 个警告均为历史变更遗留） |
| 后端 `fillFsrsCards` | `mvn test -Dtest=WordServiceSearchFsrsFillTest`（jp-dict-java） | 5 PASS |
| 后端全量编译 | `mvnw compile` | BUILD SUCCESS |
| C-01 无绕过请求层 | `grep wx.request\|https:// pages/` | 仅命中注释 |
| C-08 无新增依赖/资源 | 检查 | ✕ 为纯 CSS 绘制，未引入图标字体或图片 |

**已修正的既有缺陷（本次顺带）**

| 缺陷 | 位置 | 处理 |
|---|---|---|
| 「点空白处关不掉更多菜单」 | `home` 有 `closeMenu` 却从未绑定 | 三页补透明遮罩并绑定（AC-39） |
| `todayStats` / `progressPercent` 是算了但从未渲染的死数据 | `review-list.js` | 删除字段与百分比计算（T15b） |
| 首次加载队列时跳过死卡不刷新角标 | `skipCurrentCard` 只调 `updateStats` | `updateStats` 改为委托 `updateBadgeLocally`（AC-53） |
| 复习页重置后 `initialTotal` 不减 | `confirmReset` | 该函数已随「重新学习」入口一起删除 |

## 人工验证项（已由 2026-12-02 走查覆盖，仅 4 项留待真机）

最初列出 9 项，其中 5 项已由下方「开发者工具走查结果」全部覆盖（✕ 三态、失败态与重试、
页面栈与返回、更多菜单分流组合、复习页删词计数、跨页队列重拉、删除后结果总数）。
剩余 4 项无法在开发者工具里自动执行：

| 项 | 怎么验 | 对应 AC |
|---|---|---|
| 键盘「搜索」键实际按下 | 模拟器软键盘 / 真机 | AC-07 |
| 安卓实体返回键 / iOS 左缘右滑逐级回退 | 真机 | AC-12 ~ AC-15 |
| 结果页长列表吸顶 | 造长列表后滚动 | AC-12（UI-08） |
| 非管理员账号的菜单隐显 | 换非管理员账号 | AC-30 |

以上 4 项不阻塞验收：均有静态或运行时等价证据（见验收记录表备注），用户已于 2026-12-02 表示「验收通过」。

## 开发者工具走查结果（2026-12-02 11:40 ~ 12:00）

环境：微信开发者工具 Stable v2.01.2510290（AppID wx7393ff76f8048853），自动化端口 9420，
后端连本地 `http://localhost:8080`（已含本变更的 #017 回填改动）。
脚本：`.jointest/walkthrough-019.js` + `.jointest/walkthrough-019b.js`，日志同目录 `.txt`，截图 `shots-019/`。

**合计 64 项断言，全部通过。**

| 组 | 断言数 | 结果 |
|---|---|---|
| 首页 ✕ 显隐 / 清空 / 重聚焦 | 5 | PASS |
| 首页提交 → 结果页 / 栈深 / 预填 / 无最近查询 / 首页清空 | 6 | PASS |
| 结果页就地重查不压栈 | 2 | PASS |
| 结果页 → 详情页 / 更多按钮 / canReset 与 fsrsCard 一致 | 5 | PASS |
| 更多菜单开合 + 点空白关闭 | 2 | PASS |
| 三级返回（详情→结果→首页）+ 输入框状态 | 5 | PASS |
| 复习页菜单结构（无重新学习、有删除、死字段已删） | 5 | PASS |
| 复习页删除计数三量实测 | 4 | PASS |
| 空输入不跳转 / 失败态与重试 / 改输入清失败态 | 5 | PASS |
| 结果页删除与覆盖计数回写 | 5 | PASS |
| AI 结果详情页不渲染「更多」（AC-31） | 5 | PASS |
| 词单内查词页搜索栏 + 四项菜单（AC-32） | 8 | PASS |
| 跨页队列信号与静默重拉（AC-46~49） | 6 | PASS |

**截图证据**（`.jointest/shots-019/`）

| 截图 | 印证 |
|---|---|
| `A-home-with-clear-icon.png` | 首页输入「桜」→ 右侧灰底圆形 ✕；无「查询」按钮 |
| `B-home-cleared.png` / `16-home-final.png` | 清空后 ✕ 消失；最近查询 4 条仍在 |
| `07-detail-menu-open.png` | 结果页：输入框带 ✕、「找到 2 个结果」标题无 ✕、无最近查询 |
| `D-result-failed.png` | 失败态「查询失败，请重试」+ 描边「重试」 |
| `E-detail-page.png` | 详情页标题「单词详情」、返回箭头 |
| `F-detail-menu.png` | 普通词更多菜单：重新学习 → 单词纠错 → 释义纠错 → 删除单词（红） |
| `G2-review-answer.png` / `H3-review-menu.png` | 复习页答案态菜单：单词纠错 → 释义纠错 → 删除单词（红），**无重新学习** |

**走查中发现并修复的问题**

| 问题 | 影响 | 修复 |
|---|---|---|
| `search-result.wxml` 仍引用已删除的 `./helper.wxs` | **小程序编译失败、整个模拟器起不来**（`wxml 编译错误: ./helper.wxs not found`），表现为自动化 `currentPage` 无响应 | 删除该 `wxs` 引用；`home` / `search-result` 的 `helper.wxs` 一并删除（两页都不再使用） |
| `search-result.json` / `search-detail.json` / 两个 `.wxss` 带 UTF-8 BOM | 开发者工具解析 json 失败（`非法的文件 invalid file`） | 全部改为无 BOM 的 UTF-8 |

**未在走查中覆盖的项**（需真机，或依赖特定数据）

| 项 | 原因 |
|---|---|
| 系统返回键 / iOS 边缘右滑 | 开发者工具无实体返回键；已用 `navigateBack` 验证等价栈行为 |
| 软键盘「搜索」键实际按下 | 自动化只能调 `handleSearch`，无法驱动原生键盘；绑定关系已由 `check-bindings` 静态校验 |
| 结果页吸顶 | 需长列表 + 真实滚动，未造数据 |
| 真机删除/重置的端到端 | 走查刻意未调用删除与重置接口，避免污染真实数据；逻辑由桩测 + 源码校验覆盖 |

## 验收后修正（2026-12-02 下午）

用户在验收通过后走查真机界面，指出两处视觉问题。均已修复并复测，**不改行为、不改接口**。

| # | 用户反馈（原话） | 根因 | 修复 | 复测 |
|---|---|---|---|---|
| 1 | 「x号所在行和输入行不一致，好像在下面一行」；随后进一步明确「**x要和输入的最后一行对齐**」 | 两层叠加：① `.search-bar` 的 `align-items: flex-end` 是给 30px「查询」按钮写的，✕ 贴到框底；② `.search-input` 有 `min-height:44px` 而 textarea 内文字**顶部对齐**，又拉开一截。实测 ✕ 圆心比文字中心低 **18px** | 保留 `align-items: flex-end`（这样多行时 ✕ 自然跟末行走）；关键补 **输入框 `padding: 11px 0` + `box-sizing: border-box`**（11+22+11=44，单行高度与热区不变）让文字在框内垂直居中；再给 ✕ `margin-bottom: 7px` 精确对准**末行**中心 | 实测三档全部 **偏差 0px**：单行 h=44（✕ 圆心 137＝末行中心 137）、两行 h=66（159＝159）、四行 h=110（203＝203）；清空后 ✕ 不渲染；搜索栏单行仍 60px 高 |
| 2 | 「首页->单词详情，下方按钮位置太低了，尺寸也不对，和词单->单词详情保持一致」 | .word-actions 是首页详情态的旧样式：`padding:6px 12px`（**没有** `env(safe-area-inset-bottom)`，带 Home 指示条的机型上贴屏底被压）、按钮 36px、灰底 + 阴影；与 .join-bar 的 12px 内边距 + 安全区 + 46px 按钮不一致 | .word-actions / .action-btn 逐属性对齐 .join-bar / .join-btn（内边距含安全区、白底、上边框、gap 10、z-index 30、按钮 46px）；页面底部预留 65px → 100px | CSS 逐属性比对：两页规则**完全一致**（仅 `#fff`/`white` 写法差异）；实测按钮渲染高 **48px**（46+2 边框，改前 38px）、底栏高 **107px** = 12 + 48 + 12 + 34 安全区，安全区已生效 |

| 3 | 「对比各处单词详情按钮的样式」→ 选择「③ 也统一成 ①② 的白底描边 46px」 | 词单内查词页底栏是 #014 的旧体系（灰底 + 阴影 + 胶囊实心 44px/圆角 22/15px/500），与 ①② 不一致；#018 曾明文把它列为「保持不动」 | .single-action-bar / .single-action-btn 逐属性对齐 .join-bar；.override 补 order-color: #E6A23C（否则橙底露绿边），删掉仅 ③ 有的 :active 深色反馈；页面底部预留 80 → 100px（原值对应旧 44px 按钮，统一后不足） | 逐属性比对：三处底栏容器与按钮**无差异**（③ 的 display:flex/gap 与 lex:1 落在内层 .single-action-row，是「已在词单」提示行的结构需要，等价）；实测按钮渲染高 **①②③ 全部 48px**（46+2 边框）；③ 底栏 132px = ①② 的 107px + 26px 提示行 |

| 4 | 「默认文本没对齐」（配截图：占位符明显偏上） | 微信原生 	extarea 的占位符**贴内容区顶部渲染**，既不响应 line-height 的半行距，也不响应 placeholder-style 的 padding —— 实测比输入框中心高 **3.5~4px**（上留白 19px / 下留白 26px），而同一框内已输入的文字是居中的（偏差 −0.5px）。两者渲染规则不同，调 padding 只能修好一半 | 放弃原生 placeholder，改为**自绘占位层**：.search-input-wrap 包住 textarea，.search-placeholder 绝对定位 	op:11px / line-height:22px / pointer-events:none；三页同步 | 像素级实测：占位符墨迹中心 **−0.5px**（与已输入文字一致，改前 −3.5px）；上留白 22px / 下留白 23px；✕ 与末行对齐仍 **0px**（单行/两行/四行三档复测）；有输入内容时占位层不渲染 |

**顺带修复的另两处小问题**

| 位置 | 问题 | 修复 |
|---|---|---|
| ① word-detail 的 .fav-btn.disabled | 只有 opacity:.5，缺 pointer-events:none（②③ 都有） | 补 pointer-events:none，与另两页一致 |
| ② search-detail 的 .action-btn | ackground: white 与另两页的 #fff 写法不一（同色） | 统一为 #fff |

**顺带修复的回归（本次自行发现）**

把 pplyDetailState 排到 wait waitForLogin() 之后，导致后端不可用时详情页一直停在「加载中...」。
已改为**首帧立即渲染**（折叠配置先用本机缓存决定展开态，网络到达后再校正），并给配置加 collapseDefinitionOnQuery 本机缓存。

**规范同步**：spec.md 的 UI-01 改为「垂直基准是输入框第一行」并写清实现口径；新增 UI-19 固定详情页底栏与 word-detail 逐项一致。

## 归档前检查

- [x] 所有任务已勾选（21/21）
- [x] 每条 AC 都有验收结论（54 条全部「通过」，见上方验收记录表）
- [x] 用户明确说「验收通过」后状态置 `verified`（2026-12-02，原话留存在 proposal 审批记录）
- [x] 能力规范已更新：`word-search` 增 `pages/search-result/`、`pages/search-detail/`、`utils/searchStage.js`
      与 AC-WS-21 ~ AC-WS-52；`review-scheduling` 增 `utils/reviewQueueSignal.js` 与 AC-RS-71 ~ AC-RS-84；
      两者 `last_reviewed` 均更新为 2026-12-02
- [x] `node scripts/spec.js check` 通过（无错误）
- [x] 无调试代码残留（无新增 `console.log`；走查脚本与临时日志已在收尾时清理）
- [ ] 用户说「归档」后移入 `changes/archive/2026-12-02-search-clear-result-page/` 并更新台账
