# 能力矩阵（唯一事实来源）

本文件记录当前版本**真实具备**的能力。面向用户的宣称以此为准。  
规划备忘见 [`desktop-app/docs/roadmap.md`](../desktop-app/docs/roadmap.md)（不是宣称清单）。

版本：v0.10.3 · 更新日期：2026-12-05

模型深讲见 [`model-guide.md`](model-guide.md)。九模型对拍 CSV：`desktop-app/sidecar/tests/fixtures/docs_models/`（不改变本表宣称）。

## 一、计量模型（22，均可估计）

| 模型 | 实现要点 | 关键诊断 |
|---|---|---|
| OLS | HC1 | VIF、残差摘要、BP |
| Logit / Probit | statsmodels MLE；AME（`get_margeff(at='overall')` → `marginal_effects`） | Y∈{0,1}；类别平衡；VIF |
| Poisson / 负二项 | HC1 / NB MLE | 过度分散提示；Poisson 可附残差/VIF |
| Tobit | 左归并 MLE + 数值 Hessian SE | 归并比例、σ |
| 分位数回归 | QuantReg | 指定 q |
| 面板 FE | linearmodels TWFE，个体聚类 | VIF（适用时） |
| DID | 交互项 + 聚类；政策前导联合检验 | 前导 p 值 |
| 事件研究 | 窗 [-3,3]，基期 -1，个体去均值+聚类 | 前导联合检验 |
| 交错 DID | Callaway–Sant’Anna 风格组-时 ATT（从未/尚未处理对照） | 细胞 ATT |
| 合成控制 | Abadie 凸组合权重（SLSQP）+ 供体安慰剂 p | RMSPE、权重 |
| RDD | 局部线性；密度对称二项近似 | n_left/right、density_p |
| 模糊 RDD | above 作工具的 IV-2SLS（LATE） | — |
| IV-2SLS | linearmodels；第一阶段 F（可解析时） | 弱工具警告 |
| GMM | 差分方程 + y_(t-2)（及可选外生工具） | — |
| PSM | 共同支撑修剪 + 卡尺 1:1 + bootstrap SE | SMD、匹配对数 |
| Heckman | 两步（Probit + Mills + OLS/HC1） | — |
| SpatialLag / Error | 优先 spreg ML；失败则空间 2SLS/FGLS 并明示 | — |
| DoubleML-PLR / IRM | doubleml + sklearn 学习器白名单 | learner、折数 |

接口：`GET /models/catalog`；`GET /models/guide/{id}`；案例匹配 `/cases/match`。

## 二、专家意见配套与工作台

| 能力 | 状态 |
|---|---|
| 变量单位/口径/来源与「待核」 | 已实现（schema + 推断 + 结果表） |
| 冻结点 + 批并行 | 已实现（可编辑设定表；对比 / 导出 / 重跑） |
| Git 风格版本 DAG | 已实现（真实 parent/checkpoint 边；HEAD；minimap；恢复冻结点；`GET /checkpoints` + `/version-graph`） |
| RDD 候选扫描 | `POST /rdd/scan`（含 density_p；UI 可选用） |
| IV / DID / RDD 识别 skill | 已实现（面板 + 聊天关键词短路 + HTTP） |
| 模型/案例本地 RAG | 已实现（指南注入 chat/explain/recommend；案例设计对照折叠条；无 DOI/系数卡） |
| 诊断缺口 / 项目记忆 | 已实现（missing_checks；聊天注入 HEAD/最近 runs/冻结点） |
| AI 自填人矫正 | 已实现（角色/政策时点/分位/断点变量；hints；RDD 可自动扫描建议） |
| 空间权重 / DoubleML 参数 | 已实现（前端表单 → Form 字段） |
| 进阶诊断 VIF/残差/类别平衡 | 已实现（OLS/Logit/Probit/Poisson/面板 FE；结果区折叠表） |
| 报告导出 | 已实现（MD / PDF / Word：`POST /export-report-docx`） |
| 四步引导 CTA | 已实现（主按钮；跑完聚焦结果；第 4 步解读+报告） |
| 无 Key 聊天 fallback | 已实现（skill → 环境变量 Key → 本地指令/actions/上下文摘要） |
| 前端 CI 单测 | 已实现（typecheck + vitest + 版本图边脚本） |
| 干净 clone 打包 | 已实现（`.\package-windows.ps1` 可建 venv；sidecar 可复用 / `-ForceRebuild`） |

## 三、诚实边界（答辩必说）

1. 交错 DID 为 CS 风格组-时 ATT，尚未做 doubly-robust 结果回归增强版。
2. GMM 为差分一步，非完整 Blundell–Bond 系统 GMM。
3. RDD 密度检验为二项近似，不是完整 McCrary 局部多项式密度估计。
4. 数值只来自 Python；LLM/RAG 只负责说明与案例匹配，不生成系数。
5. API Key 不进仓库；通用聊天默认需要本机配置模型 API（skill/估计可离线）。

## 四、维护

新增或升级模型：改 `model_runner` / `estimators_rigorous` + guide + 测试，并更新本表与 `CHANGELOG.md`。
