# 专家意见落地 · 交付与校对包（2026-12）

> **状态（2026-12-02）**：本目录五项意见已落地到产品 **v0.10.3**（见 [`../capability-matrix.md`](../capability-matrix.md) 与根目录 `CHANGELOG.md`）。  
> 本目录保留为**历史交件 / 规格与语料镜像**，不再代表「尚未实现」。运行时语料以 `desktop-app/sidecar/model_guides`、`model_cases`、`skills` 为准。

本目录原是集成前的**交件清单与可校对骨架**。要交哪些文件见 [`群发分工稿.md`](群发分工稿.md)（只列文件、不分工）。

| 目录 / 文件 | 对应意见 |
|---|---|
| [`专家意见补充版.md`](专家意见补充版.md) | 公共定稿 |
| [`本轮范围边界.md`](本轮范围边界.md) | 公共边界 |
| [`数据契约总表.md`](数据契约总表.md) | 字段统一 |
| [`01-variable-units/`](01-variable-units/) | 1. 变量单位 |
| [`02-checkpoint-batch/`](02-checkpoint-batch/) | 2. 检查点并行 |
| [`03-models/`](03-models/) | 3. 常用模型 + 选模后 RAG 语料/检索规格 |
| [`04-rdd-candidates/`](04-rdd-candidates/) | 4. 断点候选 |
| [`05-iv-skill/`](05-iv-skill/) | 5. IV 识别 skill |
| [`群发分工稿.md`](群发分工稿.md) | 发群：要交的文件列表 |

校对总标准：字段能落到现有 sidecar schema；样例能对上数值；不乱补单位、不造文献、不验排除限制；RAG 只引用已交语料。
