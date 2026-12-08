# RDD 候选扫描 API

> **产品现状（v0.10.5+）**：对应 `POST /rdd/scan`。字段以 sidecar 返回为准。

## POST /rdd/scan

请求（multipart 或等价表单；JSON 形状如下便于校对）：

```json
{
  "dataset_id": "demo",
  "columns": ["score", "age", "income"],
  "y": "outcome",
  "alpha": 0.05,
  "min_side_n": 20,
  "bandwidth": null
}
```

`bandwidth=null` 时用默认带宽规则 `0.5×SD(running)`（不足则用 IQR/1.35）。

响应（有候选）：

```json
{
  "status": "ok",
  "message": "扫描得到 N 个候选断点……请核实后采用。",
  "candidates": [
    {
      "running_column": "score",
      "cutoff": 60,
      "n_left": 40,
      "n_right": 38,
      "jump": 1.2,
      "jump_p": 0.01,
      "p_adjusted": 0.04,
      "bandwidth": 12.5,
      "bandwidth_rule": "0.5×SD",
      "rank": 1,
      "density_p": 0.42,
      "manipulation_note": "断点附近若密度显著不对称，存在操纵风险；扫描附带二项近似密度对称检验，正式论文仍建议报告完整 McCrary 或操控检验图。疑似堆积时需人工核实，不能写成已通过操纵检验。",
      "recommended": false,
      "needs_institutional_check": true
    }
  ],
  "tested_cutoffs": 48,
  "alpha": 0.05,
  "min_side_n": 20,
  "parameters": {}
}
```

响应（无显著）：

```json
{
  "status": "none_found",
  "message": "未发现",
  "candidates": []
}
```

响应（无因变量，仅结构筛查）：

```json
{
  "status": "structural_only",
  "message": "未提供因变量，只做了结构筛查……",
  "candidates": [],
  "structural_candidates": []
}
```

## 采用与估计

- UI：点「采用」才写入执行变量、cutoff、带宽；随后估计走检查点批次。
- 冻结点 `model_defaults` 应含用户确认的 `running`、`cutoff`、`bandwidth`，以及 `cutoff_source` / `scan_id` 等快照字段（见 `spec-rdd-candidates.md`）。
