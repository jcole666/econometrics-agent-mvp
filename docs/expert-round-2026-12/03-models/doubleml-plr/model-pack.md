# DoubleML-PLR 模型包

## 1. 适用前提

- 部分线性：关注处理变量平均效应；控制大量或非线性混淆时
- 须指定学习器与 `n_folds`（见 doubleml-learner-spec）

## 2. 必报检验

| 项 | 说明 |
|---|---|
| 学习器 id + 折数 | 结果卡必显 |
| 效应 SE / CI | 必报 |
| Nuisance 拟合失败 | 业务错误 |

## 3. 结果解释卡

- ATT/ATE 口径写清；展示 learner、n_folds
- 禁止把 ML 拟合优度当成因果强度

## 4. 报告写法

允许：双重机器学习估计值与区间、设定声明。  
禁止：宣称「已消除全部内生性」。

## 5. estimate-spec

- 输入：`y`, `treatment`, `controls`/`x`, `learner`, `n_folds`
- 依赖：`doubleml` 或等价；版本钉死在交件里
- 错误码：`DML_BAD_LEARNER` / `DML_FIT_FAIL`
