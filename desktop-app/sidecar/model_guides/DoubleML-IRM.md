# DoubleML-IRM

## 适用前提
- 二值处理 + 复杂控制；倾向重叠尚可。
- 不宜：连续处理（用 PLR）；重叠极差。

## 必报检验
- D∈{0,1}；learner/折数；重叠；包装可用。

## 结果解释
- ATE/ATTE 类参数叙事须披露重叠与学习器。

## 报告写法
- 写明 IRM、learner、折数；非准实验。

## 详细解释
- IRM DoubleML；产品分轨 DoubleML-IRM。
- 相邻：连续 D→PLR；可观测匹配→PSM。

## 常见误用
- 与 PLR 混用；忽视重叠；ML 黑箱当识别。
