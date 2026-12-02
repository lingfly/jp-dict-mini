// utils/reviewQueueSignal.js
// 「复习队列已变化」的统一信号（#019 AC-46）
//
// 复习页把当天卡片拉成本地队列（this.queue）缓存着用。别处删除单词或重置学习卡之后，
// 该队列就过期了：删掉的词仍留在队列里（点评分才被 3001 静默跳过）、重置的卡仍是旧快照
// （评分会把旧进度提交回去，覆盖掉重置结果）。
//
// 为什么要收成一个模块：原来只有 wordlist-detail.js 在「加入学习」后裸写
// globalData.reviewListChangedAt，删除与重置都没接。集中于此避免各自为政、以后再加入口漏掉。
//
// 语义：markChanged() 只记录"本机发生过改动"的时间戳；复习页 onShow 时用
// hasChangedSince(上次拉取时间) 判断是否需要重拉。这是**本机内存**信号，
// 感知不到其他设备/其他用户的改动（那靠服务端过滤 + 3001 兜底，见 AC-54）。

/**
 * 标记复习队列已变化
 * @returns {number} 本次时间戳
 */
function markChanged() {
  const app = getApp()
  const now = Date.now()
  if (app && app.globalData) {
    app.globalData.reviewListChangedAt = now
  }
  return now
}

/**
 * 自 since 之后是否发生过队列变化
 * @param {number} since 上次拉取队列的时间戳（毫秒）
 * @returns {boolean}
 */
function hasChangedSince(since) {
  const app = getApp()
  if (!app || !app.globalData) return false
  const changedAt = app.globalData.reviewListChangedAt || 0
  return changedAt > (since || 0)
}

module.exports = { markChanged, hasChangedSince }
