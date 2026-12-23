/**
 * 未收录单词提交与只读列表共用工具（#031）
 *
 * 约定：
 * - 所有后端雪花 ID 一律转成字符串处理（宪法 C-03）
 * - 分页结构兼容 MyBatis-Plus IPage（records/pages/current/total）与自定义 PageResult（data/hasNext/total）
 */

const KANJI_MAX_LENGTH = 100

/**
 * 预处理搜索框预填关键词（AC-02）：
 * 严格取传入文本去除首尾空白并截断至前 100 字符；为空时返回空字符串。
 */
function normalizePrefillKeyword(raw) {
  if (raw === undefined || raw === null) return ''
  return String(raw).trim().slice(0, KANJI_MAX_LENGTH)
}

/**
 * 格式化时间展示（兼容 ISO 8601 如 "2026-12-23T11:30:00" 或常规字符串）
 */
function formatDateTime(raw) {
  if (!raw) return ''
  const str = String(raw).trim()
  if (!str) return ''
  // 去掉毫秒与时区尾巴，并把 T 替换为空格
  return str
    .replace('T', ' ')
    .replace(/\.\d+(?:Z|[+-]\d{2}:?\d{2})?$/, '')
    .replace(/(?:Z|[+-]\d{2}:?\d{2})$/, '')
}

/**
 * 格式化单条未收录单词记录（供「我的纠错」与管理员列表页共用，保证字段与文案一致）
 */
function formatMissingWordItem(item) {
  if (!item || typeof item !== 'object') return null
  const rawStatus = item.status
  const isProcessed =
    rawStatus === 1 ||
    rawStatus === '1' ||
    rawStatus === 'processed' ||
    rawStatus === 'PROCESSED'
  const createdAtText = formatDateTime(item.createdAt)
  const processedAtText = isProcessed ? formatDateTime(item.processedAt) : ''

  return {
    // 宪法 C-03：雪花 ID 全程字符串
    id: item.id != null ? String(item.id) : '',
    kanji: item.kanji ? String(item.kanji) : '',
    kana: item.kana ? String(item.kana) : '',
    remark: item.remark != null ? String(item.remark) : (item.note != null ? String(item.note) : ''),
    status: isProcessed ? 1 : 0,
    isProcessed,
    statusLabel: isProcessed ? '已处理' : '未处理',
    createdAtText,
    processedAtText
  }
}

/**
 * 解析分页接口响应 data，返回 { items, hasMore }
 */
function parsePageResponse(data, pageNum, pageSize) {
  if (!data) {
    return { items: [], hasMore: false }
  }

  let rawList = []
  if (Array.isArray(data)) {
    rawList = data
  } else if (Array.isArray(data.records)) {
    rawList = data.records
  } else if (Array.isArray(data.data)) {
    rawList = data.data
  } else if (Array.isArray(data.list)) {
    rawList = data.list
  }

  const items = rawList.map(formatMissingWordItem).filter(Boolean)

  let hasMore = false
  if (typeof data.hasNext === 'boolean') {
    hasMore = data.hasNext
  } else if (typeof data.pages === 'number' && typeof data.current === 'number') {
    hasMore = data.current < data.pages
  } else if (typeof data.total === 'number') {
    hasMore = pageNum * pageSize < data.total
  } else {
    hasMore = items.length >= pageSize
  }

  return { items, hasMore }
}

/**
 * 判断响应或异常是否属于「无权限访问」（HTTP 403 或后端 ErrorCode.FORBIDDEN=4003）
 */
function isNoPermissionError(resOrErr) {
  if (!resOrErr) return false
  if (resOrErr.statusCode === 403 || resOrErr.code === 403 || resOrErr.code === 4003) return true
  const msg = String(resOrErr.message || '')
  return /无权限|没有访问权限|只有管理员|权限不足|forbidden/i.test(msg)
}

module.exports = {
  KANJI_MAX_LENGTH,
  normalizePrefillKeyword,
  formatDateTime,
  formatMissingWordItem,
  parsePageResponse,
  isNoPermissionError
}
