# 任务清单：释义纠错增强（#030）

## 任务

- [x] **T01** 改造后端 `D:\Code\jp-dict-java`：`CorrectionController.java` 与 `DefinitionCorrectionService.java` 支持仅填 `remark` 提交与修改、`PUT` 持久化 `remark`、`approve` 区分空数组与未传，并执行 Maven 编译验证（覆盖 AC-01, AC-02, AC-03, AC-08, AC-09）
- [x] **T02** 更新 `utils/api.js` 中 `correctionApi.updateDefinition` 支持 `{ items, remark }`；改造 `pages/correction-definition/*` 与 `pages/correction-definition-edit/*`（已有释义标题行改纯文本 + 展开区顶部多行「中文释义 *」输入框 + 补充说明新占位文案 + 仅填说明放行与 `PUT` 传 `remark`），并更新 `pages/correction-my-definition-detail/correction-my-definition-detail.wxml` 仅说明空态文案（覆盖 AC-01, AC-02, AC-03, AC-04, AC-05）
- [x] **T03** 改造 `pages/correction-definition-audit/*`（列表展示 `remark` 摘要）与 `pages/correction-definition-audit-detail/*`（补齐「纠错说明」卡片、仅说明空态文案、新增「修改审核」可编辑表单支持增删改释义/例句、采纳提交编辑结果并支持空 `items` 直接采纳）（覆盖 AC-04, AC-06, AC-07, AC-08, AC-09）
- [x] **T04** 静态语法检查（`node --check`）、规范体检（`node scripts/spec.js check 030-definition-correction-enhance`）、微信开发者工具 WXML/WXSS 编译与模拟器页面渲染实测（覆盖 AC-01, AC-02, AC-03, AC-04, AC-05, AC-06, AC-07, AC-08, AC-09）

## 验证记录

| AC | 验证方式 | 结果 |
|----|----------|------|
| AC-01 | 后端 `mvn test-compile` 通过 + 前端放行空 `items` 且模拟器实测新占位文案正确渲染 + 用户验收 | 通过（用户验收通过） |
| AC-02 | 前后端统一拦截空 `items` 且空 `remark`（后端 `BusinessException(CORRECTION_ITEM_EMPTY)` 返回 `7003`）+ 用户验收 | 通过（用户验收通过） |
| AC-03 | `correctionApi.updateDefinition` 透传 `{ items, remark }` + 后端 `updateCorrection` 持久化 `remark` + 用户验收 | 通过（用户验收通过） |
| AC-04 | 审核详情页实测展示 `仅提交了补充说明，未修改具体释义` 与 `remark`；列表与我的详情页同步更新 + 用户验收 | 通过（用户验收通过） |
| AC-05 | 标题行固定显示原释义不联动；展开区多行「中文释义 *」紧贴文字高度（`min-height: 36px` + `disable-default-padding`），模拟器截图实测 2 行 `56px` / 1 行 `36px` + 用户验收 | 通过（用户验收通过） |
| AC-06 | 审核详情页模拟器实测「纠错说明」卡片完整展示 `item.remark` + 用户验收 | 通过（用户验收通过） |
| AC-07 | 审核详情页模拟器实测「修改审核」仅说明单默认展开，修改第 1 条中文释义正确产出 `UPDATE` 项 + 用户验收 | 通过（用户验收通过） |
| AC-08 | 审核采纳提交 `buildApproveItems().items`、含字段非空校验与 `submitting` 防重 + 用户验收 | 通过（用户验收通过） |
| AC-09 | 未编辑仅说明单 `buildApproveItems().items` 为 `[]`，后端 `approveCorrection` 区分空数组直通置 `approved` + 用户验收 | 通过（用户验收通过） |
