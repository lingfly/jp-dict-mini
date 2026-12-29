# 技术设计：单词详情展示异形表记与适配统一学习配置接口

## 元信息

| 项 | 值 |
|----|----|
| 关联 AC | AC-01 ~ AC-11 |
| 影响文件 | 见 §2 |
| 是否改接口 | 是（适配后端 `#025` 统一接口，不改动后端代码） |
| 是否改数据契约 | 否（后端已完成 `#020`/`#025` 契约，前端纯消费与适配） |

## 1. 方案概述

1. **接口收口**：将 `utils/api.js` 中 6 个已下线的 `userApi.update*` 封装收敛为单一 `userApi.updateLearningConfig(patch)`（`PUT /api/user/learning-config`），设置页全部 11 项配置改用精确部分更新（只传本次变更字段，清空温度显式传 `{ aiDictTemperature: null }`，FSRS 恢复默认双字段提交），补齐「单词发音」与新增「异形表记」的非 200/网络异常回滚。
2. **统一配置同步与过滤工具**：新增 `utils/variants.js` 集中管理异形展示模式枚举/校验、按模式过滤与文本拼装（`、` 分隔）、以及真实渲染宽度溢出测量；扩展 `utils/learningConfigSync.js` 持久化缓存与跨页同步 `variantDisplayMode`（含登出清理），复用 `#032` 的即时生效机制。
3. **四处单词详情一致性接入**：在 `pages/word-detail`、`pages/search-detail`、`pages/wordlist-add-search`（详情态）与 `pages/review-list`（仅答案阶段）头部 JLPT/词性标签下方统一渲染「其他表记：…」，默认单行截断，通过同字号隐藏测量节点比对真实宽度决定是否显示 `▼` 展开箭头，点击切换多行展开/收起，切词或切换模式自动重置收起态。

## 2. 影响面

| 文件 | 改动类型 | 说明 | 风险 |
|------|----------|------|------|
| `utils/api.js` | 修改 | 删除 6 个旧 `userApi.update*`，新增 `userApi.updateLearningConfig(patch)` | 中（需确认全仓无残留旧调用） |
| `utils/fsrs/params.js` | 修改 | 注释中的旧接口路径同步为 `PUT /api/user/learning-config` | 低 |
| `utils/variants.js` | 新增 | 异形展示模式常量/规范化、按配置筛选与拼装、单行溢出宽度测量 | 低 |
| `utils/learningConfigSync.js` | 修改 | 增加 `variantDisplayMode` 本机持久化缓存、内存同步、`applyServerConfig` 同步与 `reset` 清理 | 中 |
| `pages/settings/settings.js` | 修改 | 全部 10 项配置改调统一部分更新接口；补齐发音非 200 回滚；新增「异形表记」三档选择器与同步 | 中 |
| `pages/settings/settings.wxml` | 修改 | 「通用设置」末尾新增「异形表记」行与底部滚轮选择器弹窗 | 低 |
| `pages/word-detail/word-detail.{js,wxml,wxss}` | 修改 | 接入 `variantDisplayMode` 缓存/同步、头部展示「其他表记」、单行溢出测量与展开收起、切词重置 | 中 |
| `pages/search-detail/search-detail.{js,wxml,wxss}` | 修改 | 同上（含覆盖/重置后刷新详情） | 低 |
| `pages/wordlist-add-search/wordlist-add-search.{js,wxml,wxss}` | 修改 | 同上（详情态；含覆盖/重置后刷新详情） | 低 |
| `pages/review-list/review-list.{js,wxml,wxss}` | 修改 | 仅答案阶段展示「其他表记」；`onShow` 增量同步配置、下拉刷新回写、翻开答案时测量溢出 | 中 |
| `specs/capabilities/word-search/spec.md` | 修改 | 同步更新 AC-WS-05、数据与依赖、变更历史与 `last_reviewed` | 低 |
| `specs/capabilities/review-scheduling/spec.md` | 修改 | 同步更新 AC-RS-28、AC-RS-31、数据与依赖、变更历史与 `last_reviewed` | 低 |

## 3. 数据流 / 时序

```text
设置页修改「异形表记」模式
  → confirmVariantPicker()
  → userApi.updateLearningConfig({ variantDisplayMode })
  → PUT /api/user/learning-config
  → res.code === 200
      → learningConfigSync.setVariantDisplayMode(mode)  [写 storage + 内存]
      → 页面更新展示文案 + toast「已更新」

进入查词/词单/词单内查词详情
  → 首帧按 learningConfigSync.getVariantDisplayModeCache() 过滤 variants 渲染
  → 异步 waitPendingSave + GET /api/user/learning-config 校正并回写缓存
  → 若模式有变则重算 variantText、重置收起态并重测溢出

切回已打开的复习页 onShow
  → syncConfigOnShow() 读取 learningConfigSync.getVariantDisplayMode()
  → 仅当模式实际变化时更新 variantDisplayMode 并重算当前卡 variantText（重置收起态）
  → 若当前正处于 showAnswer=true，则在 setData 回调里测量溢出
  → 若当前处于问题阶段，等用户翻开答案（toggleAnswer）时再测量溢出
```

**溢出检测设计（避免边界抖动）**：
- 在 `.word-variants` 行内放置一个 `position: absolute; visibility: hidden; white-space: nowrap; pointer-events: none` 的 `.word-variants-measure` 节点（同字号同字体同文本）；
- 用 `wx.createSelectorQuery()` 同时读取 `.word-variants` 的容器宽 `rowRect.width` 与 `.word-variants-measure` 的自然单行宽 `measureRect.width`；
- 判定 `measureRect.width > rowRect.width + 1` 即为溢出，显示右侧 `▼` 并启用点击展开/收起；
- 因为比较基准是整行可用宽（不随 `▼` 显隐或展开状态改变），不会出现显示箭头后宽度变化导致的反复跳动；配合递增序列号 `_variantMeasureSeq` 丢弃过时异步回调。

**页面新增 `data` 字段（四处详情页一致）**

| 字段 | 类型 | 初始值 | 含义 |
|------|------|--------|------|
| `variantDisplayMode` | Number | `1`（由缓存初始化） | 当前生效的异形展示模式 `0`/`1`/`2` |
| `variantText` | String | `''` | 筛选拼装后的异形文本（`、` 分隔）；为空则整块不渲染 |
| `variantsOverflow` | Boolean | `false` | 实际渲染是否超出一行（仅 true 时显示 `▼` 且可点击展开） |
| `variantsExpanded` | Boolean | `false` | 当前是否处于多行展开态（切词/换模式重置为 false） |

## 4. 接口约定

| 接口 | 方法 | 入参 | 出参（用到的字段） | 错误码 |
|------|------|------|-------------------|--------|
| `/api/user/learning-config` | GET | 无 | `dailyNewWords`, `voiceConfig`, `collapseDefinitionOnQuery`, `collapseDefinitionOnReview`, `variantDisplayMode`(0/1/2), `aiQueryLimit`, `aiQueryUsedToday`, `aiDictModel`, `aiDictTemperature`, `aiDictThinking`, `aiDictReasoningEffort`, `fsrsRequestRetention`, `fsrsMaximumInterval` | 401（重登） |
| `/api/user/learning-config` | PUT | 仅本次修改字段的部分 JSON（清空可空 AI 字段传 `null`） | 同上 `LearningConfigResponse` | 2005（参数非法）、401 |
| `/api/word/{wordId}` / `/api/word/batch` / `/api/word/search` | GET/POST | 同既有 | 新增 `variants`: `[{ id, surface, variantType, isCommon, sortOrder }]` | 同既有 |

## 5. 边界与降级

| 情况 | 处理方式 | 用户看到什么 |
|------|----------|-------------|
| `variantDisplayMode` 缺失/null/越界 | `normalizeVariantDisplayMode` 回落为 `1`（仅展示常用） | 设置页显示「仅展示常用」，详情页仅展示常用异形 |
| 词条 `variants` 为 null/空数组/AI 结果 | `formatVariantsText` 返回 `''` | 详情头部整块不渲染「其他表记」 |
| 配置拉取失败 | 沿用 `learningConfigSync` 本机缓存（首次无缓存回落 `1`），不阻塞详情与复习 | 详情正常展示，不退回旧值 |
| 设置页保存非 200 或断网 | 全部 11 项统一回滚 UI 原值且不同步缓存，错误提示由 `request.js` 给出一次 | 开关/输入框/选择器恢复原值，仅一条错误提示 |
| 未登录冷启动 | 所有需要 token 的页面先 `await getApp().waitForLogin()` | 登录后正常拉取配置与详情 |
| 退出登录切号 | `learningConfigSync.reset()` 清除 `variantDisplayMode` 缓存与内存状态 | 新账号不沿用上一账号配置 |

## 6. 兼容与回滚

- **前后端发布顺序**：后端 `#025` 已上线并移除旧接口，前端本次发布即对齐最新后端契约。
- **回滚方式**：按任务粒度 revert 对应改动即可；本机仅新增一个 storage key `variantDisplayMode`，无不可逆数据结构变更。

## 7. 验证手段

| 验证项 | 手段 | 通过标准 |
|--------|------|----------|
| 统一接口适配 | 全仓检索旧 6 个接口路径 + 设置页逐项保存看 Network | 全仓零旧路径残留；每次保存仅发 `PUT /api/user/learning-config` 且只含改动字段 |
| 失败回滚 | 断网 / 模拟非 200 响应 | 全部开关、输入框、选择器回滚原值，仅提示一次 |
| 异形展示与溢出展开 | 在四处详情页切换 0/1/2 三档，测试无异形、1~2 个短异形、4+ 长异形 | 模式 0/无异形不渲染；短异形无 `▼`；长异形截断+`▼`，点击展开/收起，切词重置 |
| 跨页即时生效 | 设置页改模式后切回复习页/进详情页 + 下拉刷新 + 退出登录 | 无需重启立即生效，不闪旧值，登出清空缓存 |
| 规范与静态检查 | `node scripts/spec.js check` + `node --check` 校验修改的 JS 文件 | 无错误、语法全通 |

## 8. 备选方案与否决理由

| 方案 | 优点 | 缺点 | 结论 |
|------|------|------|------|
| A（采用）：隐藏单行测量节点对比整行可用宽 | 按真实设备字体精确测宽，不受 `▼` 显隐与展开状态影响，零边界抖动 | 每页多一个不可见测量节点 | ✅ |
| B：按字符数估算是否超出单行 | 实现简单 | 汉字/假名/窄屏/大字号宽度差异大，极易误判或漏判 | ❌ 精度不可靠 |
| C：保留旧 6 个 `userApi.update*` 内部转发 | 调用方少改几行 | 残留 6 个已废弃概念方法，且 AI 4 项无法精准单项更新 | ❌ 违背接口收口目标 |

## 9. 宪法对照

- [x] C-01 请求未绕过 `request.js`，统一收敛在 `utils/api.js`
- [x] C-02 未改动环境判定
- [x] C-03 ID 保持字符串（`variants[].id` 不做数值强转）
- [x] C-04 FSRS 字段转换未外溢
- [x] C-05 需要 token 的请求已等待登录
- [x] C-06 每个 catch 都有出口
- [x] C-07 未新增页面，无需改 `app.json`
- [x] C-08 未引入依赖
- [x] C-12 未超出 proposal 的非目标（不动后端、不动搜索列表、不动复习问题阶段、不接入自动播音）
