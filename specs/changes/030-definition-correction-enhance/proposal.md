# 变更提案：释义纠错增强（支持仅填补充说明 + 多行中文释义框 + 审核页可编辑采纳）（#030）

## 元信息

| 项 | 值 |
|----|----|
| 编号 | `#030` |
| 目录 | `changes/030-definition-correction-enhance/` |
| slug | `definition-correction-enhance` |
| 级别 | L2（跨多个纠错与审核页面，并涉及后端 `POST/PUT /api/correction/definition` 校验与字段保存改造；附 `backend-api.md`） |
| 状态 | verified |
| 负责人 | lead |
| 日期 | 2026-12-22 |
| 涉及能力 | 释义纠错与审核（`pages/correction-definition*`、`pages/correction-my-definition-detail`、`utils/api.js`；依赖后端 `jp-dict-java`） |
| 关联 | `TODO.md` `## 20261206` 第 3 条 & `## 20261222` 第 3 条；后端仓库 `D:\Code\jp-dict-java` |

## 1. 问题（Why）

**现在发生了什么？**

释义纠错链路目前有三处明显短板，导致用户反馈门槛高、编辑不便，管理员也无法闭环处理：

1. **用户无法只填「补充说明」提交纠错**：
   - 前端 [correction-definition.js](../../pages/correction-definition/correction-definition.js) 与 [correction-definition-edit.js](../../pages/correction-definition-edit/correction-definition-edit.js) 强制要求 `items.length > 0`；
   - 后端 `CorrectionController.java`（`POST /api/correction/definition` 第 179 行、`PUT /api/correction/definition/{id}` 第 198 行）与 `DefinitionCorrectionService.validateItems()`（第 320 行）也强制要求 `items` 非空，否则返回「纠错明细不能为空」。
   - 另外，前端修改页 `correction-definition-edit.js` 虽然有「补充说明」输入框，但调用 `correctionApi.updateDefinition(correctionId, items)` 时**未传 `remark`**；后端 `DefinitionCorrectionService.updateCorrection()` 也**未接收和更新 `remark`**。
2. **用户端已有释义的中文释义缺少多行输入框**：
   - 在 `pages/correction-definition` 和 `pages/correction-definition-edit` 中，已有释义的中文释义被挤在折叠标题行 `.def-header` 的单行 `<input>` 中（长释义截断看不全），而展开后的 `.def-body` 里只有「用法说明」「注」「例句」，缺少与「新增释义」一致的多行中文释义 `<textarea>` 输入框。
3. **管理员释义纠错审核详情页纯只读且缺失「纠错说明」**：
   - `pages/correction-definition-audit-detail` 目前**未渲染** `item.remark`（用户的补充说明），也**没有任何编辑输入框**（不像单词纠错审核页 `pages/correction-audit-detail` 提供「修改审核」编辑面板），且 `approve()` 遇到空 `correctionItems` 会直接拦截提示「纠错内容为空」。
   - 后端 `GET /api/admin/correction/definition/{id}` **已返回** `remark`、`originalDefinitions`（含例句）和 `correctionItems`，`POST /api/admin/correction/definition/{id}/approve` **已支持**传入管理员调整后的 `items` 覆盖落库，前端尚未对接编辑能力。

**谁受影响？** 提交释义纠错的普通用户，以及审核并维护词典释义的管理员。

**有多疼？** 用户发现某词释义有误但拿不准标准改法时无法提交；提交了长释义时在单行输入框里难以编辑；管理员审核时看不到用户说明、也不能在审核页直接修改释义后采纳。

**证据**：`TODO.md` `## 20261206` 第 3 条、`## 20261222` 第 3 条，以及 `D:\Code\jp-dict-java` 源码核查结果（详见 `backend-api.md`）。

## 2. 目标（What）

> 一句话：让**普通用户**既可以用清晰的多行输入框修改释义、也可以**只填补充说明**提交/修改释义纠错；同时让**管理员**在释义纠错审核详情页看到用户补充说明，并能直接通过编辑表单增/删/改释义与例句后一键采纳落库。

## 3. 非目标（Out of Scope）★

- 本次**不做**：修改「单词基本信息纠错」（`pages/correction-word*`、`pages/correction-audit*`）的页面与接口。
- 本次**不做**：在单词详情页直接新增管理员「免纠错单直改释义」入口（本次聚焦释义纠错提交流程与审核页）。
- 本次**不做**：修改数据库表结构（`definition_correction` 已有 `remark` 列，`definition_correction_item` 允许 0 条明细，无需 DDL 变更）。
- 本次**不做**：新增页面路由或引入外部依赖（宪法 C-07 / C-08）。

## 4. 用户与场景

| 角色 | 场景 | 现在怎么做 | 期望怎么做 |
|------|------|-----------|-----------|
| 普通用户 | 发现某词释义有错但不知如何标准改写，只想说明错误点 | 被拦截提示「请至少修改或新增一处释义」，无法提交 | 只填「补充说明」即可直接提交，并在「我的纠错」中查看或继续修改补充说明 |
| 普通用户 | 修改一条较长的已有中文释义 | 在标题行单行 `<input>` 中左右拖动艰难编辑 | 展开释义后在多行「中文释义」输入框中完整查看和修改（与新增释义卡片一致） |
| 管理员 | 审核「仅填补充说明」或「用户改得不够完善」的释义纠错单 | 看不到用户补充说明，也不能修改内容，只能拒绝 | 在审核详情页直接看到「纠错说明」，展开编辑表单增/删/改释义与例句后点「采纳」直接更新词库 |

## 5. 成功标准

| 类型 | 标准 | 怎么观测 |
|------|------|----------|
| 功能 | 用户不改任何释义、只填「补充说明」可成功提交，并在「我的纠错」列表、详情、修改页中正常回显与更新 `remark` | 端到端提交 + 修改实测 |
| 功能 | 用户未改任何释义且「补充说明」为空（含纯空白）时，提交/修改被前端与后端一致拦截并提示 | 提交空表单实测 |
| 功能 | 用户提交页与修改页的已有释义均提供多行「中文释义」输入框，长文本完整折行展示且修改后正常入参 | 模拟器/真机实测 |
| 功能 | 管理员审核详情页展示用户的「纠错说明」，并提供可编辑表单（基于 `originalDefinitions + correctionItems` 还原，支持改/删已有释义与例句、新增释义与例句），点「采纳」将最终编辑结果写入词库 | 端到端审核采纳实测 |
| 工程 | 小程序 WXML/WXSS/JS 编译与 `node scripts/spec.js check` 无 error；后端接口单元测试/编译通过 | 命令输出 |

## 6. 风险与未知

| 风险 / 未知 | 影响 | 处理方式 |
|------------|------|----------|
| 前后端若不同步上线，前端放开空 `items` 会被旧后端 `POST/PUT` 报错「纠错明细不能为空」 | 仅填说明提交失败 | 产出 `backend-api.md` 契约，后端先于或同批上线 |
| 审核页编辑表单若将未改动的已有释义全部拼进 `items` 提交，会覆盖原记录并产生多余 diff | 采纳记录冗余或误改未动项 | 沿用 `correction-definition-edit` 的 `dirty` 增量追踪机制：仅把用户原纠错项与管理员改动项拼成 `items` |

**待确认问题**（已全部关闭）

- [x] **待确认** 问题一（用户端已有释义中文释义输入框形态）：用户确认「按推荐」——`pages/correction-definition` 与 `pages/correction-definition-edit` 中，已有释义标题行 `.def-header` 改为纯文本标题（点击整行展开/折叠），展开区 `.def-body` 顶部新增「中文释义 *」多行 `<textarea auto-height>` 输入框（与新增释义卡片完全统一）。
- [x] **待确认** 问题二（管理员审核「仅填补充说明」单子时的采纳规则）：用户确认「允许空 `items` 直接标为已采纳」——管理员点「采纳」时，若未在「修改审核」区做任何释义编辑且原单无明细项，允许提交空 `items`，后端不改词库释义、直接将该纠错记录标为 `approved`。
- [x] **待确认** 问题三（后端改造执行范围）：用户确认「批准后由你直接同步修改后端并编译验证」——批准后同步修改 `D:\Code\jp-dict-java` 中 `CorrectionController.java` 与 `DefinitionCorrectionService.java` 并编译验证。

## 7. 决策记录

| 日期 | 决策 | 理由 | 被否决的备选 |
|------|------|------|-------------|
| 2026-12-22 | 将 `20261206 #3`（用户端 + 审核端输入框）与 `20261222 #3`（允许仅填补充说明）合并为 `#030` | 两者同属释义纠错主链路且上下游强依赖（用户只填说明 → 管理员必须看说明并用审核页输入框编辑采纳），合并可一次性闭环验证 | 拆成两个变更分别改同一批页面和同一套接口 |
| 2026-12-22 | 用户端已有释义标题行改纯文本展示，展开区顶部新增多行「中文释义 *」输入框 | 避免单行 `<input>` 截断长释义且与展开/折叠点击冲突，与新增释义卡片形态统一 | 保留标题行单行输入框并重复展示两处输入框 |
| 2026-12-22 | 管理员采纳时允许空 `items` 直接标为已采纳 | 便于管理员对仅补充说明或已另行处理的纠错单直接结单，无需强制改动释义 | 强拦截空 `items` 采纳 |
| 2026-12-22 | 批准后同步修改后端 `D:\Code\jp-dict-java` 并编译验证 | 保证前后端契约一致、立即可联调验证 | 仅产出契约文档由人工改后端 |
| 2026-12-22 | 「补充说明」占位文案更新为「请说明释义有误的地方及原因（若不确定如何改写，也可只填此处提交）」 | 明确引导用户在不确定的情况下可仅填说明提交 | 保持旧文案「请说明需要纠正的内容及原因」 |

## 8. 验收摘要

- AC-01：用户提交/修改释义纠错时，允许「只填补充说明（`items` 为空且 `remark` 非空）」成功提交；仅当释义改动与补充说明均为空时阻止提交并提示。
- AC-02：用户修改释义纠错（`correction-definition-edit`）同步提交 `remark`，后端保存后详情页与审核页均回显最新补充说明。
- AC-03：用户提交页与修改页中，已有释义标题行改为纯文本展示（点整行展开/折叠），展开区顶部提供多行「中文释义 *」输入框，长释义完整折行可编辑。
- AC-04：管理员审核详情页展示「纠错说明（`remark`）」卡片（有内容时展示）与待审核列表中的说明摘要；仅填补充说明时「纠错内容」区提示清晰，不再空白无信息。
- AC-05：管理员审核详情页提供「修改审核」可编辑表单（还原 `originalDefinitions + correctionItems`，支持增/删/改释义与例句，中文释义用多行输入框），点击「采纳」提交最终编辑结果更新词库；当原单与编辑结果均无明细项（空 `items`）时，允许直接采纳并标记为已采纳。

## 9. 审批记录

| 日期 | 审批人 | 审核内容 | 结论 | 备注 |
|------|--------|----------|------|------|
| 2026-12-22 | 用户 | proposal + spec + backend-api | 通过 | 用户原话：**「批准 #030」**（并确认：1 按推荐；2 允许空 items 直接标为已采纳；3 同步修改后端并编译验证；补充说明占位文案「请说明释义有误的地方及原因（若不确定如何改写，也可只填此处提交）」） |
| 2026-12-22 | 用户 | 验收（AC-01 ~ AC-09） | 通过 | 用户原话：**「验收通过 #030」** |

---

## 影响文件（预计）

**小程序端（`jp-dict-mini`）**

| 文件 | 改动 |
|------|------|
| `utils/api.js` | `correctionApi.updateDefinition(correctionId, data)` 支持传 `{ items, remark }` |
| `pages/correction-definition/correction-definition.{wxml,js,wxss}` | 已有释义增加多行「中文释义」输入框；提交校验放宽为「至少一处释义改动或填写补充说明」 |
| `pages/correction-definition-edit/correction-definition-edit.{wxml,js,wxss}` | 同上；提交修改时同步传 `remark` |
| `pages/correction-definition-audit/correction-definition-audit.{wxml,wxss}` | 列表项展示 `remark` 摘要（当无明细项或有补充说明时管理员可快速识别） |
| `pages/correction-definition-audit-detail/correction-definition-audit-detail.{wxml,js,wxss}` | 补齐「纠错说明（`remark`）」展示；新增可编辑释义表单（复用 `originalDefinitions + correctionItems` 还原与多行输入框）；「采纳」提交编辑后的最终 `items` |
| `pages/correction-my-definition-detail/correction-my-definition-detail.wxml` | 当 `correctionItems` 为空但有 `remark` 时，优化「纠错内容」空态文案（避免误导为“什么都没交”） |

**后端（`D:\Code\jp-dict-java`，详见 `backend-api.md`）**

| 文件 | 改动 |
|------|------|
| `controller/CorrectionController.java` | `POST /api/correction/definition`、`PUT /api/correction/definition/{id}` 校验改为「`items` 与 `remark` 不能同时为空」，`PUT` 透传 `remark` |
| `service/DefinitionCorrectionService.java` | `submitCorrection` / `updateCorrection` 支持空 `items` + 非空 `remark`（`items` 非空时才逐项校验明细）；`updateCorrection` 同步更新 `remark` 字段；`approveCorrection` 边界与待确认 ② 对齐 |

## 自检（提交前逐条打勾）

- [x] 问题描述里有事实（含前后端具体文件与行号），不是形容词
- [x] 非目标至少写了 2 条
- [x] 成功标准能被第三个人独立判断
- [x] 待确认问题已明确列出（3 项），没有替用户做决定
- [x] 改动级别判断正确（L2）
- [x] 状态已于 2026-12-22 经用户明确批准更新为 `approved`
