# 任务清单：未收录单词提交与分页查看（#031）

## 元信息

| 项 | 值 |
|----|----|
| 关联 | `proposal.md` / `spec.md` / `design.md` |
| 任务数 | 8（小程序端 T01 ~ T07 + 后端跨仓库 T08） |
| 预估总时长 | 约 0.5 天 |

## 任务

- [x] **T01** 在 `utils/api.js` 新增并导出 `missingWordApi`（`submit`、`listMy`、`listAll`），新增 `utils/missingWord.js` 统一处理分页解析、雪花 ID 字符串化、状态文案与时间格式化，并在 `app.json` 注册两个新页面路由 · 覆盖 AC-05, AC-08, AC-09, AC-11, AC-12 · 验证：静态核查 C-01/C-03/C-07 + `node scripts/spec.js check` · 文件：`utils/api.js`, `utils/missingWord.js`, `app.json`
- [x] **T02** 在查词结果页 `pages/search-result` 的有结果（含普通结果与 AI 查词结果）和无结果两处「AI 查词」正上方新增「提交未收录单词」入口条，点击收起键盘并严格透传当前搜索框内容跳转提交页 · 覆盖 AC-01, AC-02 · 验证：开发者工具三态（普通/AI/无结果）及清空搜索框后点击实测 · 文件：`pages/search-result/search-result.wxml`, `pages/search-result/search-result.js`, `pages/search-result/search-result.wxss`
- [x] **T03** 在词单内查词页 `pages/wordlist-add-search` 的有结果（含普通结果与 AI 查词结果）和无结果两处「AI 查词」正上方新增同款「提交未收录单词」入口条（详情态隐藏），点击收起键盘并严格透传当前搜索框内容跳转提交页 · 覆盖 AC-01, AC-02 · 验证：开发者工具三态与进入详情态隐藏实测 · 文件：`pages/wordlist-add-search/wordlist-add-search.wxml`, `pages/wordlist-add-search/wordlist-add-search.js`, `pages/wordlist-add-search/wordlist-add-search.wxss`
- [x] **T04** 新增独立表单页 `pages/missing-word-submit`：实现预填截断、三项输入限制、汉字空值拦截、等待登录、三字段去空白与空白选填项过滤、防连点提交、成功延迟返回与失败留值（Toast 交由统一请求层） · 覆盖 AC-02, AC-03, AC-04, AC-05, AC-06 · 验证：开发者工具表单校验、成功提交、重复提交、断网提交实测 · 文件：`pages/missing-word-submit/missing-word-submit.{wxml,js,wxss,json}`
- [x] **T05** 改造「我的纠错」页面 `pages/correction-my`：新增第 3 Tab「未收录单词」（单列表每页 10 条分页只读查看本人全部提交，卡片结构与 AC-09 对齐，无二级筛选、点击不跳转），开启整页下拉刷新支持三 Tab 刷新，补齐首屏失败重试与防并发串台 · 覆盖 AC-07, AC-08, AC-09, AC-13 · 验证：普通用户账号切换 Tab、分页加载、下拉刷新、空态及断网重试实测 · 文件：`pages/correction-my/correction-my.{wxml,js,wxss,json}`
- [x] **T06** 改造「我的」页面 `pages/profile`：在管理员菜单「释义审核」下方新增「未收录单词」入口（非管理员不可见），点击跳转管理员只读列表页 · 覆盖 AC-10 · 验证：管理员与普通用户账号对比实测 · 文件：`pages/profile/profile.wxml`, `pages/profile/profile.js`
- [x] **T07** 新增管理员只读列表页 `pages/missing-word-list`：等待登录与管理员校验、顶部「未处理 / 已处理」双 Tab、每页 10 条分页与下拉刷新、复用同款只读卡片（不展示提交人、无操作按钮、不跳转）、首屏失败重试与非管理员无权限降级 · 覆盖 AC-11, AC-13 · 验证：管理员双 Tab 分页/下拉刷新 + 非管理员直达降级 + 断网重试实测 · 文件：`pages/missing-word-list/missing-word-list.{wxml,js,wxss,json}`
- [x] **T08** 【后端仓库 `D:\Code\jp-dict-java`】新增 `GET /api/missing-words/my`（支持可选 `status` 与 `pageNum`/`pageSize` 1..100 分页，倒序返回，未登录返回未授权），并确认/补齐 `GET /api/missing-words` 仅管理员可访问（非管理员返回 403/无权限），补充单元测试 · 覆盖 AC-12 · 验证：后端单元测试通过 + 联调实测 · 文件：`D:\Code\jp-dict-java` (`MissingWordSubmissionController.java`, `MissingWordSubmissionService.java`, `MissingWordSubmissionServiceTest.java`)

## 执行约定

1. **一次只做一个任务。** 做完 → 验证 → 勾选 → 提交，再开始下一个。
2. **提交信息带编号**：例如 `feat(missing-word): 新增未收录单词提交表单页 [#031]`。
3. **发现新问题不顺手改**：记到 `TODO.md`，必要时新建 change。

## 验收记录

| AC | 结论 | 证据 | 备注 |
|----|------|------|------|
| AC-01 | 通过 | 微信开发者工具 E2E（`e2e-01`、`e2e-03`）+ 词单内查词实测 | 普通结果、AI 结果、无结果三态均在 AI 查词正上方展示；详情态隐藏 |
| AC-02 | 通过 | 微信开发者工具 E2E（`e2e-02`、清空搜索框后点击验证） | 严格预填当前搜索框内容并截断 100 字；点 ✕ 清空后预填为空 |
| AC-03 | 通过 | 微信开发者工具 E2E（`e2e-02-submit-prefill-fixed`） | 汉字必填（≤100）、假名选填（≤200）、补充说明选填（≤1000）+ 全宽提交按钮 |
| AC-04 | 通过 | 微信开发者工具 E2E（空汉字点击提交拦截） | 阻止请求，轻提示「请输入汉字」并停留本页 |
| AC-05 | 通过 | 微信开发者工具 E2E（带首尾空格提交 `未収録検証5283`） | 等待登录、trim 清理、提交成功禁点并延迟自动返回上一页 |
| AC-06 | 通过 | 微信开发者工具 E2E（重复提交同词） | 请求层统一提示业务错误，页面保留内容且按钮恢复可点 |
| AC-07 | 通过 | 微信开发者工具 E2E（`e2e-04`） | 顶部 3 个等宽 Tab，`correction-my.json` 已开启下拉刷新 |
| AC-08 | 通过 | 微信开发者工具 E2E（`e2e-04`） | 单列表每页 10 条分页拉取 `GET /api/missing-words/my`，无二级筛选 |
| AC-09 | 通过 | 微信开发者工具 E2E（`e2e-04`） | 只读卡片展示汉字、假名、状态标签、说明（`note`）、提交时间，无操作按钮不跳转 |
| AC-10 | 通过 | 微信开发者工具 E2E（`e2e-05`） | 管理员菜单「释义审核」下方展示「未收录单词」，普通用户不渲染 |
| AC-11 | 通过 | 微信开发者工具 E2E（`e2e-06`、`e2e-07`） | 管理员独立页双 Tab（未处理/已处理）分页 + 下拉刷新，复用同款卡片不展示提交人 |
| AC-12 | 通过 | 后端 `MissingWordSubmissionServiceTest`（26/26 通过）+ 联调实测 | 新增 `GET /api/missing-words/my`；`GET /api/missing-words` 补齐管理员鉴权（4003） |
| AC-13 | 通过 | 静态代码核查 + `utils/missingWord.js` 单测 + 4003 降级实现 | 请求层统一 Toast、已有数据保留、首屏失败「重试」块、非管理员降级不白屏 |

## 归档前检查

- [x] 所有任务已勾选
- [x] 每条 AC 都有验收结论
- [x] 状态已由用户验收通过后改为 `verified`
- [x] 能力规范已更新（`specs/capabilities/word-search/spec.md` 与 `specs/capabilities/missing-word/spec.md`）
- [x] `node scripts/spec.js check` 通过
- [x] 没有把调试代码（`console.log`、临时开关）留在仓库
