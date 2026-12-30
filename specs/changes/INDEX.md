# 需求台账

> **编号是需求的主键，永不复用。** 需求取消也保留一行，状态写「已取消」，编号不给后来者。
> 新建时取当前最大编号 +1；目录名用 `NNN-slug`；对话、commit、文档里都用 `#NNN` 指代。
>
> 注：`#001` 原为示例需求「智能搜索开关」（未实现、未批准），2026-10-22 重定义为「接口超时治理」，对应 TODO 第 1 条。

| 编号 | 目录 | 标题 | 级别 | 状态 | 建立 | 归档 |
|------|------|------|------|------|------|------|
| 001 | `001-api-timeout` | 接口超时治理 | L2 | approved | 2026-10-22 | — |
| 002 | `002-remove-unused-api` | 清理 api.js 无调用方的接口封装与空壳页面 | L2 | approved | 2026-10-22 | — |
| 003 | `003-review-response-time` | 复习响应时间口径（扣除离开时长 + 上限 + 3001 收尾） | L2 | approved | 2026-10-22 | — |
| 004 | `004-fsrs-user-parameters` | FSRS 参数可配置（保持率 / 最大间隔，参数存后端） | L3 | approved | 2026-10-26 | — |
| 005 | `005-learning-stats` | 学习统计适配新接口（认知情况 / 新学复习 双图 + 点柱看详情） | L2 | approved | 2026-10-27 | — |
| 006 | `006-score-btn-feedback` | 评分按钮按下反馈（加深 + 轻震动）+ 下线废弃学习页 | L2 | verified | 2026-10-28 | — |
| 007 | `007-ai-audit-api-encapsulation` | AI 查词审核接口收进 `utils/api.js`（消除页面硬编码 URL） | L1 | approved | 2026-10-28 | — |
| 008 | `008-today-cognitive` | 复习完成页展示今日复习详情（四档分布 / 新学复习 / 时长） | L2 | verified | 2026-10-28 | — |
| 009 | `009-learning-stats-polish` | 学习统计视觉修正（去淡色高柱 / 今天居中 / 时长并入网格 / 整页一屏） | L1 | approved | 2026-10-29 | — |
| 010 | `010-y-axis-step-ladder` | 学习统计纵轴步长阶梯细化（顶刻度贴住数据） | L1 | approved | 2026-10-29 | — |
| 011 | `011-y-axis-headroom` | 学习统计纵轴留 10% 顶空（最高柱 ≤ 90% 高度） | L1 | approved | 2026-10-29 | — |
| 012 | `012-press-vibration` | 复习页触感改到「按下」触发（而非抬起） | L1 | approved | 2026-10-29 | — |
| 013 | `013-fsrs-card-reset` | FSRS 卡片重新学习（重置）与复习日志轨迹治理 | L3 | approved | 2026-10-30 | — |
| 014 | `014-wordlist-add-search` | 词单内查词加词（悬浮入口 + 新查词页 + AI 审核入指定词单 + 归属提示） | L2 | approved | 2026-11-10 | — |
| 015 | `015-wordlist-remember-group` | 加词时按词单记住上次选择的分组 | L1 | approved | 2026-11-10 | — |
| 016 | `016-add-search-autofocus` | 进入词单加词页自动聚焦搜索框（直接弹键盘） | L1 | verified | 2026-11-11 | — |
| 017 | `017-word-detail-swipe` | 单词详情页左右滑动切换上一个 / 下一个单词 | L2 | verified | 2026-11-18 | — |
| 018 | `018-search-sticky-recent-override` | 查词页搜索区吸顶与列表位置记忆 / 两页共用最近查询（10 条 · 10 字符）/ 管理员在 AI 结果详情覆盖（依赖后端 #016） | L2 | approved | 2026-11-30 | — |
| 019 | `019-search-clear-result-page` | 查词搜索框改清除图标 + 查词结果独立成页（首页 → 结果页 → 单词详情）+ 「更多」菜单按词源分流（依赖后端 jp-dict-java #017） | L2 | verified | 2026-12-01 | — |
| 020 | `020-word-detail-swipe-lock-y` | 单词详情页左右滑动切换时锁定纵向位移（固定水平平移） | L1 | verified | 2026-12-03 | — |
| 021 | `021-review-empty-guide` | 复习页空态引导：未开始学习时引导去「全部词单」加词 | L2 | verified | 2026-12-04 | — |
| 022 | `022-search-ios-textarea-align` | 搜索栏 iOS 真机渲染差异（关闭 textarea 原生内边距 + ✕ 贴末行 + 原生占位符） | L2 | verified | 2026-12-04 | — |
| 023 | `023-more-menu-mask-layering` | 「更多」菜单被透明遮罩整体盖住导致点删除无反应（四页同源层级修复） | L2 | verified | 2026-12-05 | — |
| 024 | `024-word-detail-menu-tap` | 词单入口单词详情页「更多」菜单项点不动（遮罩与菜单跨层叠上下文） | L1 | approved | 2026-12-06 | — |
| 025 | `025-word-detail-reset-gating` | 词单单词详情页「重新学习」对未学习词误展示（与另两页显隐口径对齐） | L1 | approved | 2026-12-07 | — |
| 026 | `026-wordlist-public-admin-only` | 词单「公开」开关仅管理员可见（合规临时限制 · 可还原） | L1 | approved | 2026-12-07 | — |
| 027 | `027-wordlist-search-clear-focus` | 词单内查词页点 ✕ 清空后未重新弹起键盘 | L1 | verified | 2026-12-08 | — |
| 028 | `028-search-clear-keep-keyboard` | 点击 ✕ 清空搜索框时保持键盘不收起再弹出 | L2 | verified | 2026-12-22 | — |
| 029 | `029-word-detail-join-scroll-lock` | 单词详情页打开「加入词单」弹层时禁止底层详情页滚动穿透 | L2 | verified | 2026-12-22 | — |
| 030 | `030-definition-correction-enhance` | 释义纠错增强（支持仅填补充说明 + 多行中文释义框 + 审核页可编辑采纳） | L2 | verified | 2026-12-22 | — |
| 031 | `031-missing-word-submit` | 未收录单词提交与分页查看（查词页/词单内查词入口 + 我的纠错单列表 + 管理员分状态只读列表） | L2 | verified | 2026-12-23 | — |
| 032 | `032-learning-config-sync` | 学习配置修改立即生效与设置页保存修复（不含单词发音） | L2 | verified | 2026-12-29 | — |
| 033 | `033-word-variant-and-config-api` | 单词详情展示异形表记与适配统一学习配置接口（依赖后端 #020 / #025） | L2 | verified | 2026-12-29 | — |
| 034 | `034-variant-uncommon-style` | 「全量展示」模式下非常用异形表记色阶区分（方案 A） | L2 | verified | 2026-12-30 | — |
| 035 | `035-review-stats-color-unify` | 复习评分、完成页与学习统计图表配色统一及完成页极简线条表情 | L2 | verified | 2026-12-30 | — |
| 036 | `036-score-btn-density-and-word-offset` | 复习评分按钮加浓（方案 B）及短间隔预览文案改为「词数」 | L2 | verified | 2026-12-30 | — |
