# 技术设计：搜索栏 iOS 真机三处渲染差异（#022）

## 1. 结论先行

三个页面、同一处组件、三类改动：

| 层 | 改动 | 为什么 |
|----|------|--------|
| WXML（3 页） | `textarea` 加 `disable-default-padding="{{true}}"`；占位符包一层 `.search-placeholder-text`；占位符显隐加「聚焦中」条件 | 关掉 iOS 原生默认内边距（文字下推 / 高度虚高的来源）；内层承担省略号；聚焦即让位，组合文字不再与提示重叠 |
| WXSS（3 页） | `.search-bar` 改 `align-items: center`；`.search-clear` 加 `align-self: flex-end`（`margin-bottom: 7px` 保留）；`.search-input` 删 `min-height`；`.search-placeholder` 改「铺满 + flex 居中」 | 输入框比 44 矮时（iOS 行盒 16.5）文字仍居中；✕ 单独贴底边 = 贴末行；高度不再由 `min-height + padding` 叠出来 |
| JS（3 页） | 新增 `searchFocused` + `bindfocus` / `bindblur` 处理 | 原生组件不暴露 composition 事件，焦点是唯一可靠的"正在输入"代理信号 |

改完后的几何（`H` = 搜索栏内容高 = `max(44, 输入框高)`，`S` = 剩余空间 = `H − 输入框高`）：

```text
输入框高 = 22 上下内边距 + n × 行盒（不再叠 min-height，也不再叠原生内边距）
文字中线（单行）= S/2 + 11 + 行盒/2，恒等于 H/2   ← 上下内边距对称的直接结果
✕ 圆心 = H − margin-bottom(7) − 15 = H − 22       ← align-self: flex-end
单行：H/2 = H − 22（H = 44）→ 两条定位线重合，理论偏差 0
多行：✕ 贴住底边 −22 = 末行中心 ± (22 − 行盒)/2（工具 0，iOS ≤2.75）
```

## 2. 真机实测（证据）

截图 1170×2532 = 390×844pt @3x。量测脚本：`.jointest/ios-x/measure3.py`、`card.py`。

| 项 | 工具 / 设计 | iOS 真机 | 差 |
|----|-------------|----------|----|
| 白条高度（结果页） | 60pt | 82pt | +22 |
| 白条高度（首页空态） | 60pt | 71pt | +11 |
| 输入框本体 | 44pt | 66pt（= 44 + 22） | +22 |
| ✕ 圆心（距白条顶） | 30pt | 51.8pt | +21.8 |
| 输入文字中心 | 30pt | 35.0pt | +5.0 |
| 占位符墨迹中心 | 30pt | 30.2pt（CSS 层，基本准） | +0.2 |
| ✕ ↔ 文字中心 | 0 | **16.8pt** | ✕ 掉到下一条线 |
| 组合输入「むなし」 | — | 与占位符**完全重叠**（两层都画在同一行） | 硬缺陷 |

`82 = 8 + 66 + 8`、`66 = 44(min-height) + 22(padding)`、`✕ 中心 = 82 − 8 − 22 = 51.8`——
三个数字互相印证：**✕ 的公式没错，错的是它依赖的「输入框 = 44px」这个前提。**

## 3. 为什么开发者工具测不出来

`textarea` 在 iOS 上是**原生组件**（`native-component`），微信为此提供 `disable-default-padding`：

> 「如果发现 textarea 和其它元素需要一排对齐，但是 iOS 有内样式，无法和安卓一样对齐，
> 解决方法：给标签加上 `disable-default-padding` 属性（基础库 2.10.0+）」
> —— 微信开放社区置顶帖《关于 textarea/input 层级太高，有内样式或元素对不齐》

开发者工具用 Chromium 模拟，既没有这层内边距，也不会复现 `auto-height` 与 `min-height` 的叠高，
所以 #019 在工具里量到「偏差 0px」、真机却整行错位。
**结论：涉及 `textarea` 的像素级契约，工具量测只能当回归基线，不能当验收证据。**

回环输入同理：工具里 `bindinput` 逐字触发，占位符即时消失；iOS 原生层在**上屏前不回调**，
于是 Web 层的占位符与原生层的组合文字同屏——这类差异也只能在真机暴露。

## 4. 逐文件改动

### 4.1 WXML：`pages/home/`、`pages/search-result/`、`pages/wordlist-add-search/`

```diff
         <textarea
           class="search-input"
           value="{{searchKeyword}}"
           maxlength="2000"
           auto-height
+          disable-default-padding="{{true}}"
           fixed="{{false}}"
           focus="{{searchFocus}}"
           confirm-type="search"
           bindinput="onSearchInput"
           bindconfirm="handleSearch"
+          bindfocus="onSearchFocus"
+          bindblur="onSearchBlur"
         />
-        <view wx:if="{{!searchKeyword}}" class="search-placeholder">输入日语单词、句子或长文本，如：ありがとう</view>
+        <!-- 聚焦即隐藏：iOS 组合输入期间不触发 bindinput，searchKeyword 仍是空串，
+             若只看 searchKeyword，占位符会与未上屏的假名叠在一起（#022 AC-06）。 -->
+        <view wx:if="{{!searchKeyword && !searchFocused}}" class="search-placeholder">
+          <view class="search-placeholder-text">输入日语单词、句子或长文本，如：ありがとう</view>
+        </view>
```

### 4.2 WXSS：三个页面的 `.wxss`

```diff
 .search-bar {
   display: flex;
-  align-items: flex-end;
-  /* 对齐基准是输入框的「最后一行」…（原注释） */
+  /* 内容垂直居中：输入框比 44 矮时（iOS 行盒更小）文字仍在中线，
+     配合 .search-clear 的 align-self: flex-end，单行时 ✕ 正好落在同一中线。 */
+  align-items: center;
   gap: 8px;
   min-height: 44px;
   ...
 }

 .search-placeholder {
   position: absolute;
   left: 0;
   right: 0;
-  top: 11px;
-  height: 22px;
-  line-height: 22px;
+  top: 0;
+  bottom: 0;
+  display: flex;
+  align-items: center;
   font-size: 14px;
   color: #808080;
-  overflow: hidden;
-  white-space: nowrap;
-  text-overflow: ellipsis;
   pointer-events: none;
 }
+
+/* 内层承担省略号：flex 容器上的 text-overflow 对匿名文本节点不生效 */
+.search-placeholder-text {
+  width: 100%;
+  line-height: 22px;
+  overflow: hidden;
+  white-space: nowrap;
+  text-overflow: ellipsis;
+}

 .search-input {
   width: 100%;
   font-size: 14px;
   line-height: 22px;
-  min-height: 44px;
   max-height: 240px;
-  /* textarea 内文字默认顶部对齐…（原注释） */
   padding: 11px 0;
   box-sizing: border-box;
 }

 .search-clear {
   width: 30px;
   height: 30px;
   flex-shrink: 0;
+  /* 父级是 center，这里单独贴到底边：底边 −22 即末行中心（行盒 22 时精确） */
+  align-self: flex-end;
   margin-bottom: 7px;
   ...
 }
```

> 说明：`margin-bottom: 7px` **不变**。旧方案里它依赖「输入框 = 44px」；新方案里它只依赖「输入框底边」，
  而单行时文字被父级居中在 `H/2`、✕ 又被算到 `H − 22`，`H = 44` 时两者同为 22，与行盒实际多高无关。

### 4.3 JS：三个页面的 `.js`

```diff
   data: {
     searchKeyword: '',
     searchFocus: false,
+    // #022 AC-06：真实焦点状态（与 searchFocus 不同——后者只用于程序化重新聚焦）
+    searchFocused: false,
     ...
   },

+  onSearchFocus() {
+    this.setData({ searchFocused: true })
+  },
+
+  onSearchBlur() {
+    this.setData({ searchFocused: false })
+  },
```

- 首页 `onShow` 的复位里补 `searchFocused: false`（从结果页返回时输入框本就失焦，防止状态残留）。
- `clearKeyword` 不动：清空后仍是聚焦态，占位符继续不渲染（AC-06 的第三个场景）。
- 其余逻辑（提交、吸顶、最近查询、AI 入口）零改动。

## 5. 组合输入：为什么用焦点做代理

| 想要"是否在组合" | 结论 |
|------------------|------|
| `bindinput` 的 `e.detail.value` | iOS 上屏前不回调，拿不到 |
| `bindcompositionstart/end` | 小程序 `textarea` 不提供 |
| `bindlinechange` | 组合期间行数不变，无信号 |
| `bindfocus` / `bindblur` | 组合一定发生在聚焦期间，且聚焦/失焦都有回调 ✅ |

代价与取舍：

- 聚焦后提示立即消失，即使还没敲字。这与主流搜索框一致（点进去就让位），且首页空状态仍有
  「输入日语单词开始查询…」的引导文案兜底。
- 加词页 `#016` 进页自动聚焦 → 该页提示基本看不到。可接受：用户进门即在打字，提示已无用。
  （若用户不接受，见 proposal Q3 的备选 C：换回原生 `placeholder`。）

## 6. 为什么这样就稳

| 平台差异 | 旧方案 | 新方案 |
|----------|--------|--------|
| 原生行盒 16.5pt（iOS）vs 22pt（工具） | ✕ 按「输入框底边 −22」算，但输入框被 `min-height` 撑到 66，整行错位 | 单行时文字被居中在 `H/2`、✕ 被算到 `H − 22`；`H` 固定 44 → 两者同为 22。**行盒多高都不影响** |
| 输入框被撑高 | 撑高多少，✕ 就偏多少 | 撑高只会让 `H` 变大，而 `H` 由搜索栏 `min-height` 与输入框自身高度共同决定，不再有 `min-height + padding` 的叠加 |
| 多行 | 跟着虚高的框底走，偏差 = 虚高量 | ✕ 贴底边 −22，与末行只差 `(22 − 行盒)/2`，恒 ≤2.75pt，不随行数累积 |
| 占位符是 Web 层、文字是原生层 | 固定 `top: 11px`，行盒不等高即错位 | 两层都「垂直居中于同一个盒子」，自然重合 |
| 组合输入时原生层有字、数据层没字 | 占位符照旧渲染 → 重叠 | 聚焦即隐藏，与数据层解耦 |

## 7. 未采用的方案

| 方案 | 做法 | 否决理由 |
|------|------|----------|
| A2 纯 `align-items: center`（✕ 也居中） | 实现最简单 | 多行时 ✕ 停在文字块中间，用户 2026-12-04 明确否决（「保留贴在最后一行」） |
| B `bindlinechange` + 节点查询算 ✕ 的 `margin-top` | JS 量真实行盒，消除 iOS 那 2.75pt | 每次输入都要 `setData`，输入框会可见地跳一下；且引入运行时代码，与「零依赖、克隆即跑」相悖。留作后手 |
| C 换回原生 `placeholder` | 顺带解决组合重叠（原生层自己避让） | `#019` 已实测其贴内容区顶部、不响应 `line-height`（偏差 4px），并因此改成自绘；换回去等于开倒车 |
| D 换成 `input` 控件 | 单行天然对齐 | 放弃多行长文本（`maxlength=2000`、粘贴长句是既有能力） |
| E 只调魔法数（`margin-bottom: 24px`） | 按真机偏差补偿 | 换机型 / 换字号 / 换 iOS 版本即失效；虚高问题仍在 |
| F 用 `cover-view` 盖在 textarea 上 | 绕开原生层 | 违反 C-08（引入新组件体系），且不支持圆角/省略号 |
| G 定时器轮询猜组合状态 | 每 100ms 查一次 | 不可靠、耗性能、有闪烁风险 |

## 8. 影响面

| 文件 | 改动 |
|------|------|
| `pages/home/home.wxml` / `.wxss` / `.js` | 加属性 + 占位符包一层 + 焦点绑定；四处 CSS；`searchFocused` + 两个处理函数 + `onShow` 复位 |
| `pages/search-result/search-result.wxml` / `.wxss` / `.js` | 同上（吸顶态不受影响） |
| `pages/wordlist-add-search/wordlist-add-search.wxml` / `.wxss` / `.js` | 同上（`#016` 的自动聚焦不受影响） |
| `specs/capabilities/word-search/spec.md` | 验收时合并 AC-WS-21 / AC-WS-54 的改写 |

不改：`wordlist.wxml`（那里的搜索框是 `input`，不属本次范围）、任何接口与数据模型。

## 9. 回滚

逐项独立回滚：删 `disable-default-padding` 与两个焦点绑定、`.search-bar` 改回 `flex-end`、
`.search-clear` 删 `align-self`、`.search-input` 加回 `min-height: 44px`、
占位符改回固定 `top` 与「仅非空隐藏」、删掉 `searchFocused` 与两个处理函数。
互不依赖，可逐页回滚（首页 → 结果页 → 加词页）。

## 10. 验证

| 手段 | 覆盖 | 判定 |
|------|------|------|
| 开发者工具回归（`.jointest` 量测脚本） | AC-03 / AC-05 | 白条 60、✕ 中心 30、占位符中心 30，与改动前逐像素一致 |
| 长文本换行（工具） | AC-02 | 3 行以上：✕ 贴末行、不压字、不越界 |
| 焦点/失焦（工具） | AC-06 | 空态未聚焦→有提示；聚焦→提示消失；失焦且空→提示恢复 |
| iOS 真机截图 + 像素量测 | AC-01 / AC-02 / AC-04 / AC-06 | 白条 60±2、✕ 与文字中心差 ≤2pt、多行 ≤3pt、组合输入截图无重叠 |

> 真机量测沿用 `.jointest/ios-x/` 的脚本：用户提供截图 → 自动出四个数（白条高 / 输入框高 / 文字中心 / ✕ 中心）。

## 11. 残余风险

1. 若某版本 iOS 忽略 `disable-default-padding`：文字仍低 ~5pt，✕ 与文字一起偏（两者同源），
   观感从「差一整行」降到「整行略低」——满足 spec 的降级条款（≤5pt）。
2. 多行时 iOS 行盒与 CSS 行盒差 5.5pt → ✕ 相对末行有 ≤2.75pt 恒定偏差（已在 AC-02 的 ≤3pt 内）。
3. `box-sizing` 在原生组件上是否生效未验证——新方案不依赖它（高度由内容 + 对称内边距决定）。
4. 聚焦即隐藏提示，属于可见的交互变化；已写进 AC-06 与 proposal Q3，待用户确认。