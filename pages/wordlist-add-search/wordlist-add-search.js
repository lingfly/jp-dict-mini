// pages/wordlist-add-search/wordlist-add-search.js
// #014 词单内查词加词：从某个词单进入，查词后把结果（普通/AI）加入「当前词单」的指定分组。
// 整体复用 pages/home 的查词形态，但底部只有一个「加入当前词单」按钮。
// 约定（宪法/AGENTS.md）：所有 ID（wordId/wordListId/groupId/logId）全程字符串，禁止 Number()；
// 需要 token 的请求在 onLoad 先 await getApp().waitForLogin()。
const { wordApi, audioApi, wordlistApi, wordlistGroupApi, aiDictApi, aiAuditApi, userApi, authApi } = require('../../utils/api')
// #015 分组记忆：按词单记住上次选的分组（方案 B：不同词单互不影响）
const groupMemory = require('../../utils/groupMemory')
// #014 补漏：复用首页的「加入词单」数据源与提交接口（fetchJoinLists / updateRelations）
const groupSource = require('../../utils/wordlistGroup')
// #018 最近查询：与首页共用同一份（模块内部落盘、去重、10 条上限、10 字符截断）
const recentSearch = require('../../utils/recentSearch')
// #019 复习队列失效信号：删除/重置成功后通知复习页它的队列已过期
const reviewQueueSignal = require('../../utils/reviewQueueSignal')
// #019 重新学习需要 epoch 乐观锁，走 FSRS 数据源（与复习页/词单详情页同一入口）
const dataSource = require('../../utils/fsrs/dataSource')
// #031 未收录单词预填词处理
const { normalizePrefillKeyword } = require('../../utils/missingWord')
// #032 / #033 学习配置本机缓存与在途保存同步、异形表记过滤与溢出测量
const learningConfigSync = require('../../utils/learningConfigSync')
const variantsUtil = require('../../utils/variants')

// 分组弹层里「无分组」这一固定选项的 key（不是真实分组 id）
const NONE_GROUP_KEY = '__none_group__'

Page({
  data: {
    // 目标词单 id（字符串，来自路由参数）
    wordListId: '',

    // 自定义导航栏
    statusBarHeight: 20,

    // 当前词单分组 [{ id, name }]；失败时为空（弹层只有「无分组」）
    groups: [],

    // 搜索
    searchKeyword: '',
    // #016 / #019 / #027 统一驱动 textarea 的 focus：
    // onReady 延迟置 true（进页自动弹键盘）；点 ✕ 时先置 false 再延迟置 true 触发重新聚焦
    searchFocus: false,
    // #019 查询失败态：为真时结果区展示提示 +「重试」
    searchFailed: false,
    loading: false,
    searchResults: [],
    wordDetail: null,
    // #018 最近查询：[{ keyword, label }]；由 utils/recentSearch 统一维护（含初始 4 条落盘）
    recentSearches: [],
    expandedSense: [0],
    currentAudio: null,

    // #018 底部「覆盖」按钮（管理员 + AI 结果 + 后端标记词库已存在）
    canOverride: false,
    overriding: false,

    // #019 「更多」菜单：AI 结果整块不渲染；「重新学习」仅在学词可见；「删除单词」仅管理员
    showMenu: false,
    canShowMore: false,
    canReset: false,
    showResetConfirm: false,
    resetting: false,

    // 分页
    currentPage: 1,
    pageSize: 20,
    totalResults: 0,
    hasMoreResults: false,
    loadingMore: false,

    // 释义折叠与异形表记展示配置（#032 / #033 / #034）
    collapseDefinitionOnQuery: false,
    variantDisplayMode: variantsUtil.DEFAULT_VARIANT_DISPLAY_MODE,
    variantItems: [],
    variantText: '',
    variantsOverflow: false,
    variantsExpanded: false,

    // AI 查词
    showAiSearch: false,
    aiStreaming: false,
    aiStatus: '',        // '' | generating | failed
    aiPhaseText: '',
    aiError: '',
    isAiResult: false,
    aiQueryLimit: 0,
    aiQueryUsedToday: 0,
    aiQueryRemain: 0,
    aiQueryExhausted: false,
    aiDictModel: null,
    aiDictTemperature: null,
    aiDictThinking: false,
    aiDictReasoningEffort: null,

    // 分组选择弹层（底部 sheet，单选 + 可取消；对齐首页）
    showGroupPicker: false,
    groupOptions: [],       // [{ key, name, groupId }]，首行恒为「无分组」
    groupSelectedKey: NONE_GROUP_KEY,
    /** 该词当前在本词单里的位置 key；null 表示不在词单（没有任何行是「原位置」） */
    origGroupKey: null,
    groupCanConfirm: false, // 没勾选任何行时「确定」置灰

    // #014 补漏：当前单词在当前词单里的归属
    // { loaded, inList, groupId, groupName }
    //   loaded=false 表示还没查到/查询失败（此时不显示状态行）
    //   inList=true + groupId=null → 在词单但未分组
    membership: { loaded: false, inList: false, groupId: null, groupName: '' },
    // 该词当前所在的全部词单关系（含当前词单），提交 update-relations 时需要拼全量
    // [{ wordListId, groupId }]，字符串
    allRelations: [],

    // 防重复提交
    submitting: false,

    // #018 是否管理员（覆盖入口的必要条件）
    isAdmin: false
  },

  async onLoad(options) {
    // 自定义导航栏：不依赖登录，立即取状态栏高度
    const windowInfo = wx.getWindowInfo()
    this.setData({ statusBarHeight: windowInfo.statusBarHeight || 20 })

    // #018 最近查询：本地数据，不依赖登录，立即渲染
    // #032 / #033 释义折叠与异形展示模式：先读本机最新缓存兜底，避免配置接口失败退回硬编码默认
    this.setData({
      recentSearches: recentSearch.list(),
      collapseDefinitionOnQuery: learningConfigSync.getCollapseOnQueryCache(),
      variantDisplayMode: learningConfigSync.getVariantDisplayModeCache()
    })

    // wordListId 全程字符串，禁止 Number()
    const wordListId = options.wordListId ? String(options.wordListId) : ''
    this.setData({ wordListId })

    // 需要 token 的请求之前先等登录完成，避免 401 触发重复登录
    await getApp().waitForLogin()

    if (!wordListId) {
      wx.showToast({ title: '词单信息缺失', icon: 'none' })
    }

    // 分组列表与配置并行加载，均不阻塞查词（失败降级，AC-03）
    this.loadGroups(wordListId)
    this.loadCollapseConfig()
    // #018 覆盖入口需要管理员身份，与分组/配置并行，不阻塞查词
    this.checkAdmin()
  },

  onShow() {
    // #018 从首页切回时可能已有新记录，重新读一次保证两页同步（AC-10）
    this.setData({ recentSearches: recentSearch.list() })
  },

  onHide() {
    this.dismissKeyboard()
  },

  /**
   * #018 判断当前用户是否管理员（覆盖入口的必要条件）。
   * 与首页 checkAdmin 同一套取值顺序：globalData → storage → 接口兜底。
   */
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
      // 用户信息可能晚于详情到达，需要按新身份重算一次，否则覆盖按钮会一直不出现。
      // 必须显式传 isAdmin：此刻 this.data.isAdmin 还是旧值。
      canOverride: this.computeCanOverride(this.data.wordDetail, isAdmin)
    })
  },

  /**
   * #018 是否显示底部「覆盖」按钮（AC-17 / AC-19）。与首页同一套判定。
   * 必须是管理员 + AI 结果 + 有 logId + 后端标记「词库已存在」（严格 === true）。
   *
   * @param {Object}  wordDetail 当前详情
   * @param {Boolean} [isAdmin]  覆盖身份判断（setData 之前传入，避开旧值）
   */
  computeCanOverride(wordDetail, isAdmin) {
    if (!wordDetail) return false
    const admin = (isAdmin === undefined) ? this.data.isAdmin : !!isAdmin
    if (!admin) return false
    if (!wordDetail._fromAi) return false
    if (!wordDetail._logId) return false
    return wordDetail.existingInDictionary === true
  },

  /**
   * #016 进入页面自动聚焦搜索框，直接弹出系统输入法键盘。
   * 用户从词单详情点「＋ 添加单词」进入本页后，无需再点输入框即可开始打字。
   *
   * 为什么不在 onLoad / 首帧置 focus：iOS 在页面转场动画期间设置的焦点会被系统丢弃；
   * 等 onReady（首帧渲染完成）后再延迟 300ms，确保转场结束，聚焦最稳。
   * 只在首次进入时执行一次 —— 从单词详情返回列表（页内切换）不会重新触发（AC-02）。
   */
  onReady() {
    this._autoFocusTimer = setTimeout(() => {
      this._autoFocusTimer = null
      if (!this._unloaded) {
        this.setData({ searchFocus: true })
      }
    }, 300)
  },

  onUnload() {
    this._unloaded = true
    // #016 / #027 / #028 延迟聚焦定时器可能还没触发就退出页面，先清掉，避免对已卸载页面 setData
    if (this._autoFocusTimer) {
      clearTimeout(this._autoFocusTimer)
      this._autoFocusTimer = null
    }
    // #018 返回列表的滚动校正定时器同理
    if (this._scrollCorrectTimer) {
      clearTimeout(this._scrollCorrectTimer)
      this._scrollCorrectTimer = null
    }
    if (this.data.currentAudio) {
      this.data.currentAudio.stop()
      this.data.currentAudio.destroy()
    }
  },

  /** 自定义导航栏返回：列表态才真正返回上一页（词单详情） */
  goBack() {
    wx.navigateBack()
  },

  /** #031 跳转未收录单词提交页：严格取当前搜索框内容去首尾空白并截断至 100 字 */
  goSubmitMissingWord() {
    if (this._navigating) return
    const prefill = normalizePrefillKeyword(this.data.searchKeyword)
    const query = prefill ? `?keyword=${encodeURIComponent(prefill)}` : ''
    this._navigating = true
    this.dismissKeyboard()
    wx.navigateTo({
      url: `/pages/missing-word-submit/missing-word-submit${query}`,
      complete: () => { this._navigating = false }
    })
  },

  /**
   * 物理返回键 / 右滑返回（真机）。
   * 详情态时先回到查词页（列表），与首页行为一致；
   * 列表态放行，走默认的 navigateBack 回词单详情。
   * @returns {Boolean} true = 已自行处理，不再执行默认返回
   */
  onBackPress() {
    if (this.data.wordDetail) {
      this.backToResults()
      return true
    }
    return false
  },

  /** 加载当前词单分组（GET /api/wordlist/all-content 取 groups）；失败降级为只有「无分组」 */
  async loadGroups(wordListId) {
    if (!wordListId) {
      this.setData({ groups: [] })
      return
    }
    try {
      const res = await wordlistGroupApi.getAllContent(wordListId)
      if (res.code === 200 && res.data) {
        const groups = (res.data.groups || []).map(g => ({
          id: String(g.id),
          name: g.groupName || g.name || '未命名分组',
          sortOrder: g.sortOrder
        }))
        // 按 sortOrder 升序（仅当后端返回该字段时），否则保持后端顺序（AC-07）
        if (groups.some(g => g.sortOrder !== undefined && g.sortOrder !== null)) {
          groups.sort((a, b) => {
            const sa = a.sortOrder == null ? 0 : a.sortOrder
            const sb = b.sortOrder == null ? 0 : b.sortOrder
            return sa - sb
          })
        }
        this.setData({ groups })
      } else {
        this.setData({ groups: [] })
      }
    } catch (e) {
      console.error('加载词单分组失败，降级为只有无分组:', e)
      this.setData({ groups: [] })
    }
  },

  /** 加载释义折叠、异形表记展示与 AI 查词配置（#032 / #033：等待在途保存，成功写回缓存，失败保本机缓存） */
  async loadCollapseConfig() {
    try {
      await learningConfigSync.waitPendingSave(['collapseOnQuery', 'variantDisplayMode', 'aiDictConfig'])
      if (this._unloaded) return
      const cachedCollapse = learningConfigSync.getCollapseOnQueryCache()
      const cachedVariantMode = learningConfigSync.getVariantDisplayModeCache()
      const cachePatch = {}
      if (cachedCollapse !== !!this.data.collapseDefinitionOnQuery) {
        cachePatch.collapseDefinitionOnQuery = cachedCollapse
      }
      if (cachedVariantMode !== this.data.variantDisplayMode) {
        cachePatch.variantDisplayMode = cachedVariantMode
        if (this.data.wordDetail) {
          const variantView = variantsUtil.buildVariantView(this.data.wordDetail.variants, cachedVariantMode)
          cachePatch.variantItems = variantView.items
          cachePatch.variantText = variantView.text
          cachePatch.variantsOverflow = false
          cachePatch.variantsExpanded = false
        }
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
        this.applyLearningConfig(res.data)
      }
    } catch (e) {
      console.error('加载学习配置失败:', e)
    }
  },

  /** 刷新 AI 查词已用次数（AI 查词成功后调用） */
  async refreshAiQueryUsage() {
    try {
      const res = await userApi.getLearningConfig()
      if (res.code === 200 && res.data) {
        this.applyLearningConfig(res.data)
      }
    } catch (e) {
      console.error('刷新 AI 查词次数失败:', e)
    }
  },

  applyLearningConfig(data) {
    learningConfigSync.applyServerConfig(data)
    const nextVariantMode = variantsUtil.normalizeVariantDisplayMode(data.variantDisplayMode)
    const patch = {
      collapseDefinitionOnQuery: data.collapseDefinitionOnQuery === 1,
      variantDisplayMode: nextVariantMode,
      aiQueryLimit: data.aiQueryLimit != null ? data.aiQueryLimit : 0,
      aiQueryUsedToday: data.aiQueryUsedToday != null ? data.aiQueryUsedToday : 0,
      aiDictModel: data.aiDictModel || null,
      aiDictTemperature: data.aiDictTemperature != null ? parseFloat(data.aiDictTemperature) : null,
      aiDictThinking: data.aiDictThinking === 1,
      aiDictReasoningEffort: data.aiDictReasoningEffort || null
    }
    if (this.data.wordDetail && nextVariantMode !== this.data.variantDisplayMode) {
      const variantView = variantsUtil.buildVariantView(this.data.wordDetail.variants, nextVariantMode)
      patch.variantItems = variantView.items
      patch.variantText = variantView.text
      patch.variantsOverflow = false
      patch.variantsExpanded = false
    }
    this.setData(patch, () => {
      if (patch.variantText !== undefined) {
        this.measureVariantsOverflow(patch.variantText)
      }
    })
    this._updateAiQueryRemain()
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

  /** 根据 limit 与已用次数计算剩余次数及是否达上限 */
  _updateAiQueryRemain() {
    const { aiQueryLimit, aiQueryUsedToday } = this.data
    const remain = aiQueryLimit > 0 ? Math.max(0, aiQueryLimit - aiQueryUsedToday) : 0
    const exhausted = aiQueryLimit > 0 && aiQueryUsedToday >= aiQueryLimit
    this.setData({ aiQueryRemain: remain, aiQueryExhausted: exhausted })
  },

  /* ================= 普通查词 ================= */

  onSearchInput(e) {
    // #019 AC-10④：改输入即清掉上一次的失败态
    this.setData({ searchKeyword: e.detail.value, searchFailed: false })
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

  /** #028 开启 hold-keyboard 后，点搜索栏外区域、提交或进详情时显式收起键盘 */
  dismissKeyboard() {
    if (this._autoFocusTimer) {
      clearTimeout(this._autoFocusTimer)
      this._autoFocusTimer = null
    }
    if (!this._isInputFocused && !this.data.searchFocus) return
    this._isInputFocused = false
    if (this.data.searchFocus) {
      this.setData({ searchFocus: false })
    }
    wx.hideKeyboard()
  },

  /**
   * #019 / #027 / #028 清除输入：只清关键词 + 保持/恢复聚焦，不清结果、不发请求、不弹提示（AC-03 / AC-04）。
   * - 键盘已展开（_isInputFocused=true）：配合 hold-keyboard + catchtap，仅清空文字、不动焦点，避免先收起再弹出；
   * - 键盘已收起（_isInputFocused=false）：onSearchBlur 已将 searchFocus 归 false，直接置 true 立即弹起（无 300ms 延迟）。
   */
  clearKeyword() {
    if (this._autoFocusTimer) {
      clearTimeout(this._autoFocusTimer)
      this._autoFocusTimer = null
    }
    if (this._isInputFocused) {
      this.setData({ searchKeyword: '', searchFailed: false })
      return
    }
    if (this.data.searchFocus) {
      this.setData({ searchKeyword: '', searchFailed: false, searchFocus: false }, () => {
        wx.nextTick(() => {
          if (!this._unloaded) this.setData({ searchFocus: true })
        })
      })
      return
    }
    this.setData({ searchKeyword: '', searchFailed: false, searchFocus: true })
  },

  /** #019 失败态「重试」：复用当前关键词重查 */
  retrySearch() {
    this.handleSearch()
  },

  async handleSearch() {
    const keyword = this.data.searchKeyword.trim()
    if (!keyword) {
      wx.showToast({ title: '请输入查询内容', icon: 'none' })
      return
    }
    this.dismissKeyboard()

    // #018 AC-08：新查询作废上一次的位置记录
    this._pendingScrollTop = 0

    this.setData({
      loading: true,
      searchFailed: false,
      wordDetail: null,
      searchResults: [],
      showAiSearch: false,
      isAiResult: false,
      currentPage: 1,
      totalResults: 0,
      hasMoreResults: false
    })

    try {
      const res = await wordApi.search(keyword, 1, this.data.pageSize)
      if (res.code === 200 && res.data && res.data.data && res.data.data.length > 0) {
        const processed = this.processSearchResults(res.data.data)
        this.setData({
          searchResults: processed,
          currentPage: res.data.page || 1,
          totalResults: res.data.total || 0,
          hasMoreResults: res.data.hasNext || false
        })
        // #018 记录到共用的最近查询（与首页同一份）
        this.setData({ recentSearches: recentSearch.push(keyword) })
      } else {
        this.setData({ searchResults: [], showAiSearch: true })
      }
    } catch (error) {
      // #019 AC-09：原「查询」按钮已移除，失败必须有可见出口
      // 请求层已弹统一 toast，这里只置页面内失败态，不叠加第二条提示
      console.error('查询失败:', error)
      this.setData({ searchFailed: true })
    } finally {
      this.setData({ loading: false })
    }
  },

  applySearch(e) {
    // #018 item.keyword 是完整关键词（展示用的是截断后的 label）
    const keyword = e.currentTarget.dataset.keyword
    this.setData({ searchKeyword: keyword })
    this.handleSearch()
  },

  clearSearch() {
    // #018 AC-08：重新查询/清空时丢弃已记录的位置
    this._pendingScrollTop = 0
    this.setData({
      searchKeyword: '',
      searchResults: [],
      wordDetail: null,
      variantItems: [],
      variantText: '',
      variantsOverflow: false,
      variantsExpanded: false,
      showAiSearch: false,
      isAiResult: false,
      canOverride: false,
      currentPage: 1,
      totalResults: 0,
      hasMoreResults: false
    })
  },

  /** 加载更多搜索结果 */
  async loadMoreResults() {
    if (this.data.loadingMore || !this.data.hasMoreResults) return
    const keyword = this.data.searchKeyword.trim()
    if (!keyword) return
    const nextPage = this.data.currentPage + 1
    this.setData({ loadingMore: true })
    try {
      const res = await wordApi.search(keyword, nextPage, this.data.pageSize)
      if (res.code === 200 && res.data && res.data.data && res.data.data.length > 0) {
        const processed = this.processSearchResults(res.data.data)
        this.setData({
          searchResults: [...this.data.searchResults, ...processed],
          currentPage: res.data.page || nextPage,
          hasMoreResults: res.data.hasNext || false
        })
      } else {
        this.setData({ hasMoreResults: false })
      }
    } catch (error) {
      console.error('加载更多失败:', error)
    } finally {
      this.setData({ loadingMore: false })
    }
  },

  /** 进入单词详情（同一页面内切换，非跳转） */
  selectWord(e) {
    const index = e.currentTarget.dataset.index
    const word = this.data.searchResults[index]
    if (!word) return

    // #018 AC-05：先量位置、再切视图（exec 回调是异步的，先切视图会量到详情页的位置 ≈0）
    const query = wx.createSelectorQuery()
    query.selectViewport().scrollOffset()
    query.exec((res) => {
      this._pendingScrollTop = (res && res[0] && res[0].scrollTop) || 0
      this.openWordDetail(word, index)
    })
  },

  /**
   * #018 进入单词详情（从 selectWord 拆出，便于"先量后切"）。
   * @param {Object} word  搜索结果项
   * @param {Number} index 该项在 searchResults 中的下标
   */
  openWordDetail(word, index) {
    this.dismissKeyboard()
    // 深拷贝避免引用问题
    const wordDetail = JSON.parse(JSON.stringify(word))
    // AI 结果中的索引位置，用于 add-word 接口的 selectedIndex
    wordDetail._resultIndex = index

    const expandAll = !this.data.collapseDefinitionOnQuery
    const definitions = wordDetail.definitions || []
    const initialExpanded = expandAll ? definitions.map((_, i) => i) : []
    const variantView = variantsUtil.buildVariantView(wordDetail.variants, this.data.variantDisplayMode)
    const variantText = variantView.text

    this.setData({
      wordDetail,
      expandedSense: initialExpanded,
      variantItems: variantView.items,
      variantText,
      variantsOverflow: false,
      variantsExpanded: false,
      // 切到新词时先清空上一个词的归属，避免闪一下旧状态
      membership: { loaded: false, inList: false, groupId: null, groupName: '' },
      allRelations: [],
      // #018 覆盖入口：管理员 + AI 结果 + 后端标记词库已存在
      canOverride: this.computeCanOverride(wordDetail),
      // #019 更多菜单：AI 结果不渲染按钮；「重新学习」仅在学习列表（fsrsCard 非空）时可见
      canShowMore: !wordDetail._fromAi,
      canReset: !wordDetail._fromAi && wordDetail.fsrsCard != null
    }, () => {
      this.measureVariantsOverflow(variantText)
      wx.pageScrollTo({ scrollTop: 0, duration: 0 })
    })

    // #014 补漏：异步查该词在当前词单里的归属（不阻塞详情渲染，失败静默降级）
    const wordId = wordDetail.word && wordDetail.word.id
    if (wordId !== undefined && wordId !== null && wordId !== '') {
      this.loadMembership(String(wordId))
    }
  },

  /**
   * #014 补漏：查该词在当前词单里的归属 + 该词所在的全部词单关系。
   *
   * 数据来源复用首页同款 `utils/wordlistGroup.js#fetchJoinLists`（内部调
   * `GET /api/wordlist/list?mineOnly=true&wordId=`），它给了：
   *   - containsWord：该词是否在此词单
   *   - groups[].containsWord：命中项即所在分组
   *
   * 同时把「该词所在的全部词单关系」缓存到 allRelations：
   * 因为普通加词改用了 update-relations（全量替换语义），提交时必须把
   * 其它词单的现有关系原样带上，否则会被后端清除（实测确认会丢数据）。
   *
   * @param {String} wordId 单词 id（字符串）
   */
  async loadMembership(wordId) {
    const wordListId = String(this.data.wordListId || '')
    if (!wordId || !wordListId) return

    // 记录进行中的查询，供 openGroupPicker 等待（避免过快点击丢「原位置」）
    this._membershipLoading = this._doLoadMembership(wordId, wordListId)
      .finally(() => { this._membershipLoading = null })
    return this._membershipLoading
  },

  /** loadMembership 的实际实现（拆分出来便于挂 loading 标记） */
  async _doLoadMembership(wordId, wordListId) {
    try {
      const res = await groupSource.fetchJoinLists(wordId)
      if (!res || res.code !== 200) {
        // 查询失败：不显示状态行，不弹错（辅助信息不该阻塞加词）
        this.setData({ membership: { loaded: false, inList: false, groupId: null, groupName: '' }, allRelations: [] })
        return
      }

      const lists = res.data || []

      // 1) 该词所在的全部关系（字符串 id），供 update-relations 拼全量
      const allRelations = lists
        .filter(w => w.containsWord)
        .map(w => {
          const hitGroup = (w.groups || []).find(g => g.containsWord)
          return {
            wordListId: String(w.id),
            groupId: hitGroup ? String(hitGroup.id) : null,
            // 以下两个仅内部使用，提交时只取 wordListId / groupId
            groupName: hitGroup ? (hitGroup.name || '') : ''
          }
        })

      // 2) 当前词单里的归属
      const current = lists.find(w => String(w.id) === wordListId)
      let membership = { loaded: true, inList: false, groupId: null, groupName: '' }
      if (current && current.containsWord) {
        const hitGroup = (current.groups || []).find(g => g.containsWord)
        membership = {
          loaded: true,
          inList: true,
          groupId: hitGroup ? String(hitGroup.id) : null,
          groupName: hitGroup ? (hitGroup.name || '') : ''
        }
      }

      this.setData({ membership, allRelations })
    } catch (e) {
      console.error('查询单词归属失败（已降级为不显示）:', e)
      this.setData({ membership: { loaded: false, inList: false, groupId: null, groupName: '' }, allRelations: [] })
    }
  },

  /* ===== #019 「更多」菜单（与查词详情页同规则） ===== */

  /** 切换更多菜单 */
  showCorrectionMenu() {
    this.setData({ showMenu: !this.data.showMenu })
  },

  /** AC-39：点空白关闭菜单 */
  closeMenu() {
    this.setData({ showMenu: false })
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

  /** 删除单词（仅管理员） */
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
            // AC-42：该页是页内切换，直接移除该条并让总数减 1（同一次 setData）
            const results = this.data.searchResults.slice()
            const pos = results.findIndex(r => String(r.id) === String(wordId))
            if (pos > -1) results.splice(pos, 1)
            const next = {
              searchResults: results,
              totalResults: Math.max(0, (this.data.totalResults || 0) - 1)
            }
            if (results.length === 0 && !this.data.isAiResult) next.showAiSearch = true
            this.setData(next)
            this.backToResults()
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

  /* ===== #019 重新学习 ===== */

  openResetConfirm() {
    this.setData({ showMenu: false, showResetConfirm: true })
  },

  cancelReset() {
    this.setData({ showResetConfirm: false })
  },

  async confirmReset() {
    if (this.data.resetting) return
    const detail = this.data.wordDetail
    const wordId = detail && detail.word && detail.word.id
    if (!wordId) {
      wx.showToast({ title: '单词信息缺失', icon: 'none' })
      return
    }

    const fsrsCard = detail.fsrsCard
    const expectedEpoch = fsrsCard && fsrsCard.epoch != null ? fsrsCard.epoch : 0

    this.setData({ resetting: true })
    try {
      await getApp().waitForLogin()
      const res = await dataSource.resetCard(wordId, expectedEpoch)

      if (res && res.code === 200) {
        this.setData({ showResetConfirm: false })
        wx.showToast({ title: '已重置，将从头开始', icon: 'none' })
        // #019 AC-46：重置成功 → 复习队列失效
        reviewQueueSignal.markChanged()
        // 重拉该词详情，让 fsrsCard 回到最新（保持当前列表与详情态）
        this.reloadCurrentDetail(wordId)
        return
      }

      this.setData({ showResetConfirm: false })
      wx.showToast({ title: (res && res.message) || '重新学习失败，请重试', icon: 'none' })
    } catch (error) {
      console.error('重新学习失败:', error)
      this.setData({ showResetConfirm: false })
    } finally {
      this.setData({ resetting: false })
    }
  },

  /** 重置后按 wordId 重拉详情（保留归属信息，不打断页内列表） */
  async reloadCurrentDetail(wordId) {
    try {
      const res = await wordApi.getDetail(wordId)
      if (!res || res.code !== 200 || !res.data) return
      const detail = res.data
      detail._resultIndex = this.data.wordDetail ? this.data.wordDetail._resultIndex : 0
      const variantView = variantsUtil.buildVariantView(detail.variants, this.data.variantDisplayMode)
      const variantText = variantView.text
      this.setData({
        wordDetail: detail,
        variantItems: variantView.items,
        variantText,
        variantsOverflow: false,
        variantsExpanded: false,
        canReset: detail.fsrsCard != null,
        canOverride: this.computeCanOverride(detail)
      }, () => {
        this.measureVariantsOverflow(variantText)
      })
    } catch (e) {
      console.error('重新加载详情失败:', e)
    }
  },

  backToResults() {
    this.setData({
      wordDetail: null,
      variantItems: [],
      variantText: '',
      variantsOverflow: false,
      variantsExpanded: false,
      canOverride: false
    }, () => {
      // #018 AC-06 / AC-07：恢复进入详情前的列表位置。
      //
      // ⚠️ 必须**无条件**滚动（含 scrollTop = 0）：
      // 小程序 setData 换内容后不会自动重置滚动位置，进入详情时滚到 0、
      // 用户在详情里往下读，返回时若"只在 >0 时才滚"就会停在详情页的滚动高度上，
      // 列表更长时该高度依然有效 → 表现为「按详情页的滚动位置展示列表」。
      //
      // 再校正一次：setData 回调时列表高度可能仍在收敛，首次滚动可能被截断
      // （同 wordlist-detail.js 的既有做法）。pageScrollTo 会自动截断越界值，AC-07 仍成立。
      const savedScrollTop = this._pendingScrollTop || 0
      wx.pageScrollTo({ scrollTop: savedScrollTop, duration: 0 })
      this._scrollCorrectTimer = setTimeout(() => {
        this._scrollCorrectTimer = null
        wx.pageScrollTo({ scrollTop: savedScrollTop, duration: 0 })
      }, 60)
    })
  },

  toggleSense(e) {
    const index = parseInt(e.currentTarget.dataset.index)
    const expanded = [...this.data.expandedSense]
    const idx = expanded.indexOf(index)
    if (idx > -1) expanded.splice(idx, 1)
    else expanded.push(index)
    this.setData({ expandedSense: expanded })
  },

  /* ================= #018 覆盖 ================= */

  /**
   * 覆盖：用本次 AI 数据替换词库中已存在单词的全部释义与例句（仅管理员）。
   *
   * 语义与审核页一致（后端既有，未改动）：删除该词全部释义与例句后用 AI 数据重建，
   * 并把该词加入目标词单（本页日志带 targetWordListId → 当前词单）。
   */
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

  /**
   * 执行覆盖（从 overrideWord 的确认回调进入）。
   * @param {String} logId          AI 查询日志 id（字符串，C-03）
   * @param {Number} selectedIndex 结果下标（不是 ID，需为数值）
   */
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
   * #018 覆盖成功后刷新内容（AC-21）。
   * 覆盖会重写释义与例句（新 id、新顺序），本地无权威数据，必须重新查询。
   * AI 结果的 word.id 为 null，因此按 kanji + kana 重新搜索并匹配那一条。
   */
  async reloadDetailAfterOverride() {
    const wordDetail = this.data.wordDetail
    if (!wordDetail || !wordDetail.word) return
    const keyword = wordDetail.word.kanji || wordDetail.word.kana
    if (!keyword) return

    try {
      const res = await wordApi.search(keyword, 1, this.data.pageSize)
      if (res.code !== 200 || !res.data || !res.data.data || res.data.data.length === 0) return

      const processed = this.processSearchResults(res.data.data)
      const targetKanji = wordDetail.word.kanji || ''
      const targetKana = wordDetail.word.kana || ''
      const matched = processed.find(item => {
        const w = item.word || {}
        return (w.kanji || '') === targetKanji && (w.kana || '') === targetKana
      }) || processed[0]

      const newDetail = JSON.parse(JSON.stringify(matched))
      // 保留 AI 溯源信息，便于再次覆盖或反馈
      newDetail._fromAi = wordDetail._fromAi
      newDetail._logId = wordDetail._logId
      newDetail._resultIndex = wordDetail._resultIndex

      const expandAll = !this.data.collapseDefinitionOnQuery
      const definitions = newDetail.definitions || []
      const variantView = variantsUtil.buildVariantView(newDetail.variants, this.data.variantDisplayMode)
      const variantText = variantView.text
      this.setData({
        wordDetail: newDetail,
        expandedSense: expandAll ? definitions.map((_, i) => i) : [],
        variantItems: variantView.items,
        variantText,
        variantsOverflow: false,
        variantsExpanded: false,
        canOverride: this.computeCanOverride(newDetail)
      }, () => {
        this.measureVariantsOverflow(variantText)
      })

      // 同步替换结果列表同一条，返回列表看到的是覆盖后的内容
      const results = this.data.searchResults.slice()
      const idx = results.findIndex(item => {
        const w = item.word || {}
        return (w.kanji || '') === targetKanji && (w.kana || '') === targetKana
      })
      if (idx > -1) {
        const updated = JSON.parse(JSON.stringify(matched))
        updated._fromAi = results[idx]._fromAi
        updated._logId = results[idx]._logId
        updated._resultIndex = results[idx]._resultIndex
        results[idx] = updated
        this.setData({ searchResults: results })
      }
    } catch (e) {
      // 刷新失败不影响"已覆盖"的既成事实：详情保留旧内容，用户可返回列表再进
      console.error('覆盖后刷新详情失败:', e)
    }
  },

  /* ================= 音频 ================= */

  async playAudio(e) {
    const audioId = e.currentTarget.dataset.audioId
    if (this.data.currentAudio) this.data.currentAudio.stop()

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
    }
  },

  _playBase64Audio(base64Data) {
    const innerAudioContext = wx.createInnerAudioContext()
    innerAudioContext.src = `data:audio/mpeg;base64,${base64Data}`
    innerAudioContext.onError((err) => {
      console.error('播放失败:', err)
    })
    innerAudioContext.onEnded(() => {
      this.setData({ currentAudio: null })
    })
    innerAudioContext.play()
    this.setData({ currentAudio: innerAudioContext })
  },

  /* ================= 加入当前词单（分组弹层 + 提交） ================= */

  /**
   * 打开分组选择弹层：首行恒为「无分组」，其后为当前词单分组。
   *
   * 勾选语义对齐首页 `pages/home` 的 `openJoin`：
   *   - **原位置默认勾选**：该词若当前就在本词单的某分组/未分组，那一行初始就是勾选态，
   *     行尾显示「原位置」标签；再点它一次 = 取消（= 提交时从词单移除）。
   *   - **该词不在词单时，初始不勾选任何行**（`joinSel` 在首页也就是 origKeys，为空）。
   *     #015 的记忆只用来"预选"（给出建议选中项），不改变"这一行是否算原位置"。
   *
   * 为什么把"记忆预选"与"原位置勾选"分开：
   *   若把记忆值当成初始勾选、同时又按"点已勾选=取消"处理，
   *   用户点那个默认项时会变成取消勾选，导致什么都没提交（本页曾踩过）。
   */
  openGroupPicker() {
    // 归属还在查询中：先等它完成再弹层，避免「原位置」因时序丢失
    // （实测过快点击会读到 loaded:false，弹层就没有「原位置」标签、默认勾选也退化成记忆值）
    if (this._membershipLoading) {
      wx.showLoading({ title: '加载中...', mask: true })
      this._membershipLoading.then(() => {
        wx.hideLoading()
        this.buildAndShowPicker()
      }).catch(() => {
        wx.hideLoading()
        this.buildAndShowPicker()
      })
      return
    }
    this.buildAndShowPicker()
  },

  /** 真正构建并展示分组弹层（openGroupPicker 的同步主体） */
  buildAndShowPicker() {
    const options = [{ key: NONE_GROUP_KEY, name: '无分组', groupId: null }]
    this.data.groups.forEach(g => {
      options.push({ key: String(g.id), name: g.name, groupId: String(g.id) })
    })

    const m = this.data.membership
    // 原位置：该词当前在本词单里的位置（用于显示「原位置」标签 + 默认勾选）
    const inList = !!(m.loaded && m.inList)
    const origKey = inList ? (m.groupId === null ? NONE_GROUP_KEY : String(m.groupId)) : null

    // 初始勾选：在词单 → 原位置；不在词单 → 用记忆值做预选（仅预选，不算原位置）
    const preselected = inList ? origKey : this.resolveRememberedGroupKey()

    this.setData({
      showGroupPicker: true,
      groupOptions: options,
      // 记录原位置（null 表示该词不在词单，没有任何行是原位置）
      origGroupKey: origKey,
      groupSelectedKey: preselected,
      groupCanConfirm: !!preselected
    })
  },

  /**
   * 计算弹层默认选中的 key（#015 记忆）。
   * @returns {String} 真实分组 id，或 NONE_GROUP_KEY
   */
  resolveRememberedGroupKey() {
    const wordListId = this.data.wordListId
    if (!wordListId) return NONE_GROUP_KEY

    const { found, groupId } = groupMemory.getRememberedGroupId(wordListId)
    if (!found) return NONE_GROUP_KEY
    // 上次特意选的就是「无分组」
    if (groupId === null) return NONE_GROUP_KEY

    // 记忆的分组必须仍在当前词单的分组列表里，否则视为过期
    const exists = this.data.groups.some(g => String(g.id) === String(groupId))
    if (!exists) {
      // 分组被删/换了词单：静默清理这条记忆，避免下次再判断一次
      groupMemory.forgetGroupId(wordListId)
      return NONE_GROUP_KEY
    }
    return groupId
  },

  /**
   * 点击弹层某行：切换勾选（对齐首页 onJoinTap）。
   * - 点已勾选的行 → 取消勾选（若取消的是原位置 = 提交时移除该词）
   * - 点未勾选的行 → 勾选它，并取消其它行（单选互斥）
   *
   * 注意：这里的"已勾选"判断的是**当前勾选态**，不是"是否原位置"。
   * 该词不在词单、但被 #015 记忆预选时，那一行虽然初始是勾选态，
   * 用户点它仍是"取消预选"（不会误提交），这是符合直觉的。
   */
  onGroupRowTap(e) {
    const key = e.currentTarget.dataset.key
    if (!key) return
    const current = this.data.groupSelectedKey
    const next = (current === key) ? '' : key
    this.setData({
      groupSelectedKey: next,
      // 没有勾选任何行时「确定」置灰（对齐首页 joinCanGo）
      groupCanConfirm: !!next
    })
  },

  closeGroupPicker() {
    this.setData({ showGroupPicker: false })
  },

  /** 阻止弹层内容区域点击冒泡到遮罩 */
  noop() {},

  /** 当前选中的 groupId：字符串或 null（无分组）。未勾选任何行时返回 undefined */
  getSelectedGroupId() {
    const key = this.data.groupSelectedKey
    if (!key) return undefined // 未勾选
    if (key === NONE_GROUP_KEY) return null
    return String(key)
  },

  /** 确认加入：普通结果走 update-relations，AI 结果走 /api/ai-dict/add-word */
  async confirmAdd() {
    if (this.data.submitting) return
    const wordDetail = this.data.wordDetail
    if (!wordDetail) return

    const wordListId = this.data.wordListId
    if (!wordListId) {
      wx.showToast({ title: '词单信息缺失', icon: 'none' })
      return
    }
    const groupId = this.getSelectedGroupId()

    // AI 结果没有「移除」语义（add-word 只负责入库/提交审核），必须选一行
    if (wordDetail._fromAi && groupId === undefined) {
      wx.showToast({ title: '请选择分组', icon: 'none' })
      return
    }

    this.setData({ submitting: true })
    wx.showLoading({ title: '加入中...', mask: true })
    try {
      let res
      let successTitle = '已加入词单'

      if (wordDetail._fromAi) {
        // AI 结果：带 logId + selectedIndex（索引，不是 ID）+ 目标词单/分组
        const logId = wordDetail._logId
        const selectedIndex = wordDetail._resultIndex
        if (!logId || selectedIndex === undefined || selectedIndex === null) {
          wx.hideLoading()
          wx.showToast({ title: 'AI 结果信息缺失', icon: 'none' })
          this.setData({ submitting: false })
          return
        }
        res = await aiDictApi.addWordFromWordlist(logId, selectedIndex, wordListId, groupId)
        if (res.code === 200) {
          // 非管理员（needAudit=true）：提交审核，审核通过后由后端加入目标词单
          const needAudit = !!(res.data && res.data.needAudit)
          successTitle = needAudit
            ? '已提交审核，审核通过后将加入词单'
            : '已加入词单'
        }
      } else {
        // 普通结果：wordId 必须存在（后端雪花 ID 序列化为字符串，全程字符串）
        const rawId = wordDetail.word && wordDetail.word.id
        const wordId = (rawId !== undefined && rawId !== null) ? String(rawId) : ''
        if (!wordId) {
          wx.hideLoading()
          wx.showToast({ title: '单词信息缺失', icon: 'none' })
          this.setData({ submitting: false })
          return
        }
        // #014 补漏：普通加词改用 update-relations（与首页一致，支持加/改分组/移除）。
        // ⚠️ 该接口是**全量替换**：后端会先清空该词在所有本人可修改词单里的关系，
        //    再按 targets 重建。所以必须把「其它词单的现有关系」原样带上，
        //    否则会静默删除那些关系（已实测确认会丢数据）。
        const targets = this.buildRelationsTargets(wordListId, groupId)
        res = await groupSource.updateRelations(wordId, targets)
      }

      wx.hideLoading()
      if (res.code === 200) {
        // #015 只在**成功**时写记忆：失败不记，避免记住一个没真正生效的选择。
        // 勾选被取消（移除）时 getSelectedGroupId() 返回 undefined，此时不写记忆。
        if (groupId !== undefined) {
          groupMemory.rememberGroupId(wordListId, groupId)
        }
        this.setData({ showGroupPicker: false })
        wx.showToast({
          title: successTitle,
          icon: 'none',
          duration: successTitle === '已加入词单' ? 1500 : 2000
        })
        // 加词成功后本地更新归属，避免刚加完仍显示旧状态（不做二次请求）
        this.applyMembershipLocally(wordListId, groupId)
        // 留在页内继续查词（不返回）
      } else {
        // 业务错误请求层已统一弹 toast，页面不重复弹
        console.error('加入词单失败:', res.message)
      }
    } catch (error) {
      wx.hideLoading()
      // 网络/超时请求层已统一弹 toast，页面不重复弹
      console.error('加入词单失败:', error)
    } finally {
      this.setData({ submitting: false })
    }
  },

  /**
   * 组装 update-relations 的 targets（全量）。
   *
   * ⚠️ 为什么必须拼全量：`WordListService.updateWordListRelations` 会先
   * `deleteModifiableRelationsByWordId` 清空该词在**所有本人可修改词单**里的关系，
   * 再按 targets 重建。本页弹层只展示「当前词单」，若只传这一项，
   * 该词在其它词单里的关系会被静默删除（已实测确认）。首页之所以安全，
   * 是因为它的弹层列出了该词所在的所有词单、勾选即全量。
   *
   * 拼装规则：
   *   targets = 其它词单的现有关系（原样保留 groupId）
   *           + 当前词单：勾选了 → { wordListId, groupId }
   *                        取消勾选（groupId === undefined）→ 不加（= 移除）
   *
   * @param {String} wordListId 当前词单 id（字符串）
   * @param {String|null|undefined} groupId 当前词单的目标分组；undefined 表示移除
   * @returns {Array<{wordListId:String, groupId:String|null}>}
   */
  buildRelationsTargets(wordListId, groupId) {
    const currentId = String(wordListId)
    const others = (this.data.allRelations || [])
      .filter(r => String(r.wordListId) !== currentId)
      .map(r => ({
        wordListId: String(r.wordListId),
        groupId: (r.groupId === null || r.groupId === undefined) ? null : String(r.groupId)
      }))

    if (groupId === undefined) {
      // 取消勾选 → 该词从当前词单移除，其余词单关系保持不变
      return others
    }
    return others.concat([{
      wordListId: currentId,
      groupId: (groupId === null) ? null : String(groupId)
    }])
  },

  /**
   * 加词/移除成功后，本地更新归属状态与关系缓存（不发二次请求）。
   * @param {String} wordListId 当前词单 id
   * @param {String|null|undefined} groupId 目标分组；undefined 表示已移除
   */
  applyMembershipLocally(wordListId, groupId) {
    const currentId = String(wordListId)
    const others = (this.data.allRelations || [])
      .filter(r => String(r.wordListId) !== currentId)

    // 1) 关系缓存
    let allRelations = others
    if (groupId !== undefined) {
      const gname = (this.data.groups.find(g => String(g.id) === String(groupId)) || {}).name || ''
      allRelations = others.concat([{
        wordListId: currentId,
        groupId: (groupId === null) ? null : String(groupId),
        groupName: (groupId === null) ? '' : gname
      }])
    }

    // 2) 归属状态
    let membership
    if (groupId === undefined) {
      membership = { loaded: true, inList: false, groupId: null, groupName: '' }
    } else {
      const gname = (this.data.groups.find(g => String(g.id) === String(groupId)) || {}).name || ''
      membership = {
        loaded: true,
        inList: true,
        groupId: (groupId === null) ? null : String(groupId),
        groupName: (groupId === null) ? '' : gname
      }
    }

    this.setData({ membership, allRelations })
  },

  /* ================= AI 查词 ================= */

  async startAiSearch() {
    const keyword = this.data.searchKeyword.trim()
    if (!keyword) return
    if (this.data.aiQueryExhausted) {
      wx.showToast({ title: '今日 AI 查词次数已用完', icon: 'none' })
      return
    }

    this.setData({
      aiStreaming: true,
      aiStatus: 'generating',
      aiPhaseText: '正在提交查询…',
      aiError: ''
    })

    try {
      const { aiDictModel, aiDictTemperature, aiDictThinking, aiDictReasoningEffort } = this.data
      const thinking = aiDictThinking ? true : false
      const reasoningEffort = aiDictThinking ? (aiDictReasoningEffort || 'medium') : null

      // 1. 提交异步查询，获取 logId
      const submitRes = await aiDictApi.submitAsyncQuery(keyword, thinking, reasoningEffort, aiDictModel, aiDictTemperature)
      if (submitRes.code !== 200 || !submitRes.data || !submitRes.data.logId) {
        throw new Error(submitRes.message || '提交查询失败')
      }
      const logId = submitRes.data.logId
      this.setData({ aiPhaseText: '已提交，生成中…' })

      // 2. 轮询查询结果
      const asyncRes = await this.pollAiQueryResult(logId)

      if (asyncRes.code === 200 && asyncRes.data) {
        const { status, results, errorMessage } = asyncRes.data
        if (status === 'failed') {
          this.setData({
            aiStreaming: false,
            aiStatus: 'failed',
            aiPhaseText: '',
            aiError: errorMessage || 'AI 查词失败，请重试'
          })
          return
        }
        if (status === 'success' && results && results.length > 0) {
          const processed = this.processSearchResults(results)
          processed.forEach(item => {
            item._logId = logId
            item._fromAi = true
          })
          this.setData({
            searchResults: processed,
            showAiSearch: false,
            aiStreaming: false,
            aiStatus: '',
            aiPhaseText: '',
            aiError: '',
            isAiResult: true,
            hasMoreResults: false,
            currentPage: 1,
            totalResults: processed.length
          })
          this.refreshAiQueryUsage()
          // #018 记录到共用的最近查询（与首页同一份）
          this.setData({ recentSearches: recentSearch.push(keyword) })
        } else {
          this.setData({
            aiStreaming: false,
            aiStatus: 'failed',
            aiPhaseText: '',
            aiError: 'AI 未找到相关释义，换个关键词试试'
          })
        }
      } else {
        throw new Error(asyncRes.message || '查询结果获取失败')
      }
    } catch (error) {
      console.error('AI查词失败:', error)
      this.setData({
        aiStreaming: false,
        aiStatus: 'failed',
        aiPhaseText: '',
        aiError: (error && error.message) || 'AI 查词失败，请重试'
      })
    }
  },

  /**
   * 轮询异步查词结果（与 home 一致：2s 间隔、总上限 5 分钟、连续失败 3 次放弃）
   * 单次轮询为短请求，规避 iOS 上 wx.request 60s 超时上限
   */
  async pollAiQueryResult(logId) {
    const POLL_INTERVAL = 2000
    const TOTAL_TIMEOUT = 5 * 60 * 1000
    const MAX_CONSECUTIVE_FAILURES = 3

    const deadline = Date.now() + TOTAL_TIMEOUT
    let consecutiveFailures = 0

    while (Date.now() < deadline && consecutiveFailures < MAX_CONSECUTIVE_FAILURES) {
      try {
        const res = await aiDictApi.queryAsyncResult(logId)
        consecutiveFailures = 0
        if (res.code === 200 && res.data && res.data.status) {
          if (res.data.status === 'success' || res.data.status === 'failed') {
            return res
          }
        }
      } catch (e) {
        consecutiveFailures++
        console.warn('轮询失败，继续重试:', consecutiveFailures, e && e.message)
      }
      await new Promise((r) => setTimeout(r, POLL_INTERVAL))
    }

    if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
      throw new Error('网络不稳定，AI 查词中断，请稍后重试')
    }
    throw new Error('AI 查词超时，请稍后重试')
  },

  /* ================= 搜索结果预处理（复制自 home.js） ================= */

  /**
   * 根据后端返回的 matchType 和 matchContent 进行高亮显示
   * matchType: exact/prefix/contain/conjugation/definition
   */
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
        // 供 wx:key 使用：优先取单词 id，AI 结果无 id 时退回索引，保证列表 key 唯一
        id: (word && word.id != null) ? word.id : (item.id != null ? item.id : idx),
        word,
        definitions,
        _kanjiSegments: kanjiSegments,
        _kanaSegments: kanaSegments,
        _summaryDef: summaryDef
      }
    })
  },

  /** 前缀匹配高亮：在文本中查找能匹配的最佳位置，返回 [{ text, highlight }] */
  buildPrefixHighlightSegments(text, matchContent) {
    if (!text || !matchContent) return [{ text: text || '', highlight: false }]

    let bestMatchPos = -1
    let bestMatchLength = 0
    for (let startPos = 0; startPos < text.length; startPos++) {
      let matchedLength = 0
      const remainingTextLength = text.length - startPos
      const minLength = Math.min(remainingTextLength, matchContent.length)
      for (let i = 0; i < minLength; i++) {
        if (text[startPos + i] === matchContent[i]) matchedLength++
        else break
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
  }
})
