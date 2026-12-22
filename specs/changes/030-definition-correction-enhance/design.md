# 技术设计：释义纠错增强（#030）

## 1. 整体数据流

```text
用户端：
  pages/correction-definition          ──POST /api/correction/definition──▶  CorrectionController
    - 已有释义：标题行纯文本 + 展开区顶部多行「中文释义 *」textarea                  └── items 可空（与 remark 二选一）
    - 补充说明：新占位文案；允许仅填 remark 提交                                     └── DefinitionCorrectionService.submitCorrection()

  pages/correction-definition-edit     ──PUT  /api/correction/definition/{id}──▶  CorrectionController
    - 同上界面结构；提交 { items, remark }                                         └── items 可空 + 同步持久化 remark

  pages/correction-my-definition-detail
    - 无明细且有 remark 时展示「仅提交了补充说明，未修改具体释义」

管理员端：
  pages/correction-definition-audit
    - 列表卡片在标签行下方展示「说明：{{item.remark}}」（两行省略）

  pages/correction-definition-audit-detail
    - 补齐「纠错说明」卡片（item.remark）
    - 明细对比区无项且有 remark 时展示「仅提交了补充说明，未修改具体释义」
    - 新增「修改审核」折叠面板（仅填说明时默认展开，有明细时默认收起）：
        由 originalDefinitions + correctionItems 还原 editDefItems / editDefNewItems
        支持增/删/改释义（中文释义多行 textarea）与例句
    - 「采纳」：由 editDefItems + editDefNewItems 组装最终 items（可为空数组 []）
        ──POST /api/admin/correction/definition/{id}/approve──▶ AdminController
                                                                   └── overrideItems != null 时按覆盖处理（空数组清空旧明细且不改词库，直接置 approved）
```

## 2. 关键实现细节

1. **后端（`D:\Code\jp-dict-java`）**：
   - `CorrectionController.submitDefinitionCorrection` / `updateDefinitionCorrection`：改为校验 `hasItems || hasRemark`，均为假时返回 `Result.error("请至少修改一处释义或填写补充说明")`；`updateDefinitionCorrection` 将 `trimmedRemark` 传给 `definitionCorrectionService.updateCorrection(correctionId, trimmedRemark, request.getItems(), userId)`。
   - `DefinitionCorrectionService.submitCorrection` / `updateCorrection`：统一用 `hasItems || hasRemark` 守卫；仅 `hasItems` 时调用 `validateItems(items)` 与批量插入 `definition_correction_item`；`updateCorrection` 始终写回 `correction.setRemark(hasRemark ? remark.trim() : null)` 并调用 `definitionCorrectionMapper.updateById(correction)`（避免 `pending` 状态下只改 `remark` 未入库）。
   - `DefinitionCorrectionService.approveCorrection`：区分 `overrideItems != null`（非空则校验并替换、空数组则清空旧明细且执行空变更）与 `overrideItems == null`（执行原库内明细）。
2. **小程序接口封装（`utils/api.js`）**：
   - `correctionApi.updateDefinition(correctionId, data)` 兼容对象 `{ items, remark }` 与旧数组入参。
3. **用户端两页（`correction-definition`、`correction-definition-edit`）**：
   - `.def-header` 移除单行 `<input class="def-title-input">`，改用 `<text class="def-title">` 展示当前 `definitionCn || '未填写中文释义'`（已删时灰色删除线），点击整行切换展开/折叠。
   - `.def-body` 顶部增加「中文释义 *」`<textarea class="def-textarea" auto-height maxlength="500" disabled="{{item.deleted}}" />`。
   - 「补充说明」`<textarea>` 占位文案统一改为 `请说明释义有误的地方及原因（若不确定如何改写，也可只填此处提交）`。
   - 提交校验：`items.length === 0 && !trimmedRemark` 提示 `请至少修改一处释义或填写补充说明`；若存在被修改且未删除的释义中文释义为空，提示 `中文释义不能为空` 阻止提交。
4. **管理员审核详情页（`correction-definition-audit-detail`）**：
   - 补「纠错说明」卡片（`wx:if="{{item.remark}}"`）。
   - 新增「修改审核」可折叠卡片（样式对齐 `correction-audit-detail` 与 `correction-definition-edit`）：
     - `buildEditForm(data)` 还原 `editDefItems`（基于 `originalDefinitions` 叠加 `correctionItems` 的 `UPDATE`/`DELETE`）与 `editDefNewItems`（`ADD`）；
     - 同步设置 `showEdit: correctionItems.length === 0`（仅填说明单默认展开，方便管理员直接改释义）；
     - `approve()` 组装 `finalItems`，校验非空字段后提交 `adminApi.approveDefinitionCorrection(correctionId, { items: finalItems })`，不再因 `finalItems.length === 0` 拦截。

## 3. 影响文件清单

- 后端：`D:\Code\jp-dict-java\src\main\java\org\lingfly\jpdict\controller\CorrectionController.java`、`D:\Code\jp-dict-java\src\main\java\org\lingfly\jpdict\service\DefinitionCorrectionService.java`
- 小程序：`utils/api.js`、`pages/correction-definition/*`、`pages/correction-definition-edit/*`、`pages/correction-my-definition-detail/correction-my-definition-detail.wxml`、`pages/correction-definition-audit/*`、`pages/correction-definition-audit-detail/*`

## 4. 回滚方案

无数据库结构变更，前后端均可通过 `git revert` 独立回滚。
