// utils/recentSearch.js
// #018 最近查询：首页（pages/home）与词单内查词页（pages/wordlist-add-search）共用一份。
//
// 为什么要抽成模块：这两页原先各自硬编码一份 4 条示例词、各自 unshift / pop，
// 上限 4 条、不落盘、两页永不同步。抽到这里后只有一处读写逻辑，天然同步。
//
// 约定：
//   - 首次使用（存储里还没有这份数据）时，把 4 条示例词**写入存储**，
//     之后它们就是普通记录：参与去重、置顶、10 条上限，也会被后来的真实查询挤出。
//   - 展示时截断到 10 个字符（前 9 字 + '…'），但点击必须用完整关键词查询（AC-14）。
//   - 读写异常一律降级，不阻塞查词（AC-16）。
const STORAGE_KEY = 'recent_search_v1'

/** 真实记录上限（AC-13） */
const MAX_COUNT = 10

/** 单条展示上限（AC-14）：超过则显示前 9 个字 + '…'，合计 10 个字符 */
const LABEL_MAX = 10

/**
 * 首次使用时的初始记录（AC-15）。
 *
 * 为什么不留在内存里当"示例"：用户要求这 4 条**落盘**。写入存储后它们就是普通记录，
 * 与其他关键词一样被去重、置顶、受 10 条上限约束。
 */
const SAMPLE_KEYWORDS = ['ありがとう', '桜', '美味しい', '頑張る']

/**
 * 判断存储是否「从未初始化」。
 * 区分「没有这份数据」和「有一份空数组」：前者要写入初始记录，后者尊重用户现状。
 */
function isUninitialized(raw) {
  return raw === undefined || raw === null || raw === ''
}

/**
 * 写回存储。失败只记日志（AC-16）：本次会话内页面仍用自己的 data 展示，
 * 下次进页面会丢失，属可接受降级。
 * @param {String[]} list
 * @returns {Boolean} 是否写入成功
 */
function writeRaw(list) {
  try {
    wx.setStorageSync(STORAGE_KEY, list)
    return true
  } catch (e) {
    console.error('写入最近查询失败（仅本会话生效）:', e)
    return false
  }
}

/**
 * 读取记录（原始字符串数组）。
 *
 * 首次调用（存储里没有这份数据）会先写入 4 条初始记录再返回，实现"示例落盘"。
 * 读取异常返回空数组：最近查询是辅助功能，不该让页面崩。
 *
 * @returns {String[]}
 */
function rawList() {
  try {
    const raw = wx.getStorageSync(STORAGE_KEY)

    if (isUninitialized(raw)) {
      // 首次使用：初始记录落盘，之后按普通记录对待
      const seeded = SAMPLE_KEYWORDS.slice()
      writeRaw(seeded)
      return seeded
    }

    if (!Array.isArray(raw)) return []
    // 防御脏数据：只留非空字符串，并按上限截断
    return raw
      .filter(item => typeof item === 'string' && item.trim())
      .slice(0, MAX_COUNT)
  } catch (e) {
    console.error('读取最近查询失败，降级为空:', e)
    return []
  }
}

/**
 * 把关键词截断到展示长度。
 *
 * 说明：用 String.length（UTF-16 码元）计数。常用汉字/假名在 BMP 内，1 字 = 1 码元；
 * 极少数生僻字（如 𠮟）占 2 码元，显示会略短。已记入能力规范「已知限制」。
 * 不用 Array.from 拆码点：为此增加一处不易理解的差异，收益不抵成本。
 *
 * @param {String} keyword 完整关键词
 * @returns {String} 不超过 10 个字符的展示文本
 */
function labelOf(keyword) {
  const text = String(keyword == null ? '' : keyword)
  if (text.length <= LABEL_MAX) return text
  return text.slice(0, LABEL_MAX - 1) + '…'
}

/**
 * 供页面渲染的列表。
 * @returns {Array<{keyword: String, label: String}>}
 */
function list() {
  return rawList().map(keyword => ({
    keyword,
    label: labelOf(keyword)
  }))
}

/**
 * 记录一次成功查询：去重后置顶，超上限丢最旧（AC-11 / AC-12 / AC-13）。
 *
 * 已有的初始记录（4 条示例）同样参与这套规则 —— 再次查询同一个词会把它顶到首位，
 * 而不是新增一条。
 *
 * @param {String} keyword 完整关键词
 * @returns {Array<{keyword: String, label: String}>} 更新后的展示列表
 */
function push(keyword) {
  const text = String(keyword == null ? '' : keyword).trim()
  if (!text) return list()

  const current = rawList()
  // 去重后置顶：先移除已存在的同一关键词，再放首位
  const next = [text, ...current.filter(item => item !== text)].slice(0, MAX_COUNT)

  writeRaw(next)

  // 即便写入失败，也把本次的期望值返回给页面，保证界面立即更新
  return next.map(item => ({
    keyword: item,
    label: labelOf(item)
  }))
}

/**
 * 清空记录（当前无 UI 入口；保留给调试与将来可能的"清空记录"）。
 * 注意：清空后下一次读取会重新写入 4 条初始记录，等价于"重置为初始状态"。
 */
function clear() {
  try {
    wx.removeStorageSync(STORAGE_KEY)
  } catch (e) {
    console.error('清空最近查询失败:', e)
  }
}

module.exports = {
  STORAGE_KEY,
  MAX_COUNT,
  LABEL_MAX,
  SAMPLE_KEYWORDS,
  rawList,
  labelOf,
  list,
  push,
  clear
}
