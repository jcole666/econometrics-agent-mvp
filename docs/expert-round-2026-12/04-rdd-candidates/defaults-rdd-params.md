# RDD 默认参数

| 参数 | 字段名 | 默认 | 允许范围 | 写入检查点 |
|---|---|---|---|---|
| 带宽 | `rdd_bandwidth` | running 列样本标准差 | >0；上限 = 变量全距 | 是 |
| 显著性水平 | `rdd_scan_alpha` | 0.05 | (0, 0.2] | 是 |
| 单侧最小 n | `rdd_min_side_n` | 20 | ≥5 | 是 |
| 核 | `rdd_kernel` | `triangular` | triangular / uniform | 是 |

## 断点扫描网格（本轮钉死）

对每个候选执行变量（数值列，且非 Y）：

1. 取该列有限值，去掉与 Y 同时缺失的行。
2. 候选 cutoff = 该列的 **10%、20%、…、90% 分位数**（共 9 个），若分位数彼此距离 < 1e-9 则去重。
3. 另加入 **等距网格**：`linspace(min, max, 11)` 的内点（去掉两端），与分位数合并去重。
4. 每个 cutoff 在带宽 = `std(running)`（不足则用 IQR/1.35）内，要求左右各至少 `rdd_min_side_n` 个观测，否则丢弃。
5. 用局部线性（左右各回归 `y ~ 1 + (r-c)`）估计跳跃 `jump = a_right - a_left`，用合并残差方差近似 `se`，双侧 p 值；`p < rdd_scan_alpha` 才入选。
6. 若无一入选：`status=none_found`，消息固定「未发现」。

UI：展示默认值，允许修改；改后的值进入检查点 `model_defaults` 与结果卡。
