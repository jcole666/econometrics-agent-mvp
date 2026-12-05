# docs-v0.10 模型文档审读意见

**审读对象**：`docs-v0.10` 下六份文件（四份拟进仓库、两份内部文件）
**审读日期**：2026-12-05
**审读依据**：GitHub 仓库 `jcole666/econometrics-agent-mvp` 的 `master` 分支（最后推送 2026-11-10）、`CHANGELOG.md`（v0.9.0 与未发布条目），以及 `model_runner.py`、`model_selector.py`、`code_generator.py`、`schemas.py`、`api.py`、`data_profile.py` 的源码。
**限制说明**：本地 `Econometrics-Agent-Workbench-0.9.0-portable.exe` 未做反编译；以下代码层判断均以仓库源码为准。若 v0.9.0 安装包内含未推送的改动，需由开发复核对应条目。

**负责人决策（2026-12-05）**：①采用**多候选**（`candidates` 1—3 个）；②**DID 不强制双向 FE**，默认 2×2、可选 FE；③**Probit 不进自动推荐池**，只从高级模型手动进入。以下建议已按此调整，以 `修订稿/` 为准。

---

## 一、总体判断

文档体系的方向是对的：把“一份内容抄三处”改为“一份正文 + 三份引用”，能实质性降低漂移。九模型、固定十节、检验 ID、状态符号、对拍预案，这套骨架足以支撑 v0.10 交付。

但当前版本存在一个结构性风险：**文档描述的是目标态，交接清单只写了文档落位，没有写清代码与接口的配套改动**。如果汇总人只按《交付说明》第四节的六件事执行，会出现“文档说能跑、接口没有字段、模板生成错模型”的情况。以下按 P0（会返工或上线不一致）、P1（口径矛盾、用户可见）、P2（表述与维护）分级列出。

---

## 二、P0：必须在 12/7 冻结前解决

### P0-1 多候选路由在接口层不存在，C01（修订稿改称 C11）永远不会触发

**位置**：`model-check-framework.md` §1.1 STEP-2/STEP-4、§1.3、§三 C01；`user-guide.md` §6。
**文档说法**：路由输出 1—3 个候选；多个候选均通过检验时触发 C01（修订稿 C11），由用户选择；二元选择候选集固定为 `{Logit, Probit}`。
**代码事实**：`model_selector.select_model()` 返回 `tuple[str, str, list[str]]`，只有一个模型；`ModelRecommendation` 只有单个 `model` 字段；`/recommend-model` 也只返回一条推荐。代码里没有任何 `candidates` 或 `alternatives` 字段。
**后果**：C01 没有数据来源；“同时列出 Probit”无法实现；前端只能显示一个模型。照文档实现必须改 schema、selector、端点和前端，工作量被低估。
**决策**：采用 B（多候选）。`ModelRecommendation` 增加 `candidates: list[ModelCandidate]`，`select_model()`/`select_candidates()` 返回候选列表，前端增加候选选择器；C11 在候选数≥2 时触发。`model` 字段保留为首选，兼容旧前端。

### P0-2 前提检验结果没有结构化承载，PASS/WARN/FAIL 与“严重不可绕过”无法落地

**位置**：`model-check-framework.md` §1.1 STEP-3、§二；`user-guide.md` §6.2。
**文档说法**：每个候选模型逐项检验，返回 PASS/WARN/FAIL；严重失败从候选集移除，不能通过“继续”绕过；界面显示通过、警告、不通过三种状态。
**代码事实**：`RunModelResponse` 只有 `warnings: list[str]`，没有 `diagnostics`/`checks` 字段；`/run-model` 也不接收检验结果。`ModelRunRecord` 虽有 `diagnostics: dict`，但那是版本记录层的自由字典，不是逐项检验结构。
**后果**：没有字段承载 `test_id/status/statistic/p_value/threshold/severity/remedy`，前端无法做三色面板，后端也无法执行“严重失败不返回系数表”。
**建议**：新增 `DiagnosticItem` 与 `DiagnosticReport` schema，至少含：
`test_id, model, item, status(PASS/WARN/FAIL/SKIP), statistic, p_value, threshold, severity, auto_action, remedy, note`；
`RunModelResponse` 增加 `diagnostics: list[DiagnosticItem]`；
`run_model()` 在估计前调用 `diagnostics.py`，严重失败直接返回 `execution_status="blocked"`，不返回 `results`。
交接清单必须把 `diagnostics.py`、`schemas.py`、`api.py`、前端结果页列为同批改动。

### P0-3 新增模型的参数没有贯通到端点与版本快照

**位置**：`交付说明.md` §四第 4 条；`model-guide.md` §6.9、§8.9、§9.9；`user-guide.md` §6.3、§6.4。
**文档说法**：结果页显示带宽、聚类层级、学习器、权重类型；检查点固化“数据指纹、字典、设定、研究问题”。
**代码事实**：`/run-model` 是 multipart 表单，显式列出 11 个参数；`ModelRequest` 是 `/recommend-model` 的 JSON 模型；`ModelRunConfig`（版本快照）只有 7 个字段。三者都没有 `weight_matrix`、`dml_learner`、`n_folds`、`random_state`。只改 `ModelRequest` 不会让 `/run-model` 接收新参数，也不会让检查点记住它们。
**建议**：同批改四处：`api.py` 的 `run_model_endpoint` 表单参数、`schemas.py` 的 `ModelRequest`、`ModelRunConfig`/`ModelRunCreateRequest`、前端请求体。参数至少补齐：
`weights_source`（同表经纬度/邻接表/单独文件）、`weights_type`、`knn_k`、`distance_band`、`spatial_model_type(lag/error)`、`dml_learner`、`n_folds`、`random_state`、`fuzzy_treatment`、`cluster_column`、`analysis_mode(prespecified/exploratory)`。
`weight_matrix` 不要作为 JSON 大矩阵塞进 `ModelRequest`，应传文件引用或生成规则。

### P0-4 `generate_code()` 没有 Probit / DoubleML / 空间计量分支，◇ 回退会生成错模板

**位置**：`model-guide.md` §3.9、§8.9、§9.9；`capability-matrix.md` §一；`交付说明.md` §四。
**文档说法**：Probit/DoubleML/空间计量若打包失败，降级为 ◇“仅模板”，给出可运行代码。
**代码事实**：`code_generator.generate_code()` 只有 `Logit`、`Panel Fixed Effects`、`DID`、`IV-2SLS`、`RDD` 和默认 OLS 分支。传入 `"Probit"`、`"DoubleML"`、`"Spatial"` 会落到默认分支，返回 **OLS 模板**。`normalize_model_type()` 也没有 `probit`、`doubleml`、`spatial` 映射。
**后果**：这是最危险的一类错误——用户以为拿到 Probit 模板，实际是 OLS；DML/空间计量的降级承诺无法兑现。
**建议**：补三个 `generate_code` 分支与三个 `normalize_model_type` 映射；新增对应模板测试（至少断言返回代码含 `Probit`、`DoubleMLPLR/IRM`、`spreg.ML_Lag/ML_Error` 而非 `sm.OLS`）。交接清单单列此条。

### P0-5 二值因变量 + 面板结构会被面板 FE 截走，Logit/Probit 路由失效

**位置**：`model-check-framework.md` §1.2 R04/R05、§1.5；`model-guide.md` §0.4。
**文档说法**：R04 有 entity+time 就推荐面板固定效应；R05 才处理二元选择。
**代码事实**：路由顺序正是 R04 在 R05 之前；`select_model()` 完全不读取因变量类型，只看文本关键词；`ModelRequest` 没有 `y_type`/`column_kinds`；`data_profile._column_kind()` 返回的是“数值 / 二元/布尔 / 分类/文本 / 时间”，不是文档 §1.5 写的“连续 / 二元 / 分类”。
**后果**：一个“城市—年份、Y 为 0/1”的数据集会被推荐面板 FE（线性概率模型），而不是 Logit/Probit；而文档又说 Logit/Probit 适用于面板，用户无法理解为什么推荐错。
**建议**：`ModelRequest` 增加 `y_type`（或 `column_kinds: dict[str,str]`）；路由改为“先判 Y 类型，再判面板结构”：二元 Y → Logit/Probit（面板时注明 pooled + 聚类，或明确不支持 FE Logit）；连续 Y → 面板 FE。同步修正 §1.5 的取值表。

### P0-6 DID 的“实现口径”与“验收口径”互相打架

**位置**：`model-guide.md` §5.3、§5.4、§5.7、§5.9；`12-08对拍与降级预案.md` §一 K1；`CHANGELOG.md` v0.7.0。
**文档说法**：§5.3 给双向固定效应设定；§5.7 报告模板写“控制个体与时间固定效应”；§5.9 却写 `_run_did()` 用 `smf.ols` + 按个体聚类，没有个体/时间固定效应。
**代码事实**：v0.9.0 的 DID 模板就是 `smf.ols` 加 `did_treated + did_post + did`，没有个体/时间虚拟变量。CHANGELOG 记录：模拟数据真实效应 6.0，旧模板 0.80，新模板 4.83（p=0.014）。
**后果**：4.83 落在 K1 的 5.7—6.3 之外。如果 `_run_did()` 照 §5.9 实现，**自己的对拍预案会判它不通过**。这不是算法问题，是设定问题：没有双向 FE，估计量不是文档承诺的 TWFE。
**决策**：DID 不强制双向 FE。默认 2×2（Treat + Post + 交互项，可选控制变量），有个体列时按个体聚类，否则 HC1；若数据有个体/时间列且用户勾选“加入固定效应”，再用 `PanelOLS` 或等价虚拟变量 OLS。报告必须写明实际设定。K1 的 5.7—6.3 只在“DGP 无个体异质性 + 2×2”下成立；若 DGP 含个体异质性，2×2 会偏低（v0.9 模板 4.83），应改用 FE 变体或调整 K1 目标。另需写死：v0.10 **只支持单一政策年份**；交错处置遇到多值 `policy_year`/`first_treat` 必须报错并提示改用 CS/SA 模板。§5.6 的 CS/SA 表述改为“外部完成”。

### P0-7 RDD 有三处承诺与实现/能力矩阵不一致

**位置**：`model-guide.md` §6.3、§6.4、§6.9；`capability-matrix.md` §二；`schemas.py`。
**问题一（默认带宽）**：§6.4 RDD-T4 要求“默认带宽不超过 0.5×SD(X)”；`schemas.py` 与 `code_generator.py` 的默认带宽是 `running.std()`（即 1×SD）。照文档验收，默认设置自己就不合格。
**问题二（McCrary）**：§6.4 RDD-T1 写成正式检验，`p<0.05` 判“严重”；`capability-matrix` §二写“McCrary 密度检验 ◇ 仅提示，不出完整检验报告”。一个说自动严重门槛，一个说只给提示。
**问题三（模糊 RDD）**：§6.3 给了 fuzzy 公式，§6.4 C05-B 让用户在精确/模糊之间选择，但 §6.9 的参数里没有处理变量 D，也没有 `_run_fuzzy_rdd`。当前实现只可能是 sharp。
**建议**：
- 默认带宽写死为 `0.5×SD(X)`（或明确“规则带宽 = 0.5×SD，可改”），模板与 schema 同步；
- McCrary 降为“提示性检查”：只输出断点附近直方图/堆积提示，不输出 p 值，不判严重；正式密度检验标“外部 rdrobust”；
- 模糊 RDD 标 ◇ 仅模板，C05-B 改为“仅模板路径”，从自动检验里移除。
这三条不改，RDD 的“严重/警告”体系会自相矛盾。

### P0-8 交互节点与检验 ID 发生语义漂移，违反文档自己的“ID 不再变更”

**位置**：`model-guide.md` §11.2；`model-check-framework.md` §三；与旧版 `docs/model-check-framework.md`（v2.1）对照。
**事实**：
- 旧版 C01 = 时间序列警告；新版 C01 = 多个候选模型均通过检验。C01 的含义被整体替换，且旧版的时间序列节点在新版消失（时间序列数据可能直接落到 OLS，没有提示）。
- 旧版 DID-T8 = HonestDiD 灵敏度；新版 DID-T8 = 前检验功效。T8 语义改变。
- 旧版 RDD-T5 = 最优带宽（IK/CCT）；新版 RDD-T5 = 带宽敏感性；旧版 RDD-T6 = 带宽敏感性；新版 RDD-T6 = 多项式阶数。T5/T6 语义连锁改变。
- 旧版 IV-T6 = 第一阶段可视化；新版 IV-T6 = 简化式；旧版 IV-T7 = 简化式；新版 IV-T7 = 工具与可观测混淆的相关性。T6/T7 语义连锁改变。
**后果**：历史文档、提示词、测试、界面文案如果引用 `C01`/`DID-T8`/`RDD-T5` 等编号，会指向不同含义；而 §11.2 明确写“检验 ID 一经发布不再变更”。这正是文档要防的漂移。
**建议**：恢复旧编号语义，新增内容用“T9/子项/备注”承载：
- DID：T8 恢复 HonestDiD；前检验功效并入 T4 的说明，不单独占 ID。
- RDD：T5 恢复“最优带宽（外部/模板）”；T6 改为“带宽与多项式阶数敏感性”（合并，不新增 ID）。
- IV：T6 恢复“第一阶段可视化”；T7 改为“简化式（含工具—混淆相关性检查）”。
- 交互节点：保留旧 C01（时间序列）语义，把“多候选”改为 C11；或在 §三加一张“旧→新编号映射表”，并同步改所有引用。推荐前者，避免破坏历史引用。
改完后 `交付说明` 的“57 个检验 ID”仍成立；若新增 C11，则交互节点由 C01—C10 改为 C01—C11。

---

## 三、P1：口径矛盾，用户可见

### P1-1 使用文档把九个模型全写成“能”，与能力矩阵的 ◐/○ 冲突

`user-guide.md` §6.1 的“软件内能否直接算”一列，九个模型全部写“能”，其中 Probit/DoubleML/空间计量标“新增”，DID/RDD/IV 标“v0.10 起”。但 `capability-matrix` 里 Probit/DoubleML/空间计量是 ○（待验收），DID/RDD/IV 是 ◐（升级待验收），且 §一发布纪律明确“◐ 与 ○ 不得出现在发布版”。使用文档是随发布版发给用户的，不能在验收前替模型打包票。
**建议**：§6.1 改用与矩阵一致的状态符号，并把表格拆成“自动推荐（7 个）”与“高级模型（2 个）”两栏；每行加“状态”列，图例直接抄 §0.3。发布前由负责人按 12/7 冻结表统一替换一次。

### P1-2 维护顺序三处互相矛盾

- `model-guide.md` §11.1：先改 model-guide，再改 capability-matrix，最后改 user-guide。
- `capability-matrix.md` §五.1：先改矩阵（加状态 ○），再写 model-guide，再改代码。
- `交付说明.md` §八：先改正文，再改状态表，最后改操作说明。
三套顺序不能同时成立。新增模型时，矩阵先行还是正文先行，会决定谁先“说谎”。
**建议**：统一为一条链：**model-guide（内容与检验）→ capability-matrix（状态）→ 代码/schema（实现）→ user-guide（操作）→ 测试与机检**。矩阵的“先改本文件”改为“内容定稿后先改本文件的状态行”；交付说明照抄同一句。

### P1-3 空间计量的回退与效应分解过度承诺

- `model-guide.md` §9.9 写“权重无法生成时退回非空间模型”；`12-08对拍与降级预案.md` K3 写“空间权重缺失或维度不符 → 拒绝执行，不静默降级”。一个是回退，一个是拒绝，必须统一。建议：拒绝执行，并在交互节点给出“改用 OLS/面板 FE”的选项，由用户确认后再切换，不自动回退。
- §9.6 要求“必须报告直接效应与间接效应”，但 SEM 的溢出通过误差项传导，`spreg.ML_Error` 未必提供与 SLM 同口径的 impacts 分解。应分开写：SLM 报告 `(I−ρW)^{-1}β` 的对角/非对角分解；SEM 报告 λ 与总边际效应，不强行拆直接/间接，除非所用 `spreg` 版本明确提供 impacts。
- §9.5 写“邻接关系（shp/邻接表）或经纬度”，`capability-matrix` 写“邻接表或经纬度”。若不打算打包 `geopandas/shapely`，不要承诺 shp；写死支持格式：同表经纬度列、CSV 邻接矩阵/边列表、可选单独权重文件。

### P1-4 `get_margeff()` 的参数写错，AME 也没有输出字段

`12-08对拍与降级预案.md` §三 Probit 行写“`get_margeff()` 的 `ate` 参数”。`ate` 是 Stata `margins` 的写法；statsmodels 的接口是 `get_margeff(at='overall')`（默认，平均边际效应）或 `at='mean'`（均值处边际效应）。照文档改代码会报 `unexpected keyword argument 'ate'`。
另外，`model-guide.md` §2.6/§3.6 要求“默认报告 AME”，但 `ModelRunResults` 没有边际效应字段，`_run_logit()` 目前只返回原始系数。要么在 `ModelRunResults` 增加 `marginal_effects: list[CoefficientResult]` 并让 `_run_logit/_run_probit` 导出，要么在文档里明确“AME 由解释卡/前端计算”，不能写“导出”。
**建议**：对拍预案改为 `get_margeff(at='overall')`；schema 增加 AME 字段；K1 的 Probit 目标改为“模拟真实 AME”，不是原始系数 0.8（见 P1-11）。

### P1-5 Logit/Probit 声称支持面板，但实现是 pooled

`model-guide.md` §0.4 把 Logit/Probit 的数据结构写成“横截面 / 面板”，但 `_run_logit()` 是 `statsmodels.Logit` 的混合估计，没有个体固定效应，也没有面板聚类。面板二值结果直接跑 pooled Logit，标准误会偏小；条件 Logit/FE Logit 也不在实现里。
**建议**：要么把数据结构改为“横截面（面板需按个体聚类并说明未控制个体 FE）”，要么在 §2.9/§3.9 明确“面板仅 pooled + 聚类，不支持 FE Logit”。不要把“面板”写成无条件的适用场景。

### P1-6 事件研究图承诺了软件不做的事

`model-guide.md` §5.7 报告模板写“图 X 报告了事件研究结果”；`capability-matrix` §二写“平行趋势检验 / 事件研究图 ○ 本轮（仅系数，不做图）”。软件只输出系数，图要用户自己画。
**建议**：§5.7 改为“表 X 报告事件研究系数；图 X 由用户根据系数绘制”，或在能力矩阵把“系数”和“图”拆成两行（○ / ◇）。

### P1-7 “检查点”一词双义

`user-guide.md` §5 的“协作检查点”是研究路径里的确认清单；§6.4 的“保存检查点”是数据与设定的只读快照。两个完全不同的功能共用同一个词，用户和开发都会混。
**建议**：前者改“研究路径核对清单”，后者改“运行快照（checkpoint）”；`model-check-framework` 里的 C01—C11 统一叫“交互确认节点”，不要叫检查点。

### P1-8 “严重失败不可绕过”与“确需继续时”互相矛盾

`model-check-framework.md` §二硬规则：任何严重失败都不能通过“继续”绕过；`user-guide.md` §10 又说“确需继续时，可在报告里注明该局限”。两句话对用户给出了相反的操作预期。
**建议**：§10 改成两段：警告级可在注明局限后继续；严重级不提供“继续”，只能换模型或修正数据。与 §二保持字面一致。

### P1-9 单位“三处贯通”缺结构化字段

`model-guide.md` §10.1 要求记录：计量单位、价值与统计口径（当年价/可比价、总量/人均、常住/户籍）、来源标记。但 `VariableDictEntry` 只有 `unit: str | None` 与 `source: str`，没有价格口径、分母口径、人口口径的字段。`capability-matrix` 说“变量字典（含单位）● 已实现”，实际上 v0.10 的“单位来源标记”还没有字段承载。
**建议**：在 `VariableDictEntry` 增加 `unit_meta`（或四个平铺字段）：`measure_unit`、`price_basis`、`denominator`、`population_base`、`unit_source(rule/ai/user)`；系数表与报告按同一结构读取。否则“单位三处贯通”只能落成一段自由文本，无法机检。

### P1-10 文献依据整体丢失，教学版的术语双轨没有承接

旧版 `model-check-framework.md` §四有完整的参考文献（Angrist & Pischke、Goodman-Bacon、Callaway & Sant'Anna、Sun & Abraham、Roth、McCrary、IK、CCT、Stock & Yogo、Hausman、Mundlak 等）。新版 `model-guide.md` 一条参考文献都没有。对教学/科研工具来说，这是明显的退步：用户看到“平行趋势”“McCrary”“弱工具”时，没有可追溯的出处。
同时，项目此前确定的“术语双轨制”（专业符号必须出现，但配通俗解释）在新文档里没有体现。当前 model-guide 是“给研究者看的”，不是“给本科生看的”。
**建议**：在 model-guide 末尾加“§12 方法与文献依据”，按模型列 3—5 条核心文献（可直接沿用旧版真实条目，不要新增无法核实的引用）；每个模型 §6“结果怎么看”加一行“一句话人话”，承接术语双轨。若本轮时间不够，至少加文献表，术语双轨留到 UI 解释卡。

### P1-11 对拍 K1 的 Probit 目标量写错，RDD/DID 的模拟设定不够具体

- Probit K1 写“真实系数 = 0.8，通过区间 0.76—0.84”。如果软件默认报告 AME，K1 却拿原始 Probit 系数验收，正确的 AME 实现会被判失败。应明确：K1 验的是“软件实际报告的目标量”。若报告 AME，模拟真值也应是 AME；若报告原始系数，才用 0.8。
- RDD K1 写“断点跳跃 = 0.25，±5%”，但没有写模拟 DGP 的形状（两侧线性/二次）、带宽、核函数。局部线性估计在有限带宽下本来就有偏差，5% 可能过紧。应补一列“估计设定”：两侧线性、固定带宽 h、三角核、无偏差校正；或把容差与 DGP 绑定。
- DID K1 同样要写“双向 FE、按个体聚类、单一年份政策”，否则与 §5.9 的 `smf.ols` 设定对不上。
**建议**：K1 表增加“模拟 DGP / 估计设定”列；Probit 明确目标量；这样 12/6 预对拍才不会把设定差异误判成算法失败。

### P1-12 能力矩阵把“待实现”写成“已实现”

- §三“模型推荐 ● 已实现 | 白名单六个模型” —— 白名单是 v0.10 目标，当前 `select_model()` 没有白名单，也没有越界抛错。应标 ○ 本轮，落地后再改 ●。
- §三“变量字典（含单位）● 已实现 | v0.10 增加单位来源标记” —— 单位来源标记还没有字段（见 P1-9），应拆成两行：现有字典 ●；“单位来源标记” ○。
这两条正是矩阵自己说的“文档跑在代码前面”，需要先改。

---

## 四、P2：表述、引用与维护

| 编号 | 位置 | 问题 | 建议 |
|---|---|---|---|
| P2-1 | model-guide §1.5 | “n ≥ 10k”易读成 10,000 | 改为“n ≥ 10×k（k 为自变量个数）” |
| P2-2 | model-guide §2.4 LOGIT-T4/T5 | T4“事件数 < n/10”与 T5“每个自变量事件数 <10”重复，且 n/10 不是 EPV 口径 | T4 只保留“事件比例 <5% 或事件数 <20”；T5 专管 EPV<10 |
| P2-3 | model-guide §4.1 | “面板固定效**用**” | 改“面板固定效**应**” |
| P2-4 | model-guide §2.10/§3.6 | “系数约差 1.6 倍”方向不明 | 写“β_Logit ≈ 1.6 × β_Probit（近似换算，优先比较 AME）” |
| P2-5 | model-guide §5.4 DID-T4 | 写“p>0.10 通过”，与框架“只说未拒绝”冲突 | 改“p>0.10，未发现违背平行趋势的证据” |
| P2-6 | 全部文档 | 更新日期写 2026-12-08（未来），交付说明写 12-05 | 改为“更新 2026-12-05；目标发布 2026-12-08”，避免审阅人误解 |
| P2-7 | 交付说明 §一 | “共五个文件”，实际文件夹六份（含说明自身） | 改“五个交付文件（本说明不计）” |
| P2-8 | 交付说明 §五 | 机检只数 ID 个数，查不出语义漂移 | 增加“ID→检验项目”冻结表比对；增加“framework 引用节号存在性”检查；增加“三处状态一致”人工检查 |
| P2-9 | 交付说明 §四第 1 条 | README 只改“6 类→9 类”，未改测试数、校验值、项目结构 | 一并改：测试 49→实际数、SHA256 换 v0.10、docs 列表加 model-guide/capability-matrix/user-guide |
| P2-10 | 交付说明 §四 | 未列 `requirements.txt`、PyInstaller spec、`report_generator.py`、`model_explainer.py`、前端 `types.ts` | 补进交接清单；否则 DML/空间计量可能打包失败或结果页不识别 |
| P2-11 | user-guide §2 | 示例数据是 14 城市面板，没有 RDD 执行变量、空间权重、高维控制 | 加一句“示例只覆盖面板 FE；RDD/空间计量/DoubleML 需自备数据”，或补三个小示例 |
| P2-12 | 交付说明 §四第 6 条 | 术语卡只加 DoubleML/空间计量两组，Probit/DID/RDD/IV 的新术语没覆盖 | 补 Probit（潜变量、AME）、DID（平行趋势、事件研究、Bacon）、RDD（McCrary、带宽）、IV（第一阶段 F、排他性） |
| P2-13 | model-guide §0.4 | 九模型表没有“是否自动推荐”列，与 §1.4 白名单割裂 | 加一列“自动推荐 是/否”，DoubleML/空间计量标“否（高级模型）” |
| P2-14 | user-guide §6.1 | 九模型混在一张表，与框架“推荐/高级模型两栏不混排”冲突 | 拆两表或加分组标题 |
| P2-15 | model-guide §10.2 | “wild cluster bootstrap / Driscoll-Kraay”写成建议，软件未实现 | 标“外部完成”或“仅模板” |
| P2-16 | capability-matrix §二 | “平行趋势/事件研究图”一行把系数和图混在一个 ○ | 拆两行：系数 ○；图 ◇ |
| P2-17 | model-guide §9.3 | “ρ 接近 1 时模型接近不可识别”过于简化 | 加“行标准化 W 下 ρ 的可行区间受特征值约束；接近上界时检查权重设定” |
| P2-18 | model-guide §8.9 | 未写 `random_state` 默认值、学习器映射（PLR 连续 D / IRM 二值 D） | 写死默认种子 42、PLR→连续 D、IRM→0/1 D、学习器选项 |
| P2-19 | model-guide §9.9 | 未写 `spatial_model_type(lag/error)` 参数 | 补参数与默认选择逻辑（LM 检验后自动/手动） |
| P2-20 | user-guide §6.1 | 只写“能/不能”，没有状态符号图例 | 加五行图例，与 matrix §一一致 |

---

## 五、文档取舍建议

按“进仓库 / 不进仓库”两类处理：

| 文件 | 归属 | 处理 |
|---|---|---|
| `model-guide.md` | 仓库 `docs/` | **保留**，唯一正文；本轮需按 P0-6/P0-7/P0-8/P1-4/P1-9 修订 |
| `model-check-framework.md` | 仓库 `docs/` | **保留**，执行协议；本轮需按 P0-1/P0-2/P0-5/P0-8 修订 |
| `capability-matrix.md` | 仓库 `docs/` | **保留**，状态唯一事实源；本轮需按 P1-12/P2-16 修订 |
| `user-guide.md` | 仓库 `docs/` | **保留**，操作说明；本轮需按 P1-1/P1-7/P1-8 修订 |
| `交付说明.md` | 交接包（不进仓库） | **保留但移出仓库根**；它是给汇总人的落位/整合清单，不是产品文档。建议扩充为“整合清单”，见下 |
| `12-08对拍与降级预案.md` | 验收包（不进仓库） | **保留但移出仓库根**；它是内部验收执行文件，不应随产品文档发布 |

**结论**：仓库 `docs/` 只保留前四份；后两份移入交接包的 `_internal/`。这样既满足“删除无关交付文档”的要求（仓库根不再混入过程文件），又不丢失交接信息。若需要彻底删除，请在确认后执行；本次交付包保留副本。

**另建议新增（交接包，不进仓库）**：`整合清单.md`，把《交付说明》第四节的六条扩成可勾选的 20 条，逐条给出文件路径与验收方式。原因：本次审读发现的 P0-3/P0-4/P0-2 都不在原来的六条里，汇总人照旧清单做会漏。

---

## 六、交付前机检建议（替换《交付说明》§五）

原五条机检保留，另加五条：

```bash
# 6 检验 ID 语义冻结：与 baseline 的 ID→项目 映射逐行比对（不是只数个数）
python3 - <<'PY'
import csv, re, io
base = dict(csv.reader(io.open("docs/_baseline_test_ids.csv", encoding="utf-8")))
text = io.open("docs/model-guide.md", encoding="utf-8").read()
cur = dict(re.findall(r"\| ([A-Z]+-T\d+) \| ([^|]+?) \|", text))
changed = {k: (base.get(k), cur.get(k)) for k in base if base.get(k) != cur.get(k)}
print(changed or "OK: no semantic drift")
PY

# 7 三处状态一致：matrix 第1节 vs model-guide §x.9 vs user-guide §6.1
python3 - <<'PY'
# 解析三份文档的模型→状态，输出不一致项；实现略，建议写成 tests/test_docs_consistency.py
PY

# 8 所有 §x.y 引用都能在 model-guide 找到对应标题
python3 - <<'PY'
import re, io
guide = io.open("docs/model-guide.md", encoding="utf-8").read()
heads = set(re.findall(r"^#{2,3} (\d+(?:\.\d+)?)", guide, re.M))
for f in ["docs/model-check-framework.md", "docs/user-guide.md", "docs/capability-matrix.md"]:
    txt = io.open(f, encoding="utf-8").read()
    for ref in set(re.findall(r"§(\d+(?:\.\d+)?)", txt)):
        if ref not in heads:
            print(f"{f}: dangling §{ref}")
PY

# 9 仓库内不允许残留“六类模型/六种模型/DID/RDD/IV 仅模板”旧口径
grep -rn "六类模型\|六种模型\|仅代码模板\|只给模板" README.md CHANGELOG.md docs/ desktop-app/README.md || true

# 10 新增模型在 code_generator 里必须有分支（不是落回 OLS）
grep -n "if model == \"Probit\"\|if model == \"DoubleML\"\|if model == \"Spatial\"" desktop-app/sidecar/services/code_generator.py
```

人工检查保留三条：matrix 第 1 节与 model-guide 各模型 §9 的状态逐行一致；user-guide §6.1 与 matrix 一致；README/CHANGELOG 与 matrix 一致。

---

## 七、附：文档说法与代码事实对照（节选）

| 文档说法 | 代码事实 | 结论 |
|---|---|---|
| 路由输出 1—3 个候选，C01 由用户选择 | `select_model()` 返回单个模型；`ModelRecommendation` 单字段 | 需改 schema 或改文档（P0-1） |
| 前提检验返回 PASS/WARN/FAIL，严重失败阻断 | `RunModelResponse` 只有 `warnings` | 需新增 diagnostics schema（P0-2） |
| 结果页显示带宽、学习器、权重类型 | `ModelRunResults` 无参数字段；`ModelRunConfig` 缺字段 | 需贯通 schema/端点/快照（P0-3） |
| Probit/DML/空间计量失败降级为 ◇ 模板 | `generate_code()` 无对应分支，落回 OLS | 必须补分支（P0-4） |
| R05 处理二元选择 | R04 面板 FE 在 R05 之前；无 `y_type` | 二值面板会被截走（P0-5） |
| DID 默认 2×2、可选 FE | §5.9 原写 `smf.ols` 无 FE；v0.9 模板 4.83 vs 真值 6.0 | K1 需按设定匹配 DGP（P0-6） |
| RDD 默认带宽 ≤0.5×SD；McCrary 正式检验；支持 fuzzy | schema 默认 1×SD；matrix 仅提示；无 fuzzy 参数 | 三处不一致（P0-7） |
| 检验 ID 不再变更 | DID-T8、RDD-T5/T6、IV-T6/T7 语义已变；C01 语义已变 | 违反 §11.2（P0-8） |
| 九个模型均可直接算 | matrix 中 6 个为 ◐/○ | 发布前不能这么写（P1-1） |
| AME 用 `get_margeff()` 的 `ate` 参数 | statsmodels 用 `at='overall'` | 参数名错误（P1-4） |
| 模型推荐已实现白名单七模型 | 当前代码无白名单 | 矩阵状态写早了（P1-12） |

---

## 八、建议的处理顺序

1. **今天**：三项口径已定（多候选、DID 默认 2×2、Probit 不进池）。接下来把 `candidates` schema、DID 设定开关与 Probit 手动入口写进代码与文档。
2. **12/6 预对拍前**：补 `code_generator` 的 Probit/DML/Spatial 分支（P0-4），否则降级路径会生成 OLS 模板；补 `diagnostics` schema（P0-2），否则前提检验只能停在文档里。
3. **12/7 冻结前**：恢复检验 ID 语义（P0-8），统一维护顺序（P1-2），改 user-guide 状态表（P1-1）。
4. **12/8 交付前**：跑新增的五条机检，人工对三处状态。

以上。若需要，我可以按这份意见直接出一版修订稿；本轮先交付“审读意见 + 四份仓库文档 + 两份内部文件”的干净包，避免在未确认口径前大改正文。
