# 技术设计：学习配置修改立即生效与设置页保存修复

## 元信息

| 项 | 值 |
|----|----|
| 关联 AC | AC-01 ~ AC-15 |
| 影响文件 | 见 §2（共 10 个代码文件 + 2 个能力规范） |
| 是否改接口 | 否 |
| 是否改数据契约 | 否 |

## 1. 方案概述

1. **新增轻量同步模块 `utils/learningConfigSync.js`**（对标 `utils/reviewQueueSignal.js`），集中管理三类跨页状态：
   - ①「查询时释义折叠」本机持久化缓存（沿用 storage key `collapseDefinitionOnQuery`）；
   - ②「复习时释义折叠」本机内存同步状态；
   - ③ 按配置域登记的**在途保存 Promise 跟踪**（`trackPendingSave(key, promise)` / `waitPendingSave(key)`，key 含 `dailyNewWords`、`collapseOnQuery`、`aiDictConfig`），彻底消除设置页离开保存与上游/下游页面拉取的并发竞态；
   - ④ `reset()` 清理上述全部内存态、在途记录与 `collapseDefinitionOnQuery` 缓存，供 `app.clearLoginInfo()` 登出调用。
2. **复习页 `pages/review-list/review-list.js` 增量同步配置**：
   - `loadLearningConfig()` 成功后同步回写 `learningConfigSync`（避免下拉刷新拉回他端新配置后，下次切 Tab 被旧内存态反向覆盖）；
   - `showCurrentCard()` 计算 `ratingPreviews` 时记录 `_cardFsrsParamsKey`（防止 `enable_fuzz: true` 导致未变参数时重算抖动）；
   - `onShow()` 中先执行 `syncConfigOnShow()`（带 `!this._booting` 守卫，且排在 `reviewQueueSignal` 触发 `initReview` **之前**）：仅配置真变时同步当前卡折叠态（答案阶段同步 `expandedSense`，空态仅改配置，未变不动手动展开态）与 FSRS 预览（覆盖问题/答案双阶段）；
   - `onPullDownRefresh()` 先 `await loadLearningConfig()` 再 `await initReview()`，若队列刷新失败保留当前卡，按最新配置同步当前卡折叠态与预览。
3. **三处查词/详情页接入统一缓存与在途等待**：`pages/search-detail`、`pages/word-detail`（补齐 `waitForLogin()`）、`pages/wordlist-add-search` 首帧均由 `learningConfigSync.getCollapseOnQueryCache()` 初始化，并在拉取服务端配置前等待在途 `collapseOnQuery` 保存；拉取成功写回缓存，失败保留本机最新值。
4. **设置页 `pages/settings/settings.js` & `settings.wxml` 补齐登录、校验、非 200 回滚与在途登记**：
   - `loadConfig()` 先 `await getApp().waitForLogin()` 再刷新 `checkAdmin()`；
   - 明确适配 `request.js` 对非 200 业务码走 `resolve` 的契约：全部开关（查询折叠 / 复习折叠 / AI 思维模式）、输入框、选择器均在 `!(res && res.code === 200)` 与 `catch` 走统一回滚（开关需显式 `setData` 还原 checked 原位），仅 200 时同步写入共享状态；
   - 「每日新词数量」与「AI 温度参数」采用受控输入 + 严格正则校验（`/^\d+$/` 与 `/^\d+(\.\d+)?$/`）+ 数值等价去重 + 确认/失焦/卸载三入口统一保存与去重锁 + 在途保存登记；
   - 管理员 `<picker-view>` 改取 `e.detail.value[0]` 并增加同值无变化保护（原值为空选首项仍提交）。
5. **消除上游/下游页竞态**：`pages/profile` 与 `pages/wordlist-detail` 拉取学习状态前 `await learningConfigSync.waitPendingSave('dailyNewWords')`；`pages/search-result` 与 `pages/wordlist-add-search` 拉取配置前 `await learningConfigSync.waitPendingSave('aiDictConfig')`。

## 2. 影响面

| 文件 | 改动类型 | 说明 | 风险 |
|------|----------|------|------|
| `utils/learningConfigSync.js` | 新增 | 收口折叠配置读写、按 key 在途保存跟踪（`trackPendingSave`/`waitPendingSave`）及 `reset()` | 低 |
| `app.js` | 修改 | `clearLoginInfo()` 调用 `learningConfigSync.reset()` | 低 |
| `pages/settings/settings.js` | 修改 | `loadConfig` 等待登录并刷新 `checkAdmin`；三开关非 200/异常统一回滚与同步；双输入框严格校验、等价去重、三入口保存与在途登记；管理员 picker 取 `[0]` 与同值保护 | 中 |
| `pages/settings/settings.wxml` | 修改 | 两个 `<input>` 补充 `bindinput`、`bindconfirm`，绑定受控文本字段 | 低 |
| `pages/review-list/review-list.js` | 修改 | `loadLearningConfig` 回写同步模块；`showCurrentCard` 记 FSRS 指纹；`onShow`（早于队列重拉）增量同步折叠与预览；下拉刷新重拉配置并兜底同步当前卡 | 中 |
| `pages/search-detail/search-detail.js` | 修改 | 改由 `learningConfigSync` 读写折叠缓存，拉配置前等待在途 `collapseOnQuery` | 低 |
| `pages/word-detail/word-detail.js` | 修改 | 首帧读折叠缓存初始化；`loadCollapseConfig` 补 `waitForLogin()`、等待在途保存、成功写回缓存、失败保缓存 | 低 |
| `pages/wordlist-add-search/wordlist-add-search.js` | 修改 | 首帧读折叠缓存初始化；`loadCollapseConfig` 等待在途 `collapseOnQuery`/`aiDictConfig`、成功写回折叠缓存、失败保缓存 | 低 |
| `pages/search-result/search-result.js` | 修改 | `loadCollapseConfig` 等待在途 `aiDictConfig` 保存后再拉服务端配置 | 低 |
| `pages/profile/profile.js` | 修改 | `loadLearningStats` 拉取学习状态前等待在途 `dailyNewWords` 保存 | 低 |
| `pages/wordlist-detail/wordlist-detail.js` | 修改 | `loadLearningStatus` 拉取学习状态前等待在途 `dailyNewWords` 保存 | 低 |
| `specs/capabilities/review-scheduling/spec.md` | 修改 | 同步更新 AC-RS-26 与复习折叠即时生效规则、将 `utils/learningConfigSync.js` 加入 `owned_paths`、更新 `last_reviewed` | 低 |
| `specs/capabilities/word-search/spec.md` | 修改 | 同步补充查词/详情三页释义折叠缓存与在途同步规则、将 `utils/learningConfigSync.js` 加入 `owned_paths`、更新 `last_reviewed` | 低 |

## 3. 数据流 / 时序

### 3.1 复习时释义折叠 & FSRS 参数 → 复习页即时生效

```text
设置页切换「复习时释义折叠」或修改/恢复默认 FSRS 参数
  → PUT /api/user/learning-config/...（经 utils/api.js → utils/request.js）
  → 严格判定 res && res.code === 200：
      - 成功：
          * 折叠开关 → learningConfigSync.setCollapseOnReview(bool)
          * FSRS 参数 → fsrs.applyLocalParameters(nextValues)（更新 params + 重置 _scheduler）
      - 非 200 或 catch：
          * 不写入同步模块 / fsrs；设置页回滚原值（开关显式 setData 还原）
  → 用户切回「复习」Tab（触发 review-list.onShow）
  → 若 !this._booting，先执行 syncConfigOnShow()（必须早于 reviewQueueSignal 触发的 initReview）：
      1) 读取 learningConfigSync.getCollapseOnReview()：
         若非 null 且 !== this.data.collapseDefinitionOnReview：
           更新 collapseDefinitionOnReview
           若当前卡存在且 showAnswer === true → 同步重设 expandedSense
         否则不触碰 expandedSense（保护用户手动展开/收起；空态也不报错）
      2) 读取 fsrs.getParameters() 生成指纹 `${requestRetention}:${maximumInterval}`：
         若当前卡存在且指纹 !== this._cardFsrsParamsKey（无论问题阶段还是答案阶段）：
           调用 fsrs.getRatingPreviews(item.fsrsCard, new Date())
           setData({ ratingPreviews }) 并更新 this._cardFsrsParamsKey
         否则不重算（防止 enable_fuzz 导致天数抖动）

复习页冷启动 / 下拉刷新：
  → loadLearningConfig() 拉取服务端配置成功：
      * fsrs.applyServerConfig(res.data)
      * learningConfigSync.setCollapseOnReview(collapseOnReview)
      * learningConfigSync.setCollapseOnQueryCache(collapseOnQuery)
      * 更新本页 collapseDefinitionOnReview
  → 下拉刷新紧接 initReview()；若 initReview() 失败保留原当前卡，再调 syncConfigOnShow() 对当前卡应用新配置
```

### 3.2 查询时释义折叠 → 三处详情页首帧无闪烁与弱网兜底

```text
设置页切换「查询时释义折叠」
  → trackPendingSave('collapseOnQuery', putPromise)
  → 仅在 res && res.code === 200 时：
      learningConfigSync.setCollapseOnQueryCache(bool)  // 写 storage['collapseDefinitionOnQuery']
  → 非 200 或 catch：不写缓存，显式还原开关 checked 为原值

用户进入 pages/search-detail / pages/word-detail / pages/wordlist-add-search：
  → onLoad 首帧：learningConfigSync.getCollapseOnQueryCache() 立即初始化 collapseDefinitionOnQuery
  → 异步校正阶段：
      await getApp().waitForLogin()
      await learningConfigSync.waitPendingSave('collapseOnQuery')
      userApi.getLearningConfig()
        * 成功 → 写回 learningConfigSync.setCollapseOnQueryCache(collapse)，按需更新页面
        * 失败 → 保留首帧已取到的本机缓存值，不回退旧值或默认 false
```

### 3.3 设置页输入框（每日新词数量 / AI 温度参数）严格校验、去重与防竞态

```text
用户输入（bindinput）
  → 更新受控输入文本（dailyNewWordsInput / aiDictTemperatureInput）与实例草稿
  → 触发任一保存时机：bindconfirm / bindblur / onUnload({ fromUnload: true })
  → 统一 save 方法：
      1) 严格校验与归一化：
         - 每日新词：trim 后须匹配 /^\d+$/ 且整数在 [1, 100]
         - AI 温度：trim 后为空代表清除（normalized = null）；非空须匹配 /^\d+(\.\d+)?$/ 且 Number(raw) 在 [0, 2]
         - 非法：fromUnload 时静默跳过；否则弹对应 toast 并回滚输入文本为已保存展示值
      2) 等价判定与防重：
         - 每日新词：normalized === savedDailyNewWords → 规范回显并返回
         - AI 温度：均为空 或 (均非空且 Number(normalized) === Number(savedTemp)) → 规范回显并返回
         - 若与当前在途提交目标值相同 → 直接返回（防 confirm+blur+unload 重复提交）
      3) 发 PUT 请求并调用 learningConfigSync.trackPendingSave(key, promise)：
         - 严格判定 res && res.code === 200：
             * 成功：更新已保存基准值；未卸载时规范回显并弹 toast（fromUnload 不弹）
             * 非 200 或 catch：未卸载时将输入文本回滚为已保存原值

离开设置页回到「我的」页 / 进入词单详情页 / 进入查词结果页或词单内查词页：
  → profile.loadLearningStats() / wordlist-detail.loadLearningStatus()：
      先 await learningConfigSync.waitPendingSave('dailyNewWords')，再发 getLearningStatus()
  → search-result.loadCollapseConfig() / wordlist-add-search.loadCollapseConfig()：
      先 await learningConfigSync.waitPendingSave('aiDictConfig')，再发 getLearningConfig()
```

### 3.4 管理员开关与选择器回滚及无变化保护

- `onToggleThinking`：仅在 `res && res.code === 200` 时落 `learningConfig.aiDictThinking`；非 200 与 `catch` 均显式回滚为 `!value`，且请求登记 `trackPendingSave('aiDictConfig', promise)`。
- `onModelPickerChange` / `onReasoningPickerChange`：改取 `Array.isArray(e.detail.value) ? e.detail.value[0] : e.detail.value`。
- `confirmModelPicker` / `confirmReasoningPicker`：若 `selected === current` 直接关闭弹窗不发请求；原值为 `''` 而选首项时 `selected !== ''` 正常提交；登记 `trackPendingSave('aiDictConfig', promise)`；非 200 或 `catch` 保持原显示值不变。

**关键状态（页面 `data` / 实例字段）**

| 页面 / 模块 | 字段 | 类型 | 初始值 | 含义 |
|-------------|------|------|--------|------|
| `learningConfigSync` | `_collapseOnReview` / `_pendingSaves` | `Boolean\|null` / `Object` | `null` / `{}` | 复习折叠内存态；按 key 存放的在途保存 Promise 表 |
| `settings` | `dailyNewWordsInput` / `aiDictTemperatureInput` | String | `'10'` / `''` | 两个输入框受控文本，确保校验或保存失败时可强制回滚视图 |
| `settings` | `_unloaded` / `_pendingDailyValue` / `_pendingTempKey` | Boolean / Any | `false` / `undefined` | 卸载态与在途目标值防重锁（实例字段，不进 `data`） |
| `review-list` | `_cardFsrsParamsKey` | String | `''` | 当前展示卡片计算 `ratingPreviews` 时所用的 FSRS 参数指纹（实例字段） |

## 4. 接口约定

本次不新增、不修改任何后端接口，完全复用 `utils/api.js` 现有声明：

| 接口 | 方法 | 入参 | 出参（用到的字段） | 错误码 |
|------|------|------|-------------------|--------|
| `/api/user/learning-config` | GET | 无 | `dailyNewWords`, `collapseDefinitionOnQuery`, `collapseDefinitionOnReview`, `aiDictModel`, `aiDictTemperature`, `aiDictThinking`, `aiDictReasoningEffort`, `fsrsRequestRetention`, `fsrsMaximumInterval` | 请求层统一处理 |
| `/api/user/learning-config/daily-new-words` | PUT | `{ dailyNewWords }` | `{ code }` | 请求层统一处理（非 200 走 resolve） |
| `/api/user/learning-config/collapse-definition-on-query` | PUT | `{ collapseDefinitionOnQuery }` | `{ code }` | 请求层统一处理（非 200 走 resolve） |
| `/api/user/learning-config/collapse-definition-on-review` | PUT | `{ collapseDefinitionOnReview }` | `{ code }` | 请求层统一处理（非 200 走 resolve） |
| `/api/user/learning-config/ai-dict-config` | PUT | `{ aiDictModel, aiDictTemperature, aiDictThinking, aiDictReasoningEffort }` | `{ code }` | 请求层统一处理（非 200 走 resolve） |
| `/api/user/learning-config/fsrs-config` | PUT | `{ fsrsRequestRetention?, fsrsMaximumInterval? }` | `{ code }` | `2005` 等由请求层统一提示 |

## 5. 边界与降级

| 情况 | 处理方式 | 用户看到什么 |
|------|----------|-------------|
| 设置页保存超时 / 断网 / 服务端非 200 | `request.js` 对非 200 走 `resolve`；页面统一按 `res && res.code === 200` 判定，失败时不写同步模块/FSRS 并回滚开关与输入框 | 请求层统一提示一次错误，原设置与复习页状态不变 |
| 改完每日新词/温度直接点返回，上一页立即拉取 | 上一页/查词页先 `await waitPendingSave(key)`（内部吞错不 reject）再发 GET | 稳定看到刚保存的新值；若保存失败仍正常加载原值，不卡死 |
| 复习页下拉刷新拉回他端新配置后切 Tab | `loadLearningConfig()` 成功后回写 `learningConfigSync` | 切 Tab 回来保持服务端最新值，不被旧本机值覆盖 |
| 复习页下拉刷新配置成功但队列刷新失败 | 保留原当前卡，再执行当前卡配置同步 | 当前卡仍可继续复习，并已应用新折叠态与预览 |
| 复习页下拉刷新拉取配置失败 | `loadLearningConfig()` catch 留日志，保留当前已生效配置继续 `initReview()` | 队列正常刷新，不阻塞复习 |
| 查词详情 / 词单单词详情 / 词单内查词拉配置失败 | 沿用 `learningConfigSync` 中的最新本机缓存值 | 保持设置页刚改完的折叠态，不回退旧值 |
| 未登录冷启动进设置页 / 复习页 / 词单单词详情页 | `await getApp().waitForLogin()` 完成后再发 `getLearningConfig()`（设置页同步刷新 `checkAdmin()`） | 不出现 401 抢跑报错，管理员区不漏展示 |
| 输入框连续触发 `confirm` + `blur` + `unload` | 等价基准值比对 + 在途目标值防重 | 仅发出 1 次 PUT，仅弹 1 次「已更新」/「已清除」 |
| 输入非法每日新词或非法温度后直接点返回 | `onUnload` 检测到非法值时静默放弃 | 正常返回，不发请求、不弹窗打断返回 |
| 用户退出登录 | `app.clearLoginInfo()` 调用 `learningConfigSync.reset()` | 清除折叠配置缓存与内存态，防止同机切号串配置（FSRS 缓存按非目标沿用现状） |
| `wx.getStorageSync` / `wx.setStorageSync` / `wx.removeStorageSync` 抛错 | 模块内 `try/catch` + `console.error`，回落安全默认值 `false` | 不白屏，接口返回后仍能正常应用 |

## 6. 兼容与回滚

- **老版本后端**：不依赖任何新接口或新字段，前后端均可独立发布。
- **回滚方式**：直接 revert 本次 `#032` 的 commits；仅复用既有 storage key `collapseDefinitionOnQuery`，不会残留不兼容的本地数据。

## 7. 验证手段

| 验证项 | 手段 | 通过标准 |
|--------|------|----------|
| 复习折叠即时生效与防回退 | 打开复习 Tab 看答案/问题/空态 → 去设置切开关 → 切回；模拟下拉刷新回写再切 Tab | 当前卡义项立刻同步；未改配置保留手动展开；下拉刷新后切 Tab 不被旧值覆盖 |
| FSRS 预览即时一致 | 复习页停在 Review 卡（问题阶段与答案阶段分别测）→ 去设置改保持率/最大间隔/恢复默认 → 切回 | 四档按钮时间立刻变化且与提交 `card.due` 一致；未改参数切回按钮天数不跳动 |
| 三页查词折叠无闪烁与兜底 | 改「查询时释义折叠」→ 分别进查词详情、词单单词详情、词单内查词（含断网模拟） | 查词详情首帧无闪烁；三页断网均沿用新值 |
| 设置页输入框保存与防竞态 | 测每日新词/温度：确认键、失焦、直接返回回「我的」页、非法小数/字母、空→空、`0.7`→`0.70` | 合法改动只发 1 次 PUT 且返回「我的」页立现新值；非法值严格回滚或离开静默放弃 |
| 管理员 Picker 与非 200 回滚 | 管理员切换模型/推理强度（含同值/取消/默认选首项）；Mock 非 200 测三开关与输入框 | 选择器无报错且同值不提交；非 200 与断网时开关/输入框均还原原值 |
| 冷启动与退出登录 | 清除缓存冷启动进设置页/复习页/词单详情；退出登录查 storage 与内存态 | 等待登录后再拉配置且管理员区正常显现；登出后折叠缓存清空 |
| 规范与编译 | 微信开发者工具编译 + `node scripts/spec.js check` | 无 console 报错、体检 0 error |

## 8. 备选方案与否决理由

| 方案 | 优点 | 缺点 | 结论 |
|------|------|------|------|
| A：轻量同步模块 `learningConfigSync.js`（含缓存/内存态/在途保存跟踪/登出清理）+ 复习页 `onShow` 按变化增量更新 | 无额外网络请求、消除卸载保存竞态、不打断当前复习卡与手动展开态、防 FSRS fuzz 抖动 | 跨设备修改需靠下拉刷新或冷启动同步（符合非目标） | ✅ 采用 |
| B：复习页每次 `onShow` 无条件重拉 `getLearningConfig()` 并重写 `expandedSense` 与 `ratingPreviews` | 实现更短 | 每次切 Tab 都多发请求、破坏手动展开义项、且 `enable_fuzz` 会导致按钮天数随机跳动 | ❌ 否决 |

## 9. 宪法对照

- [x] C-01 请求未绕过 `request.js`
- [x] C-02 未改动环境判定
- [x] C-03 ID 保持字符串
- [x] C-04 FSRS 字段转换未外溢
- [x] C-05 需要 token 的请求已等待登录（补齐设置页 `loadConfig` 与词单入口单词详情 `loadCollapseConfig`）
- [x] C-06 每个 catch 都有出口
- [x] C-07 未新增页面，无需改动 `app.json`
- [x] C-08 未引入依赖
- [x] C-12 未超出 proposal 的非目标（不碰 `voiceConfig` 与 FSRS 登出缓存策略）
