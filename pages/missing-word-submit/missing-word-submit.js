// pages/missing-word-submit/missing-word-submit.js
// #031 未收录单词提交表单页
const { missingWordApi } = require('../../utils/api')
const { normalizePrefillKeyword } = require('../../utils/missingWord')

const BACK_DELAY_MS = 1200

Page({
  data: {
    kanji: '',
    kana: '',
    remark: '',
    submitting: false,
    // 提交成功后保持禁用直至返回上一页，避免延迟期间重复点击
    submitted: false
  },

  onLoad(options) {
    let rawKeyword = ''
    if (options && options.keyword) {
      try {
        rawKeyword = decodeURIComponent(options.keyword)
      } catch (e) {
        // 含非法转义字符时安全降级使用原始字符串（C-06）
        console.warn('解码预填搜索词失败，降级使用原串:', e)
        rawKeyword = String(options.keyword)
      }
    }
    const prefill = normalizePrefillKeyword(rawKeyword)
    if (prefill) {
      this.setData({ kanji: prefill })
    }
  },

  onUnload() {
    this._unloaded = true
    if (this._backTimer) {
      clearTimeout(this._backTimer)
      this._backTimer = null
    }
  },

  onFieldInput(e) {
    const field = e.currentTarget.dataset.field
    if (!field) return
    this.setData({ [field]: e.detail.value })
  },

  async handleSubmit() {
    if (this.data.submitting || this.data.submitted) return

    const kanji = (this.data.kanji || '').trim()
    if (!kanji) {
      wx.showToast({ title: '请输入汉字', icon: 'none' })
      return
    }

    const kana = (this.data.kana || '').trim()
    const remark = (this.data.remark || '').trim()

    const payload = { kanji }
    if (kana) payload.kana = kana
    if (remark) payload.note = remark

    this.setData({ submitting: true })

    try {
      // C-05：需要 token 的请求先等登录完成
      await getApp().waitForLogin()

      const res = await missingWordApi.submit(payload)
      if (res && res.code === 200) {
        this.setData({ submitting: false, submitted: true })
        wx.showToast({ title: '提交成功', icon: 'success', duration: BACK_DELAY_MS })
        this._backTimer = setTimeout(() => {
          this._backTimer = null
          if (!this._unloaded) {
            wx.navigateBack()
          }
        }, BACK_DELAY_MS)
        return
      }

      // 业务非 200 已由 utils/request.js 统一 notifyOnce 提示，不叠加第二条 Toast；
      // 仅在响应体异常（缺少 code）时兜底提示
      if (!res || res.code === undefined) {
        wx.showToast({ title: '提交失败，请重试', icon: 'none' })
      }
      this.setData({ submitting: false })
    } catch (error) {
      console.error('提交未收录单词失败:', error)
      // RequestError 已由 utils/request.js 统一提示，不叠加第二条 Toast（#001）
      if (!(error && error.name === 'RequestError')) {
        wx.showToast({ title: '提交失败，请重试', icon: 'none' })
      }
      this.setData({ submitting: false })
    }
  }
})
