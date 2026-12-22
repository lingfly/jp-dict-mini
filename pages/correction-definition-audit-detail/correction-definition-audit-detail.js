// pages/correction-definition-audit-detail/correction-definition-audit-detail.js
const { adminApi } = require('../../utils/api')

Page({
  data: {
    correctionId: '',
    item: null,
    loading: true,
    submitting: false,
    // 纠错明细（只读展示，按操作类型分组）
    correctionItems: [],
    // #030 修改审核编辑面板（基于 originalDefinitions + correctionItems 还原）
    showEdit: false,
    editDefItems: [],
    editDefNewItems: [],
    // 拒绝原因
    showReject: false,
    rejectComment: ''
  },

  onLoad(options) {
    const correctionId = options.correctionId || ''
    if (!correctionId) {
      wx.showToast({ title: '参数错误', icon: 'none' })
      setTimeout(() => wx.navigateBack(), 1500)
      return
    }
    this.setData({ correctionId })
    this.loadDetail()
  },

  async loadDetail() {
    this.setData({ loading: true })
    try {
      const res = await adminApi.getDefinitionCorrection(this.data.correctionId)
      if (res.code === 200) {
        const correctionItems = this.enrichCorrectionItems(res.data)
        const { editDefItems, editDefNewItems } = this.buildEditForm(res.data)
        this.setData({
          item: res.data,
          correctionItems,
          editDefItems,
          editDefNewItems,
          // 仅填补充说明（无明细项）时默认展开修改审核区，便于管理员直接改释义
          showEdit: correctionItems.length === 0
        })
      } else {
        wx.showToast({ title: res.message || '加载失败', icon: 'none' })
      }
    } catch (error) {
      console.error('加载释义纠错详情失败:', error)
      wx.showToast({ title: '加载失败', icon: 'none' })
    } finally {
      this.setData({ loading: false })
    }
  },

  /** 补充纠错明细的原始数据（从 originalDefinitions 中查找） */
  enrichCorrectionItems(data) {
    const originalDefinitions = data.originalDefinitions || []
    const correctionItems = data.correctionItems || []

    // 构建原始释义的 Map，方便查找
    const originalDefMap = {}
    originalDefinitions.forEach(def => {
      originalDefMap[def.id] = def
    })

    return correctionItems.map(ci => {
      const enriched = { ...ci }

      // UPDATE 操作：补充原内容
      if (ci.operationType === 'UPDATE' && ci.definitionId) {
        const originalDef = originalDefMap[ci.definitionId]
        if (originalDef) {
          // 补充原释义内容
          enriched.originalDefinitionCn = originalDef.definitionCn
          enriched.originalUsage = originalDef.usage
          enriched.originalNote = originalDef.note

          // 补充例句的原内容
          if (ci.examples && ci.examples.length > 0) {
            const originalExamplesMap = {}
            ;(originalDef.examples || []).forEach(ex => {
              originalExamplesMap[ex.id] = ex
            })

            enriched.examples = ci.examples.map(ex => {
              if (ex.operationType === 'UPDATE' && ex.id) {
                const originalEx = originalExamplesMap[ex.id]
                if (originalEx) {
                  return {
                    ...ex,
                    originalSentenceJp: originalEx.sentenceJp,
                    originalSentenceKana: originalEx.sentenceKana,
                    originalSentenceCn: originalEx.sentenceCn
                  }
                }
              } else if (ex.operationType === 'DELETE' && ex.id) {
                // DELETE 例句：补充被删除例句的完整内容
                const originalEx = originalExamplesMap[ex.id]
                if (originalEx) {
                  return {
                    ...ex,
                    sentenceJp: originalEx.sentenceJp,
                    sentenceKana: originalEx.sentenceKana,
                    sentenceCn: originalEx.sentenceCn,
                    sortOrder: originalEx.sortOrder
                  }
                }
              }
              return ex
            })
          }
        }
      }

      // DELETE 操作：补充被删除的完整内容
      if (ci.operationType === 'DELETE' && ci.definitionId) {
        const originalDef = originalDefMap[ci.definitionId]
        if (originalDef) {
          enriched.definitionCn = originalDef.definitionCn
          enriched.usage = originalDef.usage
          enriched.note = originalDef.note
          enriched.examples = originalDef.examples
        }
      }

      return enriched
    })
  },

  // ==================== #030 修改审核编辑表单 ====================

  /** 根据 originalDefinitions + correctionItems 还原可编辑释义表单（ID 全程字符串，C-03） */
  buildEditForm(data) {
    const originalDefinitions = data.originalDefinitions || []
    const correctionItems = data.correctionItems || []

    const editDefItems = originalDefinitions.map(def => ({
      definitionId: def.id,
      originalDefinitionCn: def.definitionCn || '',
      definitionCn: def.definitionCn || '',
      usage: def.usage || '',
      note: def.note || '',
      sortOrder: def.sortOrder,
      dirty: false,
      deleted: false,
      expanded: false,
      examples: (def.examples || []).map(ex => ({
        id: ex.id,
        sentenceJp: ex.sentenceJp || '',
        sentenceKana: ex.sentenceKana || '',
        sentenceCn: ex.sentenceCn || '',
        sortOrder: ex.sortOrder,
        dirty: false,
        deleted: false
      })),
      newExamples: []
    }))

    const defIndexMap = {}
    editDefItems.forEach((d, idx) => {
      defIndexMap[String(d.definitionId)] = idx
    })

    const editDefNewItems = []

    correctionItems.forEach(ci => {
      if (ci.operationType === 'DELETE') {
        const idx = defIndexMap[String(ci.definitionId)]
        if (idx !== undefined) {
          editDefItems[idx].deleted = true
          editDefItems[idx].dirty = true
        }
      } else if (ci.operationType === 'UPDATE') {
        const idx = defIndexMap[String(ci.definitionId)]
        if (idx !== undefined) {
          const target = editDefItems[idx]
          if (ci.definitionCn !== undefined) target.definitionCn = ci.definitionCn || ''
          if (ci.usage !== undefined) target.usage = ci.usage || ''
          if (ci.note !== undefined) target.note = ci.note || ''
          target.dirty = true
          ;(ci.examples || []).forEach(ex => {
            if (ex.operationType === 'DELETE') {
              const exItem = target.examples.find(e => String(e.id) === String(ex.id))
              if (exItem) {
                exItem.deleted = true
                exItem.dirty = true
              }
            } else if (ex.operationType === 'UPDATE') {
              const exItem = target.examples.find(e => String(e.id) === String(ex.id))
              if (exItem) {
                if (ex.sentenceJp !== undefined) exItem.sentenceJp = ex.sentenceJp || ''
                if (ex.sentenceKana !== undefined) exItem.sentenceKana = ex.sentenceKana || ''
                if (ex.sentenceCn !== undefined) exItem.sentenceCn = ex.sentenceCn || ''
                exItem.dirty = true
              }
            } else if (ex.operationType === 'ADD') {
              target.newExamples.push({
                sentenceJp: ex.sentenceJp || '',
                sentenceKana: ex.sentenceKana || '',
                sentenceCn: ex.sentenceCn || '',
                sortOrder: ex.sortOrder
              })
            }
          })
        }
      } else if (ci.operationType === 'ADD') {
        editDefNewItems.push({
          definitionCn: ci.definitionCn || '',
          usage: ci.usage || '',
          note: ci.note || '',
          sortOrder: ci.sortOrder,
          newExamples: (ci.examples || []).map(ex => ({
            sentenceJp: ex.sentenceJp || '',
            sentenceKana: ex.sentenceKana || '',
            sentenceCn: ex.sentenceCn || '',
            sortOrder: ex.sortOrder
          }))
        })
      }
    })

    return { editDefItems, editDefNewItems }
  },

  toggleEdit() {
    this.setData({ showEdit: !this.data.showEdit })
  },

  toggleDefExpand(e) {
    const index = parseInt(e.currentTarget.dataset.index)
    this.setData({ [`editDefItems[${index}].expanded`]: !this.data.editDefItems[index].expanded })
  },

  onDefFieldInput(e) {
    const index = parseInt(e.currentTarget.dataset.index)
    const field = e.currentTarget.dataset.field
    this.setData({
      [`editDefItems[${index}].${field}`]: e.detail.value,
      [`editDefItems[${index}].dirty`]: true
    })
  },

  toggleDeleteDef(e) {
    const index = parseInt(e.currentTarget.dataset.index)
    const current = this.data.editDefItems[index]
    this.setData({
      [`editDefItems[${index}].deleted`]: !current.deleted,
      [`editDefItems[${index}].dirty`]: true
    })
  },

  addNewDef() {
    const editDefNewItems = [...this.data.editDefNewItems, { definitionCn: '', usage: '', note: '', newExamples: [] }]
    this.setData({ editDefNewItems })
  },

  onNewDefFieldInput(e) {
    const index = parseInt(e.currentTarget.dataset.index)
    const field = e.currentTarget.dataset.field
    this.setData({ [`editDefNewItems[${index}].${field}`]: e.detail.value })
  },

  removeNewDef(e) {
    const index = parseInt(e.currentTarget.dataset.index)
    const editDefNewItems = [...this.data.editDefNewItems]
    editDefNewItems.splice(index, 1)
    this.setData({ editDefNewItems })
  },

  onExampleFieldInput(e) {
    const defIndex = parseInt(e.currentTarget.dataset.defIndex)
    const exIndex = parseInt(e.currentTarget.dataset.exIndex)
    const field = e.currentTarget.dataset.field
    this.setData({
      [`editDefItems[${defIndex}].examples[${exIndex}].${field}`]: e.detail.value,
      [`editDefItems[${defIndex}].examples[${exIndex}].dirty`]: true
    })
  },

  toggleDeleteExample(e) {
    const defIndex = parseInt(e.currentTarget.dataset.defIndex)
    const exIndex = parseInt(e.currentTarget.dataset.exIndex)
    const current = this.data.editDefItems[defIndex].examples[exIndex]
    this.setData({
      [`editDefItems[${defIndex}].examples[${exIndex}].deleted`]: !current.deleted,
      [`editDefItems[${defIndex}].examples[${exIndex}].dirty`]: true
    })
  },

  addExample(e) {
    const defIndex = parseInt(e.currentTarget.dataset.defIndex)
    const newExamples = [...this.data.editDefItems[defIndex].newExamples, this._emptyExample()]
    this.setData({ [`editDefItems[${defIndex}].newExamples`]: newExamples })
  },

  onNewExampleFieldInput(e) {
    const field = e.currentTarget.dataset.field
    const newExIndex = parseInt(e.currentTarget.dataset.newExIndex)
    if (e.currentTarget.dataset.defIndex !== undefined) {
      const defIndex = parseInt(e.currentTarget.dataset.defIndex)
      this.setData({ [`editDefItems[${defIndex}].newExamples[${newExIndex}].${field}`]: e.detail.value })
    } else {
      const newDefIndex = parseInt(e.currentTarget.dataset.newDefIndex)
      this.setData({ [`editDefNewItems[${newDefIndex}].newExamples[${newExIndex}].${field}`]: e.detail.value })
    }
  },

  removeNewExample(e) {
    const newExIndex = parseInt(e.currentTarget.dataset.newExIndex)
    if (e.currentTarget.dataset.defIndex !== undefined) {
      const defIndex = parseInt(e.currentTarget.dataset.defIndex)
      const newExamples = [...this.data.editDefItems[defIndex].newExamples]
      newExamples.splice(newExIndex, 1)
      this.setData({ [`editDefItems[${defIndex}].newExamples`]: newExamples })
    } else {
      const newDefIndex = parseInt(e.currentTarget.dataset.newDefIndex)
      const newExamples = [...this.data.editDefNewItems[newDefIndex].newExamples]
      newExamples.splice(newExIndex, 1)
      this.setData({ [`editDefNewItems[${newDefIndex}].newExamples`]: newExamples })
    }
  },

  addNewDefExample(e) {
    const newDefIndex = parseInt(e.currentTarget.dataset.newDefIndex)
    const newExamples = [...this.data.editDefNewItems[newDefIndex].newExamples, this._emptyExample()]
    this.setData({ [`editDefNewItems[${newDefIndex}].newExamples`]: newExamples })
  },

  _emptyExample() {
    return { sentenceJp: '', sentenceKana: '', sentenceCn: '', sortOrder: '' }
  },

  _hasExampleChanges(item) {
    const hasDirty = (item.examples || []).some(ex => ex.dirty)
    const hasNew = (item.newExamples || []).some(ex => ex.sentenceJp && ex.sentenceJp.trim())
    return hasDirty || hasNew
  },

  _buildExampleItems(item) {
    const examples = []
    let sortOrder = 0
    const list = item.examples || []
    for (let i = 0; i < list.length; i++) {
      const ex = list[i]
      if (ex.deleted) {
        if (ex.dirty) {
          examples.push({ operationType: 'DELETE', id: ex.id })
        }
        continue
      }
      const currentSort = sortOrder
      sortOrder++
      if (ex.dirty) {
        const jp = ex.sentenceJp ? ex.sentenceJp.trim() : ''
        if (!jp) {
          return { error: `第 ${i + 1} 条例句的日语例句不能为空` }
        }
        examples.push({
          operationType: 'UPDATE',
          id: ex.id,
          sentenceJp: jp,
          sentenceKana: ex.sentenceKana || undefined,
          sentenceCn: ex.sentenceCn || undefined,
          sortOrder: currentSort
        })
      }
    }
    ;(item.newExamples || []).forEach(ex => {
      if (ex.sentenceJp && ex.sentenceJp.trim()) {
        examples.push({
          operationType: 'ADD',
          sentenceJp: ex.sentenceJp.trim(),
          sentenceKana: ex.sentenceKana || undefined,
          sentenceCn: ex.sentenceCn || undefined,
          sortOrder: sortOrder++
        })
      }
    })
    return { examples }
  },

  /** 组装管理员最终采纳的释义变更列表（允许返回空数组 []，AC-09） */
  buildApproveItems() {
    const { editDefItems, editDefNewItems } = this.data
    const items = []
    let sortOrder = 0

    for (let i = 0; i < editDefItems.length; i++) {
      const def = editDefItems[i]
      if (def.deleted) {
        if (def.dirty) {
          items.push({ operationType: 'DELETE', definitionId: def.definitionId })
        }
        continue
      }
      const currentSort = sortOrder
      sortOrder++
      if (def.dirty || this._hasExampleChanges(def)) {
        const cn = def.definitionCn ? def.definitionCn.trim() : ''
        if (!cn) {
          return { error: `第 ${i + 1} 条中文释义不能为空` }
        }
        const exRes = this._buildExampleItems(def)
        if (exRes.error) return { error: `第 ${i + 1} 条释义：${exRes.error}` }
        items.push({
          operationType: 'UPDATE',
          definitionId: def.definitionId,
          definitionCn: cn,
          usage: def.usage || undefined,
          note: def.note || undefined,
          sortOrder: currentSort,
          examples: exRes.examples.length > 0 ? exRes.examples : undefined
        })
      }
    }

    for (let i = 0; i < editDefNewItems.length; i++) {
      const def = editDefNewItems[i]
      if (def.definitionCn && def.definitionCn.trim()) {
        const exRes = this._buildExampleItems(def)
        if (exRes.error) return { error: `新增释义 ${i + 1}：${exRes.error}` }
        items.push({
          operationType: 'ADD',
          definitionCn: def.definitionCn.trim(),
          usage: def.usage || undefined,
          note: def.note || undefined,
          sortOrder: sortOrder++,
          examples: exRes.examples.length > 0 ? exRes.examples : undefined
        })
      }
    }

    return { items }
  },

  // ==================== 提交 ====================

  /** 采纳释义纠错（#030：提交管理员编辑后的最终明细，允许空 items 直接标为已采纳） */
  approve() {
    if (this.data.submitting) return
    const { correctionId } = this.data
    const built = this.buildApproveItems()
    if (built.error) {
      wx.showToast({ title: built.error, icon: 'none' })
      return
    }

    this.setData({ submitting: true })
    wx.showLoading({ title: '提交中...', mask: true })
    adminApi.approveDefinitionCorrection(correctionId, { items: built.items })
      .then((res) => {
        wx.hideLoading()
        if (res.code === 200) {
          wx.showToast({ title: '已采纳', icon: 'success' })
          setTimeout(() => wx.navigateBack(), 1500)
        } else {
          wx.showToast({ title: res.message || '操作失败', icon: 'none' })
          this.setData({ submitting: false })
        }
      })
      .catch((e) => {
        wx.hideLoading()
        console.error('采纳失败:', e)
        wx.showToast({ title: '操作失败', icon: 'none' })
        this.setData({ submitting: false })
      })
  },

  /** 展开拒绝输入 */
  openReject() {
    this.setData({ showReject: true, rejectComment: '' })
  },

  /** 取消拒绝 */
  cancelReject() {
    this.setData({ showReject: false, rejectComment: '' })
  },

  /** 拒绝原因输入 */
  onRejectCommentInput(e) {
    this.setData({ rejectComment: e.detail.value })
  },

  /** 确认拒绝 */
  confirmReject() {
    if (this.data.submitting) return
    const { correctionId, rejectComment } = this.data
    if (!rejectComment.trim()) {
      wx.showToast({ title: '请填写拒绝原因', icon: 'none' })
      return
    }

    this.setData({ submitting: true })
    wx.showLoading({ title: '提交中...', mask: true })
    adminApi.rejectDefinitionCorrection(correctionId, { reviewComment: rejectComment.trim() })
      .then((res) => {
        wx.hideLoading()
        if (res.code === 200) {
          wx.showToast({ title: '已拒绝', icon: 'success' })
          setTimeout(() => wx.navigateBack(), 1500)
        } else {
          wx.showToast({ title: res.message || '操作失败', icon: 'none' })
          this.setData({ submitting: false })
        }
      })
      .catch((e) => {
        wx.hideLoading()
        console.error('拒绝失败:', e)
        wx.showToast({ title: '操作失败', icon: 'none' })
        this.setData({ submitting: false })
      })
  }
})
