// pages/home/home.js
const { wordApi, audioApi, wordlistApi, aiDictApi, aiAuditApi, userApi, authApi } = require('../../utils/api')
const groupSource = require('../../utils/wordlistGroup')
// #018 最近查询：与词单内查词页共用一份（模块内部落盘、去重、10 条上限、10 字符截断）
const recentSearch = require('../../utils/recentSearch')

Page({
  data: {
    searchKeyword: '',
    loading: false,
    searchResults: [],
    wordDetail: null,
    // #018 最近查询：[{ keyword, label }]；由 utils/recentSearch 统一维护（含初始 4 条落盘）
    recentSearches: [],
    expandedSense: [0],
    currentAudio: null,
    statusBarHeight: 20,
    // 加入词单弹层
    showJoin: false,
    joinLoading: false,
    joinSubmitting: false,
    joinLists: [],        // 词单列表 [{ id, name, wordCount, containsWord, groups, isLastJoined, lastJoinedGroupId }]
    joinView: [],         // 视图树
    joinGroupsMap: {},    // { wordListId: [{ id, name, color, wordCount }] }
    joinExpanded: {},     // { wordListId: true } 展开的分组
    joinSel: [],          // 选中的目标 key：'w:词单id'（未分组）或 'g:分组id'
    joinHint: '',
    joinGoText: '确定',
    joinCanGo: false,
    joinOrigKeys: [],     // 原位置 key 集合
    joinScrollInto: '',   // 上次加入定位滚动目标
    // AI 查词
    showAiSearch: false,
    aiStreaming: false,
    aiStatus: '',        // '' | generating | failed
    aiPhaseText: '',     // 等待期间的阶段文案
    aiError: '',         // 失败原因（内联展示，不再弹 toast）
    aiFeedbackDone: false,  // 防止重复提交反馈
    aiFeedbackType: '',     // 反馈类型：'correct' 符合预期 / 'incorrect' 不符合预期 / '' 未反馈
    isAiResult: false,      // 当前搜索结果是否来自 AI 查词
    // AI 查词次数限制
    aiQueryLimit: 0,        // 每日 AI 查词限制次数
    aiQueryUsedToday: 0,    // 当日已使用的 AI 查词次数
    aiQueryRemain: 0,       // 剩余 AI 查词次数（limit - used）
    aiQueryExhausted: false, // 是否已达 AI 查词次数上限
    // 释义折叠配置
    collapseDefinitionOnQuery: false,
    // AI 查词配置
    aiDictModel: null,
    aiDictTemperature: null,
    aiDictThinking: false,
    aiDictReasoningEffort: null,
    // 更多菜单
    showMenu: false,
    // 是否为管理员（可删除单词）
    isAdmin: false,
    // 防重复点击状态
    favoriting: false,
    // #018 覆盖请求在途标记（防重复提交）
    overriding: false,
    // #018 是否显示底部「覆盖」按钮（管理员 + AI 结果 + 后端标记词库已存在）
    canOverride: false,
    // 分页相关
    currentPage: 1,
    pageSize: 20,
    totalResults: 0,
    hasMoreResults: false,
    loadingMore: false
  },

  async onLoad() {
    // 获取状态栏高度用于自定义导航栏（不依赖登录，立即执行）
    const windowInfo = wx.getWindowInfo()
    this.setData({ statusBarHeight: windowInfo.statusBarHeight || 20 })

    // #018 最近查询：本地数据，不依赖登录，立即渲染
    this.setData({ recentSearches: recentSearch.list() })

    // 等待登录完成，再发需要 token 的请求，避免未登录时 401 触发重复登录
    await getApp().waitForLogin()

    this.checkAdmin()
    this.loadDefaultWordListId()
    this.loadCollapseConfig()
  },

  onShow() {
    this._visible = true
    // #018 从词单内查词页切回时可能已有新记录，重新读一次保证两页同步（AC-10）
    this.setData({ recentSearches: recentSearch.list() })
    // 返回首页时重新加载配置，确保设置修改后能及时生效
    this.loadCollapseConfig()
  },

  onHide() {
    // 只记录可见性：AI 查词轮询不中断（#001 方案 A），但提示不能弹到别的页面
    this._visible = false
  },

  /** 加载释义折叠配置及 AI 查词次数限制 */
  async loadCollapseConfig() {
    try {
      const res = await userApi.getLearningConfig()
      if (res.code === 200 && res.data) {
        const collapse = res.data.collapseDefinitionOnQuery === 1
        this.setData({
          collapseDefinitionOnQuery: collapse,
          aiQueryLimit: res.data.aiQueryLimit != null ? res.data.aiQueryLimit : 0,
          aiQueryUsedToday: res.data.aiQueryUsedToday != null ? res.data.aiQueryUsedToday : 0,
          aiDictModel: res.data.aiDictModel || null,
          aiDictTemperature: res.data.aiDictTemperature != null ? parseFloat(res.data.aiDictTemperature) : null,
          aiDictThinking: res.data.aiDictThinking === 1,
          aiDictReasoningEffort: res.data.aiDictReasoningEffort || null
        })
        this._updateAiQueryRemain()
      }
    } catch (e) {
      console.error('加载释义折叠配置失败:', e)
    }
  },

  /** 刷新 AI 查词已用次数 */
  async refreshAiQueryUsage() {
    try {
      const res = await userApi.getLearningConfig()
      if (res.code === 200 && res.data) {
        this.setData({
          aiQueryLimit: res.data.aiQueryLimit != null ? res.data.aiQueryLimit : 0,
          aiQueryUsedToday: res.data.aiQueryUsedToday != null ? res.data.aiQueryUsedToday : 0,
          aiDictModel: res.data.aiDictModel || null,
          aiDictTemperature: res.data.aiDictTemperature != null ? parseFloat(res.data.aiDictTemperature) : null,
          aiDictThinking: res.data.aiDictThinking === 1,
          aiDictReasoningEffort: res.data.aiDictReasoningEffort || null
        })
        this._updateAiQueryRemain()
      }
    } catch (e) {
      console.error('刷新 AI 查词次数失败:', e)
    }
  },

  /** 根据 limit 与已用次数计算剩余次数及是否达上限 */
  _updateAiQueryRemain() {
    const { aiQueryLimit, aiQueryUsedToday } = this.data
    const remain = aiQueryLimit > 0 ? Math.max(0, aiQueryLimit - aiQueryUsedToday) : 0
    const exhausted = aiQueryLimit > 0 && aiQueryUsedToday >= aiQueryLimit
    this.setData({
      aiQueryRemain: remain,
      aiQueryExhausted: exhausted
    })
  },

  /** 加载并缓存默认词单（收藏夹）ID */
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

  onSearchInput(e) {
    this.setData({
      searchKeyword: e.detail.value
    })
  },

  async handleSearch() {
    const keyword = this.data.searchKeyword.trim()
    if (!keyword) {
      wx.showToast({
        title: '请输入查询内容',
        icon: 'none'
      })
      return
    }

    // #018 AC-08：新查询作废上一次的位置记录
    this._pendingScrollTop = 0

    this.setData({
      loading: true,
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
        // 预处理搜索结果：使用后端返回的 matchType 和 matchContent 进行高亮
        const processed = this.processSearchResults(res.data.data)
        this.setData({
          searchResults: processed,
          currentPage: res.data.page || 1,
          totalResults: res.data.total || 0,
          hasMoreResults: res.data.hasNext || false
        })

        // #018 记录到共用的最近查询（去重置顶、10 条上限、落盘）
        this.setData({ recentSearches: recentSearch.push(keyword) })
      } else {
        this.setData({ searchResults: [], showAiSearch: true })
      }
    } catch (error) {
      console.error('查询失败:', error)
      // 请求层已弹「请求超时，请重试」；关键词保留，用户可直接再点「查询」重试
    } finally {
      this.setData({ loading: false })
    }
  },

  applySearch(e) {
    // #018 item.keyword 是完整关键词（展示用的是截断后的 label，查询必须用完整值）
    const keyword = e.currentTarget.dataset.keyword
    this.setData({ searchKeyword: keyword })
    this.handleSearch()
  },

  selectWord(e) {
    const index = e.currentTarget.dataset.index
    const word = this.data.searchResults[index]
    if (!word) return

    // #018 AC-05：先量位置、再切视图。
    // createSelectorQuery().exec 的回调是异步的，若像原来那样"先 setData 切详情、
    // 回调里再存 scrollTop"，量到的会是详情页的位置（≈0），返回时就丢了位置。
    // 所以把切视图整体挪进回调，保证顺序是「量完 → 才切」。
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
   * @param {Number} index 该项在 searchResults 中的下标（AI 反馈需要）
   */
  openWordDetail(word, index) {
    // 深拷贝避免引用问题，并确保数据结构完整
    const wordDetail = JSON.parse(JSON.stringify(word))
    // 保存 AI 查词结果中的索引位置，用于反馈接口的 selectedIndex
    wordDetail._resultIndex = index

    // 根据配置决定释义是否默认展开
    const expandAll = !this.data.collapseDefinitionOnQuery
    const definitions = wordDetail.definitions || []
    const initialExpanded = expandAll ? definitions.map((_, i) => i) : []

    // 从本地缓存恢复该单词的 AI 反馈状态，返回后再进入仍保留
    const feedback = this.getCachedAiFeedback(wordDetail._logId, index)

    this.setData({
      wordDetail: wordDetail,
      expandedSense: initialExpanded,
      aiFeedbackDone: !!feedback,
      aiFeedbackType: feedback || '',
      canOverride: this.computeCanOverride(wordDetail)
    }, () => {
      // 进入单词详情，滚动到顶部
      wx.pageScrollTo({
        scrollTop: 0,
        duration: 0
      })
    })
  },

  /**
   * #018 是否显示底部「覆盖」按钮（AC-17 / AC-19）。
   *
   * 四个条件全部成立才显示：
   *   1. 当前用户是管理员（后端 approve-override 也要求 userType==1）
   *   2. 详情来自 AI 查词结果（普通词典结果没有 logId，物理上无法覆盖）
   *   3. 有 logId
   *   4. 后端标记「词库中已存在同汉字 + 同假名的词」
   *
   * 第 4 条必须严格 === true：null（后端算不出）与字段缺失（旧版后端）
   * 都按"不可覆盖"处理 —— 宁可少给一个按钮，也不给一个点了必然失败的操作。
   *
   * 为什么不在前端自己按 kanji+kana 判断：前端没有全量词库，逐词查库会变成 N 次请求，
   * 且判定口径必然与后端漂移（后端用 selectIdsByKanjiKana 精确匹配）。
   *
   * @param {Object}  wordDetail      当前详情
   * @param {Boolean} [isAdmin]       覆盖身份判断。传入时以它为准，
   *                                  用于 setData 之前（此时 this.data.isAdmin 还是旧值）
   * @returns {Boolean}
   */
  computeCanOverride(wordDetail, isAdmin) {
    if (!wordDetail) return false
    const admin = (isAdmin === undefined) ? this.data.isAdmin : !!isAdmin
    if (!admin) return false
    if (!wordDetail._fromAi) return false
    if (!wordDetail._logId) return false
    return wordDetail.existingInDictionary === true
  },

  backToResults() {
    this.setData({ wordDetail: null }, () => {
      // #018 AC-06 / AC-07：恢复进入详情前的列表位置。
      //
      // ⚠️ 必须**无条件**滚动，包括 scrollTop = 0 的情况：
      // 小程序在 setData 换内容后不会自动重置滚动位置，进入详情时我们滚到了 0、
      // 用户在详情里往下读了很远，返回时若"只在 >0 时才滚"，页面会停在详情页的
      // 那个滚动高度上——而列表通常更长，这个高度依然有效，于是表现为
      // 「按详情页的滚动位置展示列表」。所以 0 也必须显式滚回去。
      //
      // 为什么要再校正一次：setData 回调时列表节点已完成替换，但高度可能仍在收敛，
      // 首次 pageScrollTo 可能被当时的最大可滚高度截断（同 wordlist-detail.js 的既有做法）。
      // pageScrollTo 自身会把越界值截断到最大可滚高度，天然满足 AC-07。
      const savedScrollTop = this._pendingScrollTop || 0
      wx.pageScrollTo({ scrollTop: savedScrollTop, duration: 0 })
      this._scrollCorrectTimer = setTimeout(() => {
        this._scrollCorrectTimer = null
        wx.pageScrollTo({ scrollTop: savedScrollTop, duration: 0 })
      }, 60)
    })
  },

  /** 切换更多菜单 */
  showCorrectionMenu() {
    this.setData({ showMenu: !this.data.showMenu })
  },

  /** 关闭菜单 */
  closeMenu() {
    this.setData({ showMenu: false })
  },

  /** 进入单词纠错页面 */
  goCorrection() {
    this.setData({ showMenu: false })
    const wordId = this.data.wordDetail && this.data.wordDetail.word && this.data.wordDetail.word.id
    if (!wordId) return
    wx.navigateTo({
      url: `/pages/correction-word/correction-word?wordId=${wordId}`
    })
  },

  /** 进入释义纠错页面 */
  goDefinitionCorrection() {
    this.setData({ showMenu: false })
    const wordId = this.data.wordDetail && this.data.wordDetail.word && this.data.wordDetail.word.id
    if (!wordId) return
    wx.navigateTo({
      url: `/pages/correction-definition/correction-definition?wordId=${wordId}`
    })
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
      // #018 管理员身份是 canOverride 的必要条件：若详情已打开（onLoad 后才拿到用户信息），
      // 需要按新身份重算一次，否则覆盖按钮会一直不出现。
      // 必须显式传 isAdmin：此刻 this.data.isAdmin 还是旧值。
      canOverride: this.computeCanOverride(this.data.wordDetail, isAdmin)
    })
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

  /**
   * #018 覆盖：用本次 AI 数据替换词库中已存在单词的全部释义与例句（仅管理员）。
   *
   * 语义（后端既有，未改动）：删除该词**全部**释义与例句后用 AI 数据重建，
   * 并把该词加入默认收藏夹（日志无目标词单时）。
   * 接口要求词库存在同 kanji + kana 的词，所以入口只在该条件成立时渲染（canOverride）。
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
   * 执行覆盖（从 overrideWord 的确认回调进入，便于单独验证提交路径）。
   * @param {String} logId         AI 查询日志 id（字符串，C-03）
   * @param {Number} selectedIndex 结果在 response 中的下标（不是 ID，需为数值）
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
      // 请求层（utils/request.js）已统一 toast 后端 message，这里不再重复弹（AC-22），
      // 只留可排查的日志出口（C-06）。
      wx.hideLoading()
      console.error('覆盖失败:', error)
    } finally {
      this.setData({ overriding: false })
    }
  },

  /**
   * #018 覆盖成功后刷新内容（AC-21）。
   *
   * 为什么必须重新拉详情：覆盖会重写释义与例句（新 id、新顺序），本地没有权威数据，
   * 直接改本地只会和库不一致。
   *
   * 注意：AI 结果的 word.id 为 null，只有重新查询词典才能拿到库里的 id，
   * 所以这里按 kanji + kana 重新查一次搜索，用匹配到的第一条重绘详情。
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
      // 按汉字 + 假名精确找覆盖过的那条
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
      this.setData({
        wordDetail: newDetail,
        expandedSense: expandAll ? definitions.map((_, i) => i) : [],
        canOverride: this.computeCanOverride(newDetail)
      })

      // 同步替换结果列表中同一条，返回列表时看到的是覆盖后的内容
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

  clearSearch() {
    // #018 AC-08：重新查询/清空时丢弃已记录的位置
    this._pendingScrollTop = 0
    this.setData({
      searchKeyword: '',
      searchResults: [],
      wordDetail: null,
      showAiSearch: false,
      isAiResult: false,
      aiFeedbackDone: false,
      aiFeedbackType: '',
      currentPage: 1,
      totalResults: 0,
      hasMoreResults: false
    })
  },

  toggleSense(e) {
    const index = parseInt(e.currentTarget.dataset.index)
    let expanded = [...this.data.expandedSense]
    const idx = expanded.indexOf(index)

    console.log('点击义项:', index, '当前展开:', expanded)

    if (idx > -1) {
      // 已展开，收起
      expanded.splice(idx, 1)
    } else {
      // 未展开，展开
      expanded.push(index)
    }

    console.log('更新后展开:', expanded)

    this.setData({
      expandedSense: expanded
    })
  },

  async playAudio(e) {
    const audioId = e.currentTarget.dataset.audioId

    // 停止当前播放的音频
    if (this.data.currentAudio) {
      this.data.currentAudio.stop()
    }

    // 尝试从缓存获取 base64
    const cacheKey = `audio_${audioId}`
    let base64Data = null

    try {
      base64Data = wx.getStorageSync(cacheKey)
    } catch (err) {
      console.log('读取音频缓存失败:', err)
    }

    if (base64Data) {
      // 命中缓存，直接播放
      console.log('音频命中缓存:', audioId)
      this._playBase64Audio(base64Data)
      return
    }

    // 未命中缓存，请求接口
    try {
      wx.showLoading({ title: '加载中...' })

      const res = await audioApi.getBase64(audioId)

      wx.hideLoading()

      if (res.code === 200 && res.data) {
        // 写入缓存
        try {
          wx.setStorageSync(cacheKey, res.data)
          console.log('音频已缓存:', audioId)
        } catch (err) {
          console.log('写入音频缓存失败:', err)
        }

        this._playBase64Audio(res.data)
      }
    } catch (error) {
      wx.hideLoading()
      console.error('播放音频失败:', error)
      wx.showToast({
        title: '播放失败',
        icon: 'none'
      })
    }
  },

  // 播放 base64 音频
  _playBase64Audio(base64Data) {
    const innerAudioContext = wx.createInnerAudioContext()
    innerAudioContext.src = `data:audio/mpeg;base64,${base64Data}`

    innerAudioContext.onPlay(() => {
      console.log('开始播放')
    })

    innerAudioContext.onError((err) => {
      console.error('播放失败:', err)
      wx.showToast({
        title: '播放失败',
        icon: 'none'
      })
    })

    innerAudioContext.onEnded(() => {
      console.log('播放结束')
      this.setData({ currentAudio: null })
    })

    innerAudioContext.play()
    this.setData({ currentAudio: innerAudioContext })
  },

  /** 当前单词 id */
  getWordId() {
    return this.data.wordDetail && this.data.wordDetail.word
      ? String(this.data.wordDetail.word.id)
      : ''
  },

  /** 打开加入词单弹层：加载我的词单列表，原位置默认勾选 */
  async openJoin() {
    const wordId = this.getWordId()
    if (!wordId) {
      wx.showToast({ title: '单词信息缺失', icon: 'none' })
      return
    }
    this.setData({ showJoin: true, joinLoading: true, joinScrollInto: '' })
    this._targetWordListId = null
    this._targetGroupId = null
    try {
      const res = await groupSource.fetchJoinLists(wordId)
      if (res.code === 200) {
        const lists = res.data || []

        // 预取的分组信息填充到 joinGroupsMap（供视图树与 key 反查使用）
        const groupsMap = {}
        lists.forEach(w => { groupsMap[w.id] = w.groups || [] })

        // 原位置：containsWord 的词单；若单词落在某分组内则精确到分组，否则为词单未分组
        const origKeys = lists.filter(w => w.containsWord).map(w => {
          const inGroup = (w.groups || []).find(g => g.containsWord)
          return inGroup ? ('g:' + inGroup.id) : ('w:' + w.id)
        })

        // 默认展开分组：已加入的分组，或上次加入的分组
        const joinExpanded = {}
        lists.forEach(w => {
          const joinedInGroup = w.containsWord && (w.groups || []).some(g => g.containsWord)
          const lastInGroup = w.lastJoinedGroupId != null
          if (joinedInGroup || lastInGroup) {
            joinExpanded[w.id] = true
          }
        })

        // 定位目标优先级：既是上次也是已加入 > 上次加入 > 已加入
        let targetWordListId = null
        let targetGroupId = null

        // 1. 既是上次加入也是已加入
        let target = lists.find(w => w.isLastJoined && w.containsWord)
        // 2. 上次加入
        if (!target) target = lists.find(w => w.isLastJoined)
        // 3. 已加入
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
        this.setData({ showJoin: false })
      }
    } catch (e) {
      console.error('打开加入词单失败:', e)
      wx.showToast({ title: '获取词单失败', icon: 'none' })
      this.setData({ showJoin: false })
    } finally {
      this.setData({ joinLoading: false })
      this.buildJoinView()
      // 定位目标：先滚到词单行，再滚到具体分组行（若有）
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

  /** 展开/收起词单分组（分组已预取，仅切换展开态） */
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

  /** key -> { wordListId }：g:分组id 需要反查所属词单（用于同词单互斥） */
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

  /** 点击词单行 / 分组行：切换勾选（同词单内互斥，可取消原位置） */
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

  /** 根据 joinSel 推导视图树 + 提示 + 按钮状态 */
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
        // 上次加入的是分组时，词单行不加「上次」，仅在对应分组行标注
        lastJoined: !!wl.isLastJoined && wl.lastJoinedGroupId == null,
        expanded: !!expanded[wl.id],
        hasGroups: loaded.length > 0,
        groups
      }
    })

    const hasChange = sel.length !== origKeys.length || sel.some(k => !origSet[k])
    const hint = `加入 ${sel.length} 个词单`

    this.setData({
      joinView,
      joinHint: hint,
      joinCanGo: hasChange,
      joinGoText: '确定'
    })
  },

  /** 关闭弹层 */
  closeJoin() {
    this._targetWordListId = null
    this._targetGroupId = null
    this.setData({ showJoin: false, joinScrollInto: '' })
  },

  /** 提交加入词单（全量替换） */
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
        this.setData({ showJoin: false })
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

  /** 阻止弹层内容区域点击冒泡到遮罩 */
  noop() {},

  /** AI 查词 — 同步接口，返回与 search 相同的数据结构 */
  async startAiSearch() {
    const keyword = this.data.searchKeyword.trim()
    if (!keyword) return

    // 次数限制：已达上限则不允许继续查询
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
      // 只有开启思维模式时才传递 thinking 和 reasoningEffort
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
          // 复用搜索结果的处理和展示逻辑，并注入 logId 和来源标记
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

          // AI 查词成功后刷新已用次数
          this.refreshAiQueryUsage()

          // #018 记录到共用的最近查询（与普通查词同一份）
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
      // 请求层已提示过超时/断网；这里把原因留在页面上，切页回来也能看到（AC-16）
      this.setData({
        aiStreaming: false,
        aiStatus: 'failed',
        aiPhaseText: '',
        aiError: (error && error.message) || 'AI 查词失败，请重试'
      })
    }
  },

  /**
   * 轮询异步查词结果
   * 单次轮询为短请求，规避 iOS 上 wx.request 60s 超时上限
   *
   * #001：改为截止时间制 + 容忍单次失败
   *   - 总时长钉死 5 分钟，避免单次 60s 超时把总时长拖长
   *   - 单次请求失败不终止，连续失败 3 次才放弃（AC-17）
   * @param {Long} logId 查询 ID
   * @returns {Promise} 最终结果（status=success 或 failed）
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
        // 只要拿到响应就认为网络是通的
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
      // 使用缓存的默认词单 ID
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
        this.setData({
          'wordDetail.isFavorited': !isFavorited
        })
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

  /** 构建 AI 反馈本地缓存 key */
  _aiFeedbackKey(logId, index) {
    return `ai_feedback_${logId}_${index}`
  },

  /** 读取缓存的 AI 反馈类型（'correct' / 'incorrect' / ''） */
  getCachedAiFeedback(logId, index) {
    if (!logId) return ''
    try {
      return wx.getStorageSync(this._aiFeedbackKey(logId, index)) || ''
    } catch (e) {
      console.error('读取 AI 反馈缓存失败:', e)
      return ''
    }
  },

  /** 写入 AI 反馈类型到本地缓存 */
  setCachedAiFeedback(logId, index, type) {
    if (!logId) return
    try {
      wx.setStorageSync(this._aiFeedbackKey(logId, index), type)
    } catch (e) {
      console.error('写入 AI 反馈缓存失败:', e)
    }
  },

  /** AI 反馈：不符合预期 */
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

  /** AI 反馈：符合预期并加入词库 */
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

  /**
   * 预处理搜索结果：根据后端返回的 matchType 和 matchContent 进行高亮显示
   * matchType: exact/prefix/contain/conjugation/definition
   * matchContent: 匹配的具体内容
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

      // 根据匹配类型进行不同的高亮处理
      if (matchType === 'definition') {
        // 释义匹配：找到匹配的释义作为预览，并高亮匹配内容
        const matchedDef = definitions.find(d =>
          d.definitionCn && d.definitionCn.includes(matchContent)
        )
        if (matchedDef) {
          summaryDef = {
            ...matchedDef,
            _highlightedCn: this.buildPrefixHighlightSegments(matchedDef.definitionCn || '', matchContent)
          }
        }
        // 保留所有释义用于详情页展示
        definitions = definitions.map(d => ({
          ...d,
          _highlightedCn: [{ text: d.definitionCn || '', highlight: false }]
        }))
      } else {
        // 汉字/假名匹配：前缀高亮（从左到右逐字符匹配）
        if (matchContent) {
          const kanji = word.kanji || ''
          const kana = word.kana || ''

          // 高亮 kanji 中从左边开始匹配的部分
          kanjiSegments = this.buildPrefixHighlightSegments(kanji, matchContent)

          // 高亮 kana 中从左边开始匹配的部分
          kanaSegments = this.buildPrefixHighlightSegments(kana, matchContent)
        }

        // 给所有释义生成普通分段（不高亮）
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

  /**
   * 前缀匹配高亮：在文本中查找匹配位置，从左边开始逐字符比对，匹配的部分高亮
   * 例如："移り変わる" 匹配 "変わって"，高亮 "変わ"
   * 返回 [{ text, highlight }]
   */
  buildPrefixHighlightSegments(text, matchContent) {
    if (!text || !matchContent) return [{ text: text || '', highlight: false }]

    // 在文本中查找能匹配的最佳位置
    let bestMatchPos = -1
    let bestMatchLength = 0

    for (let startPos = 0; startPos < text.length; startPos++) {
      let matchedLength = 0
      const remainingTextLength = text.length - startPos
      const minLength = Math.min(remainingTextLength, matchContent.length)

      // 从当前位置开始逐字符比对
      for (let i = 0; i < minLength; i++) {
        if (text[startPos + i] === matchContent[i]) {
          matchedLength++
        } else {
          break
        }
      }

      // 记录最长的匹配
      if (matchedLength > bestMatchLength) {
        bestMatchLength = matchedLength
        bestMatchPos = startPos
      }
    }

    // 如果找到匹配的部分，构建分段
    if (bestMatchLength > 0 && bestMatchPos >= 0) {
      const segments = []

      // 前面未匹配的部分
      if (bestMatchPos > 0) {
        segments.push({ text: text.substring(0, bestMatchPos), highlight: false })
      }

      // 匹配的部分（高亮）
      segments.push({
        text: text.substring(bestMatchPos, bestMatchPos + bestMatchLength),
        highlight: true
      })

      // 后面未匹配的部分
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

  /**
   * 将文本按关键字拆分为高亮/非高亮分段（精确匹配，区分大小写）
   * 返回 [{ text, highlight }]
   */
  buildHighlightSegments(text, keyword) {
    if (!text || !keyword) return [{ text: text || '', highlight: false }]
    const segments = []
    let lastIdx = 0

    let idx = text.indexOf(keyword, lastIdx)
    while (idx !== -1) {
      if (idx > lastIdx) {
        segments.push({ text: text.substring(lastIdx, idx), highlight: false })
      }
      segments.push({ text: text.substring(idx, idx + keyword.length), highlight: true })
      lastIdx = idx + keyword.length
      idx = text.indexOf(keyword, lastIdx)
    }
    if (lastIdx < text.length) {
      segments.push({ text: text.substring(lastIdx), highlight: false })
    }
    return segments.length > 0 ? segments : [{ text, highlight: false }]
  },

  /** 加载更多搜索结果 */
  async loadMoreResults() {
    if (this.data.loadingMore || !this.data.hasMoreResults) {
      return
    }

    const keyword = this.data.searchKeyword.trim()
    if (!keyword) return

    const nextPage = this.data.currentPage + 1

    this.setData({ loadingMore: true })

    try {
      const res = await wordApi.search(keyword, nextPage, this.data.pageSize)
      if (res.code === 200 && res.data && res.data.data && res.data.data.length > 0) {
        // 预处理新数据
        const processed = this.processSearchResults(res.data.data)
        // 追加到现有结果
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
      wx.showToast({
        title: '加载失败',
        icon: 'none'
      })
    } finally {
      this.setData({ loadingMore: false })
    }
  },

  onUnload() {
    // #018 返回列表的滚动校正定时器可能还没触发就离开页面，先清掉
    if (this._scrollCorrectTimer) {
      clearTimeout(this._scrollCorrectTimer)
      this._scrollCorrectTimer = null
    }
    // 页面卸载时停止音频
    if (this.data.currentAudio) {
      this.data.currentAudio.stop()
      this.data.currentAudio.destroy()
    }
  }
})
