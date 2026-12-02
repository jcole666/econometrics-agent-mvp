# 检查点 / 批次 API（Markdown 接口表）

鉴权：现有 `X-Xiaoji-Token`。路径前缀建议 `/checkpoints`、`/batches`。

## POST /checkpoints

创建检查点。

请求：

```json
{
  "project_id": "sample_city_panel",
  "dataset_id": "sample_city_panel",
  "dataset_hash": "abc",
  "dictionary_version": 2,
  "research_question": "数字经济如何影响城市创新？",
  "model_defaults": { "rdd_bandwidth": null }
}
```

响应：`Checkpoint` 对象（见契约表），`readonly=true`。

## GET /checkpoints/{checkpoint_id}

返回检查点快照（只读）。

## POST /batches

提交批次。

请求：

```json
{
  "checkpoint_id": "cp001",
  "intent": "exploratory",
  "specs": [
    {
      "spec_id": "s1",
      "model": "OLS",
      "y": "创新指数",
      "x": ["数字经济发展指数"],
      "controls": ["宽带接入率"],
      "params": {}
    },
    {
      "spec_id": "s2",
      "model": "Panel Fixed Effects",
      "y": "创新指数",
      "x": ["数字经济发展指数"],
      "controls": [],
      "params": { "entity": "城市", "time": "年份" }
    }
  ]
}
```

响应：

```json
{
  "batch_id": "b001",
  "checkpoint_id": "cp001",
  "intent": "exploratory",
  "spec_count": 2,
  "expected_false_positives": 0.1,
  "status": "queued",
  "specs": []
}
```

校验：`intent` 必填；`spec_count>=1`；`expected_false_positives = 0.05 * spec_count`。

## GET /batches/{batch_id}

查询批状态与各 spec 结果摘要。

## POST /batches/{batch_id}/compare

整批对比；输入可选 `spec_ids`，默认全批。

## POST /checkpoints/{checkpoint_id}/rerun

基于同一检查点快照再开一批（body 同 POST /batches，但 dictionary/hash 以检查点为准，客户端不可覆盖指纹）。

## GET /batches/{batch_id}/export?format=json

整批导出（format：`json` 本轮默认；`csv` 可选第二期）。
