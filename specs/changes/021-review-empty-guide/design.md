# 设计：#021 复习页未开始学习时的词单引导

## 1. 影响面

| 文件 | 改动 | 对应 AC |
|------|------|---------|
| `pages/review-list/review-list.js` | 新增三态判定、引导按钮跳转、空态分支抑制今日详情、onShow 复判 | AC-01 ~ AC-08 |
| `pages/review-list/review-list.wxml` | 空态区新增引导卡分支（优先于今日详情卡） | AC-01 / AC-02 |
| `pages/review-list/review-list.wxss` | **不改**：复用 `.idle-card` / `.idle-icon` / `.idle-title` / `.idle-desc` / `.start-btn` | AC-01 |
| `pages/wordlist/wordlist.js` | 消费一次性落点：切「全部」+ 关闭菜单 + 重拉列表（onLoad / onShow 各一次机会） | AC-09 ~ AC-12 / AC-15 |
| `app.js` | `globalData` 新增 `wordlistLandingCategory` | AC-09 ~ AC-12 |
| `utils/api.js` | **不改**：复用 `reviewApi.getLearningStatus()`（`/api/review/learning-status`） | AC-04 |
| `specs/capabilities/*` | 验收通过后合并 AC；`owned_paths` 不变 | — |

不新增页面 / 路由 / 依赖（宪法 C-07 / C-08）；不新增接口（宪法 C-01：业务接口只走 `utils/api.js`）。

## 2. 状态模型

### 2.1 复习页 `learningStarted`（tri-state）

| 值 | 含义 | 空态表现 |
|----|------|----------|
| `null` | 未判定 / 请求失败 / 字段异常 | 不引导；按既有逻辑请求并展示今日详情（AC-04） |
| `false` | `learnedCount === 0` | 只显示引导卡；**不请求**今日详情（AC-01 / AC-05） |
| `true` | `learnedCount > 0` | 今日详情 / 完成态完全沿用 `#008`（AC-03） |

判定口径：仅当 `res.code === 200` 且 `typeof res.data.learnedCount === 'number'` 时落 `true/false`；
其余（缺失、`null`、字符串、请求异常）一律落 `null`——**宁可不出引导，也不误判老用户**（AC-04）。

### 2.2 跨页落点 `globalData.wordlistLandingCategory`

| 值 | 含义 |
|----|------|
| `null` | 无落点（默认） |
| `'all'` | 复习页请求词单页在下次显示时切到「全部」 |

只在进程内存中，**一次性消费**；消费或 `switchTab` 失败后立即置 `null`（AC-11 / AC-12）。

## 3. 数据流与时序

### 3.1 复习页首屏

```text
onLoad
  loading = true（既有，占位覆盖 AC-02）
  checkAdmin()（并行）
  bootstrap()
    └ await loadLearningConfig()      // 内含 waitForLogin（C-05）
    └ await loadLearningStarted()     // 新增：GET /api/review/learning-status
    └ await initReview()
         └ 队列为空 && learningStarted === false
              → 清 todayView / todayLoading，跳过 loadTodayDetail（AC-05）
         └ 队列为空 && learningStarted !== false
              → loadTodayDetail()（既有）
         └ 队列非空 → showCurrentCard()（既有）
```

`learningStarted` 判定期间 `loading` 为真，页面只显示「加载中...」，不会闪引导卡（AC-02 / AC-08）。

### 3.2 复习页 onShow（复判）

```text
onShow
  ├ timer.resume()（既有）
  ├ #019 信号命中 → initReview({ keepCurrent: true })（既有）
  └ !_booting && !loading && !currentWord
       → refreshLearningStarted()
            before = learningStarted
            await loadLearningStarted()
            若 before === false && after !== false && 队列仍为空
                 → loadTodayDetail()     // 用户刚加入学习回来，立刻补今日详情/出卡（AC-07）
```

`loadTodayDetail` 自带 `_todayLoaded` / `_todayLoading` 守卫，不会突破 `AC-RS-68` 的「完成态最多一次」。

### 3.3 词单页落点

```text
复习页点「去添加单词」
  globalData.wordlistLandingCategory = 'all'
  wx.switchTab('/pages/wordlist/wordlist')
    fail → 置 null + toast「打开词单失败，请重试」（AC-12）

词单页（首次打开）
  onLoad → consumeLandingCategory()   // 先改 data，再 loadWordLists，只发一次请求
  onShow → consumeLandingCategory() 返回 false（已被消费）

词单页（已存在，switchTab 复用）
  onShow → consumeLandingCategory() 返回 true → loadWordLists()
```

`consumeLandingCategory()`：命中 `'all'` 时置 `mineOnly=false`、`favoriteOnly=false`、`activeCategory=''`、关闭「更多」菜单，并清空全局标记；返回是否消费。首次打开时在 `loadWordLists()` 之前调用，避免「先拉我的、再拉全部」的双请求闪烁。

## 4. 界面实现

- 引导卡复用现有空态卡版式（`.idle-card card`），结构：图标 `📖` + 标题 + 说明 + 主按钮（`.start-btn btn btn-primary`）。
- WXML 分支顺序：`loading` → `loadError` → 空态（引导卡优先，其次今日详情、今日加载占位、dueCount 兜底）→ 复习中。引导卡优先保证 `learningStarted === false` 时不渲染今日详情任何内容。
- 不新增 WXSS 类，不新增 toast（`AC-12` 的切换失败提示除外）。

## 5. 边界与降级

| 情况 | 实现 |
|------|------|
| `learning-status` 请求失败 / 非 200 | `learningStarted = null` + `console.error`；不额外 toast（请求层已提示一次） |
| `learnedCount` 非数字 | 同上（不按 0 处理） |
| mock 模式（`USE_MOCK`）下 `reviewApi` 无 mock 分支 | 请求失败 → `null` → 不引导；mock 仅开发期使用，不影响真机 |
| 引导卡显示中评分 / 出卡 | 队列非空后 WXML 走复习中分支，引导卡自然消失（AC-06） |
| 落点已写入但页面未消费就退出小程序 | 进程内存随重启清空，不会跨启动残留 |
| 词单页落点后列表请求失败 | 复用既有错误态与下拉刷新，不新增提示 |

## 6. 回滚

改动集中在 4 个业务文件 + 1 个全局字段。回滚方式：还原 `pages/review-list/*`、`pages/wordlist/wordlist.js`、`app.js`；无数据迁移、无后端配合，回滚后行为与 #020 完全一致。

## 7. 备选方案（未采用）

| 方案 | 否决原因 |
|------|----------|
| 复习页直接 `wx.navigateTo('/pages/wordlist...')` | 词单是 tabBar 页，必须 `switchTab`；且用户要求落「全部」，需要跨页传状态 |
| 用 storage 传落点 | 能持久化反而增加残留风险；进程内一次性足够 |
| 用新接口 `has-started` | 已有 `learnedCount`，无需后端改动 |
| 自动跳转 / 自动跳一次 | 用户已明确选择「按钮式」 |

## 8. AC → 实现对照

| AC | 落点 |
|----|------|
| AC-01 / AC-02 | `review-list.wxml` 空态分支 + `review-list.js` `learningStarted` |
| AC-03 / AC-06 | 既有今日详情与复习分支，不触碰 |
| AC-04 | `loadLearningStarted()` 的 `null` 降级 |
| AC-05 | `initReview()` 空队列分支按 `learningStarted` 分流 |
| AC-07 | `onShow` → `refreshLearningStarted()` |
| AC-08 | `bootstrap()` 串行顺序（login → 判定 → 队列） |
| AC-09 ~ AC-12 | `goAddWords()` + `consumeLandingCategory()` |
| AC-13 | 无自动跳转：仅 `bindtap` 触发 |
| AC-14 / AC-15 | 不改既有交互；落点只改分类选中态 |