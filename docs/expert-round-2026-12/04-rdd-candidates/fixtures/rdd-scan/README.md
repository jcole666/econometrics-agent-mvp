# RDD scan fixtures

| 目录 | 用途 |
|---|---|
| `with-jump/` | 有显著断点：补 `data.csv` + 对齐 `expected.json` |
| `no-jump/` | 无显著断点：必须返回 `未发现` |

`data.csv` 由计量同学补齐；集成测试以 expected 为准。
