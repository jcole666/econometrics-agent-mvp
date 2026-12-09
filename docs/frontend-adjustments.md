# 前端工作流调整（v0.10.7）

依据前端交付说明在当前 master 重做，不是直接覆盖 0.10.4 源码。

## 行为摘要

1. 四步：导入数据 → 明确研究问题 → 确认分析方案 → 阅读研究结果。
2. 底部主按钮与步骤门禁；示例只预填；离线演示显式开启并标明非实证。
3. 首次欢迎可配置 API 或先体验；「恢复列宽」只改列宽。
4. 字典 / 批跑 / 研究路径默认折叠；字段画像可抽屉查看；报告独立阅读页。
5. 绿色主题与固定工作区框；有结果提醒时仍保留系数表；历史结果可直接回看。

实现入口：`workflowNavigation.ts`、`offlineDemo.ts`、`FirstLaunchPrompt.tsx`、`ImportDataPanel.tsx`、`WorkspaceDrawer.tsx`、`App.tsx`、`AnalysisSteps.tsx`。
