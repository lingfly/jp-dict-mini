# 技术设计：复习评分、完成页与学习统计图表配色统一及完成页极简线条表情

## 元信息

| 项 | 值 |
|----|----|
| 关联 AC | AC-01 ~ AC-05 |
| 影响文件 | 见 §2 |
| 是否改接口 | 否 |
| 是否改数据契约 | 否 |

## 1. 方案概述

本次为纯视觉与样式层统一，不改动任何网络请求、数据结构或 FSRS 业务逻辑：
1. 将四档认知配色统一为和风柔和四色（简单 `#5788C9` / 认识 `#5FA876` / 模糊 `#E2A84B` / 忘记 `#DC6D62`），同步落到复习页评分按钮（WXSS）、学习完成页横向分布条（JS 共享常量）与学习统计页「认知情况」柱段及图例（WXSS）。
2. 将学习统计页「新学复习」柱段与图例色块复用为同一色板：新学 `#5FA876`、复习 `#E2A84B`（待学 `#C0C4CC` 不变）。
3. 将学习完成页左侧 4 个系统 Emoji 替换为 22px 同色细线圆框极简矢量表情，通过 WXSS 的 `background-image: url("data:image/svg+xml;base64,...")` 静态声明在 `.today-icon-{key}` 上，零依赖、零 `setData` 负载且跨 iOS/Android 渲染一致。

## 2. 影响面

| 文件 | 改动类型 | 说明 | 风险 |
|------|----------|------|------|
| `pages/review-list/review-list.wxss` | 修改 | 更新 `.score-btn.{forget,vague,know,easy}` 与 `.score-btn-hover-*` RGB 色值；更新 `.today-icon` 尺寸布局并新增 `.today-icon-{easy,good,hard,forgot}` Base64 SVG 背景图 | 低 |
| `pages/review-list/review-list.wxml` | 修改 | 将完成页每行 `<text class="today-icon">{{item.icon}}</text>` 改为 `<view class="today-icon today-icon-{{item.key}}"></view>` | 低 |
| `pages/review-list/review-list.js` | 修改 | 抽取四档认知配色与标签常量 `TODAY_COGNITIVE_ROWS`，由 `buildTodayView` 与 `buildEmptyTodayView` 共用，移除旧 `icon` Emoji 字段 | 低 |
| `pages/review-forecast/review-forecast.wxss` | 修改 | 更新 `.seg-{easy,good,hard,forgot,new,review}` 与 `.dot-{easy,good,hard,forgot,new,review}` 色值及对应注释 | 低 |
| `specs/capabilities/review-scheduling/spec.md` | 修改 | 同步更新 `AC-RS-41`、`AC-RS-49`、`AC-RS-63` 的配色与完成页图标描述及变更历史 | 低 |

## 3. 配色映射表与 SVG 载体选型

### 3.1 统一色值对照

| 语义 | Hex | RGB | 应用位置 |
|------|-----|-----|----------|
| 简单（easy） | `#5788C9` | `87, 136, 201` | 复习按钮 `.easy`、完成页条与图标、统计页 `.seg-easy` / `.dot-easy` |
| 认识（good） / 新学（new） | `#5FA876` | `95, 168, 118` | 复习按钮 `.know`、完成页条与图标、统计页 `.seg-good` / `.dot-good` / `.seg-new` / `.dot-new` |
| 模糊（hard） / 复习（review） | `#E2A84B` | `226, 168, 75` | 复习按钮 `.vague`、完成页条与图标、统计页 `.seg-hard` / `.dot-hard` / `.seg-review` / `.dot-review` |
| 忘记（forgot） | `#DC6D62` | `220, 109, 98` | 复习按钮 `.forget`、完成页条与图标、统计页 `.seg-forgot` / `.dot-forgot` |
| 待学（due） | `#C0C4CC` | `192, 196, 204` | 统计页 `.seg-due` / `.dot-due`（不变） |

### 3.2 为什么完成页线条表情用 WXSS Base64 SVG `background-image` 而非 `<image>`

- 微信小程序原生 `<image>` 在部分真机基础库下对 `data:image/svg+xml` 兼容性不稳定，而 WebView CSS `background-image: url("data:image/svg+xml;base64,...")` 由 WebView 引擎直接解析，iOS / Android 均稳定呈现矢量高清效果。
- 采用 Base64 编码仅包含纯 ASCII 字符（`[A-Za-z0-9+/=]`），不会触发 WXSS 编译器对 `#`、引号或换行的转义问题；WXSS 注释中保留原始 SVG 结构便于后续维护。
- WXML 通过 `today-icon-{{item.key}}` 绑定，避免在 `setData` 中传递长字符串，且正常态与接口失败占位态天然共用同一套图标样式。

## 4. 接口约定

本次不涉及接口新增或变更。

## 5. 边界与降级

| 情况 | 处理方式 | 用户看到什么 |
|------|----------|-------------|
| 完成页今日详情接口失败 | `buildEmptyTodayView()` 复用 `TODAY_COGNITIVE_ROWS` 常量，`percent: 0` | 四行仍显示同色细线圆框矢量表情、空轨道、数值「—」，不闪旧 Emoji |
| 四档之和为 `0` | `todayView.empty = true` 走既有分支 | 仅显示「今日暂无复习记录」，不渲染四行与图标 |
| 未开始学习（`learnedCount === 0`） | 走既有引导卡分支 | 仅显示「还没有开始学习」引导卡 |
| 学习统计页无数据 / 请求失败 | 走既有 `empty` / `error` 分支 | 「暂无学习记录」或「加载失败 + 重试」，行为不变 |

## 6. 兼容与回滚

- **兼容性**：纯前端样式与静态资源调整，前后端零耦合，可独立发布。
- **回滚方式**：回退本次 commit 即可完全恢复旧配色与旧 Emoji，不产生任何本地存储或后端脏数据。

## 7. 验证手段

| 验证项 | 手段 | 通过标准 |
|--------|------|----------|
| 复习评分按钮（AC-01） | 开发者工具 / 真机进入复习答案态并按压四按钮 | 四按钮底色与按下 0.40 加深、缩放、轻震动正常 |
| 完成页条形与图标（AC-02 / AC-03） | 复习队列清空进入完成态 + 模拟断网进入占位态 | 四条新色与 22px 同色细线圆框矢量表情完整显示，无旧 Emoji |
| 学习统计双图（AC-04 / AC-05） | 进入学习统计页切换「认知情况 / 新学复习」 | 两图柱段与各自图例颜色一致，非柱段主题色 `#5B8C7D` 不变 |
| 规范体检 | `node scripts/spec.js check 035-review-stats-color-unify` | 0 错误、0 警告 |

## 8. 备选方案与否决理由

| 方案 | 优点 | 缺点 | 结论 |
|------|------|------|------|
| WXSS `background-image` Base64 SVG | 零依赖、零 `setData` 负担、双端 WebView 100% 稳定支持 | WXSS 文件略增 4 条注释与 Base64 规则（~2KB） | ✅ |
| `<image src="data:image/svg+xml,...">` | 可直接放在 JS 数据里 | 部分微信真机原生 `<image>` 不支持 SVG Data URI | ❌ |
| 切图 PNG 放到 `assets/` | 兼容极好 | 改色需重新切图且受倍图清晰度限制，不如矢量简洁 | ❌ |

## 9. 宪法对照

- [x] C-01 请求未绕过 `request.js`（未动请求）
- [x] C-02 未改动环境判定
- [x] C-03 ID 保持字符串（未动 ID 逻辑）
- [x] C-04 FSRS 字段转换未外溢（未动 FSRS 逻辑）
- [x] C-05 需要 token 的请求已等待登录（未动登录流程）
- [x] C-06 每个 catch 都有出口（未动异常处理）
- [x] C-07 路由已同步 `app.json`（未增删页面）
- [x] C-08 未引入依赖
- [x] C-12 未超出 proposal 的非目标
