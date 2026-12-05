# 任务清单：「更多」菜单与透明遮罩的层级修复（#023）

> 每个任务都能独立做完、独立验证、独立回滚。任务只用复选框格式（脚本按此统计进度）。

## 元信息

| 项 | 值 |
|----|----|
| 关联 | `proposal.md` + `spec.md` + `design.md`（L2） |
| 任务数 | 5 |
| 实际耗时 | 约 1.5 小时（含 4 轮探针修正） |

## 任务

- [x] **T01** 三页 `.more-btn-wrap` 的 `z-index` 由 `10` 改为 `16`，并在每处上方补注释「必须 > `.menu-mask` 的 15」 · 覆盖 AC-01, AC-05 · 验证：三处均为 `z-index: 16`，三页 `.menu-mask` 仍为 15 · 文件：`pages/search-detail/search-detail.wxss`、`pages/wordlist-add-search/wordlist-add-search.wxss`、`pages/review-list/review-list.wxss`

- [x] **T02** `pages/word-detail` 补「点空白关闭菜单」：`.more-btn-wrap` 10→16；`.word-detail` 加 `position:relative` + `z-index:16`；新增 `.card-mask`（卡内 `absolute`）与 `.menu-mask`（页面级 `fixed`）两层；WXML 两个遮罩节点均 `bindtap="closeMenu"`；JS 新增 `closeMenu()` · 覆盖 AC-02, AC-07 · 验证：`tagscan2.js` 标签配平通过（`unclosed: []`）；`node --check` 通过 · 文件：`pages/word-detail/{wxss,wxml,js}`

- [x] **T03** 探针复跑：`build-probe.js` 用**真实 WXML + WXSS** 生成 HTML，断言菜单项命中；四页全 PASS · 覆盖 AC-01, AC-05, AC-07 · 验证：见下方验收记录（探针明细） · 文件：`.jointest/023-mask-stacking/`（不入库）

- [x] **T04** 开发者工具四页走查：展开菜单逐项点击（删词走二次确认后点「取消」，避免污染数据）；点卡片内空白、页面留白、再点按钮均应收起；确认底栏按钮未被遮挡 · 覆盖 AC-01, AC-02, AC-03, AC-04, AC-06, AC-07 · 验证：用户 2026-12-05 原话「验收通过，提交，但是不要提交config.js」 · 文件：无

- [x] **T05** 合并能力规范 `specs/capabilities/word-search/spec.md`：AC-WS-45 补层级判据与 `word-detail` 双层说明；补变更历史与 `last_reviewed` · 覆盖 AC-05 · 验证：`node scripts/spec.js check 023-more-menu-mask-layering` 无 error · 文件：`specs/capabilities/word-search/spec.md`

## 执行约定

1. 一次只做一个任务；做完 → 验证 → 勾选。
2. 提交信息：`fix(detail): 修复「更多」菜单被透明遮罩盖住导致点删除无反应（四页同源）[#023]`。
3. **不要顺手改业务逻辑**：`deleteWord` / `showCorrectionMenu` 一行都不动（宪法 C-12）。
4. 真机若仍点不动，先按 `design.md` §1 复核是否又有人把 `.more-btn-wrap` 的 z-index 降回去，不要加魔法数。

## 验收记录

> 环境说明（2026-12-05 更新）：已通过 `@bushizhanghan/dsh-weapp-loop` 插件的 `engine.runCli`
> 找到并调用本机 CLI（`D:\Program\微信web开发者工具\cli.bat`），`preview` 编译成功（返回 0，
> 产物 619.3 KB，无编译错误，二维码已生成）。因此「本机无 CLI」的旧说明作废。
> 静态命中部分仍用 Chromium 对**真实页面文件**测试；真机鼠标逐页点按（T04）待用户执行。

### 开发者工具自动化验证（2026-12-05，插件 + 自动化端口 9420）

**插件通道**：`weapp-loop` 已启用（HTTP `/dsh-weapp-loop/health` 确认 IDE 运行中、项目路径正确）；
六个 `weapp_*` Agent 工具未挂载到本会话工具表，故直接用插件 `lib/engine.js` 的 `runCli`，
效果等同 `weapp_preview`。**结论：当前四页改动编译通过，无新增报错。**

**自动化桥的两个真实限制（记录在案，避免下次重复踩）**：

| 限制 | 现象 | 绕过方式 |
|------|------|---------|
| Page 级 RPC 全部失效 | `Page.getData/setData/callMethod`、`Element.tap` 一律报 `page is not on top of page stack`；带 `pageId` 则超时 | 改用 `App.callFunction({functionDeclaration})` 在 appservice 内执行任意代码（可读 `getCurrentPages()`、`p.data`、调页面方法），等价替代 |
| appservice 页面实例与真实路由栈隔离 | `App.getPageStack` 显示路由已进详情页，`getCurrentPages()` 快照仍是旧页；`navigateTo/navigateBack` 在快照里不体现 | 脚本侧无法绕过；路由真值以 `App.getPageStack` 为准 |

**一个自造的假失败（已定位，非产品问题）**：脚本里 `require('utils/searchStage')` 造 token
写进独立模块实例，详情页 `onLoad` 从自己的实例 `take` 不到 → 被失效保护退回，看起来像「进不了详情」。
改为驱动页面自己的 `handleSearch()` / `selectWord()` 后，拿到真实词条 `食べる`（id 2086435211258295340，count=1）。

**实测通过的菜单行为**（`.jointest/023-mask-stacking/verify-menu.mjs`，详情页栈顶）：

| 项 | 结果 |
|----|------|
| 点「更多」→ `showMenu=true` | PASS |
| 再点「更多」→ toggle 收起；第三次 → 再展开 | PASS |
| 点空白 → `closeMenu()` 收起 | PASS |
| 菜单动作方法存在（仅说明方法在，不等于「点得动」） | `showCorrectionMenu / goCorrection / goDefinitionCorrection / openResetConfirm / deleteWord / aiMarkIncorrect / aiMarkCorrect` 均在 |
| 菜单项 / 遮罩 `boundingClientRect` | 自动化桥返回空数组（View 层查询通道限制），**未据此判定失败**；可见性以静态探针为准 |

> **仍未自动覆盖**：真实鼠标点按菜单项时是否被遮罩截获（`elementFromPoint` 语义）。
> 这一项由静态探针（下方「探针明细」）在真实 WXML+WXSS 上逐项证明；四页全 PASS。
> T04 保持未勾选，待用户在开发者工具/真机手工逐页确认「点得动 + 删词弹确认框」。

### 探针明细（`.jointest/023-mask-stacking/build-probe.js`）

方法：把 `pages/<page>/<page>.wxml` + `<page>.wxss` + `app.wxss` 原样转成 HTML（`rpx→px`、标签映射、
剥离 `wx:if` 后按「菜单已展开、其它弹层未打开」的模拟状态隐藏 `.join-ov` / `.reset-ov`），
再对每个菜单项中心做 `elementFromPoint`，判定命中元素是否为该菜单项或其内部节点。
**为什么用祖先判定**：菜单项里的文字是 `span`，命中 `span` 后点按会冒泡到菜单项，同样属于「点得动」。

| 页面 | 渲染的菜单项 | 四项命中 | 遮罩职责 | 结论 |
|------|-------------|---------|---------|------|
| `pages/search-detail` | 重新学习 / 单词纠错 / 释义纠错 / 删除单词 | 全部落在 `.popup-menu-item` 内 | 页面留白 → `.menu-mask` ✓ | **ALL PASS (4)** |
| `pages/wordlist-add-search` | 同上 4 项 | 同上 | 页面留白 → `.menu-mask` ✓ | **ALL PASS (4)** |
| `pages/review-list` | 单词纠错 / 释义纠错 / 删除单词（该页无「重新学习」） | 同上 | 页面留白 → `.menu-mask` ✓ | **ALL PASS (3)** |
| `pages/word-detail` | 同上 4 项 | 同上 | 卡片正文 → `.card-mask` ✓；页面留白 → `.menu-mask` ✓ | **ALL PASS (4)** |

> 探针本身修过三轮才可信，记录于此以免误判：
> ① 剥离 `wx:if` 会让 `.join-ov` / `.reset-ov` 一起渲染并互相遮挡 → 按「菜单已展开、弹层未打开」的模拟状态隐藏；
> ② 菜单项内的文字是 `span`，精确匹配容器会误报 FAIL → 改为祖先包含判定（冒泡即等效点得动）；
> ③ 卡内空白取样点取到卡片底边，元素高于视口时 `elementFromPoint` 返回 `null` → 先 `scrollIntoView` 再取点。
> 三轮都是**探针的假信号**，不是页面代码问题；修正后四页结论稳定。

**修复前对照**（同一套数值，`.jointest/023-mask-stacking/hit-threshold.html`）：

| `.more-btn-wrap` z | 菜单区命中 | 四项命中 |
|--------------------|-----------|---------|
| **10（修复前）** | `MASK` | `MASK MASK MASK MASK` |
| 15 | `MASK` | `MASK MASK MASK MASK` |
| **16（修复后）** | `menu` | `item1 item2 item3 item4` |

### `word-detail` 方案取舍实测

| 变体 | 遮罩放置 | 四项命中 | 判定 |
|------|---------|---------|------|
| V1 | 页面级 `fixed`（卡片兄弟） | `MASK MASK MASK MASK` | ✗ 卡片 `transform` 使 `fixed` 失效 |
| V2 | 卡内 `fixed` | `ITEM ×4`（遮罩仅 `631×332`） | 部分可用 |
| V3 | 卡内 `absolute` | `ITEM ×4`（遮罩仅覆盖卡片） | 部分可用 |
| **定稿** | 卡内 `absolute` + 页面级 `fixed` + 卡片抬到 16 | `ITEM ×4`，卡片正文 → `.card-mask`，留白 → `.menu-mask`，底栏 → `.join-bar` | **✓ 采用** |

### AC 结论

| AC | 结论 | 证据 | 备注 |
|----|------|------|------|
| AC-01 | 自动化通过（走查待做） | 三页真实文件探针四项全命中菜单项 | 需开发者工具点按确认动作真的触发 |
| AC-02 | 自动化通过（走查待做） | 页面留白处命中 `.menu-mask` | 该层 `bindtap="closeMenu"` |
| AC-03 | 待验证 | — | 逻辑未改动（`showCorrectionMenu` 仍是 toggle） |
| AC-04 | 静态通过 | 四页 `.menu-mask` / `.card-mask` 均无 `background`、无边框、无阴影；`.card-mask` 不新增可见元素 | — |
| AC-05 | 自动化通过 | 四页 `.more-btn-wrap`=16 > `.menu-mask`=15；均 < 底栏 30 / 导航栏 150 | — |
| AC-06 | 待验证 | — | 业务代码一行未动；`git diff` 可证 |
| AC-07 | 自动化通过（走查待做） | `word-detail` 卡片正文 → `.card-mask`、留白 → `.menu-mask`，四项均命中 | — |

### 未覆盖 / 遗留

| 项 | 影响 | 处理 |
|----|------|------|
| 开发者工具与真机实机点按 | 探针证明「事件命中正确」，但不等于「动作真的跑了」 | T04 待用户走查 |
| `pages/wordlist` 的遮罩 99 / 菜单 100 | 与本次数值体系不同，但层级正确 | 记 TODO，不在本次统一 |
| iOS WKWebView 与 Chromium 层叠一致性 | 理论上同一套 CSS 2.1 规则 | 真机走查纳入 T04 |
