/**
 * 学习配置跨页本机同步模块（#032 / #033）
 *
 * 职责：
 * 1. 「查询时释义折叠」本机持久化缓存（沿用既有 storage key：collapseDefinitionOnQuery），
 *    供查词详情 / 词单单词详情 / 词单内查词首帧与弱网兜底使用。
 * 2. 「复习时释义折叠」本机内存同步状态，供复习页 onShow 增量生效与下拉刷新回写。
 * 3. 「异形表记展示模式」（#033）本机持久化缓存与内存同步状态（0=不展示 / 1=仅展示常用 / 2=全量展示，默认 1），
 *    供三处详情页首帧无闪烁兜底与复习页 onShow 增量生效 / 下拉刷新回写。
 * 4. 按配置域跟踪在途保存 Promise（dailyNewWords / collapseOnQuery / collapseOnReview / variantDisplayMode / aiDictConfig / fsrsConfig），
 *    消除设置页直接返回或快速切 Tab 与消费页拉取/同步的并发竞态。
 * 5. 退出登录时重置上述状态，防止同机切号串配置（不触碰 #004 的 FSRS 缓存）。
 */

const {
  DEFAULT_VARIANT_DISPLAY_MODE,
  normalizeVariantDisplayMode
} = require('./variants')

const COLLAPSE_ON_QUERY_KEY = 'collapseDefinitionOnQuery'
const VARIANT_DISPLAY_MODE_KEY = 'variantDisplayMode'

// 复习时释义折叠：null 表示本次运行尚未同步，布尔值表示最新已知状态
let _collapseOnReview = null

// 异形表记展示模式内存同步态：null 表示本次运行尚未同步，0/1/2 表示最新已知状态
let _variantDisplayMode = null

// 在途保存跟踪表：{ [key: string]: Promise<void> }
let _pendingSaves = {}

/** 读取「查询时释义折叠」本机持久化缓存（失败或未写入时返回 false） */
function getCollapseOnQueryCache() {
  try {
    const v = wx.getStorageSync(COLLAPSE_ON_QUERY_KEY)
    return v === true || v === 1
  } catch (e) {
    console.error('[learningConfigSync] 读取查询折叠缓存失败，使用默认值:', e)
    return false
  }
}

/** 写入「查询时释义折叠」本机持久化缓存 */
function setCollapseOnQueryCache(value) {
  const boolVal = !!value
  try {
    wx.setStorageSync(COLLAPSE_ON_QUERY_KEY, boolVal)
  } catch (e) {
    console.error('[learningConfigSync] 写入查询折叠缓存失败:', e)
  }
  return boolVal
}

/** 读取「复习时释义折叠」本机内存状态（未同步过返回 null） */
function getCollapseOnReview() {
  return _collapseOnReview
}

/** 写入「复习时释义折叠」本机内存状态 */
function setCollapseOnReview(value) {
  _collapseOnReview = !!value
  return _collapseOnReview
}

/** 读取「异形表记展示模式」本机持久化缓存（失败/未写入/越界返回默认 1） */
function getVariantDisplayModeCache() {
  if (_variantDisplayMode !== null) {
    return _variantDisplayMode
  }
  try {
    const raw = wx.getStorageSync(VARIANT_DISPLAY_MODE_KEY)
    if (raw === 0 || raw === 1 || raw === 2) {
      return raw
    }
    return DEFAULT_VARIANT_DISPLAY_MODE
  } catch (e) {
    console.error('[learningConfigSync] 读取异形表记模式缓存失败，使用默认值:', e)
    return DEFAULT_VARIANT_DISPLAY_MODE
  }
}

/** 读取「异形表记展示模式」本机内存同步状态（未同步过返回 null，供复习页 onShow 增量判定） */
function getVariantDisplayMode() {
  return _variantDisplayMode
}

/** 写入「异形表记展示模式」内存同步状态与本机持久化缓存 */
function setVariantDisplayMode(value) {
  const mode = normalizeVariantDisplayMode(value)
  _variantDisplayMode = mode
  try {
    wx.setStorageSync(VARIANT_DISPLAY_MODE_KEY, mode)
  } catch (e) {
    console.error('[learningConfigSync] 写入异形表记模式缓存失败:', e)
  }
  return mode
}

/** 从服务端 learning-config 响应同步两项折叠状态与异形表记展示模式（仅覆盖响应中实际存在的字段） */
function applyServerConfig(configData) {
  if (!configData || typeof configData !== 'object') return
  if (configData.collapseDefinitionOnQuery !== undefined && configData.collapseDefinitionOnQuery !== null) {
    setCollapseOnQueryCache(configData.collapseDefinitionOnQuery === 1 || configData.collapseDefinitionOnQuery === true)
  }
  if (configData.collapseDefinitionOnReview !== undefined && configData.collapseDefinitionOnReview !== null) {
    setCollapseOnReview(configData.collapseDefinitionOnReview === 1 || configData.collapseDefinitionOnReview === true)
  }
  if (configData.variantDisplayMode !== undefined && configData.variantDisplayMode !== null) {
    setVariantDisplayMode(configData.variantDisplayMode)
  }
}

/**
 * 登记某项配置的在途保存 Promise
 * 内部吞掉异常生成安全的等待句柄；原样返回传入的 promise 供调用方继续处理业务结果。
 *
 * @param {string} key 配置域标识（如 'dailyNewWords' | 'collapseOnQuery' | 'variantDisplayMode' | 'aiDictConfig'）
 * @param {Promise} promise 保存请求 Promise
 * @returns {Promise} 原 promise
 */
function trackPendingSave(key, promise) {
  if (!key || !promise || typeof promise.then !== 'function') {
    return promise
  }
  const settled = Promise.resolve(promise)
    .then(() => {})
    .catch(() => {
      // 失败处理由发起方负责；等待方只关心落定与否，不因保存失败阻塞加载
    })
    .then(() => {
      if (_pendingSaves[key] === settled) {
        delete _pendingSaves[key]
      }
    })
  _pendingSaves[key] = settled
  return promise
}

/**
 * 判断某项（或多项）配置当前是否存在在途保存
 * @param {string|string[]} key
 * @returns {boolean}
 */
function hasPendingSave(key) {
  if (Array.isArray(key)) {
    return key.some(k => hasPendingSave(k))
  }
  return !!(key && _pendingSaves[key])
}

/**
 * 等待某项（或多项）配置的在途保存落定（永不 reject）
 * @param {string|string[]} key
 * @returns {Promise<void>}
 */
function waitPendingSave(key) {
  if (Array.isArray(key)) {
    return Promise.all(key.map(k => waitPendingSave(k))).then(() => {})
  }
  if (!key || !_pendingSaves[key]) {
    return Promise.resolve()
  }
  return _pendingSaves[key]
}

/** 退出登录时清理本机学习配置同步状态与持久化缓存（#032 AC-15 / #033 AC-06） */
function reset() {
  _collapseOnReview = null
  _variantDisplayMode = null
  _pendingSaves = {}
  try {
    wx.removeStorageSync(COLLAPSE_ON_QUERY_KEY)
  } catch (e) {
    console.error('[learningConfigSync] 清除查询折叠缓存失败:', e)
  }
  try {
    wx.removeStorageSync(VARIANT_DISPLAY_MODE_KEY)
  } catch (e) {
    console.error('[learningConfigSync] 清除异形表记模式缓存失败:', e)
  }
}

module.exports = {
  COLLAPSE_ON_QUERY_KEY,
  VARIANT_DISPLAY_MODE_KEY,
  getCollapseOnQueryCache,
  setCollapseOnQueryCache,
  getCollapseOnReview,
  setCollapseOnReview,
  getVariantDisplayModeCache,
  getVariantDisplayMode,
  setVariantDisplayMode,
  applyServerConfig,
  trackPendingSave,
  hasPendingSave,
  waitPendingSave,
  reset
}
