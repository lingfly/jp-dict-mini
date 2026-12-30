// pages/search-detail/search-detail.js
// #019 查词详情页：结果页 → 本页。承接原首页的详情态（普通词典结果 / AI 查词结果两种）。
// 行为与改动前的首页详情完全一致；新增：返回回结果页、删除/覆盖后回写上一页、跨页队列失效通知。
const { wordApi, audioApi, wordlistApi, aiDictApi, aiAuditApi, authApi, userApi } = require('../../utils/api')
const groupSource = require('../../utils/wordlistGroup')
const dataSource = require('../../utils/fsrs/dataSource')
const searchStage = require('../../utils/searchStage')
const reviewQueueSignal = require('../../utils/reviewQueueSignal')
const learningConfigSync = require('../../utils/learningConfigSync')
const variantsUtil = require('../../utils/variants')

Page({
  data: {
    wordDetail: null,
    loading: true,
    expandedSense: [0],
    currentAudio: null,
    statusBarHeight: 20,
    collapseDefinitionOnQuery: false,
    // #033 / #034 异形表记按配置展示（0=不展示 / 1=仅展示常用 / 2=全量展示）
    variantDisplayMode: variantsUtil.DEFAULT_VARIANT_DISPLAY_MODE,
    variantItems: [],
    variantText: '',
    variantsOverflow: false,
    variantsExpanded: false,
    // 更多菜单
    showMenu: false,
    // #019 是否渲染「更多」按钮：AI 查词结果不渲染（AC-31）
    canShowMore: false,
    // #019 是否渲染「重新学习」：仅当该词在用户学习列表（fsrsCard 非空，AC-29）
    canReset: false,
    // 重置弹窗
    showResetConfirm: false,
    resetting: false,
    // 管理员
    isAdmin: false,
    // #018 覆盖
    overriding: false,
    canOverride: false,
    // 收藏 / AI 反馈
    favoriting: false,
    aiFeedbackDone: false,
    aiFeedbackType: '',
    // 加入词单弹层
    showJoin: false,
    joinLoading: false,
    joinSubmitting: false,
    joinLists: [],
    joinView: [],
    joinGroupsMap: {},
    joinExpanded: {},
    joinSel: [],
    joinHint: '',
    joinGoText: '确定',
    joinCanGo: false,
    joinOrigKeys: [],
    joinScrollInto: ''
  },

  async onLoad(options) {
    const windowInfo = wx.getWindowInfo()
    this.setData({ statusBarHeight: windowInfo.statusBarHeight || 20 })

    // #019 条目对象经内存暂存传递（不经 URL，避免长文本与嵌套结构问题）
    const staged = searchStage.takeItem(options && options.t)
    if (!staged || !staged.item) {
      // AC-23：暂存丢失/数据异常 → 提示并返回，不留白屏
      wx.showToast({ title: '单词信息已失效，请重新查询', icon: 'none' })
      setTimeout(() => wx.navigateBack(), 800)
      return
    }

    this._keyword = staged.keyword || ''
    this._resultIndex = staged.index != null ? staged.index : 0

    // 深拷贝避免引用问题，并确保数据结构完整（沿用首页做法）
    const wordDetail = JSON.parse(JSON.stringify(staged.item))
    wordDetail._resultIndex = this._resultIndex

    this.setData({ wordDetail })

    // 释义展开态与异形表记展示模式第一帧就要定下来，不能等网络：
    // 先用本机缓存（由 utils/learningConfigSync 统一维护）决定，缓存没有就按默认。
    this.setData({
      collapseDefinitionOnQuery: learningConfigSync.getCollapseOnQueryCache(),
      variantDisplayMode: learningConfigSync.getVariantDisplayModeCache()
    })
    this.applyDetailState(wordDetail)

    // C-05：需要 token 的请求先等登录完成（不阻塞上面的首帧渲染）
    await getApp().waitForLogin()

    this.checkAdmin()
    this.loadDefaultWordListId()
    // 配置异步校正：到达后若与缓存不一致再改展开态，转场期间已渲染完，用户无感
    this.loadCollapseConfig()
  },

  /**
   * 按详情对象推导依赖它的界面状态：
   * 释义展开、AI 反馈缓存、覆盖入口、更多菜单与「重新学习」的显隐。
   */
  applyDetailState(wordDetail) {
    const expandAll = !this.data.collapseDefinitionOnQuery
    const definitions = (wordDetail && wordDetail.definitions) || []
    const feedback = this.getCachedAiFeedback(wordDetail._logId, this._resultIndex)
    const variantView = variantsUtil.buildVariantView(wordDetail && wordDetail.variants, this.data.variantDisplayMode)
    const variantText = variantView.text

    this.setData({
      loading: false,
      expandedSense: expandAll ? definitions.map((_, i) => i) : [],
      variantItems: variantView.items,
      variantText,
      variantsOverflow: false,
      variantsExpanded: false,
      aiFeedbackDone: !!feedback,
      aiFeedbackType: feedback || '',
      canOverride: this.computeCanOverride(wordDetail),
      // AC-31：AI 结果不渲染「更多」
      canShowMore: !wordDetail._fromAi,
      // AC-29：不在学习列表（fsrsCard 为 null / 缺失）不渲染「重新学习」
      canReset: !wordDetail._fromAi && wordDetail.fsrsCard != null
    }, () => {
      this.measureVariantsOverflow(variantText)
    })
  },

  /** 测量「其他表记」单行溢出态（#033 AC-10） */
  measureVariantsOverflow(variantText) {
    variantsUtil.measureVariantsOverflow(this, variantText, (isOverflow) => {
      if (this.data.variantsOverflow !== isOverflow) {
        this.setData({ variantsOverflow: isOverflow })
      }
    })
  },

  /** 溢出时点击「其他表记」切换多行展开/收起（#033 AC-10） */
  toggleVariants() {
    if (!this.data.variantsOverflow) return
    this.setData({ variantsExpanded: !this.data.variantsExpanded })
  },

  /** 加载学习配置（#032 / #033：经 learningConfigSync 统一缓存与在途等待，失败保留最新本机缓存） */
  async loadCollapseConfig() {
    try {
      await learningConfigSync.waitPendingSave(['collapseOnQuery', 'variantDisplayMode'])
      if (this._unloaded) return
      const cachedCollapse = learningConfigSync.getCollapseOnQueryCache()
      const cachedVariantMode = learningConfigSync.getVariantDisplayModeCache()
      const cachePatch = {}
      if (cachedCollapse !== !!this.data.collapseDefinitionOnQuery) {
        const definitions = (this.data.wordDetail && this.data.wordDetail.definitions) || []
        cachePatch.collapseDefinitionOnQuery = cachedCollapse
        cachePatch.expandedSense = cachedCollapse ? [] : definitions.map((_, i) => i)
      }
      if (cachedVariantMode !== this.data.variantDisplayMode) {
        const variantView = variantsUtil.buildVariantView(
          this.data.wordDetail && this.data.wordDetail.variants,
          cachedVariantMode
        )
        cachePatch.variantDisplayMode = cachedVariantMode
        cachePatch.variantItems = variantView.items
        cachePatch.variantText = variantView.text
        cachePatch.variantsOverflow = false
        cachePatch.variantsExpanded = false
      }
      if (Object.keys(cachePatch).length > 0) {
        this.setData(cachePatch, () => {
          if (cachePatch.variantText !== undefined) {
            this.measureVariantsOverflow(cachePatch.variantText)
          }
        })
      }

      const res = await userApi.getLearningConfig()
      if (this._unloaded) return
      if (res && res.code === 200 && res.data) {
        const collapse = res.data.collapseDefinitionOnQuery === 1
        const nextVariantMode = variantsUtil.normalizeVariantDisplayMode(res.data.variantDisplayMode)
        // 落盘供下次进入时首帧直接用，避免闪烁
        learningConfigSync.applyServerConfig(res.data)
        const patch = {}
        if (collapse !== !!this.data.collapseDefinitionOnQuery) {
          const definitions = (this.data.wordDetail && this.data.wordDetail.definitions) || []
          patch.collapseDefinitionOnQuery = collapse
          patch.expandedSense = collapse ? [] : definitions.map((_, i) => i)
        }
        if (nextVariantMode !== this.data.variantDisplayMode) {
          const variantView = variantsUtil.buildVariantView(
            this.data.wordDetail && this.data.wordDetail.variants,
            nextVariantMode
          )
          patch.variantDisplayMode = nextVariantMode
          patch.variantItems = variantView.items
          patch.variantText = variantView.text
          patch.variantsOverflow = false
          patch.variantsExpanded = false
        }
        if (Object.keys(patch).length > 0) {
          this.setData(patch, () => {
            if (patch.variantText !== undefined) {
              this.measureVariantsOverflow(patch.variantText)
            }
          })
        }
      }
    } catch (e) {
      // 取不到配置就沿用最新本机缓存，不退回旧值、不阻塞详情展示（C-06 出口）
      console.error('加载学习配置失败:', e)
    }
  },

  /** 返回结果页（与系统返回等价） */
  goBack() {
    wx.navigateBack()
  },

  /** 切换更多菜单 */
  showCorrectionMenu() {
    this.setData({ showMenu: !this.data.showMenu })
  },

  /** #019 AC-39：点空白关闭菜单 */
  closeMenu() {
    this.setData({ showMenu: false })
  },

  /** 阻止弹层内容区域点击冒泡 */
  noop() {},

  /** #029 记录底层详情页滚动位置（纯实例字段、无 setData 开销），用于关闭弹层后防 iOS 跳顶还原 */
  onPageScroll(e) {
    if (!this.data.showJoin && !this.data.showResetConfirm) {
      this._pageScrollTop = e.scrollTop
    }
  },

  _restoreScrollPosition() {
    const saved = this._savedScrollTop || 0
    if (saved > 0) {
      wx.pageScrollTo({ scrollTop: saved, duration: 0 })
    }
  },

  /** 进入单词纠错页面 */
  goCorrection() {
    this.setData({ showMenu: false })
    const wordId = this.data.wordDetail && this.data.wordDetail.word && this.data.wordDetail.word.id
    if (!wordId) return
    wx.navigateTo({ url: `/pages/correction-word/correction-word?wordId=${wordId}` })
  },

  /** 进入释义纠错页面 */
  goDefinitionCorrection() {
    this.setData({ showMenu: false })
    const wordId = this.data.wordDetail && this.data.wordDetail.word && this.data.wordDetail.word.id
    if (!wordId) return
    wx.navigateTo({ url: `/pages/correction-definition/correction-definition?wordId=${wordId}` })
  },

  /** 判断是否为管理员（userType 缺失时主动拉取当前用户信息） */
  async checkAdmin() {
    const app = getApp()
    let userInfo = app.globalData.userInfo || wx.getStorageSync('userInfo')
    if (!userInfo || userInfo.userType == null) {
      try {
        const res = await authApi.getCurrentUser()
        if (res.code === 200 && res.data) {
          userInfo = res.data
          app.globalData.userInfo = userInfo
          wx.setStorageSync('userInfo', userInfo)
        }
      } catch (e) {
        console.error('获取用户信息失败:', e)
      }
    }
    const isAdmin = !!(userInfo && userInfo.userType === 1)
    this.setData({
      isAdmin,
      // 管理员身份晚到：按新身份重算覆盖入口
      canOverride: this.computeCanOverride(this.data.wordDetail, isAdmin)
    })
  },

  /**
   * #018 是否显示底部「覆盖」按钮（AC-17 / AC-19）
   * 四个条件全成立才显示：管理员 + 来自 AI + 有 logId + 后端标记词库已存在
   */
  computeCanOverride(wordDetail, isAdmin) {
    if (!wordDetail) return false
    const admin = (isAdmin === undefined) ? this.data.isAdmin : !!isAdmin
    if (!admin) return false
    if (!wordDetail._fromAi) return false
    if (!wordDetail._logId) return false
    return wordDetail.existingInDictionary === true
  },

  /* ===== #019 重新学习（仅普通词且在学习列表时可见） ===== */

  openResetConfirm() {
    this._savedScrollTop = this._pageScrollTop || 0
    this.setData({ showMenu: false, showResetConfirm: true })
  },

  cancelReset() {
    this.setData({ showResetConfirm: false }, () => {
      this._restoreScrollPosition()
    })
  },

  async confirmReset() {
    if (this.data.resetting) return
    const detail = this.data.wordDetail
    const wordId = detail && detail.word && detail.word.id
    if (!wordId) {
      wx.showToast({ title: '单词信息缺失', icon: 'none' })
      return
    }

    // expectedEpoch 来自详情回填的 fsrsCard（注册 onLoad 时已由后端带回）
    const fsrsCard = detail.fsrsCard
    const expectedEpoch = fsrsCard && fsrsCard.epoch != null ? fsrsCard.epoch : 0

    this.setData({ resetting: true })
    try {
      await getApp().waitForLogin()
      const res = await dataSource.resetCard(wordId, expectedEpoch)

      if (res && res.code === 200) {
        this.setData({ showResetConfirm: false })
        wx.showToast({ title: '已重置，将从头开始', icon: 'none' })
        // #019 AC-46：重置成功 → 通知复习页它的队列已过期
        reviewQueueSignal.markChanged()
        // 重拉详情，让 fsrsCard / 学习状态回到最新
        await this.reloadDetail(wordId)
        return
      }

      // 失败分支：3001 该词不在学习列表 / 3008 轮次已变化 / 2005 参数不合法
      this.setData({ showResetConfirm: false })
      wx.showToast({ title: (res && res.message) || '重新学习失败，请重试', icon: 'none' })
    } catch (error) {
      console.error('重新学习失败:', error)
      this.setData({ showResetConfirm: false })
    } finally {
      this.setData({ resetting: false })
    }
  },

  /** 按 wordId 重新拉详情（重置后用，保留 AI 溯源信息） */
  async reloadDetail(wordId) {
    try {
      const res = await wordApi.getDetail(wordId)
      if (!res || res.code !== 200 || !res.data) return
      const detail = res.data
      detail._resultIndex = this._resultIndex
      detail.isFavorited = this.data.wordDetail ? this.data.wordDetail.isFavorited : false
      this.setData({ wordDetail: detail })
      this.applyDetailState(detail)
    } catch (e) {
      console.error('重新加载详情失败:', e)
    }
  },

  /* ===== 删除（仅管理员） ===== */

  deleteWord() {
    this.setData({ showMenu: false })
    const wordId = this.data.wordDetail && this.data.wordDetail.word && this.data.wordDetail.word.id
    if (!wordId) return
    wx.showModal({
      title: '删除单词',
      content: '确定要删除该单词及其所有关联数据吗？此操作不可恢复。',
      confirmText: '删除',
      confirmColor: '#E64340',
      success: async (res) => {
        if (!res.confirm) return
        wx.showLoading({ title: '删除中...', mask: true })
        try {
          const result = await wordApi.remove(wordId)
          wx.hideLoading()
          if (result.code === 200) {
            wx.showToast({ title: '删除成功', icon: 'success' })
            // #019 AC-46：删除成功 → 复习队列失效
            reviewQueueSignal.markChanged()
            // AC-25 / AC-41：先把"该条移除 + 总数减 1"回写上一页，再返回
            this.notifyResultPage({ removed: true, id: wordId })
            setTimeout(() => wx.navigateBack(), 800)
          } else {
            wx.showToast({ title: result.message || '删除失败', icon: 'none' })
          }
        } catch (e) {
          wx.hideLoading()
          console.error('删除单词失败:', e)
          wx.showToast({ title: '删除失败', icon: 'none' })
        }
      }
    })
  },

  /* ===== #018 覆盖（仅管理员，AI 结果且词库已存在） ===== */

  overrideWord() {
    if (this.data.overriding) return
    const wordDetail = this.data.wordDetail
    if (!wordDetail || !wordDetail._logId) return
    if (!this.data.canOverride) return

    const logId = wordDetail._logId
    const selectedIndex = Number(wordDetail._resultIndex)

    wx.showModal({
      title: '确认覆盖',
      content: '此操作将删除已存在单词的所有释义和例句，并用当前AI生成的数据替换。确定要继续吗？',
      confirmText: '确定覆盖',
      cancelText: '取消',
      success: (res) => {
        if (!res.confirm) return
        this.doOverride(logId, selectedIndex)
      }
    })
  },

  async doOverride(logId, selectedIndex) {
    this.setData({ overriding: true })
    wx.showLoading({ title: '处理中...', mask: true })
    try {
      const res = await aiAuditApi.approveOverride({ logId, selectedIndex })
      wx.hideLoading()
      if (res.code === 200) {
        wx.showToast({ title: '已覆盖', icon: 'success' })
        await this.reloadDetailAfterOverride()
      }
    } catch (error) {
      // 请求层已统一 toast 后端 message，这里不重复弹（AC-22），只留日志出口（C-06）
      wx.hideLoading()
      console.error('覆盖失败:', error)
    } finally {
      this.setData({ overriding: false })
    }
  },

  /**
   * #018 覆盖成功后刷新内容（AC-21）
   * AI 结果的 word.id 为 null，只能按 kanji + kana 重新查一次搜索拿库里的 id。
   */
  async reloadDetailAfterOverride() {
    const wordDetail = this.data.wordDetail
    if (!wordDetail || !wordDetail.word) return
    const keyword = wordDetail.word.kanji || wordDetail.word.kana
    if (!keyword) return

    try {
      const res = await wordApi.search(keyword, 1, 20)
      if (res.code !== 200 || !res.data || !res.data.data || res.data.data.length === 0) return

      const processed = this.processSearchResults(res.data.data)
      const targetKanji = wordDetail.word.kanji || ''
      const targetKana = wordDetail.word.kana || ''
      const matched = processed.find(item => {
        const w = item.word || {}
        return (w.kanji || '') === targetKanji && (w.kana || '') === targetKana
      }) || processed[0]

      const newDetail = JSON.parse(JSON.stringify(matched))
      newDetail._fromAi = wordDetail._fromAi
      newDetail._logId = wordDetail._logId
      newDetail._resultIndex = wordDetail._resultIndex

      this.setData({ wordDetail: newDetail })
      this.applyDetailState(newDetail)

      // #019 AC-24：回写上一页（结果列表里同一条换成覆盖后的内容）
      const updated = JSON.parse(JSON.stringify(matched))
      if (this.data.wordDetail && this.data.wordDetail._fromAi) {
        updated._fromAi = wordDetail._fromAi
        updated._logId = wordDetail._logId
        updated._resultIndex = wordDetail._resultIndex
      }
      this.notifyResultPage({ item: updated })
    } catch (e) {
      // 刷新失败不影响"已覆盖"的既成事实：详情保留旧内容
      console.error('覆盖后刷新详情失败:', e)
    }
  },

  /**
   * #019 回写上一页（结果页）：删除时移除该条并让总数减 1，覆盖时替换该条。
   * 上一页实例不存在时降级（仅记日志，下次重查即最新）。
   */
  notifyResultPage(payload) {
    try {
      const pages = getCurrentPages()
      const prev = pages.length > 1 ? pages[pages.length - 2] : null
      if (prev && typeof prev.applyDetailChange === 'function') {
        prev.applyDetailChange({
          id: payload.id,
          index: this._resultIndex,
          removed: !!payload.removed,
          item: payload.item || null
        })
      }
    } catch (e) {
      console.error('回写结果页失败:', e)
    }
  },

  /* ===== 收藏 ===== */

  async loadDefaultWordListId() {
    const cached = wx.getStorageSync('defaultWordListId')
    if (cached) {
      this._defaultWordListId = cached
      return
    }
    try {
      const res = await wordlistApi.getDefault()
      if (res.code === 200 && res.data && res.data.id) {
        this._defaultWordListId = res.data.id
        wx.setStorageSync('defaultWordListId', res.data.id)
      }
    } catch (e) {
      console.error('获取默认词单失败:', e)
    }
  },

  async addToReview() {
    if (!this.data.wordDetail) return
    if (this.data.favoriting) return
    const wordId = this.data.wordDetail.word.id
    if (!wordId) {
      wx.showToast({ title: '单词信息异常', icon: 'none' })
      return
    }

    this.setData({ favoriting: true })

    try {
      if (!this._defaultWordListId) {
        await this.loadDefaultWordListId()
      }
      const wordListId = this._defaultWordListId
      if (!wordListId) {
        wx.showToast({ title: '操作失败，请重试', icon: 'none' })
        return
      }

      const isFavorited = this.data.wordDetail.isFavorited
      const apiCall = isFavorited
        ? wordlistApi.unfavorite(wordId, wordListId)
        : wordlistApi.favorite(wordId, wordListId)

      wx.showLoading({ title: isFavorited ? '取消收藏中...' : '收藏中...', mask: true })
      const res = await apiCall
      wx.hideLoading()
      if (res.code === 200) {
        wx.showToast({ title: isFavorited ? '已取消收藏' : '收藏成功', icon: 'success' })
        this.setData({ 'wordDetail.isFavorited': !isFavorited })
      } else {
        wx.showToast({ title: res.message || '操作失败', icon: 'none' })
      }
    } catch (error) {
      wx.hideLoading()
      console.error('操作失败:', error)
      wx.showToast({ title: '操作失败', icon: 'none' })
    } finally {
      this.setData({ favoriting: false })
    }
  },

  /* ===== AI 反馈 ===== */

  _aiFeedbackKey(logId, index) {
    return `ai_feedback_${logId}_${index}`
  },

  getCachedAiFeedback(logId, index) {
    if (!logId) return ''
    try {
      return wx.getStorageSync(this._aiFeedbackKey(logId, index)) || ''
    } catch (e) {
      console.error('读取 AI 反馈缓存失败:', e)
      return ''
    }
  },

  setCachedAiFeedback(logId, index, type) {
    if (!logId) return
    try {
      wx.setStorageSync(this._aiFeedbackKey(logId, index), type)
    } catch (e) {
      console.error('写入 AI 反馈缓存失败:', e)
    }
  },

  async aiMarkIncorrect() {
    if (this.data.aiFeedbackDone) return
    const wordDetail = this.data.wordDetail
    const logId = wordDetail._logId
    const selectedIndex = wordDetail._resultIndex
    if (!logId) return

    this.setData({ aiFeedbackDone: true })
    wx.showLoading({ title: '提交中...' })
    try {
      const res = await aiDictApi.markIncorrect(logId)
      wx.hideLoading()
      if (res.code === 200) {
        this.setData({ aiFeedbackType: 'incorrect' })
        this.setCachedAiFeedback(logId, selectedIndex, 'incorrect')
        wx.showToast({ title: '已反馈', icon: 'success' })
      } else {
        this.setData({ aiFeedbackDone: false })
        wx.showToast({ title: res.message || '反馈失败', icon: 'none' })
      }
    } catch (error) {
      wx.hideLoading()
      this.setData({ aiFeedbackDone: false })
      console.error('反馈失败:', error)
      wx.showToast({ title: '反馈失败', icon: 'none' })
    }
  },

  async aiMarkCorrect() {
    if (this.data.aiFeedbackDone) return
    const wordDetail = this.data.wordDetail
    const logId = wordDetail._logId
    const selectedIndex = wordDetail._resultIndex
    if (!logId) return

    this.setData({ aiFeedbackDone: true })
    wx.showLoading({ title: '提交中...' })
    try {
      const res = await aiDictApi.markCorrect(logId, selectedIndex)
      wx.hideLoading()
      if (res.code === 200) {
        this.setData({ aiFeedbackType: 'correct' })
        this.setCachedAiFeedback(logId, selectedIndex, 'correct')
        wx.showToast({ title: '已加入审核，审核通过后会加入词库及默认收藏夹', icon: 'none', duration: 2000 })
      } else {
        this.setData({ aiFeedbackDone: false })
        wx.showToast({ title: res.message || '操作失败', icon: 'none' })
      }
    } catch (error) {
      wx.hideLoading()
      this.setData({ aiFeedbackDone: false })
      console.error('反馈失败:', error)
      wx.showToast({ title: '操作失败', icon: 'none' })
    }
  },

  /* ===== 义项折叠 / 音频 ===== */

  toggleSense(e) {
    const index = parseInt(e.currentTarget.dataset.index)
    let expanded = [...this.data.expandedSense]
    const idx = expanded.indexOf(index)
    if (idx > -1) {
      expanded.splice(idx, 1)
    } else {
      expanded.push(index)
    }
    this.setData({ expandedSense: expanded })
  },

  async playAudio(e) {
    const audioId = e.currentTarget.dataset.audioId

    if (this.data.currentAudio) {
      this.data.currentAudio.stop()
    }

    const cacheKey = `audio_${audioId}`
    let base64Data = null

    try {
      base64Data = wx.getStorageSync(cacheKey)
    } catch (err) {
      console.log('读取音频缓存失败:', err)
    }

    if (base64Data) {
      this._playBase64Audio(base64Data)
      return
    }

    try {
      wx.showLoading({ title: '加载中...' })
      const res = await audioApi.getBase64(audioId)
      wx.hideLoading()
      if (res.code === 200 && res.data) {
        try {
          wx.setStorageSync(cacheKey, res.data)
        } catch (err) {
          console.log('写入音频缓存失败:', err)
        }
        this._playBase64Audio(res.data)
      }
    } catch (error) {
      wx.hideLoading()
      console.error('播放音频失败:', error)
      wx.showToast({ title: '播放失败', icon: 'none' })
    }
  },

  _playBase64Audio(base64Data) {
    const innerAudioContext = wx.createInnerAudioContext()
    innerAudioContext.src = `data:audio/mpeg;base64,${base64Data}`

    innerAudioContext.onError((err) => {
      console.error('播放失败:', err)
      wx.showToast({ title: '播放失败', icon: 'none' })
    })

    innerAudioContext.onEnded(() => {
      this.setData({ currentAudio: null })
    })

    innerAudioContext.play()
    this.setData({ currentAudio: innerAudioContext })
  },

  /* ===== 加入词单 ===== */

  getWordId() {
    return this.data.wordDetail && this.data.wordDetail.word
      ? String(this.data.wordDetail.word.id)
      : ''
  },

  async openJoin() {
    const wordId = this.getWordId()
    if (!wordId) {
      wx.showToast({ title: '单词信息缺失', icon: 'none' })
      return
    }
    this._savedScrollTop = this._pageScrollTop || 0
    this.setData({ showJoin: true, joinLoading: true, joinScrollInto: '' })
    this._targetWordListId = null
    this._targetGroupId = null
    try {
      const res = await groupSource.fetchJoinLists(wordId)
      if (res.code === 200) {
        const lists = res.data || []

        const groupsMap = {}
        lists.forEach(w => { groupsMap[w.id] = w.groups || [] })

        const origKeys = lists.filter(w => w.containsWord).map(w => {
          const inGroup = (w.groups || []).find(g => g.containsWord)
          return inGroup ? ('g:' + inGroup.id) : ('w:' + w.id)
        })

        const joinExpanded = {}
        lists.forEach(w => {
          const joinedInGroup = w.containsWord && (w.groups || []).some(g => g.containsWord)
          const lastInGroup = w.lastJoinedGroupId != null
          if (joinedInGroup || lastInGroup) {
            joinExpanded[w.id] = true
          }
        })

        let targetWordListId = null
        let targetGroupId = null

        let target = lists.find(w => w.isLastJoined && w.containsWord)
        if (!target) target = lists.find(w => w.isLastJoined)
        if (!target) target = lists.find(w => w.containsWord)

        if (target) {
          targetWordListId = target.id
          if (target.containsWord) {
            const joinedGroup = (target.groups || []).find(g => g.containsWord)
            targetGroupId = joinedGroup ? joinedGroup.id : null
          } else {
            targetGroupId = target.lastJoinedGroupId || null
          }
        }
        this._targetWordListId = targetWordListId
        this._targetGroupId = targetGroupId

        this.setData({
          joinLists: lists,
          joinSel: origKeys.slice(),
          joinOrigKeys: origKeys,
          joinExpanded,
          joinGroupsMap: groupsMap
        })
      } else {
        wx.showToast({ title: res.message || '获取词单失败', icon: 'none' })
        this.setData({ showJoin: false }, () => this._restoreScrollPosition())
      }
    } catch (e) {
      console.error('打开加入词单失败:', e)
      wx.showToast({ title: '获取词单失败', icon: 'none' })
      this.setData({ showJoin: false }, () => this._restoreScrollPosition())
    } finally {
      this.setData({ joinLoading: false })
      this.buildJoinView()
      if (this._targetWordListId) {
        const wid = this._targetWordListId
        const gid = this._targetGroupId
        setTimeout(() => {
          this.setData({ joinScrollInto: 'jlw-' + wid })
          if (gid) {
            setTimeout(() => this.setData({ joinScrollInto: 'jlg-' + gid }), 60)
          }
        }, 30)
      }
    }
  },

  onJoinExpand(e) {
    const wordListId = e.currentTarget.dataset.id
    const expanded = { ...this.data.joinExpanded }
    if (expanded[wordListId]) {
      delete expanded[wordListId]
    } else {
      expanded[wordListId] = true
    }
    this.setData({ joinExpanded: expanded })
    this.buildJoinView()
  },

  joinWordListIdOfKey(key) {
    if (key.slice(0, 2) === 'w:') return key.slice(2)
    if (key.slice(0, 2) === 'g:') {
      const gid = key.slice(2)
      const map = this.data.joinGroupsMap
      for (const wid in map) {
        if (map[wid].some(g => g.id === gid)) return wid
      }
    }
    return null
  },

  onJoinTap(e) {
    const key = e.currentTarget.dataset.key
    if (!key) return
    const wid = this.joinWordListIdOfKey(key)
    let sel = this.data.joinSel.slice()

    if (sel.indexOf(key) > -1) {
      sel = sel.filter(k => k !== key)
    } else {
      sel = sel.filter(k => this.joinWordListIdOfKey(k) !== wid)
      sel.push(key)
    }
    this.setData({ joinSel: sel })
    this.buildJoinView()
  },

  buildJoinView() {
    const sel = this.data.joinSel
    const origKeys = this.data.joinOrigKeys
    const lists = this.data.joinLists
    const groupsMap = this.data.joinGroupsMap
    const expanded = this.data.joinExpanded

    const selSet = {}
    sel.forEach(k => { selSet[k] = true })
    const origSet = {}
    origKeys.forEach(k => { origSet[k] = true })

    const joinView = lists.map(wl => {
      const loaded = groupsMap[wl.id] || []
      const groups = expanded[wl.id] ? loaded.map(g => ({
        id: g.id,
        name: g.name,
        color: g.color,
        selected: !!selSet['g:' + g.id],
        isOrig: !!origSet['g:' + g.id],
        lastJoined: !!(wl.lastJoinedGroupId && String(g.id) === String(wl.lastJoinedGroupId))
      })) : []
      return {
        id: wl.id,
        name: wl.name,
        wordCount: wl.wordCount,
        selected: !!selSet['w:' + wl.id],
        isOrig: !!origSet['w:' + wl.id],
        lastJoined: !!wl.isLastJoined && wl.lastJoinedGroupId == null,
        expanded: !!expanded[wl.id],
        hasGroups: loaded.length > 0,
        groups
      }
    })

    const hasChange = sel.length !== origKeys.length || sel.some(k => !origSet[k])

    this.setData({
      joinView,
      joinHint: `加入 ${sel.length} 个词单`,
      joinCanGo: hasChange,
      joinGoText: '确定'
    })
  },

  closeJoin() {
    this._targetWordListId = null
    this._targetGroupId = null
    this.setData({ showJoin: false, joinScrollInto: '' }, () => {
      this._restoreScrollPosition()
    })
  },

  async confirmJoin() {
    if (this.data.joinSubmitting) return
    if (!this.data.joinCanGo) return
    const wordId = this.getWordId()

    const targets = this.data.joinSel.map(key => {
      const wid = this.joinWordListIdOfKey(key)
      const groupId = key.slice(0, 2) === 'g:' ? key.slice(2) : null
      return { wordListId: wid, groupId }
    }).filter(t => t.wordListId)

    this.setData({ joinSubmitting: true })
    wx.showLoading({ title: '加入中...', mask: true })
    try {
      const res = await groupSource.updateRelations(wordId, targets)
      wx.hideLoading()
      if (res.code === 200) {
        this.setData({ showJoin: false }, () => {
          this._restoreScrollPosition()
        })
        wx.showToast({ title: '已更新词单', icon: 'success' })
      } else {
        wx.showToast({ title: res.message || '加入失败', icon: 'none' })
      }
    } catch (e) {
      wx.hideLoading()
      console.error('加入词单失败:', e)
      wx.showToast({ title: '加入失败', icon: 'none' })
    } finally {
      this.setData({ joinSubmitting: false })
    }
  },

  /* ===== 搜索结果预处理（覆盖后重查需要，逻辑同结果页） ===== */

  processSearchResults(data) {
    return data.map((item, idx) => {
      const word = item.word
      const matchType = item.matchType
      const matchContent = item.matchContent || ''

      let kanjiSegments = [{ text: word.kanji || '', highlight: false }]
      let kanaSegments = [{ text: word.kana || '', highlight: false }]
      let definitions = [...(item.definitions || [])]
      let summaryDef = definitions[0]

      if (matchType === 'definition') {
        const matchedDef = definitions.find(d =>
          d.definitionCn && d.definitionCn.includes(matchContent)
        )
        if (matchedDef) {
          summaryDef = {
            ...matchedDef,
            _highlightedCn: this.buildPrefixHighlightSegments(matchedDef.definitionCn || '', matchContent)
          }
        }
        definitions = definitions.map(d => ({
          ...d,
          _highlightedCn: [{ text: d.definitionCn || '', highlight: false }]
        }))
      } else {
        if (matchContent) {
          kanjiSegments = this.buildPrefixHighlightSegments(word.kanji || '', matchContent)
          kanaSegments = this.buildPrefixHighlightSegments(word.kana || '', matchContent)
        }
        definitions = definitions.map(d => ({
          ...d,
          _highlightedCn: [{ text: d.definitionCn || '', highlight: false }]
        }))
        summaryDef = definitions[0]
      }

      return {
        ...item,
        id: (word && word.id != null) ? word.id : (item.id != null ? item.id : idx),
        word,
        definitions,
        _kanjiSegments: kanjiSegments,
        _kanaSegments: kanaSegments,
        _summaryDef: summaryDef
      }
    })
  },

  buildPrefixHighlightSegments(text, matchContent) {
    if (!text || !matchContent) return [{ text: text || '', highlight: false }]

    let bestMatchPos = -1
    let bestMatchLength = 0

    for (let startPos = 0; startPos < text.length; startPos++) {
      let matchedLength = 0
      const minLength = Math.min(text.length - startPos, matchContent.length)
      for (let i = 0; i < minLength; i++) {
        if (text[startPos + i] === matchContent[i]) {
          matchedLength++
        } else {
          break
        }
      }
      if (matchedLength > bestMatchLength) {
        bestMatchLength = matchedLength
        bestMatchPos = startPos
      }
    }

    if (bestMatchLength > 0 && bestMatchPos >= 0) {
      const segments = []
      if (bestMatchPos > 0) {
        segments.push({ text: text.substring(0, bestMatchPos), highlight: false })
      }
      segments.push({
        text: text.substring(bestMatchPos, bestMatchPos + bestMatchLength),
        highlight: true
      })
      if (bestMatchPos + bestMatchLength < text.length) {
        segments.push({
          text: text.substring(bestMatchPos + bestMatchLength),
          highlight: false
        })
      }
      return segments
    }

    return [{ text, highlight: false }]
  },

  onUnload() {
    this._unloaded = true
    if (this.data.currentAudio) {
      this.data.currentAudio.stop()
      this.data.currentAudio.destroy()
    }
  }
})
