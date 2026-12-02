# 常用模型交件

> 历史交件包。运行时指南与估计以 `desktop-app/sidecar/model_guides`、`model_runner` 及 [`../../capability-matrix.md`](../../capability-matrix.md) 为准（v0.10.2 已落地）。

每个子目录必须含：

1. `model-pack.md` — 适用前提 / 必报检验 / 结果解释卡 / 报告写法 / estimate-spec（五节）
2. `golden/` — 小样例数据 + 参考系数或检验值 + 来源说明

本轮目录：

| 目录 | 模型 |
|---|---|
| [`did/`](did/) | DID |
| [`rdd/`](rdd/) | RDD |
| [`iv-2sls/`](iv-2sls/) | IV-2SLS |
| [`probit/`](probit/) | Probit |
| [`spatial-lag/`](spatial-lag/) | 空间滞后 SAR |
| [`spatial-error/`](spatial-error/) | 空间误差 SEM |
| [`doubleml-plr/`](doubleml-plr/) | DoubleML 部分线性 |
| [`doubleml-irm/`](doubleml-irm/) | DoubleML 交互回归 |

共享规格：

- [`spatial-weights-spec.md`](spatial-weights-spec.md)
- [`doubleml-learner-spec.md`](doubleml-learner-spec.md)

**不要交**：无 golden 的「已接通」声称；只改 UI 的空壳。
