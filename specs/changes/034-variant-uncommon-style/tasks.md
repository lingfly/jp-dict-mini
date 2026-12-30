# 任务清单：「全量展示」模式下非常用异形表记色阶区分

## 元信息

| 项 | 值 |
|----|----|
| 关联 | `proposal.md` / `spec.md` / `design.md` |
| 任务数 | 6 |
| 预估总时长 | 30 分钟 |

## 任务

- [x] **T01** 扩展 `utils/variants.js` 新增 `buildVariantView(variants, mode)` 返回分段列表 `items`（严格规范 `isCommon` 布尔值，缺失按非常用降级）与拼接文本 `text` · 覆盖 AC-01, AC-02, AC-03 · 验证：Node 断言测试、`node --check` · 文件：`utils/variants.js`
- [x] **T02** 更新词单入口单词详情页 `pages/word-detail` 接入 `variantItems` 分段着色与 `.is-uncommon`（`#A8ABB2`）/ `.word-variants-sep`（`#C0C4CC`）样式 · 覆盖 AC-01, AC-02, AC-03 · 验证：`node --check` + 开发者工具实测 · 文件：`pages/word-detail/word-detail.js`、`pages/word-detail/word-detail.wxml`、`pages/word-detail/word-detail.wxss`
- [x] **T03** 更新查词详情页 `pages/search-detail` 接入 `variantItems` 分段着色与样式 · 覆盖 AC-01, AC-02, AC-03 · 验证：`node --check` + 开发者工具实测 · 文件：`pages/search-detail/search-detail.js`、`pages/search-detail/search-detail.wxml`、`pages/search-detail/search-detail.wxss`
- [x] **T04** 更新词单内查词页 `pages/wordlist-add-search` 详情态接入 `variantItems` 分段着色与样式 · 覆盖 AC-01, AC-02, AC-03 · 验证：`node --check` + 开发者工具实测 · 文件：`pages/wordlist-add-search/wordlist-add-search.js`、`pages/wordlist-add-search/wordlist-add-search.wxml`、`pages/wordlist-add-search/wordlist-add-search.wxss`
- [x] **T05** 更新复习页 `pages/review-list` 答案阶段接入 `variantItems` 分段着色与样式（保持问题阶段不展示） · 覆盖 AC-01, AC-02, AC-03 · 验证：`node --check` + 开发者工具实测 · 文件：`pages/review-list/review-list.js`、`pages/review-list/review-list.wxml`、`pages/review-list/review-list.wxss`
- [x] **T06** 同步更新四处详情页 `.word-variants-label` 前缀色为 `#606266`、更新能力规范 `specs/capabilities/word-search/spec.md` 与 `specs/capabilities/review-scheduling/spec.md`，运行 `node scripts/spec.js check 034-variant-uncommon-style` · 覆盖 AC-01, AC-02, AC-03 · 验证：`node scripts/spec.js check` 零错误 · 文件：`pages/*/*.wxss`、`specs/capabilities/*/spec.md`

## 执行约定

1. 严禁修改后端仓库 `D:\Code\jp-dict-java`。
2. 严禁改动已 `verified` 的 `#033` 变更文档。

## 验收记录

| AC | 结论 | 证据 | 备注 |
|----|------|------|------|
| AC-01 | 通过 | 四处详情页「全量展示」实测 + `buildVariantView` 断言 | 前缀与常用 `#606266`、非常用 `#A8ABB2`、顿号 `#C0C4CC` |
| AC-02 | 通过 | 三档切换实测 + `buildVariantView` 断言 | 「仅展示常用」/「不展示」及问题阶段均无回退 |
| AC-03 | 通过 | 开发者工具实测 + `buildVariantView` 缺失 `isCommon` 断言 | 单行截断、溢出 `▼` 展开收起、复制与切词重置正常 |

## 归档前检查

- [x] 所有任务已勾选
- [x] 每条 AC 都有验收结论
- [x] 状态已由用户验收后改为 `verified`
- [x] 能力规范已更新（`last_reviewed`）
- [x] `node scripts/spec.js check` 通过
- [x] 没有把调试代码留在仓库
