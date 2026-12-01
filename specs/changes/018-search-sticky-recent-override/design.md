# 技术设计：#018 吸顶与位置记忆 / 共用最近查询 / 管理员覆盖

> 按用户 2026-11-30 定稿：覆盖加两个页面、超长截断、保留示例词、**吸顶只在结果列表态（选 A）**、
> **覆盖入口由后端 `existingInDictionary` 标记驱动**（后端 spec `jp-dict-java` #016）。

## 元信息

| 项 | 值 |
|----|----|
| 关联 AC | AC-01 ~ AC-23 |
| 影响文件 | 见 §2 |
| 是否改接口 | 否（复用 `aiAuditApi.approveOverride`；依赖后端 #016 新增的响应字段） |
| 是否改数据契约 | 否（后端只新增可空字段，前端只读） |

## 1. 方案概述

四项改动，一项新增模块：

1. **吸顶**：两个查词页的 `.search-section` 改 `position: sticky`，`top` 内联给出
   （`statusBarHeight + 44`），只在列表态加吸顶类。
2. **位置记忆**：把"切视图"挪进 `scrollOffset` 的回调里（**先量后切**），返回时按记录值恢复。
3. **最近查询**：抽 `utils/recentSearch.js`，两页共读共写；最多 10 条、展示截断 10 字符、
   首次使用时把 4 条初始记录**写入存储**（之后即普通记录）。
4. **覆盖**：两个页面的**底部操作栏**各加一个「覆盖」按钮（首页插在 AI 反馈两按钮之间；
   词单内查词页与「加入当前词单」并排等分），仅在管理员 + AI 结果 + 词库已存在时渲染。

## 2. 影响面

| 文件 | 改动类型 | 说明 | 风险 |
|------|----------|------|------|
| `utils/recentSearch.js` | 新增 | `list()` / `push(keyword)` / `clear()`；示例常量 `SAMPLE_KEYWORDS`；storage key `recent_search_v1` | 低 |
| `pages/home/home.js` | 修改 | 最近查询走 `recentSearch`；`selectWord` 先量后切；新增 `overrideWord()` 与 `canOverride` 判定 | 中 |
| `pages/home/home.wxml` | 修改 | 搜索区吸顶类；底部操作栏插入「覆盖」按钮（`wx:if`） | 低 |
| `pages/home/home.wxss` | 修改 | `.search-section` 吸顶态样式；`.action-btn.action-override` + 3 按钮态收窄（AC-23 宽度核算见 §3.5） | 中（iOS textarea、窄屏截断） |
| `pages/wordlist-add-search/wordlist-add-search.js` | 修改 | 同上 + 新增 `overrideWord()` 与 `canOverride` | 中 |
| `pages/wordlist-add-search/wordlist-add-search.wxml` | 修改 | 吸顶类；底部栏改为 `.single-action-row` 可容纳两个按钮 | 中 |
| `pages/wordlist-add-search/wordlist-add-search.wxss` | 修改 | 吸顶样式 + `.single-action-row` / `.single-action-btn.override` | 低 |
| `specs/capabilities/word-search/spec.md` | 修改 | 归档时合并 AC 与已知限制，更新 `last_reviewed` | 低 |

共 8 个文件（含规范）。稍多于"5 个文件就该拆"的经验值，取舍见 §8。

**不改**：`utils/api.js`（`aiAuditApi.approveOverride` 已存在，无需新增封装）、`app.json`（无新页面）、
`pages/new-word-audit/*`、`pages/word-detail/*`、**本仓库**任何后端代码（本仓库没有后端）。

> 后端改动在**另一个仓库** `jp-dict-java`，单独走它的 spec 流程：
> `specs/016-ai-dict-existing-word-flag/`（新增 `existingInDictionary` 字段）。
> 两个仓库各自提交、各自回滚；前端对字段缺失安全降级（不显示入口）。

## 3. 数据流 / 时序

### 3.1 吸顶

**判定条件（不新增状态字段）**：直接由 WXML 现有的数据推导，避免多一个会漂移的 flag：

```html
<view class="search-section {{(!wordDetail && searchResults.length > 0 && !loading) ? 'is-sticky' : ''}}"
      style="top: {{statusBarHeight + 44}}px">
```

> 若将来改选 (B)（详情态也吸顶），条件去掉 `!wordDetail` 即可，其余不变。

WXSS：

```css
/* 两页共用同一套（可各自复制到页面 wxss，与仓库既有习惯一致） */
.search-section.is-sticky {
  position: sticky;
  z-index: 120;              /* 低于 custom-nav 的 150，高于内容 */
  padding-top: 8px;
  padding-bottom: 8px;
  margin-bottom: 8px;        /* 吸顶后不再需要 16px 的段间距 */
  background: #F5F7FA;       /* = app.wxss 的 page 底色，滚动内容不透出（AC-03） */
}
```

**为什么背景取 `#F5F7FA`**：`app.wxss` 的 `page` 全局底色就是 `#F5F7FA`；
`home-page` 未自定义底色（继承全局），`add-search-page` 显式写了同一个值。
所以两页用同一个不透明色即可，不会出现色带 —— 若用 `#fff`，在 `#F5F7FA` 页面底色上
会形成一条明显白条。

**为什么 z-index 取 120**：`custom-nav` 是 150，必须低于它才不会盖住导航栏与返回按钮；
同时要高于结果列表（无定位，z-index 自动），才能压住滚动内容。

**为什么 `top` 用内联 style**：状态栏高度是运行时值（`statusBarHeight`），WXSS 无法引用；
内联值与页面 `padding-top: {{statusBarHeight + 44 + 16}}px` 同源，保证贴合（AC-03 附加说明 1）。

### 3.2 位置记忆（先量后切）

现实现两页各有一份（`home.js:228-235`、`wordlist-add-search.js:331-337`）：

```js
query.exec((res) => { this.setData({ savedScrollTop: res[0].scrollTop }) })
this.setData({ wordDetail: ... }, () => wx.pageScrollTo({ scrollTop: 0 }))  // 立刻切，竞态
```

改为把 `setData` 移进回调：

```js
selectWord(e) {
  const index = e.currentTarget.dataset.index
  const word = this.data.searchResults[index]
  if (!word) return
  const query = wx.createSelectorQuery()
  query.selectViewport().scrollOffset()
  query.exec((res) => {
    this._pendingScrollTop = (res && res[0] && res[0].scrollTop) || 0
    this.openWordDetail(word, index)   // 原来 selectWord 后半段整体搬进这个新方法
  })
}
```

`openWordDetail(word, index)` = 现有 `selectWord` 里 `exec` 之后的那段（深拷贝、`_resultIndex`、
展开状态、`setData` + `pageScrollTo(0)`）。两页都按此拆。

`backToResults()`：用 `this._pendingScrollTop` 恢复（`> 0` 才滚）。`pageScrollTo` 自身会把
超出的值截断到最大可滚高度，天然满足 AC-07。

`handleSearch` / `clearSearch` 里 `this._pendingScrollTop = 0`（AC-08）。
放在 `this._` 而非 `data`：不参与渲染，避免无意义的 setData。

### 3.3 最近查询

```text
utils/recentSearch.js
  const KEY = 'recent_search_v1'
  const SAMPLE = ['ありがとう', '桜', '美味しい', '頑張る']   // 初始记录，首次读取时落盘
  const MAX = 10
  const LABEL_MAX = 10

  isUninitialized(raw)  → raw === undefined | null | ''
  rawList()      → 读 storage；若「从未初始化」→ 先把 SAMPLE 写入再返回
                    （空数组 [] 视为用户现状，不重新种入）
  list()         → [{ keyword, label }]
  push(keyword)  → 去重置顶 + 截到 MAX + 写 storage
  labelOf(kw)    → kw.length > 10 ? kw.slice(0, 9) + '…' : kw
```

**为什么把 4 条初始记录落盘而不是留在内存**：用户要求「4 条示例要落盘」。
落盘后只有**一份**数据源，不需要 `isSample` 这类区分标记：
初始记录与用户后来查的词完全同权（去重、置顶、占 10 条名额、可被挤出）。

**「从未初始化」与「空数组」必须区分**：
- `undefined / null / ''` → 首次使用，写入 4 条初始记录；
- `[]`（空数组）→ 用户已有数据但为空（例如清空过），**不重新种入**，
  否则用户清空后一进页面又冒出 4 条，看起来像"清空没生效"。

**代价（已记入 spec 已知限制）**：初始 4 条占名额，查 6 个新词后会被逐步挤出；
`clear()` 之后下次进页面会重新种入，等价于"重置为初始状态"。

**字数口径**：`String.prototype.length` 对日文假名与汉字均按 UTF-16 码元计，
常用汉字/假名（BMP 内）1 个字符 = 1；生僻字（如 𠮟）算 2。规格写的是"字符"，
这里按码元实现，与产品预期在小程序里一致（不引入 `Array.from` 的理由：避免为此增加
一处不易理解的差异，且极端生僻字场景不影响可用性）。**已在 spec 已知限制中记录。**

### 3.4 覆盖

```text
首页 / 词单内查词页 详情底部「覆盖」按钮
  → wx.showModal({ title:'确认覆盖', content:…, confirmText:'确定覆盖', cancelText:'取消' })
  → aiAuditApi.approveOverride({ logId, selectedIndex })

  logId        = wordDetail._logId          （字符串，C-03）
  selectedIndex= Number(wordDetail._resultIndex)  （数组下标，非 ID）
```

**按钮显隐（AC-17 / AC-19）**：

```js
canOverride = isAdmin
           && !!wordDetail._fromAi
           && !!wordDetail._logId
           && wordDetail.existingInDictionary === true   // 后端标记，见 jp-dict-java #016
```

- `existingInDictionary` 由 `GET /api/ai-dict/query-result` 的 `results[]` 返回
  （`true` / `false` / `null` 未知）。
- **严格全等 `=== true`**：`null`（后端没算出来）与字段缺失（旧版后端）都视为不可覆盖，
  这是 AC-19 要求的安全降级 —— 宁可少显示一个按钮，也不给用户一个点了必然失败的按钮。
- **前端不复刻 `kanji + kana` 判定**：前端没有全量词库，逐词查库会变成 N 次请求，
  且口径必然与后端漂移（后端用 `selectIdsByKanjiKana` 精确匹配汉字 + 假名）。

守卫（任一成立直接返回）：`!isAdmin` / `!wordDetail._fromAi` / `!logId` / `overriding`。

> **不按「是否已提交过符合预期」隐藏**：覆盖是纠错路径，与「符合预期并加入词库」是互斥的用户意图，
> 实际使用中不会先后发生。上一版据此设计隐藏规则属于无依据的复杂度，已删除。

成功后：

```text
toast「已覆盖」
  → wordApi.getDetail(wordId) 重新取详情
  → render 到详情（保留展开状态按配置重置）
  → 同步替换 searchResults 中同 id 那一项的 definitions（返回列表看到新数据）
```

**为什么重新拉详情**：覆盖会重写释义与例句（新 id、新顺序），本地没有权威数据；
直接改本地只会和库不一致。失败则保留原内容（AC-22）。

**失败提示只一次**：`request.js` 的 `handleSuccess` 对非 200 已 `notifyOnce(body.message)`，
页面 `catch` 里**不再** `showToast`，只 `console.error`（满足 C-06：有 `console.error` 出口，
且注释说明请求层已提示）。这与现有的「操作失败」双弹是不同做法，需在实现时保留注释说明。

### 3.5 底部操作栏加「覆盖」按钮（两页）

> **2026-11-30 变更**：原方案是「右上角 ⋯ 菜单」，用户明确要求改为**底部操作栏加按钮**，本节已重写。
> 「⋯」菜单方案作废，两页都不新增右上角菜单。

#### 首页（`pages/home`）

AI 结果详情态原本是 2 个按钮：

```html
<view wx:if="{{wordDetail && wordDetail._fromAi}}" class="word-actions">
  <view class="action-btn action-incorrect ...">不符合预期</view>
  <view class="action-btn action-correct ...">符合预期并加入词库</view>
</view>
```

改为 3 个（覆盖插在中间）：

```html
<view wx:if="{{wordDetail && wordDetail._fromAi}}" class="word-actions {{canOverride ? 'has-override' : ''}}">
  <view class="action-btn action-incorrect ...">不符合预期</view>
  <view wx:if="{{canOverride}}" class="action-btn action-override" bindtap="overrideWord">覆盖</view>
  <view class="action-btn action-correct ...">符合预期并加入词库</view>
</view>
```

**宽度核算（关键，决定字号）**：`.word-actions` 是 `display:flex` + `gap:8px` + `padding:6px 12px`，
`.action-btn` 是 `flex:1`。以 375pt 宽为基准：

| 状态 | 内容宽 | 单按钮宽 | 最长文案 | 13px 字号需要 | 结论 |
|------|--------|---------|---------|--------------|------|
| 2 按钮（现状） | 375−24=351 | (351−8)/2=171.5 | 「符合预期并加入词库」9 字 | 117px | ✅ 富余 |
| **3 按钮（本次）** | 351 | (351−16)/3=**111.7** | 9 字 | **117px** | ❌ **溢出 5px，会被截断** |

所以**必须**为 3 按钮态单独收紧，否则 AC-23 不成立：

```css
/* 3 按钮态：左右内边距 12 → 8，字号 13 → 12 */
.word-actions.has-override {
  padding-left: 8px;
  padding-right: 8px;
}
.word-actions.has-override .action-btn {
  font-size: 12px;
}
/* 极窄屏（iPhone SE 1 代 320pt）：再降一档，保证不截断 */
@media (max-width: 330px) {
  .word-actions.has-override .action-btn {
    font-size: 10px;
  }
}
```

复核：375pt → 内容宽 375−16=359，单按钮 (359−16)/3=114.3 ≥ 12×9=108 ✅；
320pt → 内容宽 320−16=304，单按钮 (304−16)/3=96 ≥ 10×9=90 ✅。

> **为什么不用 `text-overflow: ellipsis`**：AC-23 要求文字完整显示，
> 「符合预期并加入词…」这种截断会让按钮语义失效（用户不知道点了会加入哪里）。
>
> **注**：审核页的 `.btn` 是 15px/600 字重。首页 3 按钮态收到 12px 会与审核页字号不同，
> 这是窄屏容纳三按钮的必要代价；但**配色（橙 #E6A23C）、白字、600 字重三项与审核页一致**，
> 视觉上仍属同一按钮家族（详见 spec 界面契约附加说明 6）。

覆盖按钮样式（**配色与字重照抄审核页 `.btn-warning`**，尺寸沿用首页按钮体系）：

```css
.action-btn.action-override {
  background: #E6A23C;      /* 同 new-word-audit .btn-warning */
  color: #fff;              /* 同 */
  border-color: #E6A23C;    /* 覆盖 .action-btn 的 1px 边框，避免橙底外露一圈绿边 */
  font-weight: 600;         /* 同 */
}
```

> **为什么不直接用红字描边**：审核页的「覆盖」是 `.btn-warning`（橙 `#E6A23C` 实心），
> 不是 `.btn-danger`。红是「驳回」、绿是「采纳」、橙是「覆盖」—— 三者是三个不同语义。
> 用户要求「和新词审核保持一致」，所以必须取橙，而不是取「不符合预期」那个红。

#### 词单内查词页（`pages/wordlist-add-search`）

该页底部栏（`.single-action-bar`）现为「1 个全宽主色按钮」，其上方可选一行 `.member-tip`。
本次在满足条件时改为**两个等宽按钮并排**：

```html
<view wx:if="{{wordDetail}}" class="single-action-bar">
  <view wx:if="{{membership.loaded && membership.inList}}" class="member-tip">…</view>
  <view class="single-action-row">
    <view class="single-action-btn {{submitting ? 'disabled' : ''}}" bindtap="openGroupPicker">加入当前词单</view>
    <view wx:if="{{canOverride}}" class="single-action-btn override {{overriding ? 'disabled' : ''}}" bindtap="overrideWord">覆盖</view>
  </view>
</view>
```

```css
.single-action-row { display: flex; gap: 10px; }
.single-action-row .single-action-btn { flex: 1; }        /* 单个时仍铺满（保持现状外观） */
.single-action-btn.override {
  background: #E6A23C;      /* 同审核页 .btn-warning */
  color: #fff;
  font-weight: 600;
}
```

**宽度复核**：375pt 时内容宽 375−32=343，两按钮各 (343−10)/2=166.5；
最长文案「加入当前词单」6 字 × 15px = 90px ✅ 富余。
`.member-tip` 在按钮**上方**、独占一行，不参与并排，因此不会挤压按钮。

**为什么用 `flex:1` 而不是给 override 固定宽度**：单个按钮时（非管理员 / 新词）
必须保持「全宽」的既有外观（#014 UI-05 的视觉意图），`flex:1` 在只有一个子元素时
自然铺满，不需要为两种状态写两套布局。

**尺寸与审核页的差异（有意为之）**：审核页 `.btn` 是 44px 高 / 8px 圆角，
首页 `.action-btn` 是 36px 高 / 6px 圆角，词单页主按钮是 44px 高 / 22px 圆角。
本次只统一**配色与字重**，不统一尺寸 —— 各页沿用自己已有的按钮体系，
否则「覆盖」会比同栏其它按钮高出一截（首页）或圆角突兀（词单页）。

#### 共同约束

- `canOverride` 为假时按钮**整块不渲染**（AC-19）。首页靠 `has-override` 类不加、
  词单页靠 `wx:if`，两种方式都保证**其余按钮自动撑满**，不留空缺。
- 两页共用同一套 `canOverride` 判定逻辑（§3.4），只是渲染位置不同。
- **不新增**右上角「⋯」菜单、不新增悬浮按钮（原方案已废弃）。

## 4. 接口约定

| 接口 | 方法 | 入参 | 出参（用到） | 错误码 |
|------|------|------|-------------|--------|
| `GET /api/ai-dict/query-result` | GET | `logId` | `data.results[].existingInDictionary: Boolean`（**后端 #016 新增，可空**） | 既有 |
| `POST /api/ai-dict/audit/approve-override` | POST | `{ logId: Long, selectedIndex: Integer }` | `code === 200` | 非管理员 / 终态 / 索引已审核 / 无同名词 → 均返回非 200 + `message` |

无新增接口。后端事实（详见 proposal §6）：

- 允许：`status = null` / `pending` / `partial_approved` / `partial_rejected`
- 拒绝：`approved` / `rejected` / `auto` / `incorrect`（终态）
- 必须已存在同 `kanji + kana` 的词，否则 `DATA_NOT_FOUND`
- 副作用：替换全部释义例句 + 加入默认收藏夹（无目标词单时）

**`existingInDictionary` 三态处理**：

| 值 | 含义 | 前端行为 |
|----|------|---------|
| `true` | 词库已有同汉字 + 同假名的词 | 显示覆盖入口（还需满足管理员 + AI 结果） |
| `false` | 确定不存在 | 不显示入口 |
| `null` / 字段缺失 | 后端未计算 / 旧版后端 / 计算失败 | 不显示入口（安全降级） |

## 5. 边界与降级

| 情况 | 处理方式 | 用户看到什么 |
|------|----------|-------------|
| storage 读失败 | 降级为仅本次会话展示 4 条初始记录 + `console.error` | 4 条初始记录（AC-16） |
| storage 写失败 | 忽略 + `console.error`，本会话内仍展示新值 | 本次正常，下次进页面丢失 |
| 记录位置 > 列表高度 | `pageScrollTo` 自动截断 | 停在列表底部 |
| 覆盖接口超时 | 请求层 toast；本页只 `console.error` | 一条失败提示，内容不变 |
| 覆盖成功但重拉详情失败 | `console.error` + 保留原内容 | 详情仍显示旧内容，可重进 |
| 非管理员 / 非 AI 结果 | `canOverride=false`，按钮不渲染 | 首页只有原有 2 个按钮；词单页只有全宽单按钮 |
| `existingInDictionary` 为 false / null / 缺失 | `canOverride=false`，入口不渲染 | 同上，无置灰、无提示 |
| 存储里是空数组 `[]` | 视为用户现状，**不**重新种入初始记录 | 最近查询区不渲染 |
| 老版本用户无 storage key | 视为从未初始化 → 写入 4 条初始记录 | 4 条初始记录 |

## 6. 兼容与回滚

- **老版本小程序**：新增 storage key `recent_search_v1`，不存在按空处理；旧代码不读它，残留无害。
- **前后端发布顺序**：**后端先上**（返回 `existingInDictionary`），前端后上。
  若前端先上而后端未上，字段为 `undefined` → 按 AC-19 不显示入口，功能降级但不报错。
- **回滚**：回滚这 7 个前端文件 + 删除 `utils/recentSearch.js` 即恢复。
  示例词在回滚后自然回到硬编码位置。后端回滚只需移除该字段的赋值（字段留着为 null 也无害）。
- **数据影响**：覆盖会真实改写词库（不可逆）。回滚代码**不能**撤销已覆盖的数据，
  需从备份恢复 —— 这是既有接口语义，已在 proposal §6.1 声明。

## 7. 验证手段

| 验证项 | 手段 | 通过标准 |
|--------|------|----------|
| 吸顶 | 开发者工具 + 真机滚动 30 条 | 搜索栏贴导航栏，不遮首条结果 |
| 吸顶不越界 | 进详情、加载中、空状态各看一次 | 搜索栏在文档流原位，不吸附 |
| 位置记忆 | 滑到第 15 / 30 条分别点开再返回 | 首条可见结果与进入前一致 |
| 位置越界 | 2 页结果滑到末尾 → 改关键词 → 返回 | 落在底部，无空白 |
| 共用记录 | 首页查 A → 进词单页看列表 | A 在首位 |
| 10 条上限 | 连续查 12 个不同关键词 | 只剩 10 条，最旧被挤出 |
| 10 字符截断 | 查 30 字长句 | 标签 `前 9 字…`；点击结果与完整关键词一致 |
| 示例词 | 清空 storage 后进两页 | 显示那 4 条，顺序一致，且 storage 里已写入这 4 条 |
| 示例占名额 | 清空 storage → 查 10 个新词 | 只剩 10 条新记录，初始 4 条已被挤出 |
| 空数组不重置 | 手动把 storage 置为 `[]` 后进页面 | 最近查询区不渲染，**不**重新冒出 4 条 |
| 覆盖入口（首页） | 管理员 / 非管理员各一次 | 仅管理员 + AI 结果 + `existingInDictionary===true` 时，底部出现「覆盖」（共 3 按钮） |
| 覆盖入口（词单页） | 同上 | 同上；出现 2 个等宽按钮，否则 1 个全宽按钮 |
| 覆盖入口（新词） | 对一条**词库没有**的 AI 结果 | 两页都**无**覆盖按钮；其余按钮撑满，无空缺 |
| 底部按钮不截断 | 375pt 与 320pt（开发工具自定义设备）各看一次 3 按钮态 | 「符合预期并加入词库」完整显示，无省略号 |
| 覆盖入口（旧版后端） | 临时屏蔽该字段 | 无入口，页面正常 |
| 覆盖主流程 | 对一条词库里**已有**的同名词点覆盖 | 二次确认 → 处理中 → 「已覆盖」→ 重进见新释义 |
| 覆盖 · 失败 | 断网 / 该词刚被删 | 只一条提示，内容不变 |
| 回归 | #014 归属提示与加词、#016 自动聚焦、AI 反馈按钮 | 行为不变 |

## 8. 备选方案与否决理由

| 方案 | 优点 | 缺点 | 结论 |
|------|------|------|------|
| A：四项合成一个 change（采用） | 最近查询是共享状态模型，两页必须同批改；拆开会让两个 change 同时改同 4 个页面文件 | 影响面 8 个文件 | ✅ |
| B：拆成两个 change | 单个体量小 | 两份都改 `home.*` 与 `wordlist-add-search.*`，合并冲突；且四项同属"查词页体验" | ❌ |
| C：吸顶用 `fixed` + 手写占位 | 兼容性最好 | 要动态量高度维护占位，滚动易跳；仓库已有 sticky 先例 | ❌ |
| D：最近查询存服务端 | 跨设备同步 | 需新接口 + 新表，超出 L2 且用户未要求 | ❌（非目标） |
| E：词单页覆盖放进底部操作栏（**改为采用**） | 用户明确要求「首页和词单都是在下方加一个按钮」；按钮可见性最高 | 首页 3 按钮态需收紧字号（§3.5 已核算）；词单页破坏 #014「仅一个按钮」的旧契约（本次按变更记录处理） | ✅（2026-11-30 用户指定） |
| F：前端拿 `kanji+kana` 自己查词库判断能否覆盖 | 后端零改动 | 前端无全量词库；逐词查库 = N 次请求；判定口径必然与后端漂移 | ❌（改为后端 #016 加字段） |
| G：新增预检接口 `/audit/can-override` | 语义直白 | 前端要多发一次请求才知能否显示按钮，入口会迟到 | ❌（布尔字段已够） |
| H：右上角「⋯」菜单承载覆盖（原方案） | 不占底部空间、不动 #014 底部契约 | 用户明确否掉，要求放底部按钮 | ❌（已废弃） |
| I：底部按钮文字截断（`ellipsis`）以塞进 3 个按钮 | 不改字号 | 「符合预期并加入词…」语义失效，违反 AC-23 | ❌ |
| J：3 按钮态把「不符合预期」缩写为「不符预期」 | 省空间 | 改文案影响既有用户习惯，且不在本需求范围内 | ❌ |
| K：覆盖按钮用红字描边（与「不符合预期」同色） | 不用橙，与既有红警示统一 | 审核页的「覆盖」是 `.btn-warning` 橙 `#E6A23C`，不是 danger 红；用户要求与审核页一致 | ❌（已改橙） |

## 9. 宪法对照

- [x] C-01 请求未绕过 `request.js`（覆盖走 `utils/api.js` 既有封装）
- [x] C-02 未改动环境判定
- [x] C-03 ID 保持字符串（`logId` 字符串；`selectedIndex` 是数组下标，非 ID）
- [x] C-04 FSRS 字段转换未外溢
- [x] C-05 需要 token 的请求已等待登录（沿用既有 `waitForLogin`）
- [x] C-06 每个 catch 都有出口（storage 失败 console.error + 降级；覆盖失败 console.error + 请求层已 toast）
- [x] C-07 路由已同步 `app.json`（本次无新页面）
- [x] C-08 未引入依赖（`utils/recentSearch.js` 纯原生）
- [x] C-12 未超出 proposal 的非目标
