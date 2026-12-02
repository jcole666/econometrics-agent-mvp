# RDD 模型包

## 1. 适用前提

- 清晰执行变量与断点；断点附近局部随机可论证
- 用户确认候选断点后才估计（见 04-rdd-candidates）
- 本轮：锐断点局部线性；模糊 RDD 不在范围

## 2. 必报检验

| 检验 | 说明 |
|---|---|
| 断点两侧有效样本量 | 展示 n_left / n_right |
| 密度/操纵风险提示 | 文案固定句；正式 McCrary 若本轮未实现则标明「提示非正式检验」 |
| 带宽敏感性（至少默认带宽） | 带宽写入结果与检查点 |

## 3. 结果解释卡

- 局部处理效应、SE、p、CI、带宽、cutoff、running 列
- 模型只解释、不参与断点搜索计算

## 4. 报告写法

允许：局部效应与带宽；提醒外推危险。  
禁止：把扫描阶段的探索跳跃直接写成最终因果结论。

## 5. estimate-spec

- 输入：`y`, `running`, `cutoff`, `bandwidth`, `controls?`
- 输出：`EstimateResult` + diagnostics
- 依赖：statsmodels / 自研局部线性
- 错误码：`RDD_EMPTY_WINDOW` / `RDD_BAD_CUTOFF`
