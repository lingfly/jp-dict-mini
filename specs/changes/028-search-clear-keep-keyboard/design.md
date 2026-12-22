# 技术设计：点击 ✕ 清空搜索框时保持键盘不收起再弹出（#028）

## 1. 架构与数据流

三处搜索页（`pages/home`、`pages/search-result`、`pages/wordlist-add-search`）采用完全一致的实时焦点同步方案：

```text
<textarea>
  hold-keyboard="{{true}}"
  focus="{{searchFocus}}"
  bindfocus="onSearchFocus"   ──▶ this._isInputFocused = true
  bindblur="onSearchBlur"     ──▶ this._isInputFocused = false; 若 searchFocus 为 true 同步置 false
  bindconfirm="handleSearch"  ──▶ 提交前收起键盘（dismissKeyboard）

<view class="search-bar" catchtap="noop">
  └── <view class="search-clear" catchtap="clearKeyword">
        ├── 分支 1：this._isInputFocused === true（键盘已展开）
        │     只清空 searchKeyword（及 searchFailed），完全不动 searchFocus
        │     → 配合 hold-keyboard + catchtap，键盘原地保持展开，0 闪动、不收起再弹出
        └── 分支 2：this._isInputFocused === false（键盘已收起）
              清空 searchKeyword（及 searchFailed）
              ├── 若 data.searchFocus === false（常态，onSearchBlur 已同步）
              │     同一次 setData 置 searchFocus: true → 0ms 立即拉起键盘（取消 300ms setTimeout）
              └── 若 data.searchFocus === true（兜底：系统拒绝聚焦但未触发 blur）
                    先置 searchFocus: false，回调 wx.nextTick 再置 searchFocus: true

外层页面容器 & 自定义导航栏（bindtap="dismissKeyboard"）
  └── 点搜索栏外空白区 / 最近查询 / 结果项 → 冒泡触发 dismissKeyboard()
        若已聚焦或 searchFocus 为 true，置 _isInputFocused=false、searchFocus=false 并调 wx.hideKeyboard()
```

## 2. 关键细节与边界

1. **`hold-keyboard="{{true}}"` 的副作用消除**：
   - 开启 `hold-keyboard` 后，点击页面非输入框区域时系统默认不收起键盘。
   - 在页面根容器（`.home-page` / `.add-search-page`）和 `.custom-nav` 上绑定 `bindtap="dismissKeyboard"`，同时在 `.search-bar` 上加 `catchtap="noop"` 防止点击搜索栏内部冒泡收起键盘。
   - 在 `handleSearch()`、`applySearch()`、`selectWord()`（词单内查词页进详情）及 `onHide()` 中显式同步收起键盘状态。
2. **为什么清除按钮用 `catchtap` 而非 `catchtouchend`**：
   - 开启 `hold-keyboard="{{true}}"` 后，`catchtap` 本身即可保持输入框不失焦，同时避免手指落在 `✕` 上滑动误触发清空，并阻止事件冒泡到页面根容器的 `dismissKeyboard`。
3. **保留词单内查词页进页自动聚焦（AC-WS-15）**：
   - `pages/wordlist-add-search` 的 `onReady()` 仍保留 300ms `_autoFocusTimer`（规避 iOS 页面转场丢焦点），但不再保留 `clearKeyword()` 的 `_searchFocusTimer`。
   - 若用户在进页 300ms 内就触发 `clearKeyword()` 或 `dismissKeyboard()`，提前清理 `_autoFocusTimer`。
4. **生命周期清理**：
   - `onUnload()` 置 `this._unloaded = true`，避免 `wx.nextTick` 兜底回调向已卸载页面调用 `setData`。

## 3. 影响文件清单

| 文件 | 变更内容 |
|------|----------|
| `pages/home/home.wxml` | 根容器与导航栏加 `bindtap="dismissKeyboard"`；`.search-bar` 加 `catchtap="noop"`；`<textarea>` 加 `hold-keyboard="{{true}}"`、`bindfocus="onSearchFocus"`、`bindblur="onSearchBlur"`；`.search-clear` 改 `catchtap="clearKeyword"` |
| `pages/home/home.js` | 增 `onSearchFocus` / `onSearchBlur` / `dismissKeyboard` / `noop`；重写 `clearKeyword` 去除 300ms 延迟并按实时聚焦态分流；`onShow`/`onHide`/`handleSearch`/`onUnload` 同步焦点状态 |
| `pages/search-result/search-result.wxml` | 同 `home.wxml` |
| `pages/search-result/search-result.js` | 同 `home.js`（同时 `clearKeyword` 清 `searchFailed: false`） |
| `pages/wordlist-add-search/wordlist-add-search.wxml` | 同 `home.wxml` |
| `pages/wordlist-add-search/wordlist-add-search.js` | 同 `search-result.js`，保留 `onReady` 的 `_autoFocusTimer` 并在 `clearKeyword`/`dismissKeyboard`/`onUnload` 清理；`openWordDetail` 同步收起键盘 |
| `specs/capabilities/word-search/spec.md` | 验收通过后同步更新 AC-WS-22 与变更历史 |

**不动**：`.wxss` 样式文件、`utils/*`、`app.json`、后端接口。

## 4. 回滚方案

本变更不涉及数据结构、本地存储格式或后端接口。如真机出现兼容异常，直接 `git revert` 对应提交即可完整回滚。
