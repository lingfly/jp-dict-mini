# 验证：#021 复习页未开始学习时的词单引导

> 状态：**真机式验收已完成，待用户确认验收**。
> 环境：Windows · 本地后端 `http://127.0.0.1:8080`（dev · MySQL `jp-dict`）+ 微信开发者工具自动化（`ws://127.0.0.1:9533`）。

## 1. 自动检查

| 检查 | 命令 | 结果 |
|------|------|------|
| JS 语法 | `node --check app.js pages/review-list/review-list.js pages/wordlist/wordlist.js` | ✅ 通过 |
| 页面逻辑（32 项） | `node .jointest/verify-021.js` | ✅ 32/32 通过（exit 0） |
| 规范体检 | `node scripts/spec.js check` | ✅ 无错误（15 条 AC 均被任务覆盖） |

`verify-021.js` 覆盖：未开始学习只出引导卡且不请求今日详情、已开始学习今日详情照旧、接口失败/字段异常降级为未知、字符串 `"0"` 不误判、有卡时判定纠正为已开始、落点写入/切换失败清理、词单页一次性消费、`false → true` 复判、复习中不重复判定、`#019` 重拉与复判串行、WXML 契约。

## 2. 本地后端验收（2026-12-04）

后端已在 `8080` 运行（`jp-dict` dev 库）。为避免影响真实账号，新建两个验收账号：

| 账号 | user id | 数据 | 用途 |
|------|---------|------|------|
| 未开始学习 | `2999999999999999999` | `fsrs_card` 0 条 | 步骤 1 / 2 |
| 已开始学习 | `2999999999999999998` | `fsrs_card` 2 条，`due` = 10 天后 | 步骤 3 |

接口实测（均为真实 token，`GET`）：

| 接口 | 未学习账号 | 已学习账号 |
|------|-----------|-----------|
| `/api/review/learning-status` | `learnedCount=0`，`masteredCount=0`，`dailyNewWords=20` | `learnedCount=2`，`todaySelectedCount=2` |
| `/api/fsrs/due-count?endTs=今日23:59:59.999` | `0` | `0` |
| `/api/fsrs/due-forecast/today` | `due=0`，四档全 0，时长 0 | `due=0`，四档全 0，时长 0 |
| `/api/wordlist/list`（全部） | 6 个词单 | — |
| `/api/wordlist/list?mineOnly=true` | 1 个（自动创建默认词单） | — |

## 3. 开发者工具走查（真实后端 + 真实页面）

执行脚本：`.jointest/verify-021-e2e.js`、`verify-021-e2e2.js`、`verify-021-due.js`，结果 **16/16 通过**：

| 场景 | 实测结果 | 截图 |
|------|----------|------|
| 步骤 1：未开始学习账号进复习页 | `loading=false`、`learningStarted=false`、`todayView=null`、`currentWord=null`；仅引导卡 | `1-review-guide.png` |
| 步骤 1b：今日详情确实未请求 | `_todayLoaded=false`、`todayView=null`、无 `todayLoading`（若请求过会置位） | — |
| 步骤 2：点「去添加单词」 | 路由切到 `pages/wordlist/wordlist`；`mineOnly=false`、`favoriteOnly=false`、`activeCategory=''`；列表 6 条 | `2-wordlist-all.png` |
| 步骤 2b：落点只生效一次 | 消费后 `wordlistLandingCategory=null`；手动切「我的」→ 离开 → 返回，仍停在「我的」，未被强制回「全部」 | — |
| 步骤 3：已开始学习账号进复习页 | `learningStarted=true`；今日详情卡出现：日期 `2026/12/04` + `empty=true`（「今日暂无复习记录」）；无引导卡 | `3-review-old-today.png` |
| 步骤 4：有到期卡片 | 把测试卡 `due` 改为当前时刻 → 页面出卡（`currentWord=絡み`），不出现引导卡、不展示今日详情 | （截图进程超时，状态断言已通过） |

截图位置：`.jointest/shots-021/`。验收后已将测试卡 `due` 恢复为 10 天后，并清除开发者工具里的测试登录态。

## 4. AC 对照

| AC | 验证方式 | 结论 |
|----|----------|------|
| AC-01 未开始学习只展示引导卡 | 逻辑桩 T1 + 真机走查步骤 1 + 截图 | ✅ 通过 |
| AC-02 判定中显示「加载中...」 | 代码路径 + 逻辑桩（`loading` 覆盖判定窗口） | ✅ 通过（弱网录屏未做） |
| AC-03 已开始学习今日详情不变 | 逻辑桩 T2 + 真机走查步骤 3 + 截图 | ✅ 通过 |
| AC-04 失败/异常按未知、不额外提示 | 逻辑桩 T3 / T4 | ✅ 通过 |
| AC-05 未开始学习不请求今日详情 | 真机走查步骤 1b（`_todayLoaded=false`） | ✅ 通过 |
| AC-06 有到期卡片不展示引导 | 逻辑桩 T5 + 真机走查步骤 4（出卡 `絡み`） | ✅ 通过 |
| AC-07 返回复习页复判 | 逻辑桩 T8；真机来回切 Tab 未回归异常 | ✅ 通过 |
| AC-08 冷启动先等登录 | 代码走查 + 真机 `reLaunch` 后正常判定 | ✅ 通过 |
| AC-09 点按钮落「全部」 | 真机走查步骤 2 + 截图（「全部」高亮、6 条词单） | ✅ 通过 |
| AC-10 首次/已存在页面都落「全部」 | 真机两次进入词单页（新会话 / 复用页面）均验证 | ✅ 通过 |
| AC-11 落点只生效一次 | 真机走查步骤 2b（手动切「我的」保留） | ✅ 通过 |
| AC-12 切换失败停留 + 提示 + 清落点 | 逻辑桩 T6（`switchTab` fail 分支） | ✅ 通过（真机未构造失败） |
| AC-13 不自动跳转 | 静态 T11 + 真机进入复习页停留 | ✅ 通过 |
| AC-14 不新增页面/接口/依赖、不改既有交互 | 路由体检 + 真机复习/词单既有交互回归 | ✅ 通过 |
| AC-15 落点不新增提示元素 | 真机截图（与手动点「全部」一致） | ✅ 通过 |

## 5. 已知未覆盖

- 弱网下「加载中...」占位未录屏（逻辑上由 `loading` 覆盖整个判定窗口）。
- `switchTab` 真实失败未构造（只做了桩验证）。
- 未在 iOS / Android 真机跑，只在开发者工具模拟器 + 本地后端验证。

## 6. 测试数据清理（可选）

验收账号保留在 dev 库，便于复跑：

```sql
DELETE FROM fsrs_card WHERE user_id IN (2999999999999999998, 2999999999999999999);
DELETE FROM user_learning_config WHERE user_id IN (2999999999999999998, 2999999999999999999);
DELETE FROM user WHERE id IN (2999999999999999998, 2999999999999999999);
```

本次未改后端代码；`utils/api.js` 无改动；能力规范合并（T06）待用户「验收通过」后执行。