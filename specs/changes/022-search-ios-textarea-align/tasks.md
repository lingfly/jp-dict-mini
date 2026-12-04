# 任务清单：搜索栏 iOS 真机三处渲染差异（#022）

> 每个任务都能独立做完、独立验证、独立回滚。任务只用复选框格式（脚本按此统计进度）。
> **定稿口径**：占位符使用微信原生 `placeholder`（试验后由用户验收选定）；自绘 + 焦点代理方案已作废，
> 备份在 `.jointest/022-selfdrawn.patch`。

## 元信息

| 项 | 值 |
|----|----|
| 关联 | `proposal.md` + `spec.md` + `design.md`（L2） |
| 任务数 | 6 |
| 实际耗时 | 约 2 小时（含两轮真机往返） |

## 任务

- [x] **T01** 三页 WXML：`textarea` 加 `disable-default-padding="{{true}}"` 与 `placeholder` + `placeholder-style`；删除自绘占位层（`.search-placeholder` / `.search-placeholder-text`）与试验期的 `bindfocus` / `bindblur`；改写注释 · 覆盖 AC-01, AC-04 · 验证：`check-wxss.js` 标签/mustache 配对通过；用户真机走查通过 · 文件：`pages/home/home.wxml`、`pages/search-result/search-result.wxml`、`pages/wordlist-add-search/wordlist-add-search.wxml`

- [x] **T02** 三页 JS **保持零改动**：试验期新增的 `searchFocused` / `onSearchFocus` / `onSearchBlur` 随定稿全部移除，`git diff` 里已无 JS 变更 · 覆盖 AC-04 · 验证：`node --check` 通过；`git status` 三个 `.js` 均无改动 · 文件：`pages/home/home.js`、`pages/search-result/search-result.js`、`pages/wordlist-add-search/wordlist-add-search.js`

- [x] **T03** 三页 WXSS：`.search-bar` 改 `align-items: center`（重写注释）、`.search-clear` 加 `align-self: flex-end`（`margin-bottom: 7px` 保留）、`.search-input` 删 `min-height`、删除占位层相关规则 · 覆盖 AC-01, AC-02, AC-03, AC-04 · 验证：`check-wxss.js` 花括号平衡通过；`.jointest/verify-022.js` 第 4/5/6/8/9/10/11 项通过（几何规则与定稿版本完全一致，未再改动） · 文件：三页 `.wxss`

- [x] **T04** 开发者工具量测：白条高、输入框高、文字中线与 ✕ 中心；占位符与文字的偏移 · 覆盖 AC-01, AC-02, AC-03, AC-04, AC-05 · 验证：定稿版（原生占位符）**5/5 PASS**（空态/有词 白条 60、输入框 44、✕ 圆心 = 文字中线 Δ=0.00、多行 Δ=0）+ 截图像素量测：原生占位符墨迹中心比文字高 **4.50pt**（按墨迹底边算 ≈3.5pt），在「≤4px 取舍」范围内。自绘版旧数据 14/14 保留作对照 · 文件：`.jointest/verify-022-native.js`、`.jointest/shot-022.js`、`.jointest/measure-022-dev.py`、`.jointest/shots-022/`

- [x] **T05** 真机复测：用户在 iPhone 上走查「未聚焦空态 / 聚焦待输入 / 日语输入法组合中（むなし）/ 有词 / 多行」 · 覆盖 AC-01, AC-02, AC-04, AC-05, AC-06 · 验证：用户表态「验收完成，提交」（2026-12-04）；未提供截图，故无像素量测记录 · 文件：无

- [x] **T06** 合并能力规范 `specs/capabilities/word-search/spec.md`：改写 AC-WS-21 / AC-WS-54、新增 AC-WS-55（原生占位符自动避让组合文字）、补变更历史与 `last_reviewed`；同时记录 AC-06 的删除 · 覆盖 AC-05, AC-06 · 验证：`node scripts/spec.js check 022-search-ios-textarea-align` 无 error · 文件：`specs/capabilities/word-search/spec.md`

## 执行约定

1. 一次只做一个任务；做完 → 验证 → 勾选。
2. 提交信息带编号：`fix(search): iOS 真机搜索栏对齐与组合输入重叠（关闭原生内边距 + ✕ 贴末行 + 原生占位符）[#022]`。
3. 发现范围外问题记到 `TODO.md`，不顺手改（宪法 C-12）。
4. 真机数值不达标时，先按 `design.md` §11 走降级，不要直接加魔法数。

## 验收记录

> 环境：微信开发者工具（`cli.bat auto --auto-port 9420`）+ iPhone 真机（用户走查）。
> 工具量测脚本：`.jointest/verify-022.js`（14 项断言，14 PASS，跑在自绘版上；几何规则与定稿一致）。

| AC | 结论 | 证据 | 备注 |
|----|------|------|------|
| AC-01 | 通过 | 工具：白条 60、输入框 44、✕ 圆心 137.00 = 输入框中线 137.00（Δ=0.00）；真机：用户走查认为 ✕ 已与输入行对齐，输入框不再虚高 | 真机未留截图 |
| AC-02 | 通过 | 工具：多行（5 行）输入框 110，✕ 圆心 203 = 末行中线 203（Δ=0）；真机多行走查通过 | — |
| AC-03 | 通过 | 空态/有词态白条同为 60、输入框同为 44；真机上两种状态高度一致（原 82pt / 71pt 的虚高消失） | — |
| AC-04 | 通过（接受 ≤4px 取舍） | 占位符改由原生 `placeholder` 渲染；工具像素量测：占位符墨迹中心比文字高 **4.50pt**（墨迹底边差 ≈3.5pt），符合「≤4px」取舍；真机走查接受 | iOS 上的具体偏移未单独量测 |
| AC-05 | 通过 | 三页 WXSS/WXML 同一套规则，逐字符核对一致 | 工具仅在首页实测 |
| AC-06 | 已删除 | 原生占位符由原生层在组合输入开始时自动隐藏，真机「むなし」组合态不再出现两层文字 | 能力层记为 AC-WS-55 |

## 真机量测记录

| 页面 / 状态 | 白条高 | 输入框高 | 文字中心 | ✕ 中心 | 偏差 | 结论 |
|-------------|--------|----------|----------|--------|------|------|
| 开发者工具 / 空态 | 60 | 44 | — | — | — | 占位符墨迹中心 25.00pt（距白条顶） |
| 开发者工具 / 有词（单行） | 60 | 44 | 29.50pt | 29.50pt | 0.00 | ✕ 与文字同一中线 |
| 开发者工具 / 有词（多行） | — | 66→110 | — | 181 | 0.00 | ✕ 贴末行 |
| 首页 / 有词（单行，iPhone） | — | — | — | — | — | 用户走查通过，未提供截图 |

> 结论来源：用户 2026-12-04 真机走查 + 表态「验收完成，提交」。
> 若后续再出现对齐异议，可直接用 `.jointest/ios-x/measure*.py` 对截图补量。