# 任务清单：复习评分按钮加浓（方案 B）及短间隔预览文案改为「词数」

## 元信息

| 项 | 值 |
|----|----|
| 关联 | `proposal.md` / `spec.md` / `design.md` |
| 任务数 | 3 |
| 预估总时长 | 15 分钟 |

## 任务

- [x] **T01** 更新复习页四个评分按钮透明度梯度（常态 `0.34` / `:active` `0.46` / 按下 `0.58`）及主次文字颜色（`#26282B` / `#55585E`） · 覆盖 AC-01 · 验证：开发者工具检查四按钮常态与按下态样式 · 文件：`pages/review-list/review-list.wxss`
- [x] **T02** 改造 FSRS 评分预览格式化逻辑：短间隔按理论偏移输出「`N词后`」，跨天长期复习输出「`N天后`」，缺失到期时间安全降级为空串 · 覆盖 AC-02, AC-03 · 验证：Node 调用 `getRatingPreviews` 覆盖 New/Learning/Review/Relearning 四状态及边界校验 · 文件：`utils/fsrs/fsrs.js`
- [x] **T03** 同步更新 `review-scheduling` 能力规范与变更历史，并运行语法检查与 `spec.js check` 体检 · 覆盖 AC-01, AC-02, AC-03 · 验证：`node scripts/spec.js check 036-score-btn-density-and-word-offset` 通过 · 文件：`specs/capabilities/review-scheduling/spec.md`

## 执行约定

1. **一次只做一个任务。** 做完 → 验证 → 勾选，再开始下一个。
2. **提交信息带编号**：`feat(review): 加浓评分按钮并改短间隔预览为词数 [#036]`。
3. **发现新问题不顺手改**：记到 `TODO.md`，必要时新建 change。

## 验收记录

| AC | 结论 | 证据 | 备注 |
|----|------|------|------|
| AC-01 | 通过 | 用户真机/开发者工具验收通过 | 四按钮方案 B 透明度 `0.34 / 0.46 / 0.58` 与字色 `#26282B / #55585E` |
| AC-02 | 通过 | Node 四状态预览实测 + 用户验收通过 | 短间隔预览按理论偏移展示 `N词后` |
| AC-03 | 通过 | Node 四状态预览实测 + 用户验收通过 | 长期预览展示 `N天后`，异常缺失安全降级为空串 |

## 归档前检查

- [x] 所有任务已勾选
- [x] 每条 AC 都有验收结论
- [x] 状态已由人确认改为 `verified`
- [x] 能力规范已更新（`specs/capabilities/review-scheduling/spec.md` 的 `last_reviewed`）
- [x] `node scripts/spec.js check` 通过
- [x] 没有把调试代码留在仓库
