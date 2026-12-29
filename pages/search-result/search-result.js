// pages/search-result/search-result.js
// #019 查词结果页：首页 → 本页（结果列表）→ 详情页。
// 本页自己发起查询（支持就地改词重查，不压栈），点条目后把条目对象暂存并跳详情页。
const { wordApi, aiDictApi, userApi, authApi } = require('../../utils/api')
const recentSearch = require('../../utils/recentSearch')
const searchStage = require('../../utils/searchStage')
const { normalizePrefillKeyword } = require('../../utils/missingWord')
const learningConfigSync = require('../../utils/learningConfigSync')

Page({
  data: {
    searchKeyword: '',
    searchFocus: false,
    searchFailed: false,
    loading: false,
    searchResults: [],
    statusBarHeight: 20,
    // AI 查词
    showAiSearch: false,
    aiStreaming: false,
    aiStatus: '',
    aiPhaseText: '',
    aiError: '',
    isAiResult: false,
    aiQueryLimit: 0,
    aiQueryUsedToday: 0,
    aiQueryRemain: 0,
    aiQueryExhausted: false,
    // AI 查词配置
    aiDictModel: null,
    aiDictTemperature: null,
    aiDictThinking: false,
    aiDictReasoningEffort: null,
    // 分页
    currentPage: 1,
    pageSize: 20,
    totalResults: 0,
    hasMoreResults: false,
    loadingMore: false
  },

  async onLoad(options) {
    const windowInfo = wx.getWindowInfo()
    this.setData({ statusBarHeight: windowInfo.statusBarHeight || 20 })

    // 取首页暂存的关键词（不经 URL，避免 2000 字符被截断）
    const staged = searchStage.takeQuery(options && options.t)
    if (!staged || !staged.keyword) {
      wx.showToast({ title: '查询信息已失效，请重新查询', icon: 'none' })
      setTimeout(() => wx.navigateBack(), 800)
      return
    }

    // AC-17：搜索框预填本次关键词，方便就地改词
    this.setData({ searchKeyword: staged.keyword })

    // C-05：需要 token 的请求先等登录完成
    await getApp().waitForLogin()

    this.loadCollapseConfig()
    await this.doSearch(staged.keyword)
  },

  /** 加载释义折叠配置与 AI 查词次数限制（#032：等待 AI 配置在途保存防竞态） */
  async loadCollapseConfig() {
    try {
      await learningConfigSync.waitPendingSave('aiDictConfig')
      const res = await userApi.getLearningConfig()
      if (res && res.code === 200 && res.data) {
        learningConfigSync.applyServerConfig(res.data)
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
      console.error('加载释义折叠配置失败:', e)
    }
  },

  _updateAiQueryRemain() {
    const limit = this.data.aiQueryLimit || 0
    const used = this.data.aiQueryUsedToday || 0
    const remain = Math.max(0, limit - used)
    this.setData({
      aiQueryRemain: remain,
      aiQueryExhausted: limit > 0 && remain <= 0
    })
  },

  async refreshAiQueryUsage() {
    try {
      const res = await userApi.getLearningConfig()
      if (res.code === 200 && res.data) {
        this.setData({
          aiQueryLimit: res.data.aiQueryLimit != null ? res.data.aiQueryLimit : 0,
          aiQueryUsedToday: res.data.aiQueryUsedToday != null ? res.data.aiQueryUsedToday : 0
        })
        this._updateAiQueryRemain()
      }
    } catch (e) {
      console.error('刷新 AI 查词次数失败:', e)
    }
  },

  onHide() {
    this.dismissKeyboard()
  },

  noop() {},

  onSearchInput(e) {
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

  /** #028 开启 hold-keyboard 后，点搜索栏外区域或提交时显式收起键盘 */
  dismissKeyboard() {
    if (!this._isInputFocused && !this.data.searchFocus) return
    this._isInputFocused = false
    if (this.data.searchFocus) {
      this.setData({ searchFocus: false })
    }
    wx.hideKeyboard()
  },

  /** #019 / #028：只清输入并保持/恢复聚焦，不查、不清结果、不提示；取消原 300ms 延迟 */
  clearKeyword() {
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

  /** 提交查询（首次进入与就地改词重查共用；重查不压栈，AC-17） */
  async handleSearch() {
    const keyword = this.data.searchKeyword.trim()
    if (!keyword) {
      wx.showToast({ title: '请输入查询内容', icon: 'none' })
      return
    }
    this.dismissKeyboard()
    await this.doSearch(keyword)
  },

  retrySearch() {
    this.handleSearch()
  },

  async doSearch(keyword) {
    this.setData({
      loading: true,
      searchFailed: false,
      searchResults: [],
      showAiSearch: false,
      isAiResult: false,
      aiStatus: '',
      aiError: '',
      aiStreaming: false,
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
        // AC-20：成功查询写入共用最近查询
        recentSearch.push(keyword)
      } else {
        this.setData({ searchResults: [], showAiSearch: true })
      }
    } catch (error) {
      console.error('查询失败:', error)
      this.setData({ searchFailed: true })
    } finally {
      this.setData({ loading: false })
    }
  },

  /** 返回首页（与系统返回等价） */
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
   * 点结果项 → 跳详情页（AC-13）
   * 条目对象经内存暂存传递；URL 只带短令牌。
   */
  selectWord(e) {
    if (this._navigating) return
    const index = e.currentTarget.dataset.index
    const item = this.data.searchResults[index]
    if (!item) return

    const token = searchStage.stageItem({
      item,
      index,
      keyword: this.data.searchKeyword.trim(),
      isAiResult: this.data.isAiResult
    })
    if (!token) return

    this._navigating = true
    this.dismissKeyboard()
    wx.navigateTo({
      url: `/pages/search-detail/search-detail?t=${token}`,
      complete: () => { this._navigating = false }
    })
  },

  /** 详情页删除/覆盖后回写（AC-24 / AC-25 / AC-41） */
  applyDetailChange(payload) {
    if (!payload) return
    const results = this.data.searchResults.slice()
    const idx = payload.index != null ? payload.index : -1

    if (payload.removed) {
      // 删除：移除该条 + 总数减 1，同一次 setData（AC-41「不得出现中间态」）
      const pos = idx > -1 && results[idx] ? idx : results.findIndex(r => String(r.id) === String(payload.id))
      if (pos > -1) results.splice(pos, 1)
      const next = {
        searchResults: results,
        totalResults: Math.max(0, (this.data.totalResults || 0) - 1)
      }
      // AC-44：删空后切无结果态，不留「找到 0 个结果」的空列表
      if (results.length === 0 && !this.data.isAiResult) {
        next.showAiSearch = true
      }
      this.setData(next)
      return
    }

    if (payload.item) {
      // 覆盖：替换该条，不动总数
      const pos = idx > -1 && results[idx] ? idx : results.findIndex(r => String(r.id) === String(payload.id))
      if (pos > -1) {
        results[pos] = payload.item
        this.setData({ searchResults: results })
      }
    }
  },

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
      wx.showToast({ title: '加载失败', icon: 'none' })
    } finally {
      this.setData({ loadingMore: false })
    }
  },

  /** AI 查词（沿用首页实现） */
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

      const submitRes = await aiDictApi.submitAsyncQuery(keyword, thinking, reasoningEffort, aiDictModel, aiDictTemperature)
      if (submitRes.code !== 200 || !submitRes.data || !submitRes.data.logId) {
        throw new Error(submitRes.message || '提交查询失败')
      }
      const logId = submitRes.data.logId
      this.setData({ aiPhaseText: '已提交，生成中…' })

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
          recentSearch.push(keyword)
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

  /** 轮询异步查词结果（沿用首页实现：#001 截止时间制 + 容忍单次失败） */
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

  /**
   * 预处理搜索结果：根据后端返回的 matchType 和 matchContent 进行高亮显示
   * （原样从首页迁入，不改逻辑）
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
          const kanji = word.kanji || ''
          const kana = word.kana || ''
          kanjiSegments = this.buildPrefixHighlightSegments(kanji, matchContent)
          kanaSegments = this.buildPrefixHighlightSegments(kana, matchContent)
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
      const remainingTextLength = text.length - startPos
      const minLength = Math.min(remainingTextLength, matchContent.length)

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
  }
})
