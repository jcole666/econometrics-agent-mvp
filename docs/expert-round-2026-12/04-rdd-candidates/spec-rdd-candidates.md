# 断点候选扫描规格

> **产品现状（v0.10.5+）**：本规格对应当前 `POST /rdd/scan` 与界面「采用」流程。运行时以 `desktop-app/sidecar/services/rdd_scan.py` 为准。

## 目标

扫描数值列，输出候选执行变量与候选断点；用户确认后才进入 RDD 估计。模型（LLM）只做解释，不参与断点计算。

## 算法口径

对每个通过结构筛查的数值列 `running`：

1. 在分位数 + 等距网格上尝试候选 `cutoff`（去重、修剪两端极端分位）。
2. 对每个 cutoff，在带宽窗口内用**局部线性**（左右各 `y ~ 1 + (r-c)`）估计跳跃；标准误用 **HC1**。
3. 过滤：两侧有效样本量低于 `min_side_n`（默认各 ≥ 20）则丢弃。
4. 按本列候选数做 **Bonferroni** 校正得到 `p_adjusted`；仅 `p_adjusted < alpha`（默认 0.05）入选。
5. 默认带宽（`0.5×SD`）下入选的位置，还须在 `1.5×` 带宽上通过同一校正，避免把平滑趋势上的单点起伏收进来。
6. 全部不显著 → `status=none_found`，文案「未发现」。
7. 不填因变量时只做结构筛查（`structural_only`），不报告跳跃显著性。

## 操纵风险提示（固定句）

产品文案见同目录 [`manipulation-note.txt`](manipulation-note.txt)。候选可附带 `density_p`（二项近似密度对称检验）；疑似堆积须人工核实，**不得**写成「已通过操纵检验」。

## 与估计的边界

- 扫描模块禁止调用 LLM
- 界面扫完**不**自动写入 cutoff；用户点「采用」后才写入执行变量、`cutoff`、`bandwidth`
- 用户确认后的估计走检查点批次；冻结点 `model_defaults` 须能还原：
  - `cutoff`、`bandwidth`、`cutoff_source`（`scan` / `user`）
  - 扫描得来时：`cutoff_rank`、`scan_id`、`scan_timestamp`、`scan_parameters`、`bandwidth_rule`

## 解释禁语（校验层）

解读不得写：识别出断点、确认存在断点、断点有效、已通过操纵检验、最优断点等。候选只说明附近有不连续，是否可用取决于制度规则。

## 校对清单

- [x] 无显著时必须「未发现」，不得空列表冒充成功
- [x] 操纵风险句与 `rdd_scan.MANIPULATION_NOTE` 一致
- [x] fixtures 正/负例齐全（见 `fixtures/rdd-scan/`）
- [x] 采用前不写断点；采用后写入检查点快照字段
