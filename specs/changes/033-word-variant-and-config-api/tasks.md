# 任务清单：单词详情展示异形表记与适配统一学习配置接口

## 元信息

| 项 | 值 |
|----|----|
| 关联 | `proposal.md` / `spec.md` / `design.md` |
| 任务数 | 8 |
| 预估总时长 | 2 小时 |

## 任务

- [x] **T01** 改造 `utils/api.js` 移除 6 个旧学习配置更新封装并收敛为 `userApi.updateLearningConfig(patch)`（`PUT /api/user/learning-config`），同步更新 `utils/fsrs/params.js` 注释 · 覆盖 AC-01, AC-02 · 验证：全仓搜索无旧子接口路径、`node --check` · 文件：`utils/api.js`、`utils/fsrs/params.js`
- [x] **T02** 新增 `utils/variants.js`（三档枚举/规范化、按配置过滤拼装、单行溢出真实宽度测量），扩展 `utils/learningConfigSync.js` 支持 `variantDisplayMode` 持久化缓存、内存同步与登出清理 · 覆盖 AC-04, AC-06, AC-08, AC-09, AC-10, AC-11 · 验证：单元测试脚本校验过滤与规范化逻辑、`node --check` · 文件：`utils/variants.js`、`utils/learningConfigSync.js`
- [x] **T03** 改造设置页 `pages/settings`：全部 10 项原有配置改用统一部分更新接口（AI 四项独立提交、温度清空传 `null`、FSRS 恢复默认双字段提交、补齐单词发音非 200 回滚），在「通用设置」新增「异形表记」三档滚轮选择器与本机同步 · 覆盖 AC-01, AC-02, AC-03, AC-04, AC-05, AC-06, AC-11 · 验证：代码审查 + `node --check` + 开发者工具实操 · 文件：`pages/settings/settings.js`、`pages/settings/settings.wxml`
- [x] **T04** 词单入口单词详情页 `pages/word-detail` 接入异形表记按配置展示（「其他表记：」放 JLPT/词性标签下方、默认单行截断、溢出显示 `▼` 点击展开/收起、切词重置收起与重测、离线缓存兜底与冷启动等登录） · 覆盖 AC-06, AC-07, AC-08, AC-09, AC-10, AC-11 · 验证：代码审查 + `node --check` + 开发者工具实操 · 文件：`pages/word-detail/word-detail.js`、`pages/word-detail/word-detail.wxml`、`pages/word-detail/word-detail.wxss`
- [x] **T05** 查词详情页 `pages/search-detail` 接入异形表记按配置展示与溢出展开/收起（含首帧无闪烁缓存、服务端配置校正、覆盖与重置后刷新详情） · 覆盖 AC-06, AC-07, AC-08, AC-09, AC-10, AC-11 · 验证：代码审查 + `node --check` + 开发者工具实操 · 文件：`pages/search-detail/search-detail.js`、`pages/search-detail/search-detail.wxml`、`pages/search-detail/search-detail.wxss`
- [x] **T06** 词单内查词页 `pages/wordlist-add-search` 详情态接入异形表记按配置展示与溢出展开/收起（含首帧缓存、配置刷新、覆盖与重置后刷新详情） · 覆盖 AC-06, AC-07, AC-08, AC-09, AC-10, AC-11 · 验证：代码审查 + `node --check` + 开发者工具实操 · 文件：`pages/wordlist-add-search/wordlist-add-search.js`、`pages/wordlist-add-search/wordlist-add-search.wxml`、`pages/wordlist-add-search/wordlist-add-search.wxss`
- [x] **T07** 复习页 `pages/review-list` 答案阶段接入异形表记按配置展示与溢出展开/收起（问题阶段不展示；切回 `onShow` 增量即时同步、下拉刷新回写防反覆盖、翻开答案与切卡重测/重置） · 覆盖 AC-06, AC-07, AC-08, AC-09, AC-10, AC-11 · 验证：代码审查 + `node --check` + 开发者工具实操 · 文件：`pages/review-list/review-list.js`、`pages/review-list/review-list.wxml`、`pages/review-list/review-list.wxss`
- [x] **T08** 同步更新能力规范 `specs/capabilities/word-search/spec.md` 与 `specs/capabilities/review-scheduling/spec.md`，运行 `node scripts/spec.js check` 与全量修改文件语法及边界逻辑自测 · 覆盖 AC-01, AC-02, AC-03, AC-04, AC-05, AC-06, AC-07, AC-08, AC-09, AC-10, AC-11 · 验证：`node scripts/spec.js check` 零错误 · 文件：`specs/capabilities/word-search/spec.md`、`specs/capabilities/review-scheduling/spec.md`

## 执行约定

1. 一次只做一个任务，做完验证再勾选。
2. 严禁修改后端仓库 `D:\Code\jp-dict-java`。
3. 严禁超出 `proposal.md` 的非目标范围。

## 验收记录

| AC | 结论 | 证据 | 备注 |
|----|------|------|------|
| AC-01 | 通过 | 全仓零旧 6 个子接口残留；微信开发者工具 Network 抓包确认各项更新仅发 `PUT /api/user/learning-config` 且只含本次改动字段 | |
| AC-02 | 通过 | 微信开发者工具 Network 抓包确认清空 AI 温度仅提交 `{"aiDictTemperature":null}`，其余 AI 字段未变动 | |
| AC-03 | 通过 | 代码审核确认全部 11 项配置（含 `voiceConfig` 与 `variantDisplayMode`）在非 200 与 catch 均回滚 UI 且不写共享缓存，错误提示仅由 `request.js` 给出一次 | |
| AC-04 | 通过 | 微信开发者工具截图核验：设置页「通用设置」底部展示「异形表记」，显示 `不展示` / `仅展示常用` / `全量展示`；`normalizeVariantDisplayMode` 缺省/越界回落 `1` | |
| AC-05 | 通过 | 微信开发者工具实测：切换 `0/1/2` 均发单字段 `{"variantDisplayMode":...}` 并写 storage，同值点确定返回 `undefined` 不发请求 | |
| AC-06 | 通过 | 微信开发者工具实测：设置页改模式后切回复习页立即更新 `variantDisplayMode`（含在途保存竞态保护），进 `word-detail` / `search-detail` 首帧即按最新模式渲染；`reset()` 清理 storage 与内存态 | |
| AC-07 | 通过 | 代码审核 + 微信开发者工具实测：四处单词详情统一接入，复习页问题阶段不渲染异形表记 | |
| AC-08 | 通过 | 微信开发者工具实测：模式 0 隐藏 `ギョッと`；模式 1 展示常用 `思いきり`、过滤非常用 `思い遣り`；模式 2 展示 `思い遣り` | |
| AC-09 | 通过 | 微信开发者工具实测：无异形或过滤后为空时 `.word-variants` DOM 不存在（`domExists: false`），不留空标签或多余间距 | |
| AC-10 | 通过 | 微信开发者工具实测与截图核验：短异形（`117px < 326px`）不显示 `▼`；长异形（`662.23px > 326px`）单行省略号截断+显示 `▼`，点击展开 3 行（`h: 60px`）箭头旋转 180° | |
| AC-11 | 通过 | 代码审核：五处相关页面均等待 `waitForLogin()`，无缓存且接口失败时按默认 `1`（仅展示常用）降级不阻塞渲染 | |

## 归档前检查

- [x] 所有任务已勾选
- [x] 每条 AC 都有验收结论
- [x] 状态已由用户验收后改为 `verified`
- [x] 能力规范已更新（`specs/capabilities/<能力>/spec.md` 的 `last_reviewed`）
- [x] `node scripts/spec.js check` 通过
- [x] 没有把调试代码留在仓库
