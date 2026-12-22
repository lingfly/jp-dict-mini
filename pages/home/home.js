// pages/home/home.js
// #019 首页：只负责「输入关键词」与「最近查询」。
// 提交后把关键词交给 searchStage 暂存，跳转结果页（结果页自己查询，支持就地改词重查）。
// 结果列表与单词详情分别迁往 pages/search-result 与 pages/search-detail。
const recentSearch = require('../../utils/recentSearch')
const searchStage = require('../../utils/searchStage')

Page({
  data: {
    searchKeyword: '',
    // #019 驱动 textarea 的 focus：点 ✕ 清空后置 true 重新弹键盘
    searchFocus: false,
    statusBarHeight: 20,
    // #018 最近查询：[{ keyword, label }]；由 utils/recentSearch 统一维护（含初始 4 条落盘）
    recentSearches: []
  },

  async onLoad() {
    // 获取状态栏高度用于自定义导航栏（不依赖登录，立即执行）
    const windowInfo = wx.getWindowInfo()
    this.setData({ statusBarHeight: windowInfo.statusBarHeight || 20 })

    // #018 最近查询：本地数据，不依赖登录，立即渲染
    this.setData({ recentSearches: recentSearch.list() })

    // 等待登录完成：本页不再发需要 token 的请求，但保持与既有加载时序一致
    await getApp().waitForLogin()
  },

  onShow() {
    this._visible = true
    this._isInputFocused = false
    // #018 从结果页/词单内查词页切回时可能已有新记录，重新读一次保证同步（AC-10）
    // #019 AC-16：返回首页时输入框应为空，呈现「刚进入」的干净状态
    this.setData({ searchKeyword: '', searchFocus: false, recentSearches: recentSearch.list() })
  },

  onHide() {
    this._visible = false
    this.dismissKeyboard()
  },

  noop() {},

  onSearchInput(e) {
    this.setData({ searchKeyword: e.detail.value })
  },

  /** #028 实时跟踪输入框聚焦态，供 clearKeyword 区分键盘展开/收起两种路径 */
  onSearchFocus() {
    this._isInputFocused = true
  },

  onSearchBlur() {
    this._isInputFocused = false
    if (this.data.searchFocus) {
      this.setData({ searchFocus: false })
    }
  },

  /** #028 开启 hold-keyboard 后，点搜索栏外区域或提交时显式收起键盘 */
  dismissKeyboard() {
    if (!this._isInputFocused && !this.data.searchFocus) return
    this._isInputFocused = false
    if (this.data.searchFocus) {
      this.setData({ searchFocus: false })
    }
    wx.hideKeyboard()
  },

  /**
   * #019 / #028 清除输入
   * 只做两件事：清空关键词 + 保持/恢复输入焦点。不查、不清结果、不弹提示（AC-03 / AC-04）。
   * - 键盘已展开（_isInputFocused=true）：配合 hold-keyboard + catchtap，只清空文字、不动焦点，彻底避免先收起再弹出；
   * - 键盘已收起（_isInputFocused=false）：onSearchBlur 已即时将 searchFocus 归 false，直接置 true 立即拉起键盘，取消原 300ms 延迟。
   */
  clearKeyword() {
    if (this._isInputFocused) {
      this.setData({ searchKeyword: '' })
      return
    }
    if (this.data.searchFocus) {
      this.setData({ searchKeyword: '', searchFocus: false }, () => {
        wx.nextTick(() => {
          if (!this._unloaded) this.setData({ searchFocus: true })
        })
      })
      return
    }
    this.setData({ searchKeyword: '', searchFocus: true })
  },

  /**
   * #019 提交：只做「暂存 → 跳结果页 → 清空自己的输入框」。
   * 查询本身由结果页执行（结果页要支持就地改词重查，逻辑只放一处）。
   */
  async handleSearch() {
    const keyword = this.data.searchKeyword.trim()
    if (!keyword) {
      wx.showToast({
        title: '请输入查询内容',
        icon: 'none'
      })
      return
    }

    // 关键词经内存暂存传递：不进 URL（上限 2000 字符会被截断）
    const token = searchStage.stageQuery({ keyword, from: 'home' })
    if (!token) return

    if (this._navigating) return
    this._navigating = true
    this.dismissKeyboard()
    wx.navigateTo({
      url: `/pages/search-result/search-result?t=${token}`,
      complete: () => {
        this._navigating = false
        this._isInputFocused = false
        // AC-16：跳转后清空自己的输入框 —— 用户退回首页时看到「刚打开」的干净页面
        this.setData({ searchKeyword: '', searchFocus: false })
      }
    })
  },

  /** 点「最近查询」标签：用完整关键词直接跳结果页（AC-14 的完整值口径不变） */
  applySearch(e) {
    const keyword = e.currentTarget.dataset.keyword
    if (!keyword) return
    this.dismissKeyboard()
    this.setData({ searchKeyword: keyword })
    this.handleSearch()
  },

  onUnload() {
    this._unloaded = true
  }
})
