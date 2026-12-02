# DID 模型包

## 1. 适用前提

- 面板或重复截面；有处理组/对照组与政策前后
- 平行趋势在政策前成立（需检验或论证）
- 处理时间 `policy_period`、处理指示 `treatment`、个体与时间标识可提供

## 2. 必报检验

| 检验 | 通过展示 | 失败展示 |
|---|---|---|
| 政策前平行趋势（事件研究或联合检验） | 政策前系数不显著偏离 0 | 明确「平行趋势受质疑」，仍可出估计但限制因果措辞 |
| 处理组定义完整性 | 0/1 合法 | 报业务错误 |

## 3. 结果解释卡

- ATT / 交互项系数、SE、p、CI、n
- 政策年份、处理组列
- 单位遵循待核规则
- 禁止：在平行趋势失败时写「政策导致」

## 4. 报告写法

允许：描述设定、系数与区间、检验结论、局限。  
禁止：无检验却写「满足平行趋势」；用 LLM 编造事件研究点。

## 5. estimate-spec

- 输入：`y`, `treatment`, `entity`, `time`, `policy_period`, `controls?`
- 输出：标准 `EstimateResult`；`execution_status=executed`
- 依赖：建议 `linearmodels` 或等价；与现有面板 FE 路径对齐
- 错误码：`DID_BAD_TREATMENT` / `DID_MISSING_PERIOD` / `DID_SINGULAR`
