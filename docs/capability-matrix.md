# 能力矩阵

当前版本（v0.10.17）实际可用的功能一览。规划想法另见 [`desktop-app/docs/roadmap.md`](../desktop-app/docs/roadmap.md)。

更新日期：2026-12-09

模型说明见 [`model-guide.md`](model-guide.md)。对拍用 CSV 在 `desktop-app/sidecar/tests/fixtures/docs_models/`。

## 一、计量模型（22）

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
| SpatialLag / Error | 优先 spreg ML；失败时改用空间 2SLS/FGLS 并注明 | — |
| DoubleML-PLR / IRM | doubleml + sklearn 学习器白名单 | learner、折数 |

接口：`GET /models/catalog`；`GET /models/guide/{id}`；案例匹配 `/cases/match`。

## 二、工作台能力

| 能力 | 状态 |
|---|---|
| 变量单位 / 口径 / 来源与「待核」 | 已实现（schema + 推断 + 结果表） |
| 冻结点 + 批并行 | 已实现（可编辑设定表；对比 / 导出 / 重跑） |
| 版本图（parent / checkpoint） | 已实现（HEAD、minimap、恢复冻结点；`GET /checkpoints` + `/version-graph`） |
| RDD 候选扫描 | `POST /rdd/scan`（局部线性 HC1、Bonferroni、density_p；未通过校正为「未发现」；界面点「采用」才写入） |
| IV / DID / RDD 识别助手 | 已实现（面板 + 聊天关键词 + HTTP） |
| 模型 / 案例本地检索 | 已实现（指南注入聊天 / 解读 / 推荐；案例设计对照） |
| 诊断缺口 / 项目记忆 | 已实现（missing_checks；聊天带上 HEAD / 最近 runs / 冻结点） |
| 字段建议与人工确认 | 已实现（角色 / 政策时点 / 分位 / 断点；hints；RDD 可扫描建议） |
| 空间权重 / DoubleML 参数 | 已实现（前端表单 → Form 字段） |
| 进阶诊断 VIF / 残差 / 类别平衡 | 已实现（OLS / Logit / Probit / Poisson / 面板 FE） |
| 报告导出 | 已实现（MD / PDF / Word：`POST /export-report-docx`） |
| 四步引导 | 已实现（导入→问题→方案→结果；底部主按钮；步骤门禁） |
| 首次欢迎 / 离线演示 | 已实现（可先体验；离线为显式合成演示，不写真实历史） |
| 工作区呈现 | 已实现（固定流程与底栏；次要块默认折叠；恢复列宽） |
| 无 Key 时的聊天兜底 | 已实现（助手 → 环境变量 Key → 本地指令 / actions） |
| 前端 CI | 已实现（typecheck + vitest + 版本图边脚本） |
| Windows 打包 | 已实现（`.\package-windows.ps1`；可建 venv；sidecar 可复用 / `-ForceRebuild`） |

## 三、当前实现说明

1. 交错 DID：CS 风格组-时 ATT；完整 doubly-robust 增强版后续再补。
2. GMM：一步差分实现；系统 GMM（Blundell–Bond）后续再补。
3. RDD 密度：对称二项近似；完整 McCrary 局部多项式后续再补。
4. 系数与诊断由本地 Python 计算；聊天与指南只做说明和案例对照。
5. API Key 放在本机配置；仓库里只放 `.env.example`。估计与识别助手可离线使用。

## 四、维护

新增或升级模型时，同步改 `model_runner` / `estimators_rigorous`、指南与测试，并更新本表与 `CHANGELOG.md`。

