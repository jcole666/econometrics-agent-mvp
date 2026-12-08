# RDD 默认参数

> **产品现状（v0.10.5+）**：扫描与估计默认带宽均为 **0.5×SD**。

| 参数 | 字段名 | 默认 | 允许范围 | 写入检查点 |
|---|---|---|---|---|
| 带宽 | `bandwidth` / `rdd_bandwidth` | `0.5 × std(running)`（不足则 IQR/1.35） | >0；上限 = 变量全距 | 是（`model_defaults.bandwidth`） |
| 带宽规则 | `bandwidth_rule` | `0.5×SD` 或 `user` | 文案标记 | 是 |
| 显著性水平 | `alpha` / `rdd_scan_alpha` | 0.05 | (0, 0.2] | 是（`scan_parameters.alpha`） |
| 单侧最小 n | `min_side_n` / `rdd_min_side_n` | 20 | ≥5 | 是（`scan_parameters.min_side_n`） |
| 核 | （估计侧） | 局部线性窗，非三角核权重对象 | — | 估计 warnings 说明带宽来源 |

## 断点扫描网格（当前实现）

对每个候选执行变量（数值列，且非 Y；通过结构筛查）：

1. 取该列有限值，去掉与 Y 同时缺失的行。
2. 候选 cutoff = 分位数网格 + 等距内点，去重、修剪极端分位；上限约 120 个位置。
3. 每个 cutoff 在带宽窗口内要求左右各至少 `min_side_n` 个观测，否则丢弃。
4. 局部线性（左右各 `y ~ 1 + (r-c)`）估计跳跃；HC1 标准误；双侧 p；按本列候选数 Bonferroni → `p_adjusted`。
5. `p_adjusted < alpha` 才入选；默认带宽候选还须在 1.5×h 上通过同一校正。
6. 若无一入选：`status=none_found`，消息固定「未发现」。

UI：展示默认值，允许修改；「采用」或手改后的值进入检查点 `model_defaults`（含 `cutoff_source`）与结果卡。
