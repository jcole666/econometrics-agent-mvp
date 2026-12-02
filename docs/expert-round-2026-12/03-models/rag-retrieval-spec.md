# 模型选定后 RAG 检索规格（指南 + 案例双通道）

## 触发
1. **指南 RAG**：用户（或推荐流程）选定某个 `model` 之后触发，填充适用前提、必报检验、结果解释卡、报告写法、详细解释、常见误用。
2. **案例匹配 RAG（表格相似度）**：读取用户数据表列名 + 研究问题 + 结构线索（面板/二值/计数等），与 `model_cases` 逐条比相似度（列词重叠、角色可映射率、关键词、结构），返回 top-k；`similarity` 为相对最高分的归一化值。结果注入聊天 / 推荐模型的 LLM 上下文，并给出可灌表的 `apply_payload`（AI 自填，人矫正）。

二者都不替代真实估计。

## 语料
| 通道 | 运行时路径 | 文档镜像 |
|---|---|---|
| 指南 | `desktop-app/sidecar/model_guides/*.md` | `docs/expert-round-2026-12/03-models/rag-corpus/` |
| 案例 | `desktop-app/sidecar/model_cases/*.json` | `docs/expert-round-2026-12/03-models/case-corpus/` |

禁止临时上网抓文献；案例为经典设计复述或合成 fixture，不写假系数、不编 DOI。

## HTTP
| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/models/guide/{model_id}` | 指南四件套 + 详细解释/误用 + `related_cases` |
| POST | `/cases/match` | 案例打分匹配 + `apply_payload` |
| GET | `/cases/{case_id}` | 单卡详情 |
| POST | `/infer-variables` | 角色/参数识别；`merge_case_match=true` 时与案例合并（案例优先） |

## `/models/guide` 返回要点
| 字段 | 说明 |
|---|---|
| status | `ok` / `not_found` |
| sections.* | assumptions / required_tests / result_card / report_writing / detailed_explanation / common_misuse |
| related_cases[] | 同模型本地案例短列表 |
| citations[] | `文件名#字段`（非文献） |

`not_found` 固定文案：「资料库中未找到该模型的教学说明，请先补交 model guide，系统不编造。」

## `/cases/match` 返回要点
| 字段 | 说明 |
|---|---|
| status | `ok` / `none_found` |
| matches[] | case_id、title、kind、score、**similarity**、design_summary、study{authors,year,question}、suggested_mapping |
| apply_payload | 可写入表单的 Y/X/entity/time/treatment/running/instrument/selection 与 policy_period/quantile/cutoff/bandwidth，以及 `hints[]` |
| llm_context | 供聊天/推荐注入的短文本（无 DOI、无系数） |

聊天时若上下文未带 `matched_cases`，后端会用 `data_columns` + 研究问题自动再检索一次再注入。

## 硬约束
- 数值系数、检验统计量只来自估计结果，RAG 不得冒充
- 不生成 DOI / 文献条目；经典案例只复述识别设计
- 断点变量等由 AI 提示并尽量自填；cutoff/带宽可经 `/rdd/scan` 建议，须用户确认后估计
- 与 IV skill 并存：识别策略走 skill，四件套与案例走本地 RAG
