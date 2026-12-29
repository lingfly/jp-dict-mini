# 任务清单：学习配置修改立即生效与设置页保存修复

## 元信息

| 项 | 值 |
|----|----|
| 关联 | `proposal.md` / `spec.md` / `design.md` |
| 任务数 | 8 |
| 预估总时长 | 2 小时 |

## 任务

- [x] **T01** 新增轻量学习配置本机同步模块（收口「查询时释义折叠」持久化缓存、「复习时释义折叠」内存共享状态、按 key 在途保存跟踪 `trackPendingSave`/`waitPendingSave` 及 `reset()`），并在退出登录 `clearLoginInfo()` 中调用重置 · 覆盖 AC-01, AC-06, AC-07, AC-08, AC-10, AC-15 · 验证：模块导出、异常兜底与登出清理检查 · 文件：`utils/learningConfigSync.js`, `app.js`
- [x] **T02** 设置页 `loadConfig` 补齐冷启动登录等待与登录后刷新管理员身份；三个开关（查询折叠 / 复习折叠 / AI 思维模式）统一按 `res && res.code === 200` 判定，补齐非 200 与网络异常双路径回滚，仅成功时同步写入共享模块并登记在途保存 · 覆盖 AC-01, AC-06, AC-07, AC-13, AC-14 · 验证：开发者工具切换三开关 + Mock 非 200/断网观察回滚与 storage · 文件：`pages/settings/settings.js`
- [x] **T03** 复习页 `loadLearningConfig` 成功后回写同步模块；`showCurrentCard` 记录当前卡 FSRS 参数指纹；`onShow`（带 `_booting` 守卫且排在队列重拉之前）按变化增量同步复习折叠（保护手动展开态、兼容空态）与 FSRS 评分预览（覆盖问题/答案双阶段，未变不重算）；下拉刷新重拉配置并在队列失败时兜底同步当前卡 · 覆盖 AC-01, AC-02, AC-03, AC-04, AC-05, AC-14 · 验证：复习页与设置页来回切换实测问题卡/答案卡/空态/下拉刷新 · 文件：`pages/review-list/review-list.js`
- [x] **T04** 查词详情页、词单入口单词详情页（补齐 `waitForLogin()`）与词单内查词页统一接入 `learningConfigSync` 读写「查询时释义折叠」本机缓存并等待在途保存，消除首帧闪烁与弱网退旧值 · 覆盖 AC-06, AC-07, AC-14 · 验证：改开关后首次进入三页（含断网与冷启动模拟）核对首帧与兜底展开态 · 文件：`pages/search-detail/search-detail.js`, `pages/word-detail/word-detail.js`, `pages/wordlist-add-search/wordlist-add-search.js`
- [x] **T05** 设置页「每日新词数量」「AI 温度参数」支持受控输入草稿、严格正则校验、等价数值去重、确认键/失焦/离开保底保存、非 200 与网络失败回滚原值、非法值直接离开静默放弃，并登记在途保存 · 覆盖 AC-08, AC-09, AC-10, AC-11, AC-13 · 验证：开发者工具实测确认键/失焦/直接返回/非法小数与字符/空→空/等价数值/Network 请求次数 · 文件：`pages/settings/settings.js`, `pages/settings/settings.wxml`
- [x] **T06** 消除离开保存竞态：「我的」页与词单详情页拉取学习状态前等待 `dailyNewWords` 在途保存；查词结果页与词单内查词页拉取学习配置前等待 `aiDictConfig` 在途保存 · 覆盖 AC-08, AC-10, AC-12 · 验证：设置页改每日新词/温度后不失焦直接点返回，核对「我的」页与查词页立即拿到新值 · 文件：`pages/profile/profile.js`, `pages/wordlist-detail/wordlist-detail.js`, `pages/search-result/search-result.js`, `pages/wordlist-add-search/wordlist-add-search.js`
- [x] **T07** 修复设置页管理员「AI 查词模型」「AI 推理强度」选择器下标取值（`e.detail.value[0]`）、同值无变化保护（含原值为空选首项正常提交）、非 200 回滚与在途保存登记 · 覆盖 AC-12, AC-13 · 验证：管理员账号滚动选择模型与推理强度（含取消/同值/默认选首项）核对提交参数 · 文件：`pages/settings/settings.js`
- [x] **T08** 同步更新能力规范文档（`review-scheduling`、`word-search`，含将 `utils/learningConfigSync.js` 纳入 `owned_paths` 与刷新 `last_reviewed`）并运行 `node scripts/spec.js check` 体检通过 · 覆盖 AC-01, AC-02, AC-03, AC-04, AC-05, AC-06, AC-07, AC-08, AC-09, AC-10, AC-11, AC-12, AC-13, AC-14, AC-15 · 验证：`node scripts/spec.js check` 0 error · 文件：`specs/capabilities/review-scheduling/spec.md`, `specs/capabilities/word-search/spec.md`

## 执行约定

1. **一次只做一个任务。** 做完 → 验证 → 勾选 → 提交，再开始下一个。
2. **提交信息带编号**：`fix(settings): ... [#032]`。
3. **发现新问题不顺手改**：记到 `TODO.md`，必要时新建 change（例如 `voiceConfig` 接入）。
4. **每个任务结束时自问**：这条改动，三个月后的我能看懂为什么吗？

## 验收记录

| AC | 结论 | 证据 | 备注 |
|----|------|------|------|
| AC-01 | 通过 | 微信开发者工具实测：复习页答案卡切设置改「复习时释义折叠」后返回，`expandedSense` 立即由 `[0]` 变为 `[]`；并补充在途保存竞态保护与同步返回复测通过 | 接口更新路径已由 `#033` 统一收口为 `PUT /api/user/learning-config` |
| AC-02 | 通过 | 微信开发者工具实测：手动展开义项 0 后切「我的」Tab 再切回复习页，`expandedSense` 保持 `[0]` | 未改配置不覆盖手动展开态 |
| AC-03 | 通过 | 代码审核：`review-list.loadLearningConfig` 成功后回写 `learningConfigSync`；`onPullDownRefresh` 先拉配置再拉队列并在保留当前卡时兜底同步 | |
| AC-04 | 通过 | 微信开发者工具实测：停留在 Review 卡时设置保持率 90%→95% 并返回（含未等响应立即返回竞态），评分预览立即由 `14/17/26天` 更新为 `4/6/9天`（复测 `16/21/30天`→`5/7/10天`）；未改参数切 Tab 返回无抖动 | |
| AC-05 | 通过 | 代码审核：`settings.saveFsrsPatch` 仅在 `res && res.code === 200` 时写入本地 FSRS 参数，失败保持原参数 | |
| AC-06 | 通过 | 代码审核 + 微信开发者工具实测：三处详情页首帧读 `learningConfigSync` 缓存初始化并在拉取服务端配置前等待在途保存 | |
| AC-07 | 通过 | 代码审核：三处详情页配置接口失败时 `catch` 保留首帧本机缓存，不回退默认值 | |
| AC-08 | 通过 | 微信开发者工具实测：每日新词修改 `35` 并恢复 `50`，仅发单字段 `PUT /api/user/learning-config`；`profile` 与 `wordlist-detail` 拉取前等待 `dailyNewWords` 在途保存 | |
| AC-09 | 通过 | 微信开发者工具实测：每日新词输入 `"12.5"` 失焦回滚为 `"50"`，未发 PUT；离开页非法草稿静默放弃 | |
| AC-10 | 通过 | 微信开发者工具实测：温度 `"0.30"` 等价回显 `"0.3"` 不发 PUT；`"2.5"` 回滚 `"0.3"` 不发 PUT；清空 `""` 发 `{"aiDictTemperature":null}`，空→空不发 PUT | |
| AC-11 | 通过 | 代码审核 + 微信开发者工具实测：`_pendingDailyValue` / `_pendingTempKey` 与基准值比对确保同值只提交一次 | |
| AC-12 | 通过 | 微信开发者工具实测：管理员模型与推理强度 picker 取 `[0]` 正常切换与恢复，同值跳过提交 | |
| AC-13 | 通过 | 代码审核：全部开关/输入框/选择器均按 `res && res.code === 200` 判定，非 200 与异常双路径回滚且不同步共享状态 | |
| AC-14 | 通过 | 代码审核：`settings`、`review-list`、`word-detail` 均先 `await waitForLogin()`，设置页登录后刷新 `checkAdmin()` | |
| AC-15 | 通过 | 代码审核：`app.clearLoginInfo()` 调用 `learningConfigSync.reset()` 清理缓存与内存同步态 | |

**遗留问题**

| 问题 | 影响 | 后续处理 |
|------|------|----------|
| 单词发音（`voiceConfig`）未接入业务 | 设置页开关无实际播音效果 | 本次明确排除，后续按需单立 change |
| `design.md` §4 接口表记录的是旧 6 个子端点 | 历史接口路径已由 `#033` 收口 | 归档时以 `capabilities/` 和 `#033` 的统一接口 `PUT /api/user/learning-config` 为准 |

## 归档前检查

- [x] 所有任务已勾选
- [x] 每条 AC 都有验收结论
- [x] 状态已改为 `verified`（用户验收通过后）
- [x] 能力规范已更新（`specs/capabilities/<能力>/spec.md` 的 `last_reviewed`）
- [x] `node scripts/spec.js check` 通过
- [x] 没有把调试代码（`console.log`、临时开关）留在仓库
