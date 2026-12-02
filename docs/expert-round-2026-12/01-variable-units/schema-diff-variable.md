# VariableDictEntry schema 对照

相对现有 [`desktop-app/sidecar/schemas.py`](../../../desktop-app/sidecar/schemas.py) `VariableDictEntry`：

| 字段 | 现状 | 本轮 | 默认 | 确认后可改 |
|---|---|---|---|---|
| `column` | 有 | 保留 | — | 否 |
| `label` | 有 | 保留 | null | 是 |
| `description` | 有 | 保留 | null | 是 |
| `type` | 有 | 保留 | unknown | 是 |
| `unit` | 有 | 保留；未确认显示待核 | null | 是（改后清确认） |
| `price_basis` | 无 | **新增** | null | 是 |
| `stat_basis` | 无 | **新增** | null | 是 |
| `population_basis` | 无 | **新增** | null | 是 |
| `value_labels` | 有 | 保留 | {} | 是 |
| `confidence` | 有 | 保留 | null | — |
| `confirmed` | 有 | 保留；锁单位三项 | false | — |
| `source` | 有（ai/user/mixed） | 保留整条语义来源 | ai | — |
| `unit_source` | 无 | **新增** | none | 用户确认时写 user |
| `updated_at` | 有 | 保留 | now | — |

迁移：旧字典缺新字段时读入补 `null` / `none`；不把旧 `source=ai` 映射成 `unit_source=model`（避免误标）。
