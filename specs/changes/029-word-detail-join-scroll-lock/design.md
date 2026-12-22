# 技术设计：单词详情页打开「加入词单」弹层时禁止底层详情页滚动穿透（#029）

## 1. 根因拆解与四层隔离方案

两个单词详情页（`pages/word-detail`、`pages/search-detail`）在打开「加入词单」弹层后偶现滑到底层详情页，来自四处叠加问题：

1. **双纵向滚动容器同时激活**：`pages/word-detail` 外层 `<scroll-view class="detail-scroll">` 在 `showJoin=true` 时仍为 `scroll-y="{{true}}"`；`pages/search-detail` 底层原生页面未锁定滚动。原生手势识别器会偶发命中底层容器。
2. **非列表区未拦截滑动**：`.join-mask`、`.join-h`、`.join-f` 均未绑定 `catchtouchmove`。
3. **弹层 `<scroll-view class="join-b">` 缺少明确高度**：原样式仅写 `max-height: 52vh; overflow: hidden;`（无明确 `height`），微信 `<scroll-view>` 内部高度依赖确定容器高度，在 iOS WKWebView 下易导致溢出计算失效或把触摸交回底层容器。
4. **滚动链（scroll chaining）未截断**：滑到词单列表顶/底边界继续拖动时，浏览器/WebView 默认向父滚动容器传递滚动。

对应四层加固：

| 层级 | `pages/word-detail` | `pages/search-detail` |
|------|---------------------|-----------------------|
| 1. 锁定底层滚动 | 外层 `<scroll-view class="detail-scroll">` 改为 `scroll-y="{{!swipeLockY && !showJoin && !showResetConfirm}}"`（`<scroll-view>` 原生保留 `scrollTop`，不跳顶） | 页面首节点增加 `<page-meta page-style="{{(showJoin || showResetConfirm) ? 'overflow: hidden;' : ''}}" />`；JS 用 `onPageScroll` 记录实例字段 `this._pageScrollTop`（无 `setData` 开销），打开弹层时快照、关闭回调内按需 `wx.pageScrollTo({ scrollTop, duration: 0 })` 兜底防止 iOS 释放 `overflow: hidden` 时回顶 |
| 2. 拦截非列表区滑动 | `.join-mask`、`.join-h`、`.join-f` 增加 `catchtouchmove="noop"`（不绑在 `.join-ov` / `.join-sheet` 上，避免阻断内部 `<scroll-view>`） | 同左 |
| 3. 固定词单列表滚动高度 | `.join-b` 改为 `width: 100%; height: 52vh;`（同时消除展开/收起分组时的弹层高度跳动） | 同左 |
| 4. 阻断边界滚动链 | `.join-b` 增加 `overscroll-behavior: contain; overscroll-behavior-y: contain;` | 同左 |

## 2. 不影响既有能力的边界检查

- **`pages/word-detail` 左右切词（`#017` / `#020`）**：`swipe.wxs` 未改动；`data-can-swipe` 原已有 `!showJoin` 守卫；关闭弹层后 `scroll-y` 立即恢复为 `!swipeLockY`，纵滑与横滑均不受影响。
- **`pages/search-detail` 「更多」菜单层级（`#023`）**：不引入外层 `<scroll-view>` 包裹正文，不改变层叠上下文，`.more-btn-wrap` 与 `.menu-mask` 层级不变。
- **弹层交互**：`bindtap="closeJoin"`、`catchtap="noop"`、`onJoinTap`、`onJoinExpand`、`joinScrollInto`、`confirmJoin` 均保持原样。

## 3. 影响文件清单

| 文件 | 变更内容 |
|------|----------|
| `pages/word-detail/word-detail.wxml` | `detail-scroll` 的 `scroll-y` 补充 `&& !showJoin && !showResetConfirm`；`.join-mask` / `.join-h` / `.join-f` 补 `catchtouchmove="noop"` |
| `pages/word-detail/word-detail.wxss` | `.join-b` 改明确高度 `height: 52vh` 并加 `overscroll-behavior: contain` |
| `pages/search-detail/search-detail.wxml` | 顶部增 `<page-meta page-style="{{(showJoin \|\| showResetConfirm) ? 'overflow: hidden;' : ''}}" />`；`.join-mask` / `.join-h` / `.join-f` 补 `catchtouchmove="noop"` |
| `pages/search-detail/search-detail.wxss` | `.join-b` 改明确高度 `height: 52vh` 并加 `overscroll-behavior: contain` |
| `pages/search-detail/search-detail.js` | 增 `onPageScroll` 轻量记录滚动位置 + 关闭「加入词单」弹层后还原滚动位置兜底（防 iOS 跳顶） |
| `specs/capabilities/word-search/spec.md` | 验收通过后补充 R4 弹层滚动隔离规范与变更历史 |

**不动**：`pages/word-detail/swipe.wxs`、`pages/word-detail/word-detail.js`、`pages/wordlist-add-search/*`、`utils/*`、`app.json`、后端接口。

## 4. 回滚方案

纯视图层与页面本地滚动状态改动，不涉及存储与接口；异常时直接 `git revert` 对应提交即可完整回滚。
