# 任务：#021 复习页未开始学习时的词单引导

> 一个任务 ≤ 半天、能独立验证。每完成一项把 `[ ]` 改成 `[x]`，并在验证列写结论。

- [x] **T01** 复习页新增「是否已开始学习」三态判定：`learningStarted`（`null` / `false` / `true`），只认数值型 `learnedCount`；失败/字段异常落 `null`，不额外提示 · 覆盖 AC-02, AC-04, AC-08 · 验证：`node --check pages/review-list/review-list.js` 通过；断网进入空态无引导卡、无重复 toast（真机待验） · 文件：`pages/review-list/review-list.js`
- [x] **T02** 复习页空态区新增引导卡（图标 📖 + 标题「还没有开始学习」+ 说明「去词单里挑选单词加入学习，就可以开始复习了」+ 按钮「去添加单词」），复用 `.idle-card` 等既有样式，插在今日详情卡之前 · 覆盖 AC-01, AC-02 · 验证：WXML 分支顺序为 引导卡 → todayView → todayLoading → dueCount 兜底；未新增样式类 · 文件：`pages/review-list/review-list.wxml`
- [x] **T03** 空队列按 `learningStarted` 分流：`false` 时跳过今日详情请求并清空今日视图；`onShow` 队列为空时复判，`false → true` 后补拉今日详情 · 覆盖 AC-03, AC-05, AC-06, AC-07 · 验证：`initReview()` 空队列分支按三态分流；`loadTodayDetail` 既有 `_todayLoaded` 守卫保留；真机 Network 待验 · 文件：`pages/review-list/review-list.js`
- [x] **T04** 跨页落点：`app.js` 新增 `wordlistLandingCategory`；复习页按钮写入 `'all'` 后 `switchTab`，失败清标记并 toast「打开词单失败，请重试」；词单页 `consumeLandingCategory()` 在 onLoad / onShow 消费，切「全部」、关菜单、重拉列表；进入复习页不自动跳转（AC-13）；不改动既有分类交互（AC-14） · 覆盖 AC-09, AC-10, AC-11, AC-12, AC-13, AC-14, AC-15 · 验证：`node --check app.js pages/wordlist/wordlist.js pages/review-list/review-list.js` 通过；落点只消费一次逻辑走查 · 文件：`app.js`、`pages/wordlist/wordlist.js`、`pages/review-list/review-list.js`
- [x] **T05** 回归与验证：`node --check` 全部改动 JS；逐条走 `spec.md` 场景与边界表；确认复习评分/计时/角标/更多菜单、词单分类/新建/悬浮按钮未变；`node scripts/spec.js check` · 覆盖 AC-01 ~ AC-15 · 验证：本地后端 + 开发者工具走查 16/16 通过，结论已写入 `verify.md` · 文件：`specs/changes/021-review-empty-guide/verify.md`
- [x] **T06** 规范合并：把 AC 合并进 `specs/capabilities/review-scheduling/spec.md`（R12：AC-RS-85 ~ AC-RS-95）与 `specs/capabilities/wordlist-group/spec.md`（R6：AC-WG-18 ~ AC-WG-21），更新 `last_reviewed` / 边界表 / 数据表 / 变更历史；更新 `INDEX.md` 状态 · 覆盖全部 · 验证：`node scripts/spec.js check` 通过，能力规范与代码一致 · 文件：`specs/capabilities/review-scheduling/spec.md`、`specs/capabilities/wordlist-group/spec.md`、`specs/changes/INDEX.md`

## 任务依赖

- T02 依赖 T01 的 `learningStarted` 字段（WXML 条件）。
- T03 依赖 T01。
- T04 与 T01~T03 独立，可并行。
- T05 在 T01~T04 全完成后执行；T06 在用户验收通过后执行（`verified` 阶段）。

## 范围提醒（C-12）

不在本任务清单里的改动一律不做：不动 `utils/api.js`、不加新页面/路由、不改评分与计时、不改今日详情卡版式与请求时机（`#008`）、不改词单分类交互本身。