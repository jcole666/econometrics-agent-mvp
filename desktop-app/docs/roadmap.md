# Roadmap（规划备忘，非能力事实来源）

> **事实来源请看** [`docs/capability-matrix.md`](../../docs/capability-matrix.md)。  
> 本文件只记「下一步想做什么」，过期条目不代表产品尚未具备该能力。  
> 当前对齐产品版本：**v0.10.5**。

## 当前已交付（摘要）

- 桌面工作台：`app/` + 本地 FastAPI sidecar + Electron
- 22 模型可估计；变量字典 / 自填人矫正；冻结点批跑；Git 风格真实版本 DAG
- 本地指南 + 案例 RAG；IV / DID / RDD skill；进阶诊断；报告 MD / PDF / Word
- 工程打磨（0.10.3）：App 模块拆分、vitest 进 CI、无 Key 聊天 fallback、干净 clone 打包脚本
- RDD 扫描加严（0.10.5）：HC1 + Bonferroni；未通过则「未发现」；界面点「采用」才写入

## 下一阶段候选

| 优先级 | 项 | 说明 |
|---|---|---|
| P2 | `App.tsx` / `AnalysisSteps` 继续瘦身 | 编排仍偏厚；可再抽 hooks 或 step 专用容器 |
| P2 | 打包产物签名 / CI 打 Windows portable | 本轮仅脚本侧一键；未加签名与 Windows runner |
| P3 | 更深计量能力 | 完整 McCrary、系统 GMM、交错 DID DR 增强等（见矩阵第三节） |

## 刻意不做

- 向量库 / 联网文献 / 假 DOI
- 用 LLM 生成系数
- 对接真 Git 仓库作为版本系统
