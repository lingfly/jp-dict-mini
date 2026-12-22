# 任务清单：点击 ✕ 清空搜索框时保持键盘不收起再弹出（#028）

## 任务

- [x] **T01** 改造 `pages/home/home.{wxml,js}`：`<textarea>` 接入 `hold-keyboard` 与 `bindfocus`/`bindblur`，`clearKeyword` 按实时聚焦态分流（已展开仅清空、未展开立即聚焦无 300ms 延迟），补搜索栏外点击收起键盘（覆盖 AC-01, AC-02, AC-03, AC-04）
- [x] **T02** 改造 `pages/search-result/search-result.{wxml,js}`：与首页保持同源实现，同时保留清空失败态与不干扰结果列表（覆盖 AC-01, AC-02, AC-03, AC-04）
- [x] **T03** 改造 `pages/wordlist-add-search/wordlist-add-search.{wxml,js}`：与首页/结果页保持同源实现，并保证进页自动聚焦与详情返回不重弹键盘不回归（覆盖 AC-01, AC-02, AC-03, AC-04）
- [x] **T04** 静态语法检查（`node --check`）、规范体检（`node scripts/spec.js check 028-search-clear-keep-keyboard`）及微信开发者工具模拟器编译与控制台检查（覆盖 AC-01, AC-02, AC-03, AC-04）

## 验证记录

| AC | 验证方式 | 结果 |
|----|----------|------|
| AC-01 | 静态走查 + 开发者工具编译 + 真机键盘展开态点 `✕` 实测 | 通过（用户验收通过） |
| AC-02 | 静态走查（移除 300ms 延迟）+ 真机键盘收起态点 `✕` 实测 | 通过（用户验收通过） |
| AC-03 | 静态走查 + 真机点空白区、最近查询、结果项、搜索键实测 | 通过（用户验收通过） |
| AC-04 | 静态走查 + WXML 编译 + 模拟器无报错 + 真机回归实测 | 通过（用户验收通过） |
