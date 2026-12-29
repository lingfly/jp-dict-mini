// app.js
const config = require('./utils/config')

App({
  globalData: {
    token: null,
    userInfo: null,
    apiBaseUrl: config.apiBaseUrl, // API 基础地址（本地调试见 utils/config.local.js）
    reviewListChangedAt: 0, // 复习列表最近一次变更时间（有新词加入复习时更新），review-list 页据此判断是否需要重新拉取
    // #021 复习页「去添加单词」的一次性落点：'all' = 词单页下次显示时选中「全部」；消费后置 null
    wordlistLandingCategory: null
  },

  // 登录去重锁：缓存在进行的登录 Promise，避免并发重复登录
  _loginPromise: null,

  onLaunch() {
    console.log('小程序启动')

    // 尝试从缓存恢复登录状态
    this.restoreLoginState()

    // 如果没有登录，自动执行微信登录
    if (!this.isLoggedIn()) {
      this.autoWechatLogin()
    } else {
      // 已登录，更新 tabBar 复习角标
      this.updateReviewBadge()
    }
  },

  /**
   * 更新复习 tabBar 角标（显示今日需复习词数）
   */
  async updateReviewBadge() {
    try {
      const dataSource = require('./utils/fsrs/dataSource')
      const { formatBadgeText } = require('./utils/badge')
      const res = await dataSource.getLearningStatus()
      if (res.code === 200 && res.data.dueCount > 0) {
        wx.setTabBarBadge({
          index: 2,
          text: formatBadgeText(res.data.dueCount)
        })
      } else {
        wx.removeTabBarBadge({ index: 2 })
      }
    } catch (error) {
      console.error('更新复习角标失败:', error)
    }
  },

  /**
   * 等待登录完成（页面/请求在需要 token 前调用，避免未登录时发请求导致 401 重复登录）
   * @returns {Promise<void>}
   */
  waitForLogin() {
    if (this.isLoggedIn()) {
      return Promise.resolve()
    }
    // 有正在进行的登录则复用，否则启动一次
    return this._loginPromise || this.autoWechatLogin()
  },

  /**
   * 自动微信登录（静默登录）
   * 带并发去重锁：多次调用共享同一个 in-flight Promise，避免并发重复登录
   * @returns {Promise<void>}
   */
  autoWechatLogin() {
    if (this._loginPromise) {
      return this._loginPromise
    }
    this._loginPromise = this._doAutoLogin().finally(() => {
      this._loginPromise = null
    })
    return this._loginPromise
  },

  /**
   * 实际执行微信登录
   */
  async _doAutoLogin() {
    try {
      console.log('开始自动登录...')

      // 1. 获取微信登录 code
      const loginRes = await new Promise((resolve, reject) => {
        wx.login({
          success: resolve,
          fail: reject
        })
      })

      if (!loginRes.code) {
        console.error('获取微信 code 失败')
        return
      }

      console.log('获取微信 code 成功:', loginRes.code)

      // 2. 调用后端接口换取 token（不需要用户信息）
      const { authApi } = require('./utils/api')
      const res = await authApi.loginByWechat({
        code: loginRes.code
      })

      if (res.code === 200) {
        // 保存登录信息
        this.saveLoginInfo(res.data.token, res.data.userInfo)
        console.log('自动登录成功')

        // 更新复习角标
        this.updateReviewBadge()

        // 通知页面刷新
        if (this.loginSuccessCallback) {
          this.loginSuccessCallback()
        }
      } else {
        console.error('自动登录失败:', res.message)
      }
    } catch (error) {
      console.error('自动登录失败:', error)
    }
  },

  /**
   * 恢复登录状态
   */
  restoreLoginState() {
    const token = wx.getStorageSync('token')
    const userInfo = wx.getStorageSync('userInfo')

    if (token && userInfo) {
      this.globalData.token = token
      this.globalData.userInfo = userInfo
      console.log('登录状态已恢复')
      return true
    }
    return false
  },

  /**
   * 保存登录信息
   */
  saveLoginInfo(token, userInfo) {
    this.globalData.token = token
    this.globalData.userInfo = userInfo

    wx.setStorageSync('token', token)
    wx.setStorageSync('userInfo', userInfo)
    console.log('登录信息已保存')
  },

  /**
   * 清除登录信息
   */
  clearLoginInfo() {
    this.globalData.token = null
    this.globalData.userInfo = null

    wx.removeStorageSync('token')
    wx.removeStorageSync('userInfo')
    // #032 AC-15：退出登录清除本机学习配置缓存与内存同步状态，防止同机切号串配置
    const learningConfigSync = require('./utils/learningConfigSync')
    learningConfigSync.reset()
    console.log('登录信息已清除')
  },

  /**
   * 检查是否已登录
   */
  isLoggedIn() {
    return !!this.globalData.token
  },

  /**
   * 设置登录成功回调
   */
  setLoginSuccessCallback(callback) {
    this.loginSuccessCallback = callback
  }
})
