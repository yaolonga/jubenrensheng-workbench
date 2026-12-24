# 「流光」主题视觉与自验证据（2026-12-24）

- 基线：`main` @ `850672a096518c2152a2594151d979b472b36544`（PR #10 合并后）
- 修改后：`agent/liuguang-theme-fc0654223c97` @ `641a9b0`（本 ticket 分支）
- 视口：1440×900（移动端补充 390×844），同一份本地演示数据与同一 UI 状态。
- 自验服务：修改后运行于 `http://127.0.0.1:3083`，基线运行于 `http://127.0.0.1:3084`。
  需求中提到的 3082 端口在本环境被 Studio Web GUI 占用，因此改用相邻的 3083/3084；应用代码与交互相同。

## 截图清单

- `before-theme-switch.png` / `after-theme-switch.png`：主题切换入口（3 项 → 4 项，新增「流光」）
- `before-library-light.png` / `after-library-light.png`：作品库浅色主题（无回归）
- `before-library-dark.png` / `after-library-dark.png`：作品库深色主题（无回归）
- `before-detail-dark.png` / `after-detail-dark.png`：作品详情深色主题（无回归）
- `before-config-dark.png` / `after-config-dark.png`：模型配置深色主题（无回归）
- `after-library-liuguang.png`：作品库 · 流光
- `after-detail-liuguang.png`：作品详情 · 流光
- `after-config-liuguang.png`：模型配置 · 流光
- `after-liuguang-persist-after-reload.png`：选择流光后刷新页面，主题保持
- `after-liuguang-reduced-motion.png`：`prefers-reduced-motion: reduce` 下静态霓虹外观
- `after-liuguang-mobile-390.png`：390px 窄屏 · 流光

## 自动化自验

`verification.log` / `verification.json` 为 Playwright 对本地 3083 端口的检查结果（23/23 通过），覆盖：
默认浅色、4 个主题选项、流光切换与 localStorage 持久化、刷新保持、非法值回退、
浅/深/跟随系统回归、配色变量、正文对比度（最低 4.74:1）、边框旋转与标题扫光、
按钮 hover/active、列表项空闲动画为 none、布局尺寸无抖动、reduced-motion 全部关闭、
390px 移动端无横向溢出、滚动条霓虹规则。
