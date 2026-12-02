# DoubleML-IRM 模型包

## 1. 适用前提

- 交互回归设定；二值或适合 IRM 的处理变量
- 学习器与折数同 PLR 白名单

## 2. 必报检验

同 PLR；额外检查处理变量取值是否符合 IRM 假设（如二值）。

## 3. 结果解释卡

- 标明 IRM；learner、n_folds；效应与区间

## 4. 报告写法

与 PLR 共用禁止句；须写清设定是 IRM 而非 PLR。

## 5. estimate-spec

- `model=DoubleML-IRM`；其余同 PLR 接口族
