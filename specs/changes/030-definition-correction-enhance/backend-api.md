# 后端接口契约增量：释义纠错增强（#030）

> 对应后端仓库：`D:\Code\jp-dict-java`
> 核查日期：2026-12-22（已对照 `CorrectionController.java`、`AdminController.java`、`DefinitionCorrectionService.java` 实读确认）

---

## 1. 现状核查结论

| 接口 | 现状 | 是否需要后端改动 |
|------|------|-----------------|
| `POST /api/correction/definition` | 强校验 `items` 非空（`CorrectionController.java:179` & `DefinitionCorrectionService.java:320`），只填 `remark` 会报「纠错明细不能为空」 | **需要改** |
| `PUT /api/correction/definition/{correctionId}` | ① 强校验 `items` 非空（`CorrectionController.java:198`）；② `updateCorrection()` 未接收也未更新 `remark` 字段（`DefinitionCorrectionService.java:99-133`） | **需要改** |
| `GET /api/correction/definition/{correctionId}` | 已返回 `remark`、`originalDefinitions`（含例句）、`correctionItems`（可为空列表） | 无需改 |
| `GET /api/admin/correction/definition/pending` | 已返回 `remark`（`rowsToResponseList` 第 733 行） | 无需改 |
| `GET /api/admin/correction/definition/{correctionId}` | 已返回 `remark`、`originalDefinitions`（含例句）、`correctionItems`（可为空列表） | 无需改 |
| `POST /api/admin/correction/definition/{correctionId}/approve` | 已支持 `ApproveDefinitionCorrectionRequest.items` 覆盖原明细并执行落库（`DefinitionCorrectionService.java:242-257`）；若 `overrideItems` 与原明细均为空，`executeCorrection(wordId, [])` 不改词库并直接置 `approved`，与用户确认口径完全一致 | **无需改**（已天然满足） |
| `POST /api/admin/correction/definition/{correctionId}/reject` | 按 `reviewComment` 拒绝，与 `items` 是否为空无关 | 无需改 |

---

## 2. 接口变更细则

### 2.1 `POST /api/correction/definition`（提交释义纠错）

**请求体**（`DefinitionCorrectionRequest`，字段不变）：
```json
{
  "wordId": "1234567890",
  "remark": "第2条释义偏书面语，缺少口语常见义项",
  "items": []
}
```

**校验规则变更**：
- 旧：`items` 为 `null` 或空列表 → 报错「纠错明细不能为空」
- 新：
  - `hasItems = items != null && !items.isEmpty()`
  - `hasRemark = remark != null && !remark.trim().isEmpty()`
  - 仅当 `!hasItems && !hasRemark` 时由 Service 抛出 `BusinessException(ErrorCode.CORRECTION_ITEM_EMPTY, "请至少修改一处释义或填写补充说明")`（经 `GlobalExceptionHandler` 返回 `code = 7003`、`message = "请至少修改一处释义或填写补充说明"`）
  - 当 `hasItems` 为真时，沿用 `validateItems(items)` 逐条校验明细与例句；当 `hasItems` 为假时，跳过明细校验与明细表插入，仅写入主表 `definition_correction`（`remark = remark.trim()`），响应中 `correctionItems` 返回 `[]`。

---

### 2.2 `PUT /api/correction/definition/{correctionId}`（用户修改自己的释义纠错）

**请求体**（`DefinitionCorrectionRequest`，复用已有 `remark` 字段）：
```json
{
  "remark": "更新后的补充说明",
  "items": []
}
```

**校验与落库规则变更**：
- 校验规则同 2.1：`!hasItems && !hasRemark` 时由 Service 抛出 `BusinessException(ErrorCode.CORRECTION_ITEM_EMPTY, "请至少修改一处释义或填写补充说明")`（返回 `code = 7003`）。
- 明细更新：先 `deleteByCorrectionId(correctionId)`；若 `hasItems` 为真，校验并插入新明细；若 `hasItems` 为假，不再插入明细行。
- 主表更新：
  - 若 `remark != null`（含用户主动清空为 `""`），更新 `correction.setRemark(remark.trim().isEmpty() ? null : remark.trim())`；
  - 若原状态为 `rejected`，继续重置为 `pending` 并清空 `reviewComment`；
  - 调用 `definitionCorrectionMapper.updateById(correction)` 持久化。

---

### 2.3 `POST /api/admin/correction/definition/{correctionId}/approve`（管理员采纳）

**请求体**（`ApproveDefinitionCorrectionRequest`，字段不变）：
```json
{
  "items": [
    {
      "operationType": "UPDATE",
      "definitionId": "987654321",
      "definitionCn": "修改后的中文释义",
      "usage": "用法说明",
      "note": "注",
      "sortOrder": 0,
      "examples": []
    }
  ],
  "reviewComment": ""
}
```

- 当管理员在审核页编辑后传非空 `items`：后端现有逻辑会先 `validateItems(overrideItems)` → 替换 `definition_correction_item` → `executeCorrection` 更新 `word_definition` / `example_sentence` → 置 `approved`，**天然支持**。
- **空 `items` 采纳（已确认）**：当用户仅填 `remark` 且管理员未新增/修改释义（最终 `finalItems` 为空）时，后端现有逻辑执行空循环 `executeCorrection(wordId, [])` 并直接置记录为 `approved`，不改动词库、返回成功，完全满足已确认口径，**无需改动后端 approve 逻辑**。
- **注意边界**：如果原纠错单**原本有**明细项，但管理员在审核页**主动撤销/清空了全部改动**使编辑后的 `items` 变为空数组 `[]`：后端现有 `if (!CollectionUtils.isEmpty(overrideItems))` 会把空数组当成「未传覆盖项」而去执行数据库里的旧 `existingItems`！为避免误执行旧明细，后端在 `approveCorrection` 中应区分 `overrideItems != null`（空列表即表示最终无修改项，清空明细且不执行）与 `overrideItems == null`（按原明细执行）——或仅当原单本身无明细时传 `[]`、管理员对已有明细仅允许基于原明细修改。在 `approveCorrection` 同步保护 `overrideItems != null` 更安全稳妥。

---

## 3. 数据库影响

**无 DDL 变更**：`definition_correction` 表已有 `remark` 字段，且 `definition_correction_item` 与主表为 0..N 关系，无需改表或数据迁移。
