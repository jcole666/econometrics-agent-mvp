# RDD 候选扫描 API

## POST /rdd/scan

请求：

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

`bandwidth=null` 时用 defaults-rdd-params 默认。

响应（有候选）：

```json
{
  "status": "ok",
  "candidates": [
    {
      "running_column": "score",
      "cutoff": 60,
      "n_left": 40,
      "n_right": 38,
      "jump": 1.2,
      "jump_p": 0.01,
      "manipulation_note": "断点附近若存在对执行变量的精准操纵，局部随机假设可能不成立。以下提示基于描述性密度对比，不能替代正式密度检验；请结合制度背景判断。",
      "recommended": true
    }
  ]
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

## POST /rdd/confirm-and-run（或批设定 params）

用户确认后的估计走检查点批次；body 必须含用户确认的 `running`、`cutoff`、`bandwidth`。
