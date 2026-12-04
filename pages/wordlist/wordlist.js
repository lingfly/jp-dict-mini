// pages/wordlist/wordlist.js
const { wordlistApi, authApi } = require('../../utils/api')
const { createFabDrag } = require('../../utils/fabDrag')

Page({
  data: {
    searchKeyword: '',
    loading: false,
    loadError: '',
    wordLists: [],
    categories: [],
    activeCategory: '',
    mineOnly: true,
    favoriteOnly: false,
    currentWordList: null, // 正在学习的词单（通过 /current 接口获取）
    activeMenuId: '',      // 当前展开"更多"菜单的词单 id（空表示关闭）
    activeMenuName: '',    // 当前展开菜单的词单名称
    activeMenuUp: false,   // 菜单是否向上弹出（靠近底部时自动上翻）
    showCreateDialog: false, // 是否显示创建/编辑词单弹窗
    dialogMode: 'create',    // 弹窗模式：create 创建 / edit 编辑
    editingWordListId: '',   // 编辑时的词单 id
    createName: '',          // 词单名称输入
    createDescription: '',   // 词单描述输入
    createIsPublic: false,   // 词单是否公开
    categoryLabels: [],      // 分类标签列表（用于 picker 展示）
    createCategoryIndex: 0,  // 选中的分类索引
    fabLeft: null,           // 悬浮按钮位置（px）
    fabTop: null,
    isAdmin: false           // 是否管理员（可编辑/分组管理系统预设词单）
  },

  onLoad() {
    this._fabDrag = createFabDrag(this, 'wordlistFabPos_v3', { w: 120, h: 46 }, 24)
    // #021 先消费复习页落点，再首次拉列表：避免先按「我的」拉一次、再按「全部」拉一次
    this.consumeLandingCategory()
    this.loadCategories()
    this.loadCurrentWordList()
    this.loadWordLists()
    this.measureViewportHeight()
  },

  /** 缓存视口高度（不含 tabBar），用于"更多"菜单上翻判断 */
  measureViewportHeight() {
    const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()
    this._viewportHeight = (info.windowHeight || 0) - 50
    wx.createSelectorQuery()
      .selectViewport()
      .boundingClientRect((vp) => {
        const h = vp && (vp.height || vp.bottom)
        if (h) this._viewportHeight = h
      })
      .exec()
  },

  onFabTouchStart(e) { this._fabDrag.touchStart(e) },
  onFabTouchMove(e) { this._fabDrag.touchMove(e) },
  onFabTouchEnd(e) { this._fabDrag.touchEnd(e) },

  onShow() {
    this.checkAdmin()
    this.loadCurrentWordList()
    // 退出词单详情页后回到 tabBar 页面，刷新复习角标（加词后角标在此可靠更新）
    getApp().updateReviewBadge()
    // #021 AC-09 / AC-10 / AC-11：switchTab 复用本页时消费复习页落点，切「全部」并重拉列表
    if (this.consumeLandingCategory()) {
      this.loadWordLists()
    }
  },

  /**
   * #021 消费复习页「去添加单词」的一次性落点：
   * 选中「全部」分类（「我的」「收藏」取消选中）、关闭更多菜单；返回是否消费到落点。
   * 消费后立即清除全局标记，保证落点只生效一次（AC-11）。
   */
  consumeLandingCategory() {
    const app = getApp()
    if (!app.globalData || app.globalData.wordlistLandingCategory !== 'all') return false
    app.globalData.wordlistLandingCategory = null
    this.setData({
      mineOnly: false,
      favoriteOnly: false,
      activeCategory: '',
      activeMenuId: '',
      activeMenuName: ''
    })
    return true
  },

  /** 下拉刷新：重新拉取分类、当前词单与词单列表 */
  async onPullDownRefresh() {
    try {
      await Promise.all([
        this.loadCategories(),
        this.loadCurrentWordList(),
        this.loadWordLists()
      ])
    } finally {
      wx.stopPullDownRefresh()
    }
  },

  /** 判断是否为管理员（userType 缺失时主动拉取当前用户信息） */
  async checkAdmin() {
    const app = getApp()
    let userInfo = app.globalData.userInfo || wx.getStorageSync('userInfo')
    if (!userInfo || userInfo.userType == null) {
      try {
        const res = await authApi.getCurrentUser()
        if (res.code === 200 && res.data) {
          userInfo = res.data
          app.globalData.userInfo = userInfo
          wx.setStorageSync('userInfo', userInfo)
        }
      } catch (e) {
        console.error('获取用户信息失败:', e)
      }
    }
    const isAdmin = !!(userInfo && userInfo.userType === 1)
    if (this.data.isAdmin !== isAdmin) {
      this.setData({ isAdmin })
    }
  },

  /** 加载正在学习的词单（通过 /current 接口） */
  async loadCurrentWordList() {
    try {
      const res = await wordlistApi.getCurrent()
      if (res.code === 200 && res.data) {
        this.setData({ currentWordList: res.data })
      } else {
        this.setData({ currentWordList: null })
      }
    } catch (error) {
      console.error('加载当前词单失败:', error)
    }
  },

  async loadCategories() {
    try {
      const res = await wordlistApi.getCategories()
      if (res.code === 200 && res.data) {
        const labels = res.data.map(item => item.label)
        this.setData({ categories: res.data, categoryLabels: labels })
      }
    } catch (error) {
      console.error('加载分类失败:', error)
    }
  },

  async loadWordLists() {
    this.setData({ loading: true, loadError: '' })
    try {
      const params = {}
      if (this.data.mineOnly) {
        params.mineOnly = true
      } else if (this.data.favoriteOnly) {
        params.favoriteOnly = true
      } else if (this.data.activeCategory) {
        params.category = this.data.activeCategory
      }
      if (this.data.searchKeyword.trim()) {
        params.keyword = this.data.searchKeyword.trim()
      }

      const res = await wordlistApi.list(params)
      if (res.code === 200) {
        const lists = res.data || []
        // 仅"我的"分类下过滤掉正在学习的词单（其已在上方"正在学习"区单独展示）
        let filtered = lists
        if (this.data.mineOnly && this.data.currentWordList) {
          const currentId = String(this.data.currentWordList.id)
          filtered = lists.filter(item => String(item.id) !== currentId)
        }
        this.setData({ wordLists: filtered })
      } else {
        this.setData({ loadError: res.message || '加载失败' })
      }
    } catch (error) {
      console.error('加载词单列表失败:', error)
      // 请求层已提示原因，这里只落状态（次行引导下拉刷新）
      this.setData({ loadError: '加载失败' })
    } finally {
      this.setData({ loading: false })
    }
  },

  onSearchInput(e) {
    this.setData({ searchKeyword: e.detail.value })
  },

  onSearchConfirm() {
    this.loadWordLists()
  },

  onCategoryTap(e) {
    const category = e.currentTarget.dataset.category
    const mine = e.currentTarget.dataset.mine === 'true'
    const favorite = e.currentTarget.dataset.favorite === 'true'
    this.setData({
      activeCategory: category || '',
      mineOnly: mine,
      favoriteOnly: favorite
    })
    this.loadWordLists()
  },

  goWordListDetail(e) {
    const wordListId = e.currentTarget.dataset.id
    wx.navigateTo({
      url: `/pages/wordlist-detail/wordlist-detail?wordListId=${wordListId}`
    })
  },

  async selectWordList(wordListId) {
    if (this.data.currentWordList && String(this.data.currentWordList.id) === String(wordListId)) {
      wx.showToast({ title: '已是当前词单', icon: 'none' })
      return
    }

    wx.showLoading({ title: '切换中...' })
    try {
      const app = getApp()
      const res = await wordlistApi.select(app.globalData.userId, wordListId)
      if (res.code === 200) {
        wx.showToast({ title: '切换成功', icon: 'success' })
        await this.loadCurrentWordList()
        this.loadWordLists()
      } else {
        wx.showToast({ title: res.message || '切换失败', icon: 'none' })
      }
    } catch (error) {
      console.error('选择词单失败:', error)
      wx.showToast({ title: '切换失败', icon: 'none' })
    } finally {
      wx.hideLoading()
    }
  },

  /** 点击"更多"按钮：切换显示/隐藏旁边的小菜单 */
  onMoreTap(e) {
    const { id, name } = e.currentTarget.dataset
    if (this.data.activeMenuId === id) {
      // 再次点击同一个按钮则关闭
      this.closeMenu()
      return
    }
    // 保存完整词单对象，供编辑等操作使用
    const all = this.data.currentWordList
      ? [this.data.currentWordList, ...this.data.wordLists]
      : this.data.wordLists
    const wordList = all.find(item => String(item.id) === String(id)) || null
    this._activeWordList = wordList
    // 同步计算菜单弹出方向，与菜单一起一次性渲染，避免"先向下再向上"闪烁
    const activeMenuUp = this.calcMenuUp(wordList, id, e)
    this.setData({ activeMenuId: id, activeMenuName: name, activeMenuUp })
  },

  /** 计算菜单是否向上弹出（纯计算，不依赖 DOM 测量） */
  calcMenuUp(wordList, id, e) {
    if (!wordList) return false

    // 计算菜单项数量（与 wxml 的 wx:if 条件保持一致）
    const isCurrent = this.data.currentWordList
      && String(this.data.currentWordList.id) === String(id)
    const isMine = !!wordList.isMine
    const isDefault = !!wordList.isDefault
    // 管理员可对非本人创建的系统预设词单执行"分组管理/编辑"
    const canManage = (isMine || this.data.isAdmin) && !isDefault
    let itemCount
    if (isCurrent) {
      if (!isMine) itemCount = canManage ? 4 : 2  // [分组管理 / 编辑] / 收藏 / 取消学习
      else if (!isDefault) itemCount = 4          // 分组管理 / 编辑 / 删除 / 取消学习
      else itemCount = 1                          // 取消学习
    } else {
      if (!isMine) itemCount = canManage ? 4 : 2  // [分组管理 / 编辑] / 收藏 / 设为当前学习词单
      else if (!isDefault) itemCount = 4          // 分组管理 / 编辑 / 删除 / 设为当前学习词单
      else itemCount = 1                          // 设为当前学习词单
    }

    const ITEM_HEIGHT = 43   // 单项高度（12+12 padding + 行高）
    const MENU_PADDING = 12  // 菜单上下 padding（6+6）
    const menuHeight = itemCount * ITEM_HEIGHT + MENU_PADDING

    // 按钮底部 Y 坐标：tap 事件坐标（相对视口）+ 按钮高的一半（按钮高约 32）
    let btnBottom = 0
    if (e && e.detail && typeof e.detail.y === 'number') {
      btnBottom = e.detail.y + 16
    }

    const viewportBottom = this._viewportHeight || 0
    if (!btnBottom || !viewportBottom) return false

    // 菜单向下弹出时，底部 = 按钮底部 + 40(菜单 top 偏移) + menuHeight
    return (btnBottom + 40 + menuHeight) > viewportBottom
  },

  /** 关闭弹出菜单 */
  closeMenu() {
    if (this.data.activeMenuId) {
      this.setData({ activeMenuId: '', activeMenuName: '', activeMenuUp: false })
    }
    this._activeWordList = null
  },

  /** 点击菜单项 */
  onMenuAction(e) {
    const action = e.currentTarget.dataset.action
    const id = this.data.activeMenuId
    const name = this.data.activeMenuName
    if (!id) return
    // 先取出完整词单对象（closeMenu 会清空 _activeWordList）
    const wordList = this._activeWordList
    this.closeMenu()

    if (action === 'edit') {
      this.openEditDialog({ id, wordList })
    } else if (action === 'delete') {
      this.onDeleteWordList(id, name)
    } else if (action === 'select') {
      this.selectWordList(id)
    } else if (action === 'clear') {
      this.onClearCurrentWordList()
    } else if (action === 'favorite') {
      this.toggleFavorite(id, wordList && wordList.isFavorite)
    } else if (action === 'group') {
      this.goWordListGroup(id, name)
    }
  },

  /** 进入词单分组管理 */
  goWordListGroup(id, name) {
    if (!id) return
    wx.navigateTo({
      url: `/pages/wordlist-group/wordlist-group?wordListId=${id}&name=${encodeURIComponent(name || '')}`
    })
  },

  /** 收藏/取消收藏词单 */
  async toggleFavorite(id, isFavorite) {
    wx.showLoading({ title: '处理中...' })
    try {
      const res = isFavorite
        ? await wordlistApi.unfavoriteList(id)
        : await wordlistApi.favoriteList(id)
      wx.hideLoading()
      if (res.code === 200) {
        wx.showToast({ title: isFavorite ? '已取消收藏' : '已收藏', icon: 'success' })
        this.loadCurrentWordList()
        this.loadWordLists()
      } else {
        wx.showToast({ title: res.message || '操作失败', icon: 'none' })
      }
    } catch (error) {
      wx.hideLoading()
      console.error('收藏操作失败:', error)
      wx.showToast({ title: '操作失败', icon: 'none' })
    }
  },

  /** 取消当前学习词单 */
  onClearCurrentWordList() {
    wx.showModal({
      title: '取消学习',
      content: '确定要取消当前学习词单吗？',
      confirmText: '取消学习',
      confirmColor: '#E64340',
      success: async (res) => {
        if (!res.confirm) return
        wx.showLoading({ title: '处理中...' })
        try {
          const result = await wordlistApi.clearCurrent()
          wx.hideLoading()
          if (result.code === 200) {
            wx.showToast({ title: '已取消学习', icon: 'success' })
            this.loadCurrentWordList()
            this.loadWordLists()
          } else {
            wx.showToast({ title: result.message || '操作失败', icon: 'none' })
          }
        } catch (error) {
          wx.hideLoading()
          console.error('取消学习失败:', error)
          wx.showToast({ title: '操作失败', icon: 'none' })
        }
      }
    })
  },

  /** 打开编辑弹窗（复用创建弹窗，预填词单数据） */
  openEditDialog({ id, wordList }) {
    const info = wordList || {}
    // 计算分类索引（优先按 code 匹配，其次按分类名匹配，兼容非本人词单缺少 category 的情况）
    let categoryIndex = 0
    const cats = this.data.categories || []
    if (info.category) {
      const idx = cats.findIndex(c => c.code === info.category)
      if (idx > -1) categoryIndex = idx
    } else if (info.categoryLabel) {
      const idx = cats.findIndex(c => c.label === info.categoryLabel)
      if (idx > -1) categoryIndex = idx
    }
    this.setData({
      showCreateDialog: true,
      dialogMode: 'edit',
      editingWordListId: id,
      createName: info.name || '',
      createDescription: info.description || '',
      createIsPublic: info.isPublic === true || info.isPublic === 1,
      createCategoryIndex: categoryIndex
    })
  },

  /** 更新词单（对齐 UpdateWordListRequest，不传封面图 coverImage） */
  async updateWordList(id, name, description, category, isPublic) {
    wx.showLoading({ title: '保存中...' })
    try {
      const res = await wordlistApi.update(id, name, description, category, isPublic)
      wx.hideLoading()
      if (res.code === 200) {
        wx.showToast({ title: '保存成功', icon: 'success' })
        this.setData({ showCreateDialog: false })
        this.loadCurrentWordList()
        this.loadWordLists()
      } else {
        wx.showToast({ title: res.message || '保存失败', icon: 'none' })
      }
    } catch (error) {
      wx.hideLoading()
      console.error('编辑词单失败:', error)
      wx.showToast({ title: '保存失败', icon: 'none' })
    }
  },

  /** 删除词单 */
  onDeleteWordList(id, name) {
    wx.showModal({
      title: '删除词单',
      content: `确定要删除「${name}」吗？删除后不可恢复。`,
      confirmText: '删除',
      confirmColor: '#E64340',
      success: async (res) => {
        if (!res.confirm) return
        wx.showLoading({ title: '删除中...' })
        try {
          const result = await wordlistApi.remove(id)
          wx.hideLoading()
          if (result.code === 200) {
            wx.showToast({ title: '删除成功', icon: 'success' })
            this.loadCurrentWordList()
            this.loadWordLists()
          } else {
            wx.showToast({ title: result.message || '删除失败', icon: 'none' })
          }
        } catch (error) {
          wx.hideLoading()
          console.error('删除词单失败:', error)
          wx.showToast({ title: '删除失败', icon: 'none' })
        }
      }
    })
  },

  /** 点击右下角创建按钮 */
  onCreateTap() {
    this.setData({
      showCreateDialog: true,
      dialogMode: 'create',
      editingWordListId: '',
      createName: '',
      createDescription: '',
      createIsPublic: false,
      createCategoryIndex: 0
    })
  },

  /** 关闭创建弹窗 */
  closeCreateDialog() {
    this.setData({ showCreateDialog: false })
  },

  /** 空方法，用于阻止弹窗冒泡 */
  noop() {},

  /** 输入词单名称（截断超长，最多100字符） */
  onCreateNameInput(e) {
    let value = e.detail.value || ''
    if (value.length > 100) value = value.slice(0, 100)
    this.setData({ createName: value })
  },

  /** 输入词单描述（截断超长，最多500字符） */
  onCreateDescriptionInput(e) {
    let value = e.detail.value || ''
    if (value.length > 500) value = value.slice(0, 500)
    this.setData({ createDescription: value })
  },

  /** 选择分类 */
  onCreateCategoryChange(e) {
    this.setData({ createCategoryIndex: Number(e.detail.value) })
  },

  /** 切换是否公开 */
  togglePublic() {
    this.setData({ createIsPublic: !this.data.createIsPublic })
  },

  /** 提交（创建或编辑） */
  submitCreate() {
    const name = (this.data.createName || '').trim()
    if (!name) {
      wx.showToast({ title: '名称不能为空', icon: 'none' })
      return
    }
    if (name.length > 100) {
      wx.showToast({ title: '名称最长100字符', icon: 'none' })
      return
    }
    const category = this.data.categories[this.data.createCategoryIndex]
    if (!category || !category.code) {
      wx.showToast({ title: '请选择分类', icon: 'none' })
      return
    }
    const description = (this.data.createDescription || '').trim()
    if (description.length > 500) {
      wx.showToast({ title: '描述最长500字符', icon: 'none' })
      return
    }
    const isPublic = this.data.createIsPublic ? 1 : 0

    if (this.data.dialogMode === 'edit') {
      this.updateWordList(this.data.editingWordListId, name, description, category.code, isPublic)
    } else {
      this.createWordList(name, category.code, description, isPublic)
    }
  },

  /** 创建词单（不传封面图 coverImage） */
  async createWordList(name, category, description, isPublic) {
    wx.showLoading({ title: '创建中...' })
    try {
      const res = await wordlistApi.create(name, category, description, isPublic)
      wx.hideLoading()
      if (res.code === 200) {
        wx.showToast({ title: '创建成功', icon: 'success' })
        this.setData({ showCreateDialog: false })
        this.loadWordLists()
      } else {
        wx.showToast({ title: res.message || '创建失败', icon: 'none' })
      }
    } catch (error) {
      wx.hideLoading()
      console.error('创建词单失败:', error)
      wx.showToast({ title: '创建失败', icon: 'none' })
    }
  }
})
