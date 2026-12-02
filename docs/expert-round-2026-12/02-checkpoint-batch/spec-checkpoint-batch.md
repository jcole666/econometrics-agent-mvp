# 检查点与批次规格

## 目标

版本管理从「跑完存档」改为「跑前立检查点」。

```mermaid
flowchart TD
  A[立检查点] --> B[固化指纹字典设定问题]
  B --> C[提交批次多设定]
  C --> D[并发估计]
  D --> E[整批进入版本树]
  E --> F[整批对比或导出]
  B --> G[回到检查点重跑]
```

## 检查点固化内容（只读）

1. `dataset_id` + `dataset_hash`（数据指纹）
2. `dictionary_snapshot` + `dictionary_version`
3. 研究问题 `research_question`
4. 模型相关默认参数（含 RDD 带宽等）`model_defaults`
5. 创建时间；创建后不可改字段，只能基于它开新批次

## 批次

- 隶属一个 `checkpoint_id`
- 一次提交多组变量组合 × 多个模型
- `intent`：`confirmatory`（预设假设）或 `exploratory`（探索性分析）——提交时必选
- UI 提示：`本批 N 个设定、预期假阳性约 0.05N`
- 结果作为**整批**进入版本树；支持整批对比、整批导出、按检查点重跑

## 与旧 version run 关系

- 旧单次 `model_runs` 仍可读
- 新提交必须挂 `checkpoint_id` + `batch_id` + `spec_id`
- 树节点优先按 batch 聚合，批内展开 specs

## 校对清单

- [ ] 检查点字段与契约表一致
- [ ] 缺 intent 不能提交
- [ ] 假阳性文案用 N 动态替换，不写死
- [ ] 导出含整批全部 spec 结果
