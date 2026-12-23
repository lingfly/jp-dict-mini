# 技术设计：未收录单词提交与分页查看（#031）

## 元信息

| 项 | 值 |
|----|----|
| 关联 AC | AC-01 ~ AC-13 |
| 影响文件 | 见 §2 |
| 是否改接口 | 是（小程序新增 `missingWordApi`；后端新增 `GET /api/missing-words/my` 并确认/补齐 `GET /api/missing-words` 管理员鉴权） |
| 是否改数据契约 | 否（复用后端既有表结构与提交/列表 DTO） |

---

## 1. 方案概述

1. **统一接口与数据适配**：在 `utils/api.js` 新增并导出 `missingWordApi`（`submit` / `listMy` / `listAll`），全部走 `utils/request.js`（满足 C-01、`#001` 统一 Toast）；新增轻量工具 `utils/missingWord.js`，统一负责分页结构解析（兼容 `records` / `data` / `hasNext` / `pages` / `total`）、雪花 ID 字符串化（C-03）、状态标签与时间格式化，供普通用户与管理员两页复用。
2. **查词入口与独立提交页**：在 `pages/search-result` 与 `pages/wordlist-add-search` 的「有结果（普通 + AI）」和「无结果」两处「AI 查词」正上方各插入同款次级描边入口条；点击时收起键盘，严格取当前搜索框 `trim().slice(0, 100)` 经 `encodeURIComponent` 跳入新建页面 `pages/missing-word-submit`。表单页校验汉字非空、等待登录（C-05）、清理首尾空白并过滤空白选填项后提交；成功保持禁用并延迟 ~1.2s 返回上一页，失败恢复可点、保留内容，Toast 统一交由 `request.js`。
3. **两套只读查看页**：
   - 普通用户在 `pages/correction-my` 新增第 3 Tab「未收录单词」（单列表分页查本人全部记录，不传 `status`），并为 `pages/correction-my` 开启 `enablePullDownRefresh` 实现三 Tab 统一刷新；修复既有 `onLoad`/`onShow` 重复触发问题，通过请求序号防并发串台。
   - 管理员在 `pages/profile` 管理员菜单「释义审核」下方新增「未收录单词」入口，跳转新建页面 `pages/missing-word-list`（顶部「未处理 / 已处理」双 Tab + 下拉刷新 + 加载更多 + 管理员身份/403 越权降级）。两页卡片结构完全一致且纯只读（不展示提交人、无任何操作按钮、点击不跳转）。

---

## 2. 影响面

### 小程序端（`d:\Code\ai-private\jp-dict-mini`）

| 文件 | 改动类型 | 说明 | 风险 |
|------|----------|------|------|
| `app.json` | 修改 | 注册 `pages/missing-word-submit/missing-word-submit` 与 `pages/missing-word-list/missing-word-list` | 高（漏注册会白屏，C-07） |
| `utils/api.js` | 修改 | 新增并导出 `missingWordApi`（`submit` / `listMy` / `listAll`） | 中 |
| `utils/missingWord.js` | 新增 | 分页响应解析、雪花 ID 字符串化、状态文案与时间格式化纯函数 | 低 |
| `pages/search-result/search-result.{wxml,js,wxss}` | 修改 | 有结果（含 AI）与无结果两处 AI 查词上方新增入口条与 `goSubmitMissingWord` | 低 |
| `pages/wordlist-add-search/wordlist-add-search.{wxml,js,wxss}` | 修改 | 同上（详情态不显示） | 低 |
| `pages/missing-word-submit/missing-word-submit.{wxml,js,wxss,json}` | 新增 | 未收录单词提交表单页 | 中 |
| `pages/correction-my/correction-my.{wxml,js,wxss,json}` | 修改 | 新增第 3 Tab「未收录单词」（单列表分页）并开启页面下拉刷新，三 Tab 统一支持刷新 | 中 |
| `pages/profile/profile.{wxml,js}` | 修改 | 管理员菜单「释义审核」下方新增「未收录单词」入口与跳转方法 | 低 |
| `pages/missing-word-list/missing-word-list.{wxml,js,wxss,json}` | 新增 | 管理员未收录单词分页只读查看页（未处理 / 已处理双 Tab + 下拉刷新 + 无权限降级） | 中 |

### 后端（`D:\Code\jp-dict-java`，跨仓库同步）

| 文件 | 改动类型 | 说明 | 风险 |
|------|----------|------|------|
| `controller/MissingWordSubmissionController.java` | 修改 | 新增 `GET /api/missing-words/my`；确认/补齐 `GET /api/missing-words` 管理员权限校验（非管理员返回 403/无权限） | 中 |
| `service/MissingWordSubmissionService.java` | 修改 | 新增 `listMyByStatus(userId, status, pageNum, pageSize)` | 低 |
| `test/.../MissingWordSubmissionServiceTest.java` | 修改 | 补充个人分页与权限校验单元测试 | 低 |

---

## 3. 数据流与关键状态

### 3.1 提交链路

```text
search-result / wordlist-add-search
  └─ 点击「没有找到想要的词？提交未收录单词 ›」
       → dismissKeyboard()
       → prefill = (searchKeyword || '').trim().slice(0, 100)
       → navigateTo('/pages/missing-word-submit/missing-word-submit?keyword=' + encodeURIComponent(prefill))

missing-word-submit
  ├─ onLoad(options)：安全 decodeURIComponent(options.keyword || '')，trim().slice(0, 100) 预填汉字框
  └─ submit()：
       1. 若 submitting || submitted 返回（防连点）
       2. kanji = form.kanji.trim()；为空 → wx.showToast('请输入汉字') 并拦截
       3. kana = form.kana.trim()；remark = form.remark.trim()
       4. 构造 body = { kanji }（kana / remark 非空才写入）
       5. setData({ submitting: true })
       6. await getApp().waitForLogin()                [C-05]
       7. res = await missingWordApi.submit(body)       [C-01, #001]
       8. res.code === 200 → setData({ submitted: true })，toast「提交成功」，1200ms 后 navigateBack（期间保持禁用）
       9. 非 200 或 catch → setData({ submitting: false })，保留表单；Toast 已由 request.js 统一给出（仅无 message 且非 RequestError 时兜底「提交失败，请重试」）
```

### 3.2 只读分页列表链路（普通用户 & 管理员）

```text
correction-my（未收录单词 Tab）
  → switchTab('missing') / onPullDownRefresh / retryMissing
  → _missingReqSeq++（防并发串台）
  → await getApp().waitForLogin()
  → missingWordApi.listMy(1, 10)                       [不传 status，查全部]
  → parsePageResponse + formatMissingWordItem          [ID 字符串化 C-03]
  → setData({ missingList, missingPage, missingHasMore, missingError: false })

missing-word-list（管理员独立页）
  → onLoad → await getApp().waitForLogin() → 核对管理员身份（globalData/storage/getCurrentUser）
  → 非管理员 → noPermission: true + toast「无权限访问」（不白屏，提供返回或自动回退）
  → 管理员 → loadList(1) → missingWordApi.listAll(activeStatus, pageNum, 10)
  → 若接口返回 403 / 权限码 → noPermission: true
  → 切换「未处理(0) / 已处理(1)」Tab → _reqSeq++ → 重置并加载第 1 页
```

### 3.3 新增关键状态

- **`pages/missing-word-submit`**：`kanji`（string）、`kana`（string）、`remark`（string）、`submitting`（boolean）、`submitted`（boolean，成功后锁定直至返回）。
- **`pages/correction-my` 新增**：`missingList`（array）、`missingLoading`（boolean）、`missingLoadingMore`（boolean）、`missingPage`（number，初始 1）、`missingHasMore`（boolean）、`missingError`（boolean）；实例变量 `_initialized`（避免首次进页 `onLoad`+`onShow` 双请求）、`_missingReqSeq`（并发请求序号）。
- **`pages/missing-word-list`**：`activeStatus`（`0` | `1`，默认 `0`）、`list`（array）、`pageNum`（number，初始 1）、`pageSize`（10）、`hasMore`（boolean）、`loading`（boolean）、`loadingMore`（boolean）、`loadError`（boolean）、`noPermission`（boolean）；实例变量 `_reqSeq`。

---

## 4. 接口约定

| 接口 | 方法 | 入参 | 出参（用到的字段） | 错误处理 |
|------|------|------|-------------------|----------|
| `/api/missing-words` | `POST` | JSON `{ kanji, kana?, note? }`（`kanji` 1..100，`kana` ≤200，`note` ≤1000） | `{ code: 200, message, data }` | 重复提交（`3002`）/校验失败/网络错误由 `request.js` 统一 `notifyOnce` 提示 |
| `/api/missing-words/my` | `GET` | Query `pageNum`（默认 1）、`pageSize`（默认 10，1..100）、可选 `status`（`0` 未处理 / `1` 已处理 / 不传查全部） | `IPage<MissingWordSubmissionResponse>`（`records`/`total`/`current`/`pages`），每项含 `id`（字符串）、`kanji`、`kana`、`note`、`status`（0/1）、`createdAt`、`processedAt` | 未登录返回 `4001`/401；失败走 `request.js` 统一 Toast + 页内错误态 |
| `/api/missing-words` | `GET` | Query `status`（`0` / `1`）、`pageNum`、`pageSize`（默认 10） | 同上 | **仅管理员可调用**；非管理员返回 `ErrorCode.FORBIDDEN (4003)`，前端展示无权限态不白屏 |

---

## 5. 边界与降级

| 情况 | 处理方式 | 用户看到什么 |
|------|----------|-------------|
| 搜索框被 ✕ 清空后点入口 | 严格取当前搜索框内容，不做兜底 | 进入提交页，汉字框为空 |
| URL 含 `%` 等特殊字符 | 跳转 `encodeURIComponent`，接收 `try { decodeURIComponent(...) } catch` 降级原串 | 正常预填不报错 |
| 选填项纯空白 | 提交前三字段均 `trim()`，空串不传 | 不产生空白展示行 |
| 提交成功 1.2s 内连点 | `submitted` 为真保持按钮禁用，页面卸载清定时器 | 不会触发二次提交 |
| 重复提交 / 网络超时 / 断网 | 请求层 `notifyOnce` 提示，页面不叠加第二条 Toast | 精确错误提示，表单保留，按钮恢复可点 |
| 列表首屏加载失败 | 请求层提示一次；列表为空时置 `Error = true` | 列表区「加载失败，请重试」+「重试」按钮，可点击或下拉刷新 |
| 加载更多失败 | 请求层提示一次；不清空已有列表，页码不递增 | 保留已有列表，可继续点「加载更多」 |
| 快速切 Tab 并发返回 | 比较 `_reqSeq` 与当前序号，过期响应直接丢弃 | 不会串台覆盖当前 Tab |
| 非管理员访问 `missing-word-list` | 进页校验 `userType === 1` + 捕获 403 状态码 | 「无权限访问」提示态 + 返回按钮（不白屏） |

---

## 6. 兼容与回滚

- **发布顺序**：后端 `jp-dict-java`（`GET /api/missing-words/my` + `GET /api/missing-words` 管理员鉴权）**先上线**，再发小程序。
- **老版本小程序**：不受影响（全为新增接口与新增页面）。
- **回滚方式**：小程序端按任务 commit 逐一 `git revert` 即可，不改既有数据结构，无脏数据残留。

---

## 7. 验证手段

| 验证项 | 手段 | 通过标准 |
|--------|------|----------|
| 查词两页入口与预填 | 开发者工具分别测普通结果、AI 结果、无结果、点 ✕ 清空后跳转、超 100 字截断 | 两页三态均在 AI 查词正上方出现，预填严格等于搜索框内容截断 100 字 |
| 表单校验与提交 | 测空汉字/纯空白拦截、仅汉字提交、选填纯空白清理、成功延迟返回防连点、重复提交/断网 | 拦截提示准确；成功禁点并返回；失败保留表单且仅有一条 Toast |
| 普通用户查看与刷新 | 普通账号进「我的纠错 → 未收录单词」测单列表分页、下拉刷新、切 Tab 刷新、空态与断网重试 | 无二级筛选条；卡片只读不跳转；三 Tab 均可下拉刷新 |
| 管理员查看与越权 | 管理员账号进「我的 → 未收录单词」测双 Tab 切换、分页、下拉刷新；普通账号校验菜单隐藏与直达路径降级 | 全站数据按状态分页，不展示提交人；普通账号无入口、直达显示无权限不白屏 |
| 静态与规范检查 | `node scripts/spec.js check` + 宪法 C-01~C-12 grep 核查 | 0 error，无越权 `wx.request`、无 `Number(*Id)` |

---

## 8. 宪法对照

- [x] C-01 所有请求经 `utils/request.js` 并在 `utils/api.js` 声明 `missingWordApi`
- [x] C-02 未改动 `utils/config.js`
- [x] C-03 所有记录 `id` 全程按字符串处理
- [x] C-04 未触碰 FSRS 字段转换
- [x] C-05 提交页与两个列表页发起请求前均 `await getApp().waitForLogin()`
- [x] C-06 每个 `catch` 均有日志记录与明确的 UI/静默出口，不叠加重复 Toast
- [x] C-07 两个新页面同步注册到 `app.json`
- [x] C-08 未引入任何 npm 依赖或构建链
- [x] C-12 未超出 `proposal.md` 的非目标范围
