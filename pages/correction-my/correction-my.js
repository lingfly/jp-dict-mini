// pages/correction-my/correction-my.js
const { correctionApi, missingWordApi } = require('../../utils/api')
const accentUtil = require('../../utils/accent')
const { parsePageResponse } = require('../../utils/missingWord')

const MISSING_PAGE_SIZE = 10

// 词性 value → 中文 label 映射
const WORD_TYPE_MAP = {
  'verb-godan-transitive': '五段他动词',
  'verb-godan-intransitive': '五段自动词',
  'verb-godan-both': '五段自他兼用',
  'verb-ichidan-transitive': '一段他动词',
  'verb-ichidan-intransitive': '一段自动词',
  'verb-ichidan-both': '一段自他兼用',
  'verb-suru-transitive': 'サ変他动词',
  'verb-suru-intransitive': 'サ変自动词',
  'verb-suru-irregular': 'サ変不规则',
  'verb-kuru-irregular': 'カ変不规则',
  'i-adjective': 'い形容词',
  'na-adjective': 'な形容词',
  'noun-common': '普通名词',
  'noun-proper': '专有名词',
  'noun-verbal': 'サ変名词',
  'noun-adjectival': '形容动词词干',
  'noun-temporal': '时间名词',
  'noun-counter': '助数词',
  'adverb': '普通副词',
  'adverb-to': 'と副词',
  'adverb-degree': '程度副词',
  'adverb-frequency': '频率副词',
  'adverb-temporal': '时间副词',
  'particle-case': '格助词',
  'particle-adverbial': '副助词',
  'particle-conjunctive': '接续助词',
  'particle-final': '终助词',
  'conjunction': '接续词',
  'interjection': '感叹词',
  'prefix': '接头词',
  'suffix': '接尾词',
  'pronoun-personal': '人称代词',
  'pronoun-demonstrative': '指示代词',
  'determiner-demonstrative': '指示连体词',
  'expression-idiom': '惯用句/连语',
  'expression-greeting': '寒暄用语'
}

/** 将词性 value 字符串（逗号分隔）转为中文 label */
function translateWordType(typeStr) {
  if (!typeStr) return ''
  return typeStr
    .split(',')
    .map(s => s.trim())
    .filter(Boolean)
    .map(v => WORD_TYPE_MAP[v] || v)
    .join('、')
}

/** 为单词纠错列表项补充中文词性字段与音调展示字段 */
function formatWordItem(item) {
  const hasCorrection = item.correctionAccent != null
  return {
    ...item,
    wordWordTypeCn: translateWordType(item.wordWordType),
    correctionWordTypeCn: translateWordType(item.correctionWordType),
    wordAccentText: accentUtil.toText(item.wordAccent),
    correctionAccentText: accentUtil.toText(hasCorrection ? item.correctionAccent : item.wordAccent),
    accentChanged: hasCorrection && !accentUtil.equals(item.correctionAccent, item.wordAccent)
  }
}

Page({
  data: {
    // 当前 tab: 'word' | 'definition' | 'missing'
    currentTab: 'word',
    // 单词纠错列表
    wordList: [],
    wordLoading: true,
    // 释义纠错列表
    definitionList: [],
    definitionLoading: false,
    // #031 未收录单词列表（单列表分页查看本人全部提交）
    missingList: [],
    missingLoading: false,
    missingLoadingMore: false,
    missingPage: 1,
    missingHasMore: false,
    missingError: false
  },

  onLoad() {
    this._initialized = false
    this._missingReqSeq = 0
    this.loadWordList().finally(() => {
      this._initialized = true
    })
  },

  onShow() {
    // 首次进入由 onLoad 加载，避免重复请求；从详情页返回时刷新当前 Tab
    if (!this._initialized) return
    this.refreshCurrentTab()
  },

  async onPullDownRefresh() {
    try {
      await this.refreshCurrentTab()
    } finally {
      wx.stopPullDownRefresh()
    }
  },

  /** 刷新当前 Tab */
  refreshCurrentTab() {
    const tab = this.data.currentTab
    if (tab === 'word') {
      return this.loadWordList()
    }
    if (tab === 'definition') {
      return this.loadDefinitionList()
    }
    return this.loadMissingList(1)
  },

  /** 切换 tab */
  switchTab(e) {
    const tab = e.currentTarget.dataset.tab
    if (!tab || tab === this.data.currentTab) return
    this.setData({ currentTab: tab })
    if (tab === 'word') {
      this.loadWordList()
    } else if (tab === 'definition') {
      this.loadDefinitionList()
    } else if (tab === 'missing') {
      this.loadMissingList(1)
    }
  },

  /** 加载单词纠错列表 */
  async loadWordList() {
    this.setData({ wordLoading: true })
    try {
      const res = await correctionApi.listMy()
      if (res.code === 200) {
        const list = (res.data || []).map(formatWordItem)
        this.setData({ wordList: list })
      } else {
        wx.showToast({ title: res.message || '加载失败', icon: 'none' })
      }
    } catch (error) {
      console.error('加载单词纠错列表失败:', error)
      wx.showToast({ title: '加载失败', icon: 'none' })
    } finally {
      this.setData({ wordLoading: false })
    }
  },

  /** 加载释义纠错列表 */
  async loadDefinitionList() {
    this.setData({ definitionLoading: true })
    try {
      const res = await correctionApi.listMyDefinitions()
      if (res.code === 200) {
        this.setData({ definitionList: res.data || [] })
      } else {
        wx.showToast({ title: res.message || '加载失败', icon: 'none' })
      }
    } catch (error) {
      console.error('加载释义纠错列表失败:', error)
      wx.showToast({ title: '加载失败', icon: 'none' })
    } finally {
      this.setData({ definitionLoading: false })
    }
  },

  /** 进入单词纠错详情 */
  goWordDetail(e) {
    const index = e.currentTarget.dataset.index
    const item = this.data.wordList[index]
    if (!item) return
    const data = encodeURIComponent(JSON.stringify(item))
    wx.navigateTo({
      url: `/pages/correction-my-word-detail/correction-my-word-detail?data=${data}`
    })
  },

  /** 进入释义纠错详情 */
  goDefinitionDetail(e) {
    const index = e.currentTarget.dataset.index
    const item = this.data.definitionList[index]
    if (!item || !item.id) return
    wx.navigateTo({
      url: `/pages/correction-my-definition-detail/correction-my-definition-detail?correctionId=${item.id}`
    })
  },

  /** #031 加载本人提交的未收录单词（不传 status，分页查全部） */
  async loadMissingList(pageNum = 1) {
    const seq = ++this._missingReqSeq
    const isFirstPage = pageNum === 1

    if (isFirstPage) {
      this.setData({ missingLoading: true, missingError: false })
    } else {
      this.setData({ missingLoadingMore: true })
    }

    try {
      // C-05：需要 token 的请求先等登录完成
      await getApp().waitForLogin()
      if (seq !== this._missingReqSeq) return

      const res = await missingWordApi.listMy(pageNum, MISSING_PAGE_SIZE)
      if (seq !== this._missingReqSeq) return

      if (res && res.code === 200) {
        const { items, hasMore } = parsePageResponse(res.data, pageNum, MISSING_PAGE_SIZE)
        const nextList = isFirstPage ? items : [...this.data.missingList, ...items]
        this.setData({
          missingList: nextList,
          missingPage: pageNum,
          missingHasMore: hasMore,
          missingError: false
        })
      } else {
        // 错误 Toast 已由 utils/request.js 统一提示，页面不叠加第二条（#001）
        if (isFirstPage && this.data.missingList.length === 0) {
          this.setData({ missingError: true })
        }
      }
    } catch (error) {
      if (seq !== this._missingReqSeq) return
      console.error('加载未收录单词列表失败:', error)
      // 错误 Toast 已由 utils/request.js 统一提示，已有列表保留不清空（AC-13）
      if (isFirstPage && this.data.missingList.length === 0) {
        this.setData({ missingError: true })
      }
    } finally {
      if (seq === this._missingReqSeq) {
        if (isFirstPage) {
          this.setData({ missingLoading: false })
        } else {
          this.setData({ missingLoadingMore: false })
        }
      }
    }
  },

  /** #031 加载下一页未收录单词 */
  loadMoreMissing() {
    if (this.data.missingLoading || this.data.missingLoadingMore || !this.data.missingHasMore) {
      return
    }
    this.loadMissingList(this.data.missingPage + 1)
  },

  /** #031 首屏失败重试 */
  retryMissingList() {
    this.loadMissingList(1)
  }
})
