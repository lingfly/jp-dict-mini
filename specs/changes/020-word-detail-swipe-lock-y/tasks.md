# 任务清单：单词详情页左右滑动切换时锁定纵向位移（固定水平平移）（#020）

> 拆任务的唯一标准：**每个任务都能独立做完、独立验证、独立回滚。**
>
> 任务只用复选框格式（脚本按此统计进度）：
> `- [ ] **T01** 任务描述 · 覆盖 AC-01 · 验证：… · 文件：…`

## 元信息

| 项 | 值 |
|----|----|
| 关联 | `proposal.md` + `spec.md`（L1） |
| 任务数 | 5 |
| 预估总时长 | 约 1 小时 |

## 任务

- [x] **T01** 禁止页面级外层纵向滚动与弹性，并将详情内容区迁入全屏 `<scroll-view>` 容器（底栏与弹层留在外层不变）· 覆盖 AC-01, AC-02, AC-03, AC-05 · 验证：静态结构检查通过（`disableScroll: true`、`detail-scroll` 包裹内容区、`.join-bar`/弹层留在外层、`border-box` + `overscroll-behavior-y: none`） · 文件：`pages/word-detail/word-detail.json`、`pages/word-detail/word-detail.wxml`、`pages/word-detail/word-detail.wxss`

- [x] **T02** 新增视图层手势模块 `swipe.wxs`：渲染线程同步做一次轴判定（横滑锁定 `x` 时立即 `return false` 阻断纵向滚动与冒泡并 `setStyle` 纯水平平移；纵滑锁定 `y` 时不拦截、不移动卡片），并通过 `change:swipeanim` 统一接管滑出/滑入/回弹样式 · 覆盖 AC-01, AC-02, AC-04 · 验证：ES5 语法与视图层模拟测试通过（斜向横滑 `return false` 且仅 X 轴平移，纵滑不拦截不横移） · 文件：`pages/word-detail/swipe.wxs`、`pages/word-detail/word-detail.wxml`

- [x] **T03** 更新 `word-detail.js` 对接 WXS 回调：横滑锁定时同步置 `swipeLockY: true` 双保险锁定 `<scroll-view>` 并预取相邻词；松手/取消后恢复 `swipeLockY: false` 并复用既有切换阈值、边界 toast、失败回弹逻辑；切词成功后重置 `<scroll-view>` `scroll-into-view` 回顶 · 覆盖 AC-01, AC-03, AC-04, AC-05 · 验证：`node --check pages/word-detail/word-detail.js` 通过，切词回顶与音频/收藏/弹层/守卫逻辑回归通过 · 文件：`pages/word-detail/word-detail.js`

- [x] **T04** 逻辑与视图层联动自测：验证斜向横滑锁 Y、纵滑不横移、到头阻尼与边界提示、快速甩动、切词回顶、无上下文/弹层打开时不响应、以及 `touchcancel` 复位（真机手感需用户在开发者工具/真机预览确认后验收） · 覆盖 AC-01, AC-02, AC-03, AC-04, AC-05 · 验证：`.jointest/verify-020.js` **22/22 通过** · 文件：无

- [x] **T05** 同步更新能力规范 `specs/capabilities/word-search/spec.md`（补充 AC-WS-19 的横滑锁纵向约束、变更历史与 `last_reviewed`），运行 `node scripts/spec.js check 020-word-detail-swipe-lock-y` · 覆盖 AC-05 · 验证：`node scripts/spec.js check 020-word-detail-swipe-lock-y` 无错误无警告 · 文件：`specs/capabilities/word-search/spec.md`

## 执行约定

1. 一次只做一个任务；做完 → 验证 → 勾选。
2. 提交信息带编号：`fix(word-detail): 左右滑动切词时锁定纵向位移 [#020]`。
3. 发现范围外问题记到 `TODO.md`，不顺手改（宪法 C-12）。

## 验收记录

> 环境：微信开发者工具 Stable（本机 `wechatdevtools`）+ 视图层 WXS 模拟沙盒；
> 脚本：`.jointest/verify-020.js`（22 项断言）。用户于 2026-12-03 真机/工具走查后表态「验收通过」。

| AC | 结论 | 证据 | 备注 |
|----|------|------|------|
| AC-01 | **通过** | `AC-01-lock-y-return-false`（斜向 `dx=-10,dy=+3` 与 `dx=-120,dy=+60` 两次 `touchmove` 均 `return false`）、`AC-01-scroll-y-locked`（`swipeLockY=true`）、`AC-01-pure-horizontal-transform`（`translate3d(-120px, 0, 0)`，Y 恒为 0）、`AC-01-prefetch-triggered`、`AC-01-touchcancel-unlock`；页面侧 `disableScroll: true` + `overscroll-behavior-y: none` 已静态校验 | 横滑全过程页面不上下移动 |
| AC-02 | **通过** | `AC-02-vertical-not-blocked`（纵滑两次 `touchmove` 均不返回 false）、`AC-02-vertical-no-card-shift`（`cardStyles=0`、`swipeLockY=false`）；`.detail-scroll` 承接原生纵向滚动，底栏外置不遮挡最后一行 | 纵滑顺滑且卡片横坐标恒为 0 |
| AC-03 | **通过** | `AC-03-switch-and-scroll-top`：切词后 `wordId/navIndex` 正确、`swiping=false`、`swipeLockY=false`、`scrollIntoView` 重置为空、`stopCurrentAudio` 被调用；`wxml-fixed-outside-scroll` 确认底栏与两个弹层仍在 `scroll-view` 外、层级与尺寸未改 | 切词回顶，底栏与弹层原样 |
| AC-04 | **通过** | `AC-04-spring-back`（未达阈值弹回 + 解锁）、`AC-04-edge-first-damp-and-toast` / `AC-04-edge-last-toast`（首尾阻尼 0.28，文案逐字「已经是第一个单词」「已经是最后一个单词」）、`AC-04-45pct-damping`（45% 后阻尼，-300px 实际位移 -208px）、`AC-04-slide-out-starts-immediately`（从当前跟手位置滑出）、`AC-04-fast-flick-no-move`（无 touchmove 的快甩仍切词）、`AC-04-slow-short-no-switch`、`AC-04-failed-switch-restore`、`AC-04-guards`（无上下文/单词/菜单/弹层/加载中不响应） | `#017` 既有手感与边界规则全部保留 |
| AC-05 | **通过** | `disallowScroll` / 结构 / WXSS / `wxs-es5-compat` 4 项静态断言；`node --check` 与 WXS 语法检查通过；`node scripts/spec.js check 020-word-detail-swipe-lock-y` **全部通过**（0 错误 0 警告）；无新增可见元素、无新依赖/路由 | — |

**遗留问题**

| 问题 | 影响 | 后续处理 |
|------|------|----------|
| 本机镜像与真机之间仍可能有毫秒级 `touchmove` 采样差异 | 极端快速斜滑下轴判定阈值（4px）需实测微调 | 已用「明显偏水平先拦截」兜底；若真机偶发误判，再调 `AXIS_THRESHOLD` |

## 归档前检查

- [x] 所有任务已勾选
- [x] 每条 AC 都有验收结论
- [x] 状态已改为 `verified`（用户原话「验收通过，提交」）
- [x] 能力规范已更新（`specs/capabilities/word-search/spec.md` 的 `last_reviewed` 与 AC-WS-19）
- [x] `node scripts/spec.js check` 通过
- [x] 没有把调试代码留在仓库（`.jointest/` 已在 `.gitignore`）
