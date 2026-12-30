// pages/review-list/review-list.js
const { wordApi, userApi, authApi, reviewApi } = require('../../utils/api')
const fsrs = require('../../utils/fsrs/fsrs')
const dataSource = require('../../utils/fsrs/dataSource')
const { formatBadgeText } = require('../../utils/badge')
const { createReviewTimer } = require('../../utils/reviewTimer')
// #019 跨页队列失效信号：别处删除/重置后，本页 onShow 据此静默重拉队列
const reviewQueueSignal = require('../../utils/reviewQueueSignal')
// #032 / #033 跨页学习配置同步与异形表记过滤/溢出测量
const learningConfigSync = require('../../utils/learningConfigSync')
const variantsUtil = require('../../utils/variants')

// 单词详情批量预取大小：避免复习时逐词查询详情，按批一次拉取
const WORD_DETAIL_BATCH_SIZE = 20

Page({
  data: {
    loading: false,
    loadError: '',
    submitError: '',      // 提交失败提示（失败后停留当前卡片）
    firstResponseTime: 0, // 首次评分耗时；重试时沿用，避免把等待算进去
    pendingRequestId: '', // #013 AC-19：本次评分动作的幂等 ID；重试复用，成功/换卡后清空
    showAnswer: false,
    currentWord: null,
    wordDetail: null, // 完整单词详情（含 definitions/examples）
    expandedSense: [], // 展开的义项索引
    wordType: '',
    hint: '',
    dueCount: 0,
    /* ===== #019 AC-33：复习页「更多」只剩 纠错两项 + 管理员删除；不再有「重新学习」 ===== */
    showMenu: false,
    deleting: false,
    // #019 AC-33：「删除单词」仅管理员可见
    isAdmin: false,
    // 响应计时不在 data：由 this.timer 持有（utils/reviewTimer.js），生命周期切换不触发 setData
    collapseDefinitionOnReview: false,
    // #033 / #034 异形表记按配置展示（仅答案阶段渲染，问题阶段不展示）
    variantDisplayMode: variantsUtil.DEFAULT_VARIANT_DISPLAY_MODE,
    variantItems: [],
    variantText: '',
    variantsOverflow: false,
    variantsExpanded: false,
    ratingPreviews: [], // 四级评分对应的下次复习时间
    todayView: null, // 今日复习详情（#008）：null = 尚未就绪
    todayLoading: false, // 今日详情取数中：用「加载中...」占位，避免闪旧完成页（#008 AC-12）
    // #021 是否已开始学习：null = 未知（未判定/失败） / false = 未开始（展示引导卡） / true = 已开始
    learningStarted: null
  },

  // 本地 FSRS 队列调度状态
  queue: [], // [{ wordId, type, fsrsCard, word }]
  queueIndex: 0, // 当前指针
  initialTotal: 0, // 初始队列长度（当天应复习卡片数）
  completedCount: 0, // 已毕业（移出队列）卡片数
  wordDetailCache: {}, // 单词详情缓存 { wordId: WordDetailResponse }，按批预取复用

  onLoad() {
    this.timer = createReviewTimer()
    // 参数未就绪前不展示可评分卡片：先占住 loading，避免闪现"今日已完成"（#004 AC-02 / AC-04）
    this._booting = true
    this.setData({
      loading: true,
      variantDisplayMode: learningConfigSync.getVariantDisplayModeCache()
    })
    // #019 AC-33：「删除单词」仅管理员可见，与 bootstrap 并行，不阻塞出卡
    this.checkAdmin()
    this.bootstrap()
  },

  /** #019 判断当前用户是否管理员（删除入口的必要条件；与查词详情页同一取值顺序） */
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
    this.setData({ isAdmin: !!(userInfo && userInfo.userType === 1) })
  },

  onShow() {
    this._isShown = true
    // 从其他页面 / 后台回来：恢复计时，离开期间不计入响应时间（#003 AC-02）
    if (this.timer) this.timer.resume()

    // #032 / #033：先增量同步学习配置（带 !_booting 守卫，且早于队列失效重拉，确保新卡即用最新配置）；
    // 若从设置页快速返回时仍有在途保存，待落定且本页仍在展示时再补同步一次，消除弱网竞态。
    if (!this._booting) {
      this.syncConfigOnShow()
      const reviewConfigKeys = ['collapseOnReview', 'variantDisplayMode', 'fsrsConfig']
      if (learningConfigSync.hasPendingSave(reviewConfigKeys)) {
        learningConfigSync.waitPendingSave(reviewConfigKeys).then(() => {
          if (this._isShown && !this._unloaded && !this._booting) {
            this.syncConfigOnShow()
          }
        })
      }
    }

    // #019 AC-47 / AC-48：别处删除或重置过 → 只有"信号晚于上次拉取时间"才重拉，一次改动只拉一次。
    // AC-49：复习中重拉要 keepCurrent，避免盖掉正在看的卡片（见 initReview）。
    // 首次启动由 bootstrap 串行拉取，这里不重复请求。
    // #021：复判排在重拉之后——避免与重拉队列并发，重复触发今日详情/队列请求。
    if (!this._booting && reviewQueueSignal.hasChangedSince(this._lastQueueRefreshAt)) {
      this.initReview({ keepCurrent: true }).then(() => {
        if (!this.data.currentWord) this.refreshLearningStarted()
      })
    } else if (!this._booting && !this.data.loading && !this.data.currentWord) {
      // #021 AC-07：队列为空时复判「是否已开始学习」（用户可能刚去词单加入学习回来）
      // 放在 3 秒 due-count 去重之前：否则快速来回切 tab 时永远等不到复判
      this.refreshLearningStarted()
    }

    // 每次显示时刷新今日复习数量（去重：与上次请求间隔 < 3s 则跳过）
    const now = Date.now()
    if (this._lastFetchAt && now - this._lastFetchAt < 3000) return
    this._lastFetchAt = now
    this.fetchLearningStatus()
  },

  /** 生成当前 FSRS 参数指纹（用于判断 onShow 时是否需要重算评分预览） */
  _getFsrsParamsKey() {
    const p = fsrs.getParameters()
    return `${p.requestRetention}:${p.maximumInterval}`
  },

  /**
   * #032 / #033 切回复习页（或下拉刷新保留当前卡兜底）时按变化增量同步学习配置：
   * 1) 复习时释义折叠：仅配置值实际变化时更新；答案阶段同步全部义项展开态，未变不覆盖手动展开（AC-02），空态安全跳过（AC-01）。
   * 2) 异形表记展示模式（#033）：仅模式实际变化时重算当前卡 variantText（重置收起态）；若已在答案阶段则重测溢出。
   * 3) FSRS 参数：当前卡存在（问题或答案阶段）且参数指纹变化时重算 ratingPreviews（AC-04）；未变不重算（防 enable_fuzz 抖动）。
   * @param {Boolean} [compareCollapse] 可选的旧折叠基准值（供下拉刷新队列失败兜底比较）
   * @param {Number} [compareVariantMode] 可选的旧异形模式基准值（供下拉刷新队列失败兜底比较）
   */
  syncConfigOnShow(compareCollapse, compareVariantMode) {
    const patch = {}
    const baseCollapse = compareCollapse !== undefined ? compareCollapse : this.data.collapseDefinitionOnReview
    const latestCollapse = learningConfigSync.getCollapseOnReview()
    if (latestCollapse !== null && latestCollapse !== baseCollapse) {
      patch.collapseDefinitionOnReview = latestCollapse
      if (this.data.currentWord && this.data.showAnswer) {
        const definitions = (this.data.wordDetail && this.data.wordDetail.definitions) || []
        patch.expandedSense = latestCollapse ? [] : definitions.map((_, i) => i)
      }
    }

    const baseVariantMode = compareVariantMode !== undefined ? compareVariantMode : this.data.variantDisplayMode
    const latestVariantMode = learningConfigSync.getVariantDisplayMode()
    if (latestVariantMode !== null && latestVariantMode !== baseVariantMode) {
      patch.variantDisplayMode = latestVariantMode
      if (this.data.currentWord && this.data.wordDetail) {
        const variantView = variantsUtil.buildVariantView(this.data.wordDetail.variants, latestVariantMode)
        patch.variantItems = variantView.items
        patch.variantText = variantView.text
        patch.variantsOverflow = false
        patch.variantsExpanded = false
      }
    }

    const currentItem = this.queue[this.queueIndex]
    const paramsKey = this._getFsrsParamsKey()
    if (this.data.currentWord && currentItem && currentItem.fsrsCard && paramsKey !== this._cardFsrsParamsKey) {
      patch.ratingPreviews = fsrs.getRatingPreviews(currentItem.fsrsCard, new Date())
      this._cardFsrsParamsKey = paramsKey
    }

    if (Object.keys(patch).length > 0) {
      this.setData(patch, () => {
        if (patch.variantText !== undefined && this.data.showAnswer) {
          this.measureVariantsOverflow(patch.variantText)
        }
      })
    }
  },

  /** 测量「其他表记」单行溢出态（#033 AC-10，仅答案阶段 DOM 存在时调用） */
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

  onHide() {
    this._isShown = false
    // 切 tab、进入纠错页、小程序退到后台：暂停计时（#003 AC-01）
    if (this.timer) this.timer.pause()
  },

  onUnload() {
    this._isShown = false
    this._unloaded = true
  },

  /** 下拉刷新：先重新拉取最新学习配置，再拉取当天复习队列与今日统计（#032 AC-03 / #033 AC-06） */
  async onPullDownRefresh() {
    try {
      this._lastFetchAt = Date.now()
      const prevCollapse = this.data.collapseDefinitionOnReview
      const prevVariantMode = this.data.variantDisplayMode
      await this.loadLearningConfig()
      await this.initReview()
      // 若队列刷新失败而保留了当前卡，仍按最新配置同步当前卡折叠态、异形展示与评分预览
      if (this.data.loadError && this.data.currentWord) {
        this.syncConfigOnShow(prevCollapse, prevVariantMode)
      }
      await this.fetchLearningStatus()
    } finally {
      wx.stopPullDownRefresh()
    }
  },

  /**
   * 首屏启动：登录 → 学习配置（FSRS 参数 + 释义折叠）→ 拉取当日队列
   * 串行是必须的：先有参数，才能算首卡的评分预览与调度（#004 AC-01 / AC-02）
   */
  async bootstrap() {
    try {
      await this.loadLearningConfig()
      // #021 AC-08：先判定「是否已开始学习」，再决定空态展示（判定期间 loading 占位，不闪引导卡）
      await this.loadLearningStarted()
      await this.initReview()
    } finally {
      this._booting = false
    }
  },

  /**
   * 加载学习配置：应用 FSRS 参数与复习时释义折叠
   * 请求失败时保留本机缓存/默认参数继续出卡，不阻塞复习（#004 AC-04 / AC-14）
   */
  async loadLearningConfig() {
    try {
      await getApp().waitForLogin()
      await learningConfigSync.waitPendingSave(['collapseOnReview', 'variantDisplayMode', 'fsrsConfig'])
      const res = await userApi.getLearningConfig()
      if (res && res.code === 200 && res.data) {
        fsrs.applyServerConfig(res.data)
        // #032 / #033：同步回写本机共享配置状态，防止下拉刷新后切 Tab 被旧本机值反向覆盖
        learningConfigSync.applyServerConfig(res.data)
        this.setData({
          collapseDefinitionOnReview: res.data.collapseDefinitionOnReview === 1,
          variantDisplayMode: variantsUtil.normalizeVariantDisplayMode(res.data.variantDisplayMode)
        })
        return
      }
      // 非 200：请求层已统一提示；参数保持缓存/默认
      console.error('[review-list] 学习配置返回异常，沿用本机参数:', res && res.code)
    } catch (e) {
      // 网络失败：参数用缓存/默认，卡片列表失败会走既有错误态
      console.error('[review-list] 加载学习配置失败，沿用本机参数:', e)
    }
  },

  /**
   * #021 判定「是否已开始学习」：GET /api/review/learning-status 的 learnedCount
   *
   * 只有**数值型** `learnedCount` 才算有效口径：
   *   0   → 未开始学习（空态展示引导卡）
   *   >0  → 已开始学习（今日详情/完成态照旧）
   * 缺失、null、字符串、非 200、请求失败 → null（未知），宁可不出引导也不误判老用户（AC-04）。
   */
  async loadLearningStarted() {
    try {
      const res = await reviewApi.getLearningStatus()
      const learnedCount = res && res.code === 200 && res.data ? res.data.learnedCount : null
      if (typeof learnedCount === 'number' && isFinite(learnedCount)) {
        this.setData({ learningStarted: learnedCount > 0 })
      } else {
        console.warn('[review-list] 学习状态缺少有效的 learnedCount，引导按未知处理:', res && res.code)
        this.setData({ learningStarted: null })
      }
    } catch (e) {
      // 请求层已统一给出一次错误提示；引导降级为未知，页面按既有空态展示（AC-04）
      console.error('[review-list] 获取学习状态失败，引导按未知处理:', e)
      this.setData({ learningStarted: null })
    }
  },

  /**
   * #021 AC-07：回到复习页且队列为空时复判「是否已开始学习」
   * 用户可能刚去词单加入学习：false → 其它值时立即补拉今日详情（有卡则继续复习，无卡则完成态）
   */
  async refreshLearningStarted() {
    const before = this.data.learningStarted
    await this.loadLearningStarted()
    if (before === false && this.data.learningStarted !== false &&
        !this.data.currentWord && this.queue.length === 0) {
      this.loadTodayDetail()
    }
  },

  /**
   * #021 AC-09 ~ AC-12：空态引导 → 词单 Tab「全部」分类
   *
   * 落点通过 globalData 一次性传递（switchTab 不能带参数）；
   * 切换失败必须清除落点，避免下次手动进词单页被意外切到「全部」。
   */
  goAddWords() {
    const app = getApp()
    app.globalData.wordlistLandingCategory = 'all'
    wx.switchTab({
      url: '/pages/wordlist/wordlist',
      fail: (err) => {
        console.error('[review-list] 切换到词单 Tab 失败:', err)
        app.globalData.wordlistLandingCategory = null
        wx.showToast({ title: '打开词单失败，请重试', icon: 'none' })
      }
    })
  },

  /**
   * 初始化复习流程：批量拉取当天卡片，构建本地 FSRS 队列
   *
   * @param {Object} [opts]
   * @param {Boolean} [opts.keepCurrent] #019 AC-49：复习中被别处改动触发的重拉。
   *   此模式下**不置 loading**（loading 为真时 wxml 走「加载中...」分支，会盖掉正在看的卡片），
   *   也不重置 todayView；队列仍整体替换重建。
   */
  async initReview(opts) {
    const keepCurrent = !!(opts && opts.keepCurrent)
    this._lastQueueRefreshAt = Date.now()
    // 新的一轮复习：重置今日详情状态（#008 AC-01 / AC-05 / AC-11）
    this._todayLoaded = false
    this._dueRetried = false
    this._todayDateRetried = false
    if (keepCurrent) {
      this.setData({ loadError: '' })
    } else {
      this.setData({ loading: true, loadError: '', todayView: null })
    }

    try {
      const res = await dataSource.getDueCards()
      const data = res.data || {}
      const cards = data.cards || []

      // 按 due 升序排序，组成待复习队列
      this.queue = cards.slice().sort((a, b) => (a.fsrsCard.due || 0) - (b.fsrsCard.due || 0))
      this.queueIndex = 0
      this.initialTotal = this.queue.length
      this.completedCount = 0
      this.wordDetailCache = {} // 重新拉取队列时清空详情缓存，避免脏数据

      this.updateStats()

      // 队列为空 → 显示空闲/完成态
      if (this.queue.length === 0) {
        this._cardFsrsParamsKey = ''
        this.setData({
          currentWord: null,
          wordDetail: null,
          variantItems: [],
          variantText: '',
          variantsOverflow: false,
          variantsExpanded: false
        })
        if (this.data.learningStarted === false) {
          // #021 AC-01 / AC-05：未开始学习 → 空态由引导卡接管，不请求今日详情、不展示「今日暂无复习记录」
          this.setData({ todayView: null, todayLoading: false })
        } else {
          // 已开始学习（或状态未知）→ 尝试展示今日复习详情（#008 触发点①）
          this.loadTodayDetail()
        }
      } else {
        await this.showCurrentCard()
      }
      // AC-53：重拉后角标按新队列同步（原来只靠 onShow 的 due-count，且它还有 3 秒去重）
      this.updateBadgeLocally()
    } catch (error) {
      console.error('初始化复习失败:', error)
      // #019 AC-52：重拉失败保留原队列与当前卡片，只提示可下拉刷新（不清空、不卡加载）
      // 注意：this.queue 只在成功路径被赋值，这里天然保留旧值
      this.setData({ loadError: '加载失败' })
    } finally {
      if (!keepCurrent) this.setData({ loading: false })
    }
  },

  /**
   * 展示队列当前卡片
   * @returns {Boolean} 是否有可展示的卡片
   */
  async showCurrentCard() {
    if (this.queueIndex >= this.queue.length) {
      this._cardFsrsParamsKey = ''
      this.setData({
        currentWord: null,
        wordDetail: null,
        variantItems: [],
        variantText: '',
        variantsOverflow: false,
        variantsExpanded: false
      })
      this.updateStats()
      return false
    }

    const item = this.queue[this.queueIndex]

    // 单词详情：mock 卡片内嵌平铺结构（word + definitions）；真实接口为 { word, definitions, ... }
    let currentWord = null
    let wordDetail = null
    if (item.word && item.word.definitions) {
      currentWord = item.word
      wordDetail = item.word
    } else {
      const detail = await this.fetchWordDetail(item.wordId)
      if (detail && detail.word) {
        currentWord = detail.word
        wordDetail = detail
      }
    }

    if (!currentWord) {
      // 单词详情获取失败，跳过这张卡（与 3001 走同一收尾路径，避免统计与计时不一致）
      this.skipCurrentCard()
      return this.showCurrentCard()
    }

    // 根据配置决定释义是否默认展开，并预生成异形表记数据（仅答案阶段渲染，#033 / #034）
    const definitions = wordDetail.definitions || []
    const expandAll = !this.data.collapseDefinitionOnReview
    const initialExpanded = expandAll ? definitions.map((_, i) => i) : []
    const variantView = variantsUtil.buildVariantView(wordDetail.variants, this.data.variantDisplayMode)
    const variantText = variantView.text

    // 预计算四级评分对应的下次复习时间（用于评分按钮下方展示）
    const ratingPreviews = fsrs.getRatingPreviews(item.fsrsCard, new Date())
    // #032 AC-04：记录当前卡计算预览所用的 FSRS 参数指纹，切回仅参数真变时重算
    this._cardFsrsParamsKey = this._getFsrsParamsKey()

    // 新卡开始计时（页面不可见时也安全：隐藏起点从此刻算起）
    this.timer.start()

    this.setData({
      currentWord,
      wordDetail,
      expandedSense: initialExpanded,
      variantItems: variantView.items,
      variantText,
      variantsOverflow: false,
      variantsExpanded: false,
      wordType: item.type,
      hint: '',
      showAnswer: false,
      ratingPreviews,
      // #021：能出卡即说明已开始学习。否则「未开始」状态若滞后，
      // 复习完成后的完成态会被引导卡盖掉（完成态与引导卡同属空态区，引导卡优先级更高）。
      learningStarted: true
    })
    return true
  },

  /**
   * 跳过当前卡片（单词不存在 3001 / 详情获取失败）
   *
   * 三件事必须一起做，漏一件都会让后续数据出错（#003 AC-06 / AC-07）：
   * 1. 移出队列 —— 不参与本地 FSRS 调度，避免短间隔卡被反复插回形成死循环
   * 2. completedCount++ —— 跳过也是"处理完"，分子 +1 进度条才能收敛到 100%
   * 3. 清 firstResponseTime —— 它只在提交成功时才清，不清就会让下一张沿用上一张的耗时
   *
   * 附带清 pendingRequestId（#013 AC-19）：跳过的卡不会再有下一次提交，
   * 幂等 ID 必须丢弃，否则下一张卡的评分会复用它被当成重复提交。
   */
  skipCurrentCard() {
    if (this.queueIndex < this.queue.length) {
      this.queue.splice(this.queueIndex, 1)
    }
    this.completedCount++
    this.setData({ firstResponseTime: 0, pendingRequestId: '' })
    this.updateStats()
  },

  /**
   * 获取学习状态（今日需复习数量）
   */
  async fetchLearningStatus() {
    try {
      const res = await dataSource.getLearningStatus()

      if (res.code === 200) {
        const data = res.data
        const dueCount = data.dueCount || 0
        this.setData({ dueCount })

        // 更新 tabBar 角标
        if (dueCount > 0) {
          wx.setTabBarBadge({
            index: 2, // 复习 tab 是第3个（0-based index: 2）
            text: formatBadgeText(dueCount)
          })
        } else {
          wx.removeTabBarBadge({
            index: 2
          })
        }
      }
    } catch (error) {
      console.error('获取学习状态失败:', error)
    }
  },

  /**
   * 批量预取单词详情：以当前队列指针为起点，收集最多 WORD_DETAIL_BATCH_SIZE 个
   * 未缓存的 wordId，通过 POST /api/word/batch 一次拉取并写入缓存
   */
  async prefetchWordDetails() {
    const ids = []
    const seen = new Set()
    for (let i = this.queueIndex; i < this.queue.length && ids.length < WORD_DETAIL_BATCH_SIZE; i++) {
      const id = String(this.queue[i].wordId)
      if (id && !this.wordDetailCache[id] && !seen.has(id)) {
        seen.add(id)
        ids.push(id)
      }
    }
    if (ids.length === 0) return

    try {
      const res = await wordApi.getDetailBatch(ids)
      if (res.code === 200 && Array.isArray(res.data)) {
        res.data.forEach(detail => {
          if (detail && detail.word) {
            this.wordDetailCache[String(detail.word.id)] = detail
          }
        })
      }
    } catch (error) {
      console.error('批量获取单词详情失败:', error)
    }
  },

  /**
   * 获取单词详情：优先读缓存，未命中则按批预取后再取（避免逐词请求）
   */
  async fetchWordDetail(wordId) {
    const key = String(wordId)
    if (this.wordDetailCache[key]) {
      return this.wordDetailCache[key]
    }
    await this.prefetchWordDetails()
    return this.wordDetailCache[key] || null
  },

  /**
   * 更新进度统计（保留方法名，实际只刷新剩余数与角标）
   *
   * #019 T15b：原实现把头文件里的 todayStats / progressPercent 算出来写进 data，
   * 但这两个字段在全仓 WXML/WXSS 中**零命中、从未渲染**，是死数据。
   * 本次按 #019 的决定删除它们（以及百分比计算），
   * 剩余数统一由 updateBadgeLocally 刷新（同时更新 dueCount 与 tabBar 角标）。
   */
  updateStats() {
    this.updateBadgeLocally()
  },

  /**
   * 用本地队列剩余数更新 tabBar 角标（评分成功后调用，不请求后端）
   * remaining = 队列中尚未处理的卡片数（含今天还会再次出现的短间隔卡）
   */
  updateBadgeLocally() {
    const remaining = Math.max(0, this.queue.length - this.queueIndex)
    this.setData({ dueCount: remaining })
    console.log('[updateBadgeLocally] 本地剩余复习数:', remaining)

    if (remaining > 0) {
      wx.setTabBarBadge({
        index: 2,
        text: formatBadgeText(remaining),
        fail: (err) => console.error('[updateBadgeLocally] setTabBarBadge 失败:', err)
      })
    } else {
      wx.removeTabBarBadge({
        index: 2,
        fail: (err) => console.error('[updateBadgeLocally] removeTabBarBadge 失败:', err)
      })
    }
  },

  /**
   * 加载今日复习详情（#008 AC-01）
   * 只在本地队列清空的完成态调用；同一完成态最多请求一次（AC-11）
   */
  async loadTodayDetail() {
    // 被"due > 0 静默重拉"消费掉的一次调用：避免 拉空 → 查今日 → 再拉空 的循环
    if (this._todaySuppressOnce) {
      this._todaySuppressOnce = false
      return
    }
    if (this._todayLoading || this._todayLoaded) return
    this._todayLoading = true
    // 先占位再 await：保证 initReview 把 loading 置 false 时不会闪到兜底分支（AC-12）
    this.setData({ todayLoading: true, todayView: null })

    try {
      let res = await dataSource.getTodayCognitive()
      let data = res && res.code === 200 ? res.data : null

      // 跨零点：返回日期与本地不一致时重拉一次（AC-05）
      if (data && data.date && data.date !== this.localDateKey() && !this._todayDateRetried) {
        this._todayDateRetried = true
        res = await dataSource.getTodayCognitive()
        data = res && res.code === 200 ? res.data : null
      }

      // 取不到：版式照旧，数值为空（AC-04）
      if (!data) {
        this._todayLoaded = true
        this.setData({ todayView: this.buildEmptyTodayView() })
        return
      }

      // 后端仍有待学：先重拉队列，有卡就直接复习（AC-02）
      const due = Number(data.due) || 0
      if (due > 0) {
        this.setData({ dueCount: due })
        if (!this._dueRetried) {
          this._dueRetried = true
          this._todaySuppressOnce = true
          await this.initReview()
          const remaining = this.queue.length - this.queueIndex
          if (remaining > 0) return
        }
        // due > 0 但无卡可出：统计口径缺陷，留痕后仍展示详情（AC-13）
        console.warn('[review-list] due > 0 但无卡可出，疑似统计口径缺陷（仍展示今日详情）:', {
          due,
          date: data.date,
          queueLength: this.queue.length
        })
      }

      this._todayLoaded = true
      this.setData({ todayView: this.buildTodayView(data) })
    } catch (e) {
      console.error('[review-list] 加载今日复习详情失败:', e)
      this._todayLoaded = true
      this.setData({ todayView: this.buildEmptyTodayView() })
    } finally {
      this._todayLoading = false
      this.setData({ todayLoading: false })
    }
  },

  /**
   * 详情接口失败时的空数据视图：版式与成功态一致，数值为「—」（#008 AC-04）
   */
  buildEmptyTodayView() {
    const placeholder = '—'
    return {
      dateText: this.localDateKey().replace(/-/g, '/'),
      empty: false,
      noData: true,
      rows: [
        { key: 'easy', icon: '😎', label: '简单', value: placeholder, percent: 0, color: '#409EFF' },
        { key: 'good', icon: '🙂', label: '认识', value: placeholder, percent: 0, color: '#5B8C7D' },
        { key: 'hard', icon: '😐', label: '模糊', value: placeholder, percent: 0, color: '#E6A23C' },
        { key: 'forgot', icon: '😕', label: '忘记', value: placeholder, percent: 0, color: '#F56C6C' }
      ],
      newLearned: placeholder,
      review: placeholder,
      durationText: placeholder
    }
  },

  /**
   * 接口日项 → 页面派生数据（#008 AC-06 ~ AC-10）
   */
  buildTodayView(data) {
    const cognitive = data.cognitive || {}
    const easy = Number(cognitive.easy) || 0
    const good = Number(cognitive.good) || 0
    const hard = Number(cognitive.hard) || 0
    const forgot = Number(cognitive.forgot) || 0
    const sum = easy + good + hard + forgot
    // 条长按四档之和归一；和为 0 时不绘制填充（AC-07）
    const percentOf = (value) => (sum > 0 ? Math.round((value / sum) * 1000) / 10 : 0)
    const reviewAndNew = data.reviewAndNew || {}

    return {
      dateText: this.formatDateSlash(data.date),
      empty: sum === 0,
      rows: [
        { key: 'easy', icon: '😎', label: '简单', value: easy, percent: percentOf(easy), color: '#409EFF' },
        { key: 'good', icon: '🙂', label: '认识', value: good, percent: percentOf(good), color: '#5B8C7D' },
        { key: 'hard', icon: '😐', label: '模糊', value: hard, percent: percentOf(hard), color: '#E6A23C' },
        { key: 'forgot', icon: '😕', label: '忘记', value: forgot, percent: percentOf(forgot), color: '#F56C6C' }
      ],
      newLearned: Number(reviewAndNew.newLearned) || 0,
      review: Number(reviewAndNew.review) || 0,
      durationText: this.formatDurationText(Number(data.durationSeconds) || 0)
    }
  },

  /** 接口日期 yyyy-MM-dd → yyyy/MM/dd（#008：日期用斜杠） */
  formatDateSlash(isoDate) {
    if (isoDate && /^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
      return isoDate.replace(/-/g, '/')
    }
    return this.localDateKey().replace(/-/g, '/')
  },

  /** 本地当天 yyyy-MM-dd，用于与接口 date 比对（AC-05） */
  localDateKey() {
    const now = new Date()
    const pad = (n) => (n < 10 ? `0${n}` : `${n}`)
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
  },

  /** 时长文案：0:00 / 0:25 / 17:05 / 1:11:45（#008 AC-08） */
  formatDurationText(totalSeconds) {
    const total = Math.max(0, Math.floor(totalSeconds || 0))
    const hours = Math.floor(total / 3600)
    const minutes = Math.floor((total % 3600) / 60)
    const seconds = total % 60
    const pad = (n) => (n < 10 ? `0${n}` : `${n}`)
    if (hours > 0) return `${hours}:${pad(minutes)}:${pad(seconds)}`
    return `${minutes}:${pad(seconds)}`
  },

  /**
   * 按下触感（#006 AC-02 / AC-09，#012）
   *
   * 绑在 touchstart 而不是 tap：tap 在 touchend 才派发，手感会变成"松手才震"。
   * 只用 single + light，长震与双震是"收到消息"的手感；不支持震动时静默跳过。
   */
  vibratePress() {
    if (wx.vibrateShort) {
      wx.vibrateShort({ type: 'light' })
    }
  },

  /**
   * 评分键按下（#012）：守卫与提交一致——不会真的提交时不震（#006 AC-04）
   */
  onScorePress() {
    if (this.data.loading) return
    if (this.queueIndex >= this.queue.length) return
    this.vibratePress()
  },

  /**
   * 空白区按下（#006 AC-09）：只在问题阶段有效，区域本身不变色
   */
  onBlankPress() {
    if (this.data.showAnswer) return
    this.vibratePress()
  },

  /**
   * 点击下方空白处（问题阶段）显示答案
   */
  onCardTap() {
    // 只在未显示答案时响应，避免答案阶段误触发；触感已在 touchstart 触发（#012）
    if (!this.data.showAnswer) {
      this.toggleAnswer()
    }
  },

  /**
   * 切换答案显示
   *
   * 注意：这里故意不碰计时器。看答案（读释义、例句、展开义项）属于同一次作答，
   * 计入 responseTimeMs，仅受 60s 上限约束（#003 AC-05）。
   * 依据：Anki 的计时区间是「题目出现 → 按评分键」，作答时长不参与 FSRS 调度。
   */
  toggleAnswer() {
    // 根据配置决定释义是否默认展开
    const definitions = (this.data.wordDetail && this.data.wordDetail.definitions) || []
    const expandAll = !this.data.collapseDefinitionOnReview
    const initialExpanded = expandAll ? definitions.map((_, i) => i) : []
    const nextShowAnswer = !this.data.showAnswer

    this.setData({
      showAnswer: nextShowAnswer,
      expandedSense: initialExpanded,
      variantsOverflow: false,
      variantsExpanded: false
    }, () => {
      if (nextShowAnswer) {
        this.measureVariantsOverflow(this.data.variantText)
      }
    })
  },

  /**
   * 切换义项展开/收起
   */
  toggleSense(e) {
    const index = e.currentTarget.dataset.index
    const expanded = this.data.expandedSense
    const newExpanded = expanded.includes(index)
      ? expanded.filter(i => i !== index)
      : [...expanded, index]
    this.setData({ expandedSense: newExpanded })
  },

  /**
   * 处理评分（FSRS 核心调度）
   */
  async handleScore(e) {
    // 防重复点击：提交过程中 loading 为 true，忽略后续评分点击
    if (this.data.loading) return
    const rating = parseInt(e.currentTarget.dataset.score) // 0=忘记 1=模糊 2=认识 3=简单
    if (this.queueIndex >= this.queue.length) return

    // 触感已在手指按下时触发（onScorePress，#012），这里不再补震，避免双震

    const item = this.queue[this.queueIndex]
    const now = new Date()
    // 首次评分的真实耗时；失败重试时沿用（#001 AC-15）
    // 已扣除页面不可见时长并截断到 60s（#003 AC-03 / AC-04）
    const responseTimeMs = this.data.firstResponseTime || this.timer.elapsed()

    // #013 AC-19：幂等 ID 代表「这一次评分动作」，必须在动作开始时生成一次，
    // 失败重试沿用同一个值。否则后端把重试当成新动作，会重复记账（reps 跳格，日志留洞）。
    // 存到 data 上以便重试复用；成功或换卡后由 showCurrentCard() 清空。
    const clientRequestId = this.data.pendingRequestId || dataSource.genClientRequestId()

    this.setData({
      loading: true,
      submitError: '',
      firstResponseTime: responseTimeMs,
      pendingRequestId: clientRequestId
    })

    try {
      // 1. FSRS 计算新状态
      const result = fsrs.scheduleNext(item.fsrsCard, rating, now)
      const newCard = result.card

      console.log('[handleScore] card:', JSON.stringify(newCard))
      console.log('[handleScore] log:', JSON.stringify(result.log))

      // 2. 上报复习结果到后端（评分 + FSRS 新状态）
      const res = await dataSource.submitReview({
        wordId: item.wordId,
        rating,
        responseTimeMs,
        clientRequestId,
        card: newCard,
        log: result.log
      })

      // 2.1 单词不存在（后端 3001：卡片对应单词已被删除/移出词单）
      //     静默跳过该卡片：移出队列，不参与本地调度（避免短间隔卡被反复插回形成死循环）
      if (res && res.code === dataSource.WORD_NOT_FOUND) {
        console.warn('[handleScore] 单词不存在，直接跳过:', item.wordId)
        // #013 AC-19：该动作已结束（此卡不会再来），丢弃幂等 ID
        this.setData({ pendingRequestId: '' })
        this.skipCurrentCard()
        const hasNextAfterSkip = await this.showCurrentCard()
        this.updateBadgeLocally()
        if (!hasNextAfterSkip) {
          wx.showToast({
            title: '今日复习完成',
            icon: 'success'
          })
          // 完成态：加载今日复习详情（#008 触发点③）
          this.loadTodayDetail()
        }
        return
      }

      // 3. 处理后端返回（幂等/冲突），确定本次生效的卡片状态
      //    - 正常：后端 card 即本地提交的 newCard（仅持久化，不重算）
      //    - conflict：跨设备冲突，本地快照已过期，以库中最新 card 为准
      //    - duplicated：幂等命中（网络重试），后端已入库，按成功继续
      const serverData = (res && res.data) || {}
      let effectiveCard = newCard
      if (serverData.card) {
        effectiveCard = serverData.card
        if (serverData.conflict) {
          console.warn('[handleScore] 跨设备冲突，已使用库中最新状态:', JSON.stringify(effectiveCard))
          wx.showToast({
            title: '已同步最新复习状态',
            icon: 'none'
          })
        } else if (serverData.duplicated) {
          console.log('[handleScore] 重复提交（幂等命中），跳过重复处理')
        }
      }

      // 4. 队列调度（基于最终生效的卡片状态）
      //    移出当前卡片
      this.queue.splice(this.queueIndex, 1)

      //    判断：进入 Review 长期记忆 → 当天毕业，移出队列
      //    判断：Learning/Relearning 短间隔（scheduled_days === 0）→ 按"卡片数"重新插入
      const isLongTerm = effectiveCard.state === fsrs.State.Review && effectiveCard.scheduled_days > 0
      const isShortTerm = effectiveCard.state === fsrs.State.Learning || effectiveCard.state === fsrs.State.Relearning

      if (isLongTerm) {
        // 当天毕业
        this.completedCount++
      } else if (isShortTerm || effectiveCard.scheduled_days === 0) {
        // 短间隔：分钟 → 卡片数偏移（1 分钟 = 1 卡片）
        const offset = fsrs.calcCardOffset(effectiveCard, now.getTime())
        // 最近优先：偏移超出剩余卡片数时插入队尾
        const insertPos = Math.min(this.queue.length, this.queueIndex + offset)
        this.queue.splice(insertPos, 0, {
          wordId: item.wordId,
          type: item.type,
          fsrsCard: effectiveCard,
          word: item.word // 保留单词数据，mock 模式下短间隔卡再次出现直接可用
        })
      } else {
        // 其它情况（如 scheduled_days > 0 但非 Review）视为毕业
        this.completedCount++
      }

      this.updateStats()

      // 4. 展示下一张卡片
      // #013 AC-19：本次评分动作已成功落库，必须丢弃幂等 ID，
      // 否则下一张卡的评分会复用这个 ID，被后端当成重复提交而丢弃。
      this.setData({ submitError: '', firstResponseTime: 0, pendingRequestId: '' })
      const hasNext = await this.showCurrentCard()

      // 评分成功：用本地队列剩余数更新角标（不请求后端 due-count）
      this.updateBadgeLocally()

      if (!hasNext) {
        wx.showToast({
          title: '今日复习完成',
          icon: 'success'
        })
        // 完成态：加载今日复习详情（#008 触发点②）
        this.loadTodayDetail()
      }
    } catch (error) {
      console.error('提交评分失败:', error)
      // 请求层已提示原因；卡片留在原位，直接再点评分即可重试（AC-07）
      this.setData({ submitError: (error && error.message) || '提交失败，请重新选择' })
    } finally {
      this.setData({ loading: false })
    }
  },

  /**
   * 获取类型显示文本
   */
  getTypeDisplay(type) {
    const typeMap = {
      'INTRADAY_TRIGGERED': '短间隔复习',
      'INTRADAY_UPCOMING': '即将复习',
      'REGULAR_REVIEW': '复习',
      'NEW_WORD': '新词',
      'COMPLETED': '完成'
    }
    return typeMap[type] || ''
  },

  /**
   * 获取类型颜色类
   */
  getTypeColorClass(type) {
    const colorMap = {
      'INTRADAY_TRIGGERED': 'danger',
      'INTRADAY_UPCOMING': 'warning',
      'REGULAR_REVIEW': 'primary',
      'NEW_WORD': 'success',
      'COMPLETED': 'info'
    }
    return colorMap[type] || 'info'
  },

  /**
   * 开始复习
   */
  startReview() {
    this.initReview()
  },

  /** 切换更多菜单 */
  showCorrectionMenu() {
    this.setData({ showMenu: !this.data.showMenu })
  },

  /** #019 AC-39：点空白关闭菜单 */
  closeMenu() {
    this.setData({ showMenu: false })
  },

  /* ===== #019 AC-34 ~ AC-37：删除单词（仅管理员，队列计数必须同步） ===== */

  /**
   * 从本地队列移除当前卡并只做一次计数更新。
   *
   * 这是删除路径唯一允许改计数的地方（AC-36「进入下一张不得再增减计数」）：
   * - queue.length 减 1（splice，指针不前移，下一张自然顶到当前位）
   * - initialTotal 减 1（AC-35 ①：本次应复习总数跟着少一个）
   * - completedCount **不变**（AC-35 ②：删除不是完成一次复习）
   * - 剩余数与角标就地重算（AC-35 ③，不发网络请求、不重拉队列，AC-35 ④）
   */
  _dropCardFromQueue() {
    if (this.queueIndex < this.queue.length) {
      this.queue.splice(this.queueIndex, 1)
    }
    this.initialTotal = Math.max(0, (this.initialTotal || 0) - 1)
    this.updateBadgeLocally()
  },

  deleteWord() {
    const item = this.queue[this.queueIndex]
    const wordId = item && item.wordId
    if (!wordId) return
    this.setData({ showMenu: false })

    wx.showModal({
      title: '删除单词',
      content: '确定要删除该单词及其所有关联数据吗？此操作不可恢复。',
      confirmText: '删除',
      confirmColor: '#E64340',
      success: async (res) => {
        if (!res.confirm) return
        if (this.data.deleting) return
        this.setData({ deleting: true })
        wx.showLoading({ title: '删除中...', mask: true })
        try {
          const result = await wordApi.remove(wordId)
          wx.hideLoading()
          if (result.code === 200) {
            wx.showToast({ title: '删除成功', icon: 'success' })
            // AC-46 / AC-50：先置信号再刷新本次拉取时间戳，避免自己的改动触发下一次重拉
            reviewQueueSignal.markChanged()
            this._lastQueueRefreshAt = Date.now()
            // AC-35 / AC-36：只在这一处改计数
            this._dropCardFromQueue()
            const hasNext = await this.showCurrentCard()
            if (!hasNext) {
              wx.showToast({ title: '今日复习完成', icon: 'success' })
              this.loadTodayDetail()
            }
          } else {
            // AC-37：失败不动队列与计数
            wx.showToast({ title: result.message || '删除失败', icon: 'none' })
          }
        } catch (e) {
          wx.hideLoading()
          console.error('删除单词失败:', e)
          // 请求层已提示原因；队列与计数保持原样，入口可再次操作
          wx.showToast({ title: '删除失败', icon: 'none' })
        } finally {
          this.setData({ deleting: false })
        }
      }
    })
  },

  /** 进入单词纠错页面 */
  goCorrection() {
    this.setData({ showMenu: false })
    const wordId = this.data.currentWord && this.data.currentWord.id
    if (!wordId) return
    wx.navigateTo({
      url: `/pages/correction-word/correction-word?wordId=${wordId}`
    })
  },

  /** 进入释义纠错页面 */
  goDefinitionCorrection() {
    this.setData({ showMenu: false })
    const wordId = this.data.currentWord && this.data.currentWord.id
    if (!wordId) return
    wx.navigateTo({
      url: `/pages/correction-definition/correction-definition?wordId=${wordId}`
    })
  },

  /** 空函数：用于 catchtap 阻止弹窗内部点击穿透到遮罩 */
  noop() {}
})
