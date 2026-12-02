# DoubleML 学习器与交叉拟合规格

## 设定

| 存盘值 | 含义 |
|---|---|
| `DoubleML-PLR` | 部分线性回归 |
| `DoubleML-IRM` | 交互回归 / 交互式回归设定 |

## 学习器（本轮白名单）

| id | 说明 |
|---|---|
| `lasso_cv` | 默认；交叉验证 Lasso |
| `ridge_cv` | 岭回归 CV |
| `random_forest` | 随机森林（深度有上限） |

禁止任意字符串学习器名。

## 交叉拟合

- 字段：`n_folds`，默认 `5`，允许 `2–10`
- 写入检查点：`model_defaults.doubleml = { learner, n_folds, setting }`

## 输出

- 处理效应点估计、SE、p 值、CI
- 必报：交叉拟合折数、学习器 id（结果卡可见）
- 不把机器学习预测值当因果效应展示
