# DoubleML-PLR

## 适用前提
- 连续处理 + 高维/非线性控制；可交叉拟合。
- 不宜：处理严格 0/1（用 IRM）；包装失败当已估计。

## 必报检验
- learner 白名单；折数；doubleml 可用。
- 交叉拟合；处理近似连续。

## 结果解释
- θ 为正交化后的目标参数；nuisance ML 不作因果排序。

## 报告写法
- 写明 PLR、learner、折数；第 8 章总述适用。

## 详细解释
- 部分线性 DoubleML；产品分轨 DoubleML-PLR。
- 相邻：二值处理→DoubleML-IRM；低维→OLS/IV。

## 常见误用
- 不交叉拟合；变量重要性当因果；PLR/IRM 混用。
