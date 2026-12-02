# Probit 模型包

## 1. 适用前提

- Y 为 0/1（或可无歧义编码为 0/1）
- 关注非线性概率模型；与 Logit 并存，不互相替代宣称

## 2. 必报检验

| 检验 | 说明 |
|---|---|
| Y 二值检查 | 失败则不估计 |
| 收敛状态 | 未收敛 → failed |
| 可选：平均边际效应 | 本轮建议必报 AME 摘要 |

## 3. 结果解释卡

- 系数（潜变量尺度）+ AME；明确「系数不是边际概率」

## 4. 报告写法

禁止：把 Probit 系数直接读成「概率提高 β」。

## 5. estimate-spec

- 输入：同 Logit 风格 `y`, `x`, `controls?`
- 依赖：`statsmodels.Probit`
- 错误码：`PROBIT_BAD_Y` / `PROBIT_NO_CONVERGE`
