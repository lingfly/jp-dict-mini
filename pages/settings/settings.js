// pages/settings/settings.js
const { userApi } = require('../../utils/api')
const fsrs = require('../../utils/fsrs/fsrs')
const fsrsParams = require('../../utils/fsrs/params')
const learningConfigSync = require('../../utils/learningConfigSync')
const variantsUtil = require('../../utils/variants')
const app = getApp()

const STRICT_INT_RE = /^\d+$/
const STRICT_DECIMAL_RE = /^\d+(\.\d+)?$/

Page({
  data: {
    isAdmin: false,
    learningConfig: {
      dailyNewWords: 10,
      voiceConfig: false,
      collapseDefinitionOnQuery: false,
      collapseDefinitionOnReview: false,
      variantDisplayMode: variantsUtil.DEFAULT_VARIANT_DISPLAY_MODE,
      aiDictModel: '',
      aiDictTemperature: '',
      aiDictThinking: false,
      aiDictReasoningEffort: ''
    },
    // 异形表记展示模式（#033）：不展示 / 仅展示常用（默认） / 全量展示
    variantDisplayLabels: variantsUtil.VARIANT_DISPLAY_LABELS,
    variantDisplayIndex: variantsUtil.indexOfVariantDisplayMode(variantsUtil.DEFAULT_VARIANT_DISPLAY_MODE),
    showVariantPicker: false,
    tempVariantIndex: variantsUtil.indexOfVariantDisplayMode(variantsUtil.DEFAULT_VARIANT_DISPLAY_MODE),
    // 输入框受控文本（#032：支持校验失败/接口失败强制回滚显示）
    dailyNewWordsInput: '10',
    aiDictTemperatureInput: '',
    loading: true,
    modelOptions: ['deepseek-v4-flash', 'deepseek-v4-pro'],
    showModelPicker: false,
    tempModelIndex: 0,
    reasoningEffortOptions: ['low', 'medium', 'high', 'xhigh', 'max'],
    showReasoningPicker: false,
    tempReasoningIndex: 0,
    // FSRS 用户参数（#004）：先按缓存/默认渲染，服务端返回后覆盖
    fsrsRetention: 0.9,
    fsrsMaximumInterval: 36500,
    fsrsRetentionIndex: 2,
    fsrsIntervalIndex: 5,
    retentionLabels: fsrsParams.RETENTION_LABELS,
    intervalLabels: fsrsParams.INTERVAL_LABELS,
    showRetentionPicker: false,
    tempRetentionIndex: 2,
    showIntervalPicker: false,
    tempIntervalIndex: 5
  },

  onLoad() {
    this._unloaded = false
    this._configLoaded = false
    this._dailyNewWordsDraft = String(this.data.learningConfig.dailyNewWords)
    this._aiDictTemperatureDraft = this.data.learningConfig.aiDictTemperature
    this._pendingDailyValue = undefined
    this._pendingTempKey = undefined
    this.checkAdmin()
    this.syncFsrsView(fsrsParams.getCurrent())
    const cachedVariantMode = learningConfigSync.getVariantDisplayModeCache()
    this.setData({
      'learningConfig.variantDisplayMode': cachedVariantMode,
      variantDisplayIndex: variantsUtil.indexOfVariantDisplayMode(cachedVariantMode)
    })
    this.loadConfig()
  },

  onUnload() {
    this._unloaded = true
    if (!this._configLoaded) return
    // #032 AC-08 / AC-10：离开页面保底保存（非法草稿静默放弃，已保存/在途自动去重）
    this.saveDailyNewWords(this._dailyNewWordsDraft, { fromUnload: true })
    if (this.data.isAdmin) {
      this.saveTemperature(this._aiDictTemperatureDraft, { fromUnload: true })
    }
  },

  /** 把 FSRS 参数同步到界面（值 + picker 下标） */
  syncFsrsView(parameters) {
    this.setData({
      fsrsRetention: parameters.requestRetention,
      fsrsMaximumInterval: parameters.maximumInterval,
      fsrsRetentionIndex: fsrsParams.indexOfRetention(parameters.requestRetention),
      fsrsIntervalIndex: fsrsParams.indexOfInterval(parameters.maximumInterval)
    })
  },

  checkAdmin() {
    const userInfo = app.globalData.userInfo || wx.getStorageSync('userInfo')
    const isAdmin = !!(userInfo && userInfo.userType === 1)
    this.setData({ isAdmin })
  },

  async loadConfig() {
    try {
      // C-05 / #032 AC-14：冷启动等待静默登录完成后再拉取配置，并刷新管理员可见性
      await app.waitForLogin()
      if (this._unloaded) return
      this.checkAdmin()

      const res = await userApi.getLearningConfig()
      if (this._unloaded) return
      if (res && res.code === 200 && res.data) {
        const dailyNewWords = res.data.dailyNewWords || 10
        const aiDictTemperature = res.data.aiDictTemperature != null ? String(res.data.aiDictTemperature) : ''
        const variantDisplayMode = variantsUtil.normalizeVariantDisplayMode(res.data.variantDisplayMode)
        const dailyText = String(dailyNewWords)
        this._dailyNewWordsDraft = dailyText
        this._aiDictTemperatureDraft = aiDictTemperature
        this._configLoaded = true

        this.setData({
          learningConfig: {
            dailyNewWords,
            voiceConfig: res.data.voiceConfig != null ? !!res.data.voiceConfig : false,
            collapseDefinitionOnQuery: res.data.collapseDefinitionOnQuery === 1,
            collapseDefinitionOnReview: res.data.collapseDefinitionOnReview === 1,
            variantDisplayMode,
            aiDictModel: res.data.aiDictModel || '',
            aiDictTemperature,
            aiDictThinking: res.data.aiDictThinking === 1,
            aiDictReasoningEffort: res.data.aiDictReasoningEffort || ''
          },
          variantDisplayIndex: variantsUtil.indexOfVariantDisplayMode(variantDisplayMode),
          dailyNewWordsInput: dailyText,
          aiDictTemperatureInput: aiDictTemperature,
          loading: false
        })
        // 同步本机折叠状态、异形展示模式与服务端 FSRS 参数（字段缺失/非法按项回落默认）
        learningConfigSync.applyServerConfig(res.data)
        this.syncFsrsView(fsrs.applyServerConfig(res.data))
      } else {
        this.setData({ loading: false })
      }
    } catch (error) {
      console.error('加载学习配置失败:', error)
      // 保留 onLoad 时按缓存/默认渲染的 FSRS 参数，不阻塞页面
      if (!this._unloaded) {
        this.setData({ loading: false })
      }
    }
  },

  // ===== 每日新词数量（#032：严格校验 + 确认/失焦/离开保底 + 防重 + 防竞态）=====

  onDailyNewWordsInput(e) {
    const raw = e && e.detail ? String(e.detail.value) : ''
    this._dailyNewWordsDraft = raw
    this.setData({ dailyNewWordsInput: raw })
  },

  onDailyNewWordsConfirm(e) {
    const raw = e && e.detail && e.detail.value !== undefined
      ? String(e.detail.value)
      : this._dailyNewWordsDraft
    this._dailyNewWordsDraft = raw
    this.saveDailyNewWords(raw, { fromUnload: false })
  },

  onDailyNewWordsBlur(e) {
    const raw = e && e.detail && e.detail.value !== undefined
      ? String(e.detail.value)
      : this._dailyNewWordsDraft
    this._dailyNewWordsDraft = raw
    this.saveDailyNewWords(raw, { fromUnload: false })
  },

  saveDailyNewWords(rawValue, opts) {
    const fromUnload = !!(opts && opts.fromUnload)
    if (!fromUnload && this._unloaded) return

    const trimmed = String(rawValue == null ? '' : rawValue).trim()
    const savedValue = this.data.learningConfig.dailyNewWords
    const savedText = String(savedValue)

    const isValidInt = STRICT_INT_RE.test(trimmed)
    const value = isValidInt ? parseInt(trimmed, 10) : NaN
    if (!isValidInt || isNaN(value) || value < 1 || value > 100) {
      // AC-09：非法值离开静默放弃；失焦/确认提示并回滚原已保存值
      if (!fromUnload && !this._unloaded) {
        wx.showToast({ title: '请输入1-100之间的数字', icon: 'none' })
        this._dailyNewWordsDraft = savedText
        this.setData({ dailyNewWordsInput: savedText })
      }
      return
    }

    if (value === savedValue) {
      if (!fromUnload && !this._unloaded && this.data.dailyNewWordsInput !== savedText) {
        this._dailyNewWordsDraft = savedText
        this.setData({ dailyNewWordsInput: savedText })
      }
      return
    }

    // AC-11：同值正在提交中，跳过重复请求
    if (this._pendingDailyValue === value) return
    this._pendingDailyValue = value

    const task = (async () => {
      try {
        const res = await userApi.updateLearningConfig({ dailyNewWords: value })
        if (res && res.code === 200) {
          const nextText = String(value)
          if (!this._unloaded) {
            this._dailyNewWordsDraft = nextText
            this.setData({
              'learningConfig.dailyNewWords': value,
              dailyNewWordsInput: nextText
            })
            if (!fromUnload) {
              wx.showToast({ title: '已更新', icon: 'success' })
            }
          }
        } else if (!this._unloaded) {
          // request.js 对非 200 业务码走 resolve 且已统一提示，这里回滚界面显示（AC-13）
          const rollbackText = String(this.data.learningConfig.dailyNewWords)
          this._dailyNewWordsDraft = rollbackText
          this.setData({ dailyNewWordsInput: rollbackText })
        }
      } catch (error) {
        console.error('更新每日新词数量失败:', error)
        if (!this._unloaded) {
          const rollbackText = String(this.data.learningConfig.dailyNewWords)
          this._dailyNewWordsDraft = rollbackText
          this.setData({ dailyNewWordsInput: rollbackText })
        }
      } finally {
        if (this._pendingDailyValue === value) {
          this._pendingDailyValue = undefined
        }
      }
    })()

    return learningConfigSync.trackPendingSave('dailyNewWords', task)
  },

  // 切换单词发音（#033：切到统一部分更新接口并补齐非 200/异常回滚；不接入自动播音）
  async onToggleVoiceConfig(e) {
    const prevValue = this.data.learningConfig.voiceConfig
    const boolValue = !!e.detail.value
    this.setData({ 'learningConfig.voiceConfig': boolValue })
    try {
      const res = await userApi.updateLearningConfig({ voiceConfig: boolValue ? 1 : 0 })
      if (!(res && res.code === 200) && !this._unloaded) {
        this.setData({ 'learningConfig.voiceConfig': prevValue })
      }
    } catch (error) {
      console.error('更新发音配置失败:', error)
      if (!this._unloaded) {
        this.setData({ 'learningConfig.voiceConfig': prevValue })
      }
    }
  },

  // 切换查询时释义折叠（#032 / #033：统一部分更新，200 才写缓存，非 200 / 异常双路径回滚开关）
  onToggleCollapseOnQuery(e) {
    const prevValue = this.data.learningConfig.collapseDefinitionOnQuery
    const boolValue = !!e.detail.value
    const intValue = boolValue ? 1 : 0
    // 先同步 data 以便失败回滚时触发真实 diff 还原原生 switch
    this.setData({ 'learningConfig.collapseDefinitionOnQuery': boolValue })

    const task = (async () => {
      try {
        const res = await userApi.updateLearningConfig({ collapseDefinitionOnQuery: intValue })
        if (res && res.code === 200) {
          learningConfigSync.setCollapseOnQueryCache(boolValue)
        } else if (!this._unloaded) {
          this.setData({ 'learningConfig.collapseDefinitionOnQuery': prevValue })
        }
      } catch (error) {
        console.error('更新查询时释义折叠失败:', error)
        if (!this._unloaded) {
          this.setData({ 'learningConfig.collapseDefinitionOnQuery': prevValue })
        }
      }
    })()

    return learningConfigSync.trackPendingSave('collapseOnQuery', task)
  },

  // 切换复习时释义折叠（#032 / #033：统一部分更新，200 才写同步状态，非 200 / 异常双路径回滚开关，登记在途保存防快速切 Tab 漏同步）
  onToggleCollapseOnReview(e) {
    const prevValue = this.data.learningConfig.collapseDefinitionOnReview
    const boolValue = !!e.detail.value
    const intValue = boolValue ? 1 : 0
    this.setData({ 'learningConfig.collapseDefinitionOnReview': boolValue })

    const task = (async () => {
      try {
        const res = await userApi.updateLearningConfig({ collapseDefinitionOnReview: intValue })
        if (res && res.code === 200) {
          learningConfigSync.setCollapseOnReview(boolValue)
        } else if (!this._unloaded) {
          this.setData({ 'learningConfig.collapseDefinitionOnReview': prevValue })
        }
      } catch (error) {
        console.error('更新复习时释义折叠失败:', error)
        if (!this._unloaded) {
          this.setData({ 'learningConfig.collapseDefinitionOnReview': prevValue })
        }
      }
    })()

    return learningConfigSync.trackPendingSave('collapseOnReview', task)
  },

  // ===== 异形表记展示模式（#033 AC-04 ~ AC-06）=====

  showVariantPicker() {
    this.setData({
      showVariantPicker: true,
      tempVariantIndex: this.data.variantDisplayIndex
    })
  },

  onVariantPickerChange(e) {
    const raw = e && e.detail ? e.detail.value : 0
    const idx = Array.isArray(raw) ? raw[0] : raw
    this.setData({ tempVariantIndex: idx })
  },

  cancelVariantPicker() {
    this.setData({ showVariantPicker: false })
  },

  confirmVariantPicker() {
    const index = this.data.tempVariantIndex
    const nextMode = variantsUtil.VARIANT_DISPLAY_VALUES[index]
    this.setData({ showVariantPicker: false })
    if (nextMode === undefined || nextMode === this.data.learningConfig.variantDisplayMode) return

    const task = (async () => {
      try {
        const res = await userApi.updateLearningConfig({ variantDisplayMode: nextMode })
        if (res && res.code === 200) {
          learningConfigSync.setVariantDisplayMode(nextMode)
          if (!this._unloaded) {
            this.setData({
              'learningConfig.variantDisplayMode': nextMode,
              variantDisplayIndex: index
            })
            wx.showToast({ title: '已更新', icon: 'success' })
          }
        }
      } catch (error) {
        // 失败保留原显示值与原缓存；错误提示由 request.js 统一给出一次（AC-03）
        console.error('更新异形表记展示模式失败:', error)
      }
    })()

    return learningConfigSync.trackPendingSave('variantDisplayMode', task)
  },

  // 显示模型选择器
  showModelPicker() {
    const currentModel = this.data.learningConfig.aiDictModel
    const modelOptions = this.data.modelOptions
    const tempModelIndex = currentModel ? modelOptions.indexOf(currentModel) : 0
    this.setData({
      showModelPicker: true,
      tempModelIndex: tempModelIndex >= 0 ? tempModelIndex : 0
    })
  },

  // 模型选择器变化（#032 AC-12：picker-view 返回数组，取首元素）
  onModelPickerChange(e) {
    const raw = e && e.detail ? e.detail.value : 0
    const idx = Array.isArray(raw) ? raw[0] : raw
    this.setData({ tempModelIndex: idx })
  },

  // 取消模型选择
  cancelModelPicker() {
    this.setData({ showModelPicker: false })
  },

  // 确认模型选择（#032 AC-12：同值跳过提交；原值为空选首项正常提交）
  confirmModelPicker() {
    const modelIndex = this.data.tempModelIndex
    const selectedModel = this.data.modelOptions[modelIndex]
    this.setData({ showModelPicker: false })
    if (!selectedModel || selectedModel === this.data.learningConfig.aiDictModel) return

    const task = (async () => {
      try {
        const res = await userApi.updateLearningConfig({ aiDictModel: selectedModel })
        if (res && res.code === 200 && !this._unloaded) {
          this.setData({ 'learningConfig.aiDictModel': selectedModel })
          wx.showToast({ title: '已更新', icon: 'success' })
        }
      } catch (error) {
        console.error('更新模型配置失败:', error)
      }
    })()

    return learningConfigSync.trackPendingSave('aiDictConfig', task)
  },

  // ===== AI 温度参数（#032：严格校验 + 等价去重 + 确认/失焦/离开保底 + 防竞态）=====

  onTemperatureInput(e) {
    const raw = e && e.detail ? String(e.detail.value) : ''
    this._aiDictTemperatureDraft = raw
    this.setData({ aiDictTemperatureInput: raw })
  },

  onTemperatureConfirm(e) {
    const raw = e && e.detail && e.detail.value !== undefined
      ? String(e.detail.value)
      : this._aiDictTemperatureDraft
    this._aiDictTemperatureDraft = raw
    this.saveTemperature(raw, { fromUnload: false })
  },

  onTemperatureBlur(e) {
    const raw = e && e.detail && e.detail.value !== undefined
      ? String(e.detail.value)
      : this._aiDictTemperatureDraft
    this._aiDictTemperatureDraft = raw
    this.saveTemperature(raw, { fromUnload: false })
  },

  saveTemperature(rawValue, opts) {
    const fromUnload = !!(opts && opts.fromUnload)
    if (!fromUnload && this._unloaded) return

    const trimmed = String(rawValue == null ? '' : rawValue).trim()
    const savedText = this.data.learningConfig.aiDictTemperature

    let targetNum = null
    let targetKey = ''

    if (trimmed === '') {
      // 原值为空且仍为空：等价无变化，不发请求、不弹「已清除」（AC-10）
      if (savedText === '') {
        if (!fromUnload && !this._unloaded && this.data.aiDictTemperatureInput !== '') {
          this._aiDictTemperatureDraft = ''
          this.setData({ aiDictTemperatureInput: '' })
        }
        return
      }
      targetNum = null
      targetKey = ''
    } else {
      const isValidNum = STRICT_DECIMAL_RE.test(trimmed)
      const numValue = isValidNum ? Number(trimmed) : NaN
      if (!isValidNum || !isFinite(numValue) || numValue < 0 || numValue > 2) {
        // AC-10：非法温度离开静默放弃；失焦/确认提示并恢复原值
        if (!fromUnload && !this._unloaded) {
          wx.showToast({ title: '请输入0.00-2.00之间的数字', icon: 'none' })
          this._aiDictTemperatureDraft = savedText
          this.setData({ aiDictTemperatureInput: savedText })
        }
        return
      }

      // 数值等价判定（如 '0.7' 与 '0.70'）：无变化，规范回显后返回（AC-10）
      if (savedText !== '' && Number(savedText) === numValue) {
        if (!fromUnload && !this._unloaded && this.data.aiDictTemperatureInput !== savedText) {
          this._aiDictTemperatureDraft = savedText
          this.setData({ aiDictTemperatureInput: savedText })
        }
        return
      }

      targetNum = numValue
      targetKey = String(numValue)
    }

    // AC-11：同值在途去重
    if (this._pendingTempKey === targetKey) return
    this._pendingTempKey = targetKey

    const task = (async () => {
      try {
        // #033 AC-02：清空温度仅显式提交 { aiDictTemperature: null }，不触碰其他 AI 字段
        const res = await userApi.updateLearningConfig({ aiDictTemperature: targetNum })
        if (res && res.code === 200) {
          const nextText = targetNum === null ? '' : String(targetNum)
          if (!this._unloaded) {
            this._aiDictTemperatureDraft = nextText
            this.setData({
              'learningConfig.aiDictTemperature': nextText,
              aiDictTemperatureInput: nextText
            })
            if (!fromUnload) {
              wx.showToast({ title: targetNum === null ? '已清除' : '已更新', icon: 'success' })
            }
          }
        } else if (!this._unloaded) {
          const rollbackText = this.data.learningConfig.aiDictTemperature
          this._aiDictTemperatureDraft = rollbackText
          this.setData({ aiDictTemperatureInput: rollbackText })
        }
      } catch (error) {
        console.error(targetNum === null ? '清除温度参数失败:' : '更新温度参数失败:', error)
        if (!this._unloaded) {
          const rollbackText = this.data.learningConfig.aiDictTemperature
          this._aiDictTemperatureDraft = rollbackText
          this.setData({ aiDictTemperatureInput: rollbackText })
        }
      } finally {
        if (this._pendingTempKey === targetKey) {
          this._pendingTempKey = undefined
        }
      }
    })()

    return learningConfigSync.trackPendingSave('aiDictConfig', task)
  },

  // 切换思维模式（#032 AC-13：非 200 / 异常双路径回滚开关 + 在途登记）
  onToggleThinking(e) {
    const prevValue = this.data.learningConfig.aiDictThinking
    const value = !!e.detail.value
    this.setData({ 'learningConfig.aiDictThinking': value })

    const task = (async () => {
      try {
        const res = await userApi.updateLearningConfig({ aiDictThinking: value ? 1 : 0 })
        if (!(res && res.code === 200) && !this._unloaded) {
          this.setData({ 'learningConfig.aiDictThinking': prevValue })
        }
      } catch (error) {
        console.error('更新思维模式失败:', error)
        if (!this._unloaded) {
          this.setData({ 'learningConfig.aiDictThinking': prevValue })
        }
      }
    })()

    return learningConfigSync.trackPendingSave('aiDictConfig', task)
  },

  // 显示推理强度选择器
  showReasoningPicker() {
    const currentReasoning = this.data.learningConfig.aiDictReasoningEffort
    const reasoningEffortOptions = this.data.reasoningEffortOptions
    const tempReasoningIndex = currentReasoning ? reasoningEffortOptions.indexOf(currentReasoning) : 1 // 默认 medium
    this.setData({
      showReasoningPicker: true,
      tempReasoningIndex: tempReasoningIndex >= 0 ? tempReasoningIndex : 1
    })
  },

  // 推理强度选择器变化（#032 AC-12：picker-view 返回数组，取首元素）
  onReasoningPickerChange(e) {
    const raw = e && e.detail ? e.detail.value : 0
    const idx = Array.isArray(raw) ? raw[0] : raw
    this.setData({ tempReasoningIndex: idx })
  },

  // 取消推理强度选择
  cancelReasoningPicker() {
    this.setData({ showReasoningPicker: false })
  },

  // 确认推理强度选择（#032 AC-12：同值跳过提交；原值为空选任意项正常提交）
  confirmReasoningPicker() {
    const reasoningIndex = this.data.tempReasoningIndex
    const selectedReasoning = this.data.reasoningEffortOptions[reasoningIndex]
    this.setData({ showReasoningPicker: false })
    if (!selectedReasoning || selectedReasoning === this.data.learningConfig.aiDictReasoningEffort) return

    const task = (async () => {
      try {
        const res = await userApi.updateLearningConfig({ aiDictReasoningEffort: selectedReasoning })
        if (res && res.code === 200 && !this._unloaded) {
          this.setData({ 'learningConfig.aiDictReasoningEffort': selectedReasoning })
          wx.showToast({ title: '已更新', icon: 'success' })
        }
      } catch (error) {
        console.error('更新推理强度失败:', error)
      }
    })()

    return learningConfigSync.trackPendingSave('aiDictConfig', task)
  },

  // ===== FSRS 参数（#004）=====

  /**
   * 提交参数：部分更新，只传本次改动的字段
   * 失败时提示由 request.js 统一给出；本方法不重复 toast，也不改显示值
   * @param {Object} patch 发给后端的字段（1~2 项）
   * @param {Object} nextValues 保存成功后的完整本机参数
   * @returns {Promise<Boolean>}
   */
  saveFsrsPatch(patch, nextValues) {
    const task = (async () => {
      try {
        const res = await userApi.updateLearningConfig(patch)
        if (res && res.code === 200) {
          const applied = fsrs.applyLocalParameters(nextValues)
          if (!this._unloaded) {
            this.syncFsrsView(applied)
          }
          return true
        }
        return false
      } catch (e) {
        // 网络失败：显示值保持不变即为回滚
        console.error('更新 FSRS 参数失败:', e)
        return false
      }
    })()

    return learningConfigSync.trackPendingSave('fsrsConfig', task)
  },

  // 显示目标保持率选择器
  showRetentionPicker() {
    this.setData({
      showRetentionPicker: true,
      tempRetentionIndex: this.data.fsrsRetentionIndex
    })
  },

  onRetentionPickerChange(e) {
    this.setData({ tempRetentionIndex: e.detail.value[0] })
  },

  cancelRetentionPicker() {
    this.setData({ showRetentionPicker: false })
  },

  // 确认目标保持率：只提交本项
  async confirmRetentionPicker() {
    const index = this.data.tempRetentionIndex
    const value = fsrsParams.RETENTION_VALUES[index]
    this.setData({ showRetentionPicker: false })
    if (value === undefined || value === this.data.fsrsRetention) return

    const nextValues = Object.assign({}, fsrs.getParameters(), { requestRetention: value })
    const ok = await this.saveFsrsPatch({ fsrsRequestRetention: value }, nextValues)
    if (ok && !this._unloaded) {
      wx.showToast({ title: '已更新', icon: 'success' })
    }
  },

  // 显示最大间隔选择器
  showIntervalPicker() {
    this.setData({
      showIntervalPicker: true,
      tempIntervalIndex: this.data.fsrsIntervalIndex
    })
  },

  onIntervalPickerChange(e) {
    this.setData({ tempIntervalIndex: e.detail.value[0] })
  },

  cancelIntervalPicker() {
    this.setData({ showIntervalPicker: false })
  },

  // 确认最大间隔：只提交本项
  async confirmIntervalPicker() {
    const index = this.data.tempIntervalIndex
    const value = fsrsParams.INTERVAL_VALUES[index]
    this.setData({ showIntervalPicker: false })
    if (value === undefined || value === this.data.fsrsMaximumInterval) return

    const nextValues = Object.assign({}, fsrs.getParameters(), { maximumInterval: value })
    const ok = await this.saveFsrsPatch({ fsrsMaximumInterval: value }, nextValues)
    if (ok && !this._unloaded) {
      wx.showToast({ title: '已更新', icon: 'success' })
    }
  },

  // 恢复默认：显式提交两项（部分更新接口下必须两项都传）
  onRestoreFsrsDefaults() {
    wx.showModal({
      title: '恢复默认',
      content: '将目标保持率、最大间隔恢复为默认值（90% / 不限）？已排好的到期日不会改变。',
      confirmText: '恢复',
      cancelText: '取消',
      success: async (res) => {
        if (!res.confirm) return
        const defaults = fsrsParams.DEFAULTS
        const ok = await this.saveFsrsPatch(
          {
            fsrsRequestRetention: defaults.requestRetention,
            fsrsMaximumInterval: defaults.maximumInterval
          },
          defaults
        )
        if (ok && !this._unloaded) {
          wx.showToast({ title: '已恢复默认', icon: 'success' })
        }
      }
    })
  }
})
