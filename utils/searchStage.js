// utils/searchStage.js
// 查词流程的「一次性暂存」：首页 → 结果页 → 详情页之间传递关键词与结果条目（#019）
//
// 为什么不把参数拼进 URL：
//   1. 关键词上限 2000 字符，URL 长度不可控，超长会被截断（查的词不完整）。
//   2. 详情要传的是完整条目对象（嵌套 definitions / examples），URL 根本放不下。
// 为什么不用 eventChannel：
//   navigateTo 的 success 回调与新页面 onLoad 谁先谁后取决于基础库实现，
//   监听注册晚于 emit 时事件直接丢失，会静默失效且难以定位（同 utils/wordNav.js 的结论）。
//   这里用「一次性令牌 + 内存暂存」，目标页在 onLoad 里同步 take()，顺序确定。
//
// 令牌是一次性的：take() 取完即删，避免同一令牌被重复消费（例如页面回退后重进）。

const STAGE_TTL = 60 * 1000 // 暂存有效期：超时未取走则丢弃，避免内存滞留
const MAX_STAGE = 8         // 同时暂存的上限（正常只有 1 个）

const queryStore = {}
const itemStore = {}
let seq = 0

function nextToken(prefix) {
  seq += 1
  return prefix + Date.now().toString(36) + seq.toString(36)
}

/** 清理某个仓里的过期与超量暂存 */
function prune(store) {
  const now = Date.now()
  Object.keys(store).forEach((t) => {
    if (now - store[t].at > STAGE_TTL) delete store[t]
  })
  const left = Object.keys(store)
  if (left.length > MAX_STAGE) {
    left.sort((a, b) => store[a].at - store[b].at)
    left.slice(0, left.length - MAX_STAGE).forEach((t) => { delete store[t] })
  }
}

/**
 * 暂存一次查询（关键词 + 来源页标记），返回令牌
 * @param {Object} payload
 * @param {string} payload.keyword 完整关键词（不截断，不经 URL）
 * @param {string} [payload.from]  来源标记（'home' / 'result'）
 * @returns {string} 令牌；关键词为空时返回空串（调用方据此不跳转）
 */
function stageQuery(payload) {
  const keyword = payload && payload.keyword != null ? String(payload.keyword) : ''
  if (!keyword) return ''
  const token = nextToken('q')
  queryStore[token] = { keyword, from: (payload && payload.from) || '', at: Date.now() }
  // 先写入再清理：这样上限就是 MAX_STAGE 本身，而不是 MAX_STAGE + 1
  prune(queryStore)
  return token
}

/**
 * 取走暂存的查询（取一次即删）
 * @param {string} token stageQuery() 返回的令牌
 * @returns {{keyword: string, from: string}|null}
 */
function takeQuery(token) {
  if (!token) return null
  const item = queryStore[token]
  if (!item) return null
  delete queryStore[token]
  if (Date.now() - item.at > STAGE_TTL) return null
  return { keyword: item.keyword, from: item.from }
}

/**
 * 暂存一条待展示的结果条目，返回令牌
 * @param {Object} payload
 * @param {Object} payload.item     结果条目（processSearchResults 的产物）
 * @param {number} payload.index    该条在结果列表中的下标（AI 反馈需要 selectedIndex）
 * @param {string} payload.keyword  查询关键词（详情页重查、覆盖后刷新用）
 * @param {boolean} payload.isAiResult 是否来自 AI 查词
 * @returns {string} 令牌；item 为空时返回空串
 */
function stageItem(payload) {
  if (!payload || !payload.item) return ''
  const token = nextToken('i')
  itemStore[token] = {
    item: payload.item,
    index: payload.index != null ? payload.index : 0,
    keyword: payload.keyword || '',
    isAiResult: !!payload.isAiResult,
    at: Date.now()
  }
  // 先写入再清理：上限即 MAX_STAGE
  prune(itemStore)
  return token
}

/**
 * 取走暂存的条目（取一次即删）
 * @param {string} token stageItem() 返回的令牌
 * @returns {{item: Object, index: number, keyword: string, isAiResult: boolean}|null}
 */
function takeItem(token) {
  if (!token) return null
  const entry = itemStore[token]
  if (!entry) return null
  delete itemStore[token]
  if (Date.now() - entry.at > STAGE_TTL) return null
  return {
    item: entry.item,
    index: entry.index,
    keyword: entry.keyword,
    isAiResult: entry.isAiResult
  }
}

/** 仅供测试：清空全部暂存 */
function _reset() {
  Object.keys(queryStore).forEach((t) => delete queryStore[t])
  Object.keys(itemStore).forEach((t) => delete itemStore[t])
}

module.exports = {
  stageQuery,
  takeQuery,
  stageItem,
  takeItem,
  _reset
}
