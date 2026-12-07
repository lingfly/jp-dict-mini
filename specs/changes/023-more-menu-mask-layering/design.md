# 设计：「更多」菜单与透明遮罩的层级修复（#023）

## 元信息

| 项 | 值 |
|----|----|
| 关联 | `proposal.md` + `spec.md`（L2） |
| 改动面 | 3 个 WXSS 文件各 1 行数值 + 1 句注释；1 份能力规范；无 JS / 无 WXML / 无接口 / 无路由 |

---

## 1. 根因（为什么调菜单的 z-index 没用）

关键事实：**`.more-btn-wrap` 有 `position:absolute` + `z-index:10`，因此建立了自己的层叠上下文（stacking context）。**

```text
页面根
└── .detail-content (position: relative)
    └── .more-btn-wrap   position:absolute; z-index:10   ← 建立层叠上下文，整体只占第 10 层
        ├── .more-btn    （按钮）
        └── .popup-menu  position:absolute; z-index:20   ← 只在 wrapper 内部排序，对外无效
└── .menu-mask           position:fixed;  z-index:15   ← 页面上独立一层
```

CSS 2.1 层叠规则：子元素的 z-index 不能突破父级层叠上下文。所以 `.popup-menu` 的 20
只能保证它「在 wrapper 内部排第一」，对页面上的 15 而言，整块菜单仍然只是 10。

因此：
- 把 `.popup-menu` 从 20 加到 30、40、100 —— **完全无效**（已用探针证伪）；
- 唯一有效的位置是把 **`.more-btn-wrap`** 提到 > 15。

## 2. 定稿方案：`.more-btn-wrap` 的 z-index 由 `10` 改为 `16`

| 层 | 当前 | 改后 | 说明 |
|----|------|------|------|
| 页面正文（无定位） | auto | auto | 不参与比较 |
| 卡片内容 / `.detail-content` | relative, auto | auto | 不建层叠上下文 |
| `.more-btn-wrap`（含菜单） | **10** | **16** | 唯一改动 |
| `.menu-mask` | 15 | 15（不动） | 遮罩职责不变 |
| 底部操作栏 `.word-actions` / `.single-action-bar` | 30 | 30（不动） | 菜单不得盖住按钮 |
| 自定义导航栏 `.custom-nav` | 150 | 150（不动） | 菜单不得盖住返回键 |
| 加入词单弹层 / 二次确认 | 200 / 300 | 不动 | 弹层必须盖住菜单 |

选 **16**（而不是 25 / 20）的理由：
1. 只要严格大于 15 即可，**16 是最近的整数**，语义最直白「刚好在遮罩之上」。
2. 与 30（底栏）之间留出 14 的余量，将来若有人把遮罩往上挪一两级，菜单仍然压得住。
3. 不取 20 是为了避免与 `.popup-menu` 自身的 20 同值造成"看起来像巧合"，也避免有人误以为「两者相等所以并排」。

### 三处同值

| 页面 | 文件 | 行 | 改 |
|------|------|-----|-----|
| 查词详情 | `pages/search-detail/search-detail.wxss` | 82 | `z-index: 10` → `16` |
| 词单内查词（详情态） | `pages/wordlist-add-search/wordlist-add-search.wxss` | 872 | 同上 |
| 复习页（答题态） | `pages/review-list/review-list.wxss` | 228 | 同上 |

每处补注释一句：`/* 必须 > .menu-mask 的 15：菜单要能点中，遮罩只负责点空白关闭（#023） */`

## 3. 为什么不给遮罩"上色"或"改造"

- 遮罩必须是透明的（AC-04 与 `#019` UI-16 原文），任何可见底色都是新元素。
- 遮罩不能 `pointer-events: none`：那样「点空白关闭」就失效了（AC-02 会挂）。
- 遮罩不能改成只盖住卡片：它要接住"页面任意位置"的点击。

## 3.1 `pages/word-detail` 的特殊处理（用户批准的追加范围）

该页的详情卡片带 `#017`/`#020` 的滑动平移样式：

```css
.word-detail {
  transform: translate3d(0, 0, 0);
  will-change: transform, opacity;
}
```

`transform` 会同时产生两个副作用：**建立层叠上下文**、**成为 `position:fixed` 的包含块**。
后者会让「一个页面级 `fixed` 遮罩」在这张卡片范围内**失去铺满视口的能力**，变成只盖住卡片自身。

**探针结论**（`.jointest/023-mask-stacking/worddetail-variants.html`，复刻该页结构与数值）：

| 变体 | 遮罩位置 | 菜单四项命中 | 结论 |
|------|---------|-------------|------|
| V1 | 页面级 `fixed`（`.word-detail` 的兄弟） | `MASK MASK MASK MASK` | ✗ 即使 `.more-btn-wrap` 抬到 16 也点不动 |
| V2 | 卡内 `fixed` | `ITEM ITEM ITEM ITEM` | ✓ 但遮罩只有卡片大小（`631×332` 而非视口） |
| V3 | 卡内 `absolute` | `ITEM ITEM ITEM ITEM` | ✓ 同上 |

**定稿：两层遮罩 + 卡片抬升**（`.jointest/023-mask-stacking/worddetail-options.html` 实测四行全对）

| 元素 | 定位 | z-index | 职责 |
|------|------|---------|------|
| `.word-detail`（整张卡片） | `relative` | **16** | 让卡片（含菜单）整体高于两层遮罩 |
| `.more-btn-wrap` | `absolute` | 16 | 高于卡内遮罩 15 |
| `.card-mask`（新增，卡内最后） | `absolute` + `inset:0` | 15 | 接住「卡片内空白处」的点击 |
| `.menu-mask`（新增，页面级） | `fixed` + `inset:0` | 15 | 接住「卡片外留白」的点击 |
| `.join-bar`（底部操作栏） | `fixed` | 30 | 保持最上，不被遮罩/菜单盖住 |

实测命中：菜单四项 → `ITEM`；卡片正文 → `.card-mask`；卡片外留白 → `.menu-mask`；底部栏 → `.join-bar`。

**为什么不用 `root-portal`**：它能一步消掉层叠上下文问题（把菜单挂到页面根），
但属于结构性重构、四页都要动，且需真机确认渲染；本次按最小改动收敛，`root-portal` 记为后续可选（§9）。

## 4. 影响面（逐文件）

| 文件 | 改动 | 风险 |
|------|------|------|
| `pages/search-detail/search-detail.wxss` | `.more-btn-wrap` z-index 10→16 | 低：只影响该容器与其子树；不改变尺寸、位置、布局 |
| `pages/wordlist-add-search/wordlist-add-search.wxss` | 同上 | 低 |
| `pages/review-list/review-list.wxss` | 同上 | 低：该页 `.more-btn-wrap` 位于 `.word-card` 内，仍低于 `.score-bar`(100)，评分条不受影响 |
| `pages/word-detail/word-detail.wxss` | `.more-btn-wrap` 10→16；`.word-detail` 加 `position:relative` + `z-index:16`；新增 `.card-mask` / `.menu-mask` | 中：涉及该页层叠序；但卡片已是最外层容器，`join-bar`(30) / `join-ov`(100) / `reset-ov`(300) 均高于 16，弹层不受影响 |
| `pages/word-detail/word-detail.wxml` | 两处 `.card-mask` / `.menu-mask` 遮罩节点，`bindtap="closeMenu"` | 低：仅在 `showMenu` 为真时渲染 |
| `pages/word-detail/word-detail.js` | 新增 `closeMenu()`（3 行） | 低：纯状态位翻转，不涉请求 |
| `specs/capabilities/word-search/spec.md` | AC-WS-45 补判据；变更历史 | 无 |
| `TODO.md` | 标已处理 | 无 |

**不改**：其余 `.js`、所有搜索链路 `.wxml` 结构、`app.json`、`utils/*`、后端接口。

## 5. 数据流

无变化。菜单展示与否仍由页面 `data.showMenu` 决定；遮罩仍由同一个 `showMenu` 渲染；
点击链路仍是 `bindtap` → 页面方法 → `wx.showModal` / `wx.navigateTo`。本次只改「触摸事件命中谁」。

## 6. 验证方式

1. **静态**：四处 `.more-btn-wrap` 均为 16；四页 `.menu-mask` 仍为 15。
   `node -e` 读取 WXSS 断言数值（见 `.jointest/023-mask-stacking/`）。
2. **探针（工具内，无需真机）**：`build-probe.js` 把**真实 WXML + WXSS**（含 `app.wxss`）转成 HTML，
   在各元素中心做 `elementFromPoint`，断言「点击落点属于 `.popup-menu-item`」（祖先包含判定，
   因为文字 `span` 命中后点按会冒泡到菜单项）。四页实测结果见 `tasks.md` 验收记录。
3. **开发者工具走查**：四页各展开菜单，点每一项确认动作触发；点卡片内空白、页面留白、再点按钮，均应收起；
   确认底栏按钮与菜单不互相遮挡。
4. **真机走查**：管理员账号在查词详情页点「删除单词」→ 出现二次确认（走查时点「取消」，避免污染数据）。
5. **回归**：`node --check` 四页 JS；`node scripts/spec.js check`。

## 7. 回滚

单行数值回退（16→10）+ 移除 `word-detail` 的两个遮罩节点与 `closeMenu` 即回到现状；
无数据、无接口、无配置，回滚零成本。

## 8. 遗留（记 TODO，不在本次范围）

| 项 | 为什么不在本次 |
|----|----------------|
| `pages/wordlist`（词单列表）的 `.menu-mask` 是 99 / 菜单 100 | 层级正确，无需改动；但与详情页的 15/16 数值体系不同，若要统一另开需求 |

## 9. 后续可选重构：`root-portal`

当前方案依赖「每个页面自己维护一套 z-index 相对关系」，缺陷根源是**带 `z-index` 的父容器建立了层叠上下文**
（`.more-btn-wrap`），以及**带 `transform` 的卡片成为 `fixed` 包含块**（`.word-detail`）。

`<root-portal>`（基础库 2.19.2+，本项目 3.17.0 满足）可把菜单挂到页面根节点，天然脱离父级层叠上下文，
好处是：四页遮罩可回到「单层 `fixed`」、不再需要 15/16 这类魔法数字约定、`word-detail` 的双层结构可退化为单层。

代价：属于结构性改动（四页 WXML 都要动）、需真机确认渲染与 `scroll-view` 内挂载行为，
且会触及 `#017`/`#020` 的滑动切词区域。**建议在本次修复稳定后另开需求评估**，不并入本 change。
