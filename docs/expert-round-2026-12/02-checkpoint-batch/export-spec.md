# 整批导出规范

本轮默认格式：**JSON**（单文件）。CSV 不阻塞本轮。

## 根对象字段

| 字段 | 说明 |
|---|---|
| `export_version` | 固定 `1` |
| `exported_at` | ISO8601 |
| `checkpoint` | 完整检查点快照（含 dictionary_snapshot） |
| `batch` | batch 元数据（含 intent、spec_count、expected_false_positives） |
| `specs` | 数组，每项含设定 + `result`（系数、检验、n_obs、error） |

禁止导出：API Key、本机绝对路径、sidecar token。

## 校对

- [ ] 缺任一 spec 的结果也要占位（status/error），不得静默丢行
- [ ] 单位字段遵循待核规则
