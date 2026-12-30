/**
 * 词条异形表记工具模块（#033）
 *
 * 对应后端 #020（WordDetailResponse.variants）与 #025（variantDisplayMode）：
 * - 0：不展示
 * - 1：仅展示常用（isCommon === true，默认）
 * - 2：全量展示（常用与非常用统一样式展示）
 */

const VARIANT_DISPLAY_NONE = 0
const VARIANT_DISPLAY_COMMON = 1
const VARIANT_DISPLAY_ALL = 2
const DEFAULT_VARIANT_DISPLAY_MODE = VARIANT_DISPLAY_COMMON

const VARIANT_DISPLAY_VALUES = Object.freeze([
  VARIANT_DISPLAY_NONE,
  VARIANT_DISPLAY_COMMON,
  VARIANT_DISPLAY_ALL
])

const VARIANT_DISPLAY_LABELS = Object.freeze([
  '不展示',
  '仅展示常用',
  '全量展示'
])

/** 规范化展示模式：缺失/null/越界一律回落默认 1（仅展示常用） */
function normalizeVariantDisplayMode(raw) {
  if (raw === VARIANT_DISPLAY_NONE || raw === VARIANT_DISPLAY_COMMON || raw === VARIANT_DISPLAY_ALL) {
    return raw
  }
  return DEFAULT_VARIANT_DISPLAY_MODE
}

/** 取展示模式对应的选择器下标 */
function indexOfVariantDisplayMode(mode) {
  const normalized = normalizeVariantDisplayMode(mode)
  const idx = VARIANT_DISPLAY_VALUES.indexOf(normalized)
  return idx >= 0 ? idx : 1
}

/** 按展示模式筛选异形列表（保持后端 sortOrder 顺序；仅保留有效非空 surface） */
function filterVariants(variants, mode) {
  const normalizedMode = normalizeVariantDisplayMode(mode)
  if (normalizedMode === VARIANT_DISPLAY_NONE) return []
  if (!Array.isArray(variants) || variants.length === 0) return []

  const result = []
  for (let i = 0; i < variants.length; i++) {
    const item = variants[i]
    if (!item || typeof item.surface !== 'string') continue
    const surface = item.surface.trim()
    if (!surface) continue
    if (normalizedMode === VARIANT_DISPLAY_COMMON && item.isCommon !== true) {
      continue
    }
    result.push({
      ...item,
      surface
    })
  }
  return result
}

/**
 * 构建详情页异形表记渲染数据（#034）：
 * - items: [{ surface, isCommon }]，供 WXML 分段着色（常用 #606266 / 非常用 #A8ABB2）；
 *   个别条目缺失 isCommon 时按非常用降级（AC-03）
 * - text: 顿号拼接完整字符串，供空值判定与单行溢出测量节点复用
 */
function buildVariantView(variants, mode) {
  const filtered = filterVariants(variants, mode)
  if (filtered.length === 0) {
    return { items: [], text: '' }
  }
  const items = filtered.map((v) => ({
    surface: v.surface,
    isCommon: v.isCommon === true
  }))
  return {
    items,
    text: items.map((v) => v.surface).join('、')
  }
}

/** 将筛选后的异形列表拼装为展示文本（顿号分隔；无条目返回空串） */
function formatVariantsText(variants, mode) {
  return buildVariantView(variants, mode).text
}

/**
 * 测量「其他表记」是否超出单行可用宽度（AC-10）
 *
 * 对比基准：整行容器 `.word-variants` 宽度 vs 隐藏不换行节点 `.word-variants-measure` 自然宽度。
 * 因为整行可用宽度不随 `▼` 显隐或展开状态改变，判定无边界抖动；
 * 通过递增序列号 `_variantMeasureSeq` 丢弃切词/重载产生的过期回调。
 *
 * @param {Object} page 页面实例（Page this）
 * @param {String} variantText 当前拼装的异形文本
 * @param {Function} onResult 回调 (isOverflow: boolean) => void
 */
function measureVariantsOverflow(page, variantText, onResult) {
  if (!page || page._unloaded) return
  page._variantMeasureSeq = (page._variantMeasureSeq || 0) + 1
  const seq = page._variantMeasureSeq

  if (!variantText) {
    if (typeof onResult === 'function') onResult(false)
    return
  }

  try {
    const query = wx.createSelectorQuery()
    query.select('.word-variants').boundingClientRect()
    query.select('.word-variants-measure').boundingClientRect()
    query.exec((res) => {
      if (page._unloaded || page._variantMeasureSeq !== seq) return
      const rowRect = res && res[0]
      const measureRect = res && res[1]
      if (!rowRect || !measureRect || !rowRect.width) {
        if (typeof onResult === 'function') onResult(false)
        return
      }
      // 留 1px 子像素容差，防止浮点宽度误差误判溢出
      const isOverflow = measureRect.width > rowRect.width + 1
      if (typeof onResult === 'function') onResult(isOverflow)
    })
  } catch (e) {
    console.error('[variants] 测量异形表记单行溢出失败:', e)
    if (typeof onResult === 'function') onResult(false)
  }
}

module.exports = {
  VARIANT_DISPLAY_NONE,
  VARIANT_DISPLAY_COMMON,
  VARIANT_DISPLAY_ALL,
  DEFAULT_VARIANT_DISPLAY_MODE,
  VARIANT_DISPLAY_VALUES,
  VARIANT_DISPLAY_LABELS,
  normalizeVariantDisplayMode,
  indexOfVariantDisplayMode,
  filterVariants,
  buildVariantView,
  formatVariantsText,
  measureVariantsOverflow
}
