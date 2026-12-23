/**
 * API 接口定义
 *
 * needAuth 参数说明：
 * - true（默认）: 需要 token 认证
 * - false: 不需要 token（如登录接口）
 */
const { get, post, put, formPost, request } = require('./request')

/**
 * 词单相关 API（需要认证）
 */
const wordlistApi = {
  // 查询词单列表（支持分类、关键字、我的词单筛选）
  list(params) {
    return get('/api/wordlist/list', params) // 需要 token
  },

  // 获取词单分类列表
  getCategories() {
    return get('/api/wordlist/categories') // 需要 token
  },

  // 选择词单
  select(userId, wordListId) {
    return post('/api/wordlist/select', { userId, wordListId }) // 需要 token
  },

  // 获取当前词单
  getCurrent() {
    return get('/api/wordlist/current') // 需要 token
  },

  // 取消当前学习的词单
  clearCurrent() {
    return post('/api/wordlist/clear-current') // 需要 token
  },

  // 获取词单详情
  getDetail(wordListId) {
    return get('/api/wordlist/detail', { wordListId }) // 需要 token
  },

  // 创建词单（不传封面图 coverImage）
  create(name, category, description, isPublic) {
    const data = { name, category }
    if (description) data.description = description
    if (isPublic !== undefined && isPublic !== null) data.isPublic = isPublic
    return post('/api/wordlist/create', data) // 需要 token
  },

  // 编辑词单（对齐 UpdateWordListRequest，不传封面图 coverImage）
  update(wordListId, name, description, category, isPublic) {
    const data = { wordListId }
    if (name) data.name = name
    if (description) data.description = description
    if (category) data.category = category
    if (isPublic !== undefined && isPublic !== null) data.isPublic = isPublic
    return put('/api/wordlist/update', data) // 需要 token
  },

  // 删除词单（DELETE /api/wordlist/delete?wordListId=xxx）
  remove(wordListId) {
    return request(`/api/wordlist/delete?wordListId=${encodeURIComponent(wordListId)}`, 'DELETE', {}) // 需要 token
  },

  // 收藏词单
  favoriteList(wordListId) {
    return post('/api/wordlist/favorite-list', { wordListId }) // 需要 token
  },

  // 取消收藏词单
  unfavoriteList(wordListId) {
    return post('/api/wordlist/unfavorite-list', { wordListId }) // 需要 token
  },

  // 获取默认词单（收藏夹）
  getDefault() {
    return get('/api/wordlist/default') // 需要 token
  },

  // 收藏单词
  favorite(wordId, wordListId) {
    return post('/api/wordlist/favorite', { wordId, wordListId }) // 需要 token
  },

  // 取消收藏
  unfavorite(wordId, wordListId) {
    return post('/api/wordlist/unfavorite', { wordId, wordListId }) // 需要 token
  },

  // 更新单词加入词单的关系（全量替换）
  // targets: [{ wordListId, groupId }]，groupId 为 null 表示加入词单未分组
  updateRelations(wordId, targets) {
    return post('/api/wordlist/update-relations', { wordId, targets }) // 需要 token
  }
}

/**
 * 词单分组 API（需要认证）
 * 对应后端 WordListController：
 * - GET    /api/wordlist/group-content?wordListId=&groupId=    分组内容（分组列表 + 单词，一次取回）
 * - GET    /api/wordlist/all-content?wordListId=               词单全量内容（不分页）
 * - POST   /api/wordlist/groups?wordListId=                    创建分组
 * - PUT    /api/wordlist/groups?wordListId=&groupId=           更新分组
 * - DELETE /api/wordlist/groups?wordListId=&groupId=           删除分组
 * - PUT    /api/wordlist/word-group?wordListId=&groupId=       移动单词到分组
 * - PUT    /api/wordlist/groups/sort-order?wordListId=         批量设置分组排序
 */
const wordlistGroupApi = {
  // 获取词单分组内容（一次性返回分组 + 单词）
  // 只传 wordListId：返回所有分组（含 wordCount）+ 未分组单词
  // 传 groupId：返回该分组下的单词
  getGroupContent(wordListId, groupId) {
    const params = { wordListId }
    if (groupId) params.groupId = groupId
    return get('/api/wordlist/group-content', params) // 需要 token
  },

  // 获取词单全量内容（所有分组 + 所有单词，不分页）
  // 返回 { groups: [{ id, groupName }], words: [{ id, kanji, kana, learningStatus, groupId }] }
  // sort: kana（默认）/ romaji / addedAt，order: asc / desc
  getAllContent(wordListId, sort, order) {
    const params = { wordListId }
    if (sort) params.sort = sort
    if (order) params.order = order
    return get('/api/wordlist/all-content', params) // 需要 token
  },

  // 新建分组（sortOrder 用于升序排序：先创建的排在前面）
  create(wordListId, name, color, sortOrder) {
    return post(`/api/wordlist/groups?wordListId=${encodeURIComponent(wordListId)}`, {
      groupName: name,
      color: color || '#5B8C7D',
      groupKey: null,
      sortOrder: typeof sortOrder === 'number' ? sortOrder : 0
    }) // 需要 token
  },

  // 更新分组（重命名 / 改标识色）
  update(wordListId, groupId, name, color) {
    return put(`/api/wordlist/groups?wordListId=${encodeURIComponent(wordListId)}&groupId=${encodeURIComponent(groupId)}`, {
      groupName: name,
      color: color,
      groupKey: null,
      sortOrder: 0
    }) // 需要 token
  },

  // 删除分组
  remove(wordListId, groupId) {
    const url = `/api/wordlist/groups?wordListId=${encodeURIComponent(wordListId)}&groupId=${encodeURIComponent(groupId)}`
    return request(url, 'DELETE', {}) // 需要 token
  },

  // 移动单词到目标分组（groupId 为 null/undefined 表示移到未分组）
  moveWords(wordListId, wordIds, targetGroupId) {
    const url = `/api/wordlist/word-group?wordListId=${encodeURIComponent(wordListId)}${targetGroupId ? '&groupId=' + encodeURIComponent(targetGroupId) : ''}`
    return put(url, { wordIds }) // 需要 token
  },

  // 批量设置分组排序（items: [{ groupId, sortOrder }]）
  batchUpdateSortOrder(wordListId, items) {
    return put(`/api/wordlist/groups/sort-order?wordListId=${encodeURIComponent(wordListId)}`, {
      items: items || []
    }) // 需要 token
  }
}

/**
 * FSRS 复习 API（需要认证）
 * 对应后端 FsrsReviewController：
 * - GET  /api/fsrs/due-count?endTs=  查询当天待复习单词总数（用于角标/入口展示）
 * - GET  /api/fsrs/due?endTs=        查询当天全部待复习卡片（进入复习后拉取）
 * - GET  /api/fsrs/card/{wordId}     查询单词 FSRS 卡片状态
 * - POST /api/fsrs/review            提交复习结果（评分 + FSRS 新状态）
 *
 * endTs：本地时区当天 23:59:59.999（Unix 毫秒）
 */
const fsrsApi = {
  // 提交 FSRS 复习结果
  submitReview(data) {
    return post('/api/fsrs/review', data) // 需要 token
  },

  // 批量添加新词（创建 FSRS 学习卡，幂等：已存在的跳过）
  addCards(wordIds) {
    return post('/api/fsrs/cards', { wordIds }) // 需要 token
  },

  // 查询当天所有需要复习的单词卡片
  getDueCards(endTs) {
    return get('/api/fsrs/due', { endTs }) // 需要 token
  },

  // 查询当天需要复习的单词总数
  getDueCount(endTs) {
    return get('/api/fsrs/due-count', { endTs }) // 需要 token
  },

  // 学习统计（路径沿用旧名，语义已扩展；#005）
  // 返回 { code, data: { days: [{ date, due, durationSeconds,
  //   cognitive: { easy, good, hard, forgot }, reviewAndNew: { review, newLearned } }] } }
  // days 固定 106 项（今天前 90 + 今天 + 今天后 15，升序，今天下标 90）；
  // 未来日的 cognitive / reviewAndNew / durationSeconds 为 null，历史日的 due 为 null
  getDueForecast() {
    return get('/api/fsrs/due-forecast') // 需要 token
  },

  // 今日认知情况（完成页用；#008）
  // 返回 { code, data: { date, due, durationSeconds,
  //   cognitive: { easy, good, hard, forgot }, reviewAndNew: { review, newLearned } } }
  // data 直接是日项对象，不含 days 数组；与主接口中 date == 今天 的元素逐字段相等
  getTodayCognitive() {
    return get('/api/fsrs/due-forecast/today') // 需要 token
  },

  // 重新学习（重置卡片到未学习状态；#013 AC-06~10）
  // 入参 wordId 必须是字符串（雪花 ID 超 JS 安全整数）；expectedEpoch 做乐观锁
  // 返回 { code, data: { epoch, resetAt, card } }
  resetCard(wordId, expectedEpoch, clientRequestId) {
    return post('/api/fsrs/card/reset', {
      wordId: String(wordId),
      expectedEpoch,
      clientRequestId
    }) // 需要 token
  }
}

/**
 * 复习相关 API（需要认证）
 * 仅保留 /api/review/* 中仍在用的 1 条：查学习进度（「我的」「词单详情」在用）。
 * 取下一词 / 提交结果随旧学习页一起下线（#006），现行走 fsrsApi（getDueCards / getDueCount / submitReview / getDueForecast）。
 */
const reviewApi = {
  // 获取学习状态
  getLearningStatus() {
    return get('/api/review/learning-status') // 需要 token
  }
}

/**
 * 单词相关 API（需要认证）
 */
const wordApi = {
  // 搜索单词（支持分页）
  search(keyword, page = 1, pageSize = 50) {
    return get('/api/word/search', { key: keyword, page, pageSize })
  },

  // 获取单词详情
  getDetail(wordId) {
    return get(`/api/word/${wordId}`) // 需要 token
  },

  // 批量获取单词详情（POST /api/word/batch，最多100个）
  // wordIds 保持字符串传参：wordId 可能超 JS 安全整数（后端 ToStringSerializer），Jackson 字符串→Long 无损
  getDetailBatch(wordIds) {
    return post('/api/word/batch', wordIds) // 需要 token
  },

  // 删除单词及其所有关联数据（仅管理员）
  remove(wordId) {
    return request(`/api/word/${encodeURIComponent(wordId)}`, 'DELETE', {}) // 需要 token + 管理员权限
  }
}

/**
 * 音频相关 API（需要认证）
 */
const audioApi = {
  // 获取音频 Base64
  getBase64(audioId) {
    return get('/api/audio/base64', { audioId }) // 需要 token
  }
}

/**
 * AI 查词 API
 */
const aiDictApi = {
  // 构造查词请求体（submitAsyncQuery 内部使用）
  buildQueryData(word, thinking, reasoningEffort, model, temperature) {
    const data = { word }
    // 如果 thinking 为 true，才传递 thinking 和 reasoningEffort
    if (thinking) {
      data.thinking = true
      if (reasoningEffort) data.reasoningEffort = reasoningEffort
    }
    if (model) data.model = model
    if (temperature !== null && temperature !== undefined) data.temperature = temperature
    return data
  },

  // 异步查词提交（返回 AiDictAsyncSubmitResult: { logId }）
  submitAsyncQuery(word, thinking, reasoningEffort, model, temperature) {
    const data = this.buildQueryData(word, thinking, reasoningEffort, model, temperature)
    return post('/api/ai-dict/query-async', data, true)
  },

  // 异步查词结果轮询（返回 AiDictAsyncResult: { logId, queryWord, status, results, errorMessage }）
  queryAsyncResult(logId) {
    return get('/api/ai-dict/query-result', { logId })
  },

  // 反馈：符合预期（将 AI 查词结果加入词库，需传入 selectedIndex）
  markCorrect(logId, selectedIndex) {
    return post('/api/ai-dict/feedback/correct', { logId, selectedIndex })
  },

  // 反馈：不符合预期
  markIncorrect(logId) {
    return post('/api/ai-dict/feedback/incorrect', { logId })
  },

  // 词单内查词：把某条 AI 查词结果加入当前词单（#014）
  // logId / wordListId 全程字符串；selectedIndex 为 results 下标；groupId 为 null 表示无分组（保持 null）
  // 管理员直接写词库并加词单；非管理员提交审核（status=pending），返回 { code, message, data: { wordId, needAudit } }
  addWordFromWordlist(logId, selectedIndex, wordListId, groupId) {
    return post('/api/ai-dict/add-word', { logId, selectedIndex, wordListId, groupId }) // 需要 token
  }
}

/**
 * 认证相关 API
 * 本项目只走微信静默登录，不做账号密码 / 验证码 / 注册流程。
 * 登出为纯本地行为（app.clearLoginInfo），无需调用后端。
 */
const authApi = {
  // 微信登录（不需要 token）
  loginByWechat(data) {
    return post('/api/auth/login/wechat', data, false) // 登录接口不需要 token
  },

  // 获取当前用户信息（需要 token）
  getCurrentUser() {
    return get('/api/auth/current-user') // 需要 token
  }
}

/**
 * 用户相关 API（需要认证）
 * 个人资料只读：当前用户信息统一取 authApi.getCurrentUser()，改资料请加新接口。
 */
const userApi = {
  // 获取学习配置
  getLearningConfig() {
    return get('/api/user/learning-config') // 需要 token
  },

  // 更新每日新词数量
  updateDailyNewWords(dailyNewWords) {
    return put('/api/user/learning-config/daily-new-words', { dailyNewWords }) // 需要 token
  },

  // 更新单词发音配置
  updateVoiceConfig(voiceConfig) {
    return put('/api/user/learning-config/voice-config', { voiceConfig }) // 需要 token
  },

  // 更新查询时释义折叠配置
  updateCollapseDefinitionOnQuery(collapseDefinitionOnQuery) {
    return put('/api/user/learning-config/collapse-definition-on-query', { collapseDefinitionOnQuery }) // 需要 token
  },

  // 更新复习时释义折叠配置
  updateCollapseDefinitionOnReview(collapseDefinitionOnReview) {
    return put('/api/user/learning-config/collapse-definition-on-review', { collapseDefinitionOnReview }) // 需要 token
  },

  // 更新 AI 查词配置
  updateAiDictConfig(aiDictModel, aiDictTemperature, aiDictThinking, aiDictReasoningEffort) {
    return put('/api/user/learning-config/ai-dict-config', {
      aiDictModel,
      aiDictTemperature,
      aiDictThinking,
      aiDictReasoningEffort
    }) // 需要 token
  },

  // 更新 FSRS 参数（#004）：部分更新，只传要改的字段；两项全传即同时修改
  updateFsrsConfig(patch) {
    return put('/api/user/learning-config/fsrs-config', patch) // 需要 token
  }
}

/**
 * 用户反馈 API（需要认证）
 */
const feedbackApi = {
  // 提交反馈
  create(data) {
    return post('/api/feedback', data)
  },

  // 查看我的反馈列表
  list(pageNum, pageSize) {
    return get('/api/feedback/my', { pageNum, pageSize })
  },

  // 查看我的反馈详情
  getDetail(feedbackId) {
    return get(`/api/feedback/my/${feedbackId}`)
  }
}

/**
 * 纠错相关 API（需要认证）
 */
const correctionApi = {
  // 提交单词基本信息纠错（multipart/form-data）
  submitWord(data) {
    return formPost('/api/correction/word', data)
  },

  // 提交释义纠错（JSON body）
  submitDefinition(data) {
    return post('/api/correction/definition', data)
  },

  // 获取我提交的单词纠错列表
  listMy() {
    return get('/api/correction/word/my')
  },

  // 修改自己提交的单词纠错（仅 pending 状态）
  updateWord(correctionId, data) {
    return put(`/api/correction/word/${correctionId}`, data)
  },

  // 删除自己提交的单词纠错（仅 pending/rejected 状态）
  deleteWord(correctionId) {
    return request(`/api/correction/word/${correctionId}`, 'DELETE', {})
  },

  // 获取我提交的释义纠错列表
  listMyDefinitions() {
    return get('/api/correction/definition/my')
  },

  // 查看释义纠错详情（含原始释义对比）
  getDefinitionDetail(correctionId) {
    return get(`/api/correction/definition/${correctionId}`)
  },

  // 修改自己提交的释义纠错（仅 pending/rejected 状态；#030 支持传 { items, remark }，兼容旧数组传参）
  updateDefinition(correctionId, data) {
    const body = Array.isArray(data) ? { items: data } : (data || {})
    return put(`/api/correction/definition/${correctionId}`, body)
  },

  // 删除自己提交的释义纠错（仅 pending/rejected 状态）
  deleteDefinition(correctionId) {
    return request(`/api/correction/definition/${correctionId}`, 'DELETE', {})
  },

  // 获取待审核纠错列表
  listPending() {
    return get('/api/correction/word/pending')
  },

  // 审核通过纠错（form-data，可修改字段）
  approve(correctionId, data) {
    return formPost(`/api/correction/${correctionId}/approve`, data)
  },

  // 驳回纠错（后端 reason 为 @RequestParam 且必填，需放在 query 上）
  reject(correctionId, reason) {
    return request(`/api/correction/${correctionId}/reject?reason=${encodeURIComponent(reason || '')}`, 'POST', {})
  }
}

/**
 * AI 查词审核 API（需要认证 + 管理员权限）
 * 页面 pages/new-word-audit 使用；URL 统一在此声明（宪法 C-01）
 */
const aiAuditApi = {
  // 审核列表（status 分 tab，page 从 1 开始，size 为每页条数）
  list(params) {
    return get('/api/ai-dict/audit/list', params) // 需要 token + 管理员权限
  },

  // 采纳某条结果（selectedIndex 为 results 数组下标）
  approve(data) {
    return post('/api/ai-dict/audit/approve', data) // 需要 token + 管理员权限
  },

  // 驳回某条结果
  reject(data) {
    return post('/api/ai-dict/audit/reject', data) // 需要 token + 管理员权限
  },

  // 覆盖已存在单词的全部释义与例句（用本次 AI 生成的数据替换）
  approveOverride(data) {
    return post('/api/ai-dict/audit/approve-override', data) // 需要 token + 管理员权限
  }
}

/**
 * 管理员相关 API（需要认证 + 管理员权限）
 */
const adminApi = {
  // 待审核释义纠错列表
  listPendingDefinitionCorrections() {
    return get('/api/admin/correction/definition/pending')
  },

  // 查看释义纠错详情（含原始释义对比）
  getDefinitionCorrection(correctionId) {
    return get(`/api/admin/correction/definition/${correctionId}`)
  },

  // 注：管理员「修改纠错明细」（PUT .../definition/{id}）因审核页只做采纳/拒绝、无调用方，已随 #002 移除

  // 采纳释义纠错（真正修改 word_definition）
  approveDefinitionCorrection(correctionId, data) {
    return post(`/api/admin/correction/definition/${correctionId}/approve`, data)
  },

  // 拒绝释义纠错
  rejectDefinitionCorrection(correctionId, data) {
    return post(`/api/admin/correction/definition/${correctionId}/reject`, data)
  }
}

/**
 * 未收录单词提交与只读分页查看 API（#031，需要认证）
 */
const missingWordApi = {
  // 提交未收录单词（kanji 必填 1..100，kana/note 选填）
  submit(data) {
    return post('/api/missing-words', data) // 需要 token
  },

  // 分页查看当前登录用户自己的未收录单词提交记录（status 可选：0 未处理 / 1 已处理 / 不传查全部）
  listMy(pageNum = 1, pageSize = 10, status) {
    const params = { pageNum, pageSize }
    if (status !== undefined && status !== null && status !== '') {
      params.status = status
    }
    return get('/api/missing-words/my', params) // 需要 token
  },

  // 分页查看全站未收录单词提交记录（仅管理员；status：0 未处理 / 1 已处理）
  listAll(status, pageNum = 1, pageSize = 10) {
    const params = { pageNum, pageSize }
    if (status !== undefined && status !== null && status !== '') {
      params.status = status
    }
    return get('/api/missing-words', params) // 需要 token + 管理员权限
  }
}

module.exports = {
  wordlistApi,
  wordlistGroupApi,
  fsrsApi,
  reviewApi,
  wordApi,
  audioApi,
  authApi,
  userApi,
  aiDictApi,
  feedbackApi,
  correctionApi,
  aiAuditApi,
  adminApi,
  missingWordApi
}
