# 任务清单：单词详情页打开「加入词单」弹层时禁止底层详情页滚动穿透（#029）

## 任务

- [x] **T01** 改造 `pages/word-detail/word-detail.{wxml,wxss}`：弹层打开时锁定外层 `detail-scroll` 纵向滚动、为遮罩/头/尾增加 `catchtouchmove="noop"`、将 `.join-b` 改为明确 `height: 52vh` 并加 `overscroll-behavior: contain`（覆盖 AC-01, AC-02, AC-03, AC-04）
- [x] **T02** 改造 `pages/search-detail/search-detail.{wxml,wxss,js}`：首节点增加 `<page-meta>` 锁定底层页面滚动、关闭弹层后兜底还原滚动位置、为遮罩/头/尾增加 `catchtouchmove="noop"`、将 `.join-b` 改为明确 `height: 52vh` 并加 `overscroll-behavior: contain`（覆盖 AC-01, AC-02, AC-03, AC-04）
- [x] **T03** 静态检查（`node --check`）、规范体检（`node scripts/spec.js check 029-word-detail-join-scroll-lock`）及微信开发者工具 `compile_wxml` / `compile_wxss` / `simulator_refresh` 与控制台校验（覆盖 AC-01, AC-02, AC-03, AC-04）

## 验证记录

| AC | 验证方式 | 结果 |
|----|----------|------|
| AC-01 | 模拟器实测：`word-detail` 打开弹层时 `.detail-scroll` `scroll-y=false`；`search-detail` 经 `<page-meta>` 锁定底层且截图确认底层未偏移 + 用户真机验收 | 通过（用户验收通过） |
| AC-02 | 模拟器实测：两页 `.join-b` 尺寸 `390×391.55` / `390×438.88`，`scrollHeight=914`，`scrollTo(0,180)` 正常滚至第 4~10 项并截图确认 + 用户真机验收 | 通过（用户验收通过） |
| AC-03 | 模拟器实测：点 `.join-x` 关闭后，`word-detail` `.detail-scroll` `scroll-y` 恢复 `true`；`search-detail` `scrollTop` 保持 `119` 不跳顶 + 用户真机验收 | 通过（用户验收通过） |
| AC-04 | 模拟器实测：弹层渲染与点 `.join-x` 关闭正常，WXML/WXSS 编译与模拟器刷新无新增报错 + 用户真机验收 | 通过（用户验收通过） |
