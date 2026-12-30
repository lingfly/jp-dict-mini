# 任务清单：复习评分、完成页与学习统计图表配色统一及完成页极简线条表情

## 元信息

| 项 | 值 |
|----|----|
| 关联 | `proposal.md` / `spec.md` / `design.md` |
| 任务数 | 4 |
| 预估总时长 | 30 分钟 |

## 任务

- [x] **T01** 更新复习页四个评分按钮底色与按下加深色，并配置完成页 22px 同色细线圆框矢量表情 WXSS 样式 · 覆盖 AC-01, AC-03 · 验证：开发者工具检查四按钮常态/按下态与图标渲染 · 文件：`pages/review-list/review-list.wxss`
- [x] **T02** 抽取完成页四档统一配色常量并在正常态与失败占位态复用，更新 WXML 渲染矢量表情节点 · 覆盖 AC-02, AC-03 · 验证：完成态与断网占位态均显示新四色与矢量表情、无旧 Emoji · 文件：`pages/review-list/review-list.js`, `pages/review-list/review-list.wxml`
- [x] **T03** 更新学习统计页「认知情况」与「新学复习」柱段及图例配色，保持非柱段主题色不变 · 覆盖 AC-04, AC-05 · 验证：开发者工具切换双图核对柱段与图例颜色 · 文件：`pages/review-forecast/review-forecast.wxss`
- [x] **T04** 同步更新 `review-scheduling` 能力规范条款与变更历史并执行 `spec.js check` 体检 · 覆盖 AC-01, AC-02, AC-03, AC-04, AC-05 · 验证：`node scripts/spec.js check 035-review-stats-color-unify` 通过 · 文件：`specs/capabilities/review-scheduling/spec.md`

## 执行约定

1. **一次只做一个任务。** 做完 → 验证 → 勾选，再开始下一个。
2. **提交信息带编号**：`style(review): 统一复习与学习统计配色及完成页线条表情 [#035]`。
3. **发现新问题不顺手改**：记到 `TODO.md`，必要时新建 change。

## 验收记录

| AC | 结论 | 证据 | 备注 |
|----|------|------|------|
| AC-01 | 通过 | 用户真机/开发者工具验收通过 | 复习页四按钮常态 `0.12` / `:active` `0.22` / 按下 `0.40` |
| AC-02 | 通过 | 用户真机/开发者工具验收通过 | 完成页四行进度条配色（正常态与占位态一致） |
| AC-03 | 通过 | 用户真机/开发者工具验收通过 | 完成页四行左侧 22px 同色细线圆框矢量表情 |
| AC-04 | 通过 | 用户真机/开发者工具验收通过 | 学习统计「认知情况」柱段与图例 |
| AC-05 | 通过 | 用户真机/开发者工具验收通过 | 学习统计「新学复习」柱段与图例 |

## 归档前检查

- [x] 所有任务已勾选
- [x] 每条 AC 都有验收结论
- [x] 状态已由人确认改为 `verified`
- [x] 能力规范已更新（`specs/capabilities/review-scheduling/spec.md` 的 `last_reviewed`）
- [x] `node scripts/spec.js check` 通过
- [x] 没有把调试代码留在仓库
