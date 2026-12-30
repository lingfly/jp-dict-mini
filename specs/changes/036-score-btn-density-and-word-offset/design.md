# 技术设计：复习评分按钮加浓（方案 B）及短间隔预览文案改为「词数」

## 元信息

| 项 | 值 |
|----|----|
| 关联 AC | AC-01 ~ AC-03 |
| 影响文件 | 见 §2 |
| 是否改接口 | 否 |
| 是否改数据契约 | 否 |

## 1. 方案概述

本次仅改两处：
1. 在 `pages/review-list/review-list.wxss` 中将四档评分按钮保持 `#035` 基色（`220,109,98` / `226,168,75` / `95,168,118` / `87,136,201`），将透明度梯度提升至方案 B（常态 `0.34` / `:active` `0.46` / `hover-class` `0.58`），并同步加深主次文案至 `#26282B` / `#55585E`。
2. 在 `utils/fsrs/fsrs.js` 中重构评分预览格式化逻辑：沿用与队列毕业判定完全一致的条件（`state === State.Review && scheduled_days > 0`），跨天长期档位展示「`<N>天后`」（最小 `1天后`），当天短间隔档位直接复用 `calcCardOffset()`（每分钟 1 词、最小 `1`、不按剩余队列截断）展示「`<N>词后`」。

## 2. 影响面

| 文件 | 改动类型 | 说明 | 风险 |
|------|----------|------|------|
| `pages/review-list/review-list.wxss` | 修改 | 调整 `.score-btn.{forget,vague,know,easy}`、`.score-btn-hover-*` 透明度为 `0.34 / 0.46 / 0.58`，`.score-label` 改为 `#26282B`，`.score-next` 改为 `#55585E` | 低 |
| `utils/fsrs/fsrs.js` | 修改 | `calcCardOffset` 兼容 `Date` 与时间戳；`getRatingPreviews` 改用基于卡片状态分流的 `formatPreviewText(card, nowMs)`，短间隔输出 `${offset}词后`，长期输出 `${days}天后` | 低 |
| `specs/capabilities/review-scheduling/spec.md` | 修改 | 更新 `AC-RS-49` 按钮透明度/字色与 `R8` 短间隔预览文案口径及变更历史 | 低 |

## 3. 数据流与口径对齐

```text
review-list.js showCurrentCard() / syncConfigOnShow()
  → fsrs.getRatingPreviews(item.fsrsCard, new Date())
    → scheduler.repeat(card, now) 获取四档预测卡片
    → formatPreviewText(nextCard, nowTs)
       ├─ state === State.Review && scheduled_days > 0  →  `${Math.max(1, Math.round((dueTs - nowTs) / 86400000))}天后`
       └─ 其余（Learning / Relearning / scheduled_days === 0）→ `${calcCardOffset(nextCard, nowTs)}词后`
  → WXML .score-next 展示
```

- 队列回插判定（`pages/review-list/review-list.js` `handleScore`）的 `isLongTerm = effectiveCard.state === fsrs.State.Review && effectiveCard.scheduled_days > 0` 与此处预览分流条件完全同源，保证「显示 `N词后` 的档位一定当天重插，显示 `N天后` 的档位一定当天毕业」。
- `getRatingPreviews` 签名与返回结构 `[{ rating: 0..3, text }]` 不变，调用方 `pages/review-list/review-list.js` 无需修改。

## 4. 接口约定

本次不涉及接口新增或变更。

## 5. 边界与降级

| 情况 | 处理方式 | 用户看到什么 |
|------|----------|-------------|
| 某档 `item.card` 或 `card.due` 缺失 / 非法 | `formatPreviewText` 返回 `''` | 按钮主文案照常展示，次文案留空、不报错 |
| 理论偏移 `< 1` 分钟（如 0 分钟） | `calcCardOffset` 兜底 `Math.max(1, diffMin)` | 显示 `1词后` |
| 队列末尾剩余词数小于理论偏移 | 按产品决策不截断（保留档位间远近差异） | 仍显示理论值（如 `10词后`），实际点击后插到队尾 |
| 长期卡因边界导致 `(due - now) < 24h` | `Math.max(1, Math.round(diffMs / 86400000))` | 显示 `1天后`，不会出现 `0天后` 或 `小时后` |

## 6. 兼容与回滚

- **兼容性**：纯前端样式与展示文案调整，不改存储与上报字段，前后端零耦合。
- **回滚方式**：回退本次改动即可完全恢复 `0.12/0.40` 透明度与「分钟后」文案。

## 7. 验证手段

| 验证项 | 手段 | 通过标准 |
|--------|------|----------|
| 按钮视觉与按压反馈（AC-01） | 开发者工具 / 真机查看复习答案态并按压四按钮 | 常态 `0.34`、按下 `0.58` + `scale(0.96)` + 轻震，字色 `#26282B` / `#55585E` 清晰 |
| 短间隔与长期文案（AC-02 / AC-03） | Node 脚本调用 `fsrs.getRatingPreviews` 测 New / Learning / Review / Relearning 四种状态 + 开发者工具实看 | 短间隔输出 `1词后 / 6词后 / 10词后 / 15词后` 无「分钟后/小时后」，跨天输出 `N天后`，缺失 due 返回空串 |
| 规范体检 | `node scripts/spec.js check 036-score-btn-density-and-word-offset` | 0 错误、0 警告 |

## 8. 宪法对照

- [x] C-01 请求未绕过 `request.js`（未动请求）
- [x] C-02 未改动环境判定
- [x] C-03 ID 保持字符串（未动 ID）
- [x] C-04 FSRS 字段转换未外溢（仅在 `utils/fsrs/fsrs.js` 内部读取标准字段）
- [x] C-05 需要 token 的请求已等待登录（未动登录）
- [x] C-06 每个 catch 都有出口（未动异常处理）
- [x] C-07 路由已同步 `app.json`（未增删页面）
- [x] C-08 未引入依赖
- [x] C-12 未超出 proposal 的非目标
