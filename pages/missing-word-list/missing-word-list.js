// pages/missing-word-list/missing-word-list.js
// #031 管理员未收录单词全站只读分页查看页
const { authApi, missingWordApi } = require('../../utils/api')
const { parsePageResponse, isNoPermissionError } = require('../../utils/missingWord')

const PAGE_SIZE = 10

Page({
  data: {
    // 0: 未处理, 1: 已处理
    activeStatus: 0,
    list: [],
    pageNum: 1,
    hasMore: false,
    loading: true,
    loadingMore: false,
    loadError: false,
    noPermission: false
  },

  async onLoad() {
    this._reqSeq = 0

    // C-05：需要 token 的请求先等登录完成
    await getApp().waitForLogin()

    const isAdmin = await this.verifyAdmin()
    if (!isAdmin) {
      this.setData({ noPermission: true, loading: false })
      wx.showToast({ title: '无权限访问', icon: 'none' })
      return
    }

    this.loadList(1)
  },

  async onPullDownRefresh() {
    if (this.data.noPermission) {
      wx.stopPullDownRefresh()
      return
    }
    try {
      await this.loadList(1)
    } finally {
      wx.stopPullDownRefresh()
    }
  },

  /** 校验当前用户是否管理员（复用 globalData → storage → authApi.getCurrentUser 口径） */
  async verifyAdmin() {
    const app = getApp()
    let userInfo = (app.globalData && app.globalData.userInfo) || wx.getStorageSync('userInfo')
    if (!userInfo || userInfo.userType == null) {
      try {
        const res = await authApi.getCurrentUser()
        if (res && res.code === 200 && res.data) {
          userInfo = res.data
          app.globalData.userInfo = userInfo
          wx.setStorageSync('userInfo', userInfo)
        }
      } catch (e) {
        // 请求失败时放行给业务接口裁决，避免把网络异常误判为无权限（C-06）
        console.error('获取当前用户信息失败，交由列表接口鉴权:', e)
        return true
      }
    }
    return !!(userInfo && userInfo.userType === 1)
  },

  switchTab(e) {
    const status = Number(e.currentTarget.dataset.status)
    if ((status !== 0 && status !== 1) || status === this.data.activeStatus) return

    this.setData({
      activeStatus: status,
      list: [],
      pageNum: 1,
      hasMore: false,
      loadError: false,
      loadingMore: false
    })
    this.loadList(1)
  },

  async loadList(pageNum = 1) {
    const seq = ++this._reqSeq
    const status = this.data.activeStatus
    const isFirstPage = pageNum === 1

    if (isFirstPage) {
      this.setData({ loading: true, loadError: false })
    } else {
      this.setData({ loadingMore: true })
    }

    try {
      const res = await missingWordApi.listAll(status, pageNum, PAGE_SIZE)
      if (seq !== this._reqSeq) return

      if (res && res.code === 200) {
        const { items, hasMore } = parsePageResponse(res.data, pageNum, PAGE_SIZE)
        const nextList = isFirstPage ? items : [...this.data.list, ...items]
        this.setData({
          list: nextList,
          pageNum,
          hasMore,
          loadError: false,
          noPermission: false
        })
        return
      }

      if (isNoPermissionError(res)) {
        this.setData({ noPermission: true, list: [], loadError: false })
        return
      }

      // 错误 Toast 已由 utils/request.js 统一提示，页面不叠加第二条（#001）
      if (isFirstPage && this.data.list.length === 0) {
        this.setData({ loadError: true })
      }
    } catch (error) {
      if (seq !== this._reqSeq) return
      console.error('加载全站未收录单词列表失败:', error)

      if (isNoPermissionError(error)) {
        this.setData({ noPermission: true, list: [], loadError: false })
        return
      }

      // 错误 Toast 已由 utils/request.js 统一提示，已有列表保留不清空（AC-13）
      if (isFirstPage && this.data.list.length === 0) {
        this.setData({ loadError: true })
      }
    } finally {
      if (seq === this._reqSeq) {
        if (isFirstPage) {
          this.setData({ loading: false })
        } else {
          this.setData({ loadingMore: false })
        }
      }
    }
  },

  loadMore() {
    if (this.data.loading || this.data.loadingMore || !this.data.hasMore) return
    this.loadList(this.data.pageNum + 1)
  },

  retryLoad() {
    this.loadList(1)
  },

  goBack() {
    wx.navigateBack({
      fail: () => {
        // 直达无上一页时回到我的页面（C-06）
        wx.switchTab({ url: '/pages/profile/profile' })
      }
    })
  }
})
