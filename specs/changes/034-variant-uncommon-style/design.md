# 技术设计：「全量展示」模式下非常用异形表记色阶区分

## 元信息

| 项 | 值 |
|----|----|
| 关联 AC | AC-01 ~ AC-03 |
| 影响文件 | 见 §2 |
| 是否改接口 | 否 |
| 是否改数据契约 | 否 |

## 1. 方案概述

在 `utils/variants.js` 新增 `buildVariantView(variants, mode)`，一次性返回分段列表 `items`（`[{ surface, isCommon }]`，`isCommon` 严格 `=== true`，缺失则按非常用降级）与拼接文本 `text`（供 `wx:if` 判定和隐藏单行测量节点复用）。四处单词详情页的 `.word-variants-content` 改为按 `variantItems` 逐条渲染，常用异形沿用 `#606266`、非常用异形追加 `.is-uncommon`（`#A8ABB2`）、顿号 `、` 使用 `.word-variants-sep`（`#C0C4CC`），其余单行截断、真实测宽溢出、展开收起与切词重置逻辑保持原样。

## 2. 影响面

| 文件 | 改动类型 | 说明 | 风险 |
|------|----------|------|------|
| `utils/variants.js` | 修改 | 新增 `buildVariantView(variants, mode)` 返回 `{ items, text }` | 低 |
| `pages/word-detail/word-detail.{js,wxml,wxss}` | 修改 | 接入 `variantItems` 分段渲染与 `.is-uncommon` / `.word-variants-sep` 色阶 | 低 |
| `pages/search-detail/search-detail.{js,wxml,wxss}` | 修改 | 同上 | 低 |
| `pages/wordlist-add-search/wordlist-add-search.{js,wxml,wxss}` | 修改 | 同上 | 低 |
| `pages/review-list/review-list.{js,wxml,wxss}` | 修改 | 同上（仅答案阶段） | 低 |
| `specs/capabilities/word-search/spec.md` | 修改 | 同步更新 AC-WS-05 与变更历史 | 低 |
| `specs/capabilities/review-scheduling/spec.md` | 修改 | 同步更新 AC-RS-101 与变更历史 | 低 |

## 3. 数据流 / 时序

```text
wordDetail.variants + variantDisplayMode
  → variantsUtil.buildVariantView(variants, mode)
  → { items: [{ surface, isCommon }], text: '申込む、申込' }
  → page.setData({ variantItems: items, variantText: text, variantsOverflow: false, variantsExpanded: false })
  → WXML 分段渲染（前缀与常用 #606266 / 非常用 #A8ABB2 / 顿号 #C0C4CC）
  → 隐藏测量节点仍用 variantText 测量单行自然宽度，无字符差异、无溢出偏差
```

**页面新增 `data` 字段（四处详情页一致）**

| 字段 | 类型 | 初始值 | 含义 |
|------|------|--------|------|
| `variantItems` | Array | `[]` | 分段异形列表 `[{ surface, isCommon }]`，用于按 `isCommon` 着色 |

## 4. 接口约定

无接口变更，继续复用 `WordDetailResponse.variants[].isCommon`。

## 5. 边界与降级

| 情况 | 处理方式 | 用户看到什么 |
|------|----------|-------------|
| `variants` 为空 / 模式为 `0` | `items = []`, `text = ''` | 整块不渲染 |
| 某条异形缺失 `isCommon`（`null`/`undefined`） | `item.isCommon === true` 为 `false` | 按非常用 `#A8ABB2` 降级渲染，不报错 |
| 仅展示常用（模式 `1`） | `filterVariants` 只保留 `isCommon === true` | 全部条目 `#606266`，顿号 `#C0C4CC` |

## 6. 兼容与回滚

纯前端展示层增量改动，无缓存结构变化；直接 revert 即可无副作用回滚。

## 7. 验证手段

| 验证项 | 手段 | 通过标准 |
|--------|------|----------|
| 工具单测 | Node 断言测试 `buildVariantView` | 0/1/2 模式、缺失 `isCommon`、空值全部通过 |
| 语法与规范 | `node --check` + `node scripts/spec.js check` | 全通、0 错误 |
| 视觉与交互 | 开发者工具/真机实测四处详情页 | 常用 `#606266`、非常用 `#A8ABB2`、顿号 `#C0C4CC`，单行截断/溢出 `▼`/展开收起/复制正常 |

## 8. 备选方案与否决理由

| 方案 | 优点 | 缺点 | 结论 |
|------|------|------|------|
| A（采用）：纯色阶区分 | 不增加文字宽度、单行紧凑清晰 | 无常用项对比时略含蓄 | ✅ |
| B：分组标「少见：」 | 语义显式 | 多占约 3 汉字宽 | ❌ 用户选定 A |
| C：逐项加括号 | 逐条显式 | 多项时偏啰嗦易提前溢出 | ❌ 用户选定 A |

## 9. 宪法对照

- [x] C-01 未新增网络请求
- [x] C-02 未改动环境判定
- [x] C-03 ID 未做数值化
- [x] C-04 FSRS 字段未触及
- [x] C-05 登录时序不变
- [x] C-06 错误出口不变
- [x] C-07 未改路由
- [x] C-08 未引入依赖
- [x] C-12 严格限定在方案 A 色阶区分范围内
