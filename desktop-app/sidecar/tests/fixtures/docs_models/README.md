# 小计模型测试数据说明（模型组 docs_models 夹具）

**落位**：`desktop-app/sidecar/tests/fixtures/docs_models/`（由微信包 `docs_models/test-data` 合并）  
**版本**：v1.0　**生成日期**：2026-12-05  
**对应文档**：仓库 `docs/model-guide.md`；能力宣称仍以 `docs/capability-matrix.md`（v0.10.3，22 模型）为准  
**数据目录**：`data/`

> 本夹具按「九模型」叙事编写；产品另有事件研究/交错 DID/合成控制等，不必强行塞进本套 CSV。

> 本文件说明每份模拟数据的测试主题、变量角色、生成机制与预期估计结果。数据为合成数据，只用于检验软件实现与文档口径，不用于任何实质性研究结论。

---

## 1. 为什么不能只用一张表

九个模型对数据**结构**的要求并不相同，其中三组要求彼此排斥：

| 冲突 | 原因 |
|---|---|
| 面板模型 ↔ 空间计量 | 面板固定效应、DID、面板 IV 要求“个体 × 时间”的重复观测；空间计量只支持横截面，且要求**一行对应一个空间单位**。同一城市重复 10 年会破坏空间权重的行列对应关系，软件会直接拒绝执行。 |
| 面板模型 ↔ RDD | RDD 要求执行变量在断点附近有足够局部样本，识别来自断点邻域的“局部随机性”。把 100 个城市重复 10 年当作 1000 个独立观测，会把同一城市的观测重复计入断点两侧，样本量与标准误都不可信。 |
| 一般横截面 ↔ DoubleML | DoubleML 要求 n≥500 且控制变量达到数十维；把 30 个控制变量塞进主面板，会让 OLS、Logit、DID 的字段语义被大量无关列淹没，变量字典和报告也很难写清。 |

因此采用**一主表 + 三张专用表**：主表覆盖六个模型，DoubleML、RDD、空间计量各用一张结构匹配的专用表。这样既满足“尽量少文件”，又不牺牲各模型的结构前提。

---

## 2. 文件清单

| 文件 | 规模 | 覆盖模型 | 用途 |
|---|---:|---|---|
| `main_panel.csv` | 1000 行 × 19 列 | OLS、Logit、Probit、面板 FE、DID、IV-2SLS | 城市—年份面板，六个模型共用 |
| `dml_cross_section.csv` | 1000 行 × 35 列 | DoubleML（PLR / IRM） | 高维控制变量横截面 |
| `rdd_cross_section.csv` | 800 行 × 8 列 | RDD（精确；含模糊模板列） | 断点回归横截面 |
| `spatial_cross_section.csv` | 81 行 × 8 列 | 空间计量（SLM / SEM） | 9×9 网格城市横截面 |
| `spatial_adjacency.csv` | 81 行 × 82 列 | 空间计量权重 | 81×81 邻接矩阵（首列为 `city_id`） |
| `spatial_edges.csv` | 272 行 × 3 列 | 空间计量权重 | 无向边列表（`from_city,to_city,weight`） |

所有文件均为 UTF-8 with BOM，无缺失值；`main_panel.csv` 无重复的“城市—年份”组合。

---

## 3. 主表 `main_panel.csv`

### 3.1 数据结构与主题

100 个城市 × 10 年（2017—2026），平衡面板。主题设定为：

> 数字经济发展能否提升居民收入与医保高参保率；数字经济试点能否促进绿色创新；医保报销比例提高能否降低自付医疗支出。

四个结果变量对应四组问题，避免一个结果变量同时承担多个模型的识别任务：

| 主题 | 结果变量 | 核心解释/处理 | 对应模型 |
|---|---|---|---|
| 数字经济的收入关联 | `y_income` | `x_digital` | OLS、面板 FE |
| 医保高参保率 | `y_high_coverage` | `x_digital` | Logit、Probit |
| 数字经济试点与绿色创新 | `y_green_patent` | `treat_digital × post` | DID |
| 医保报销与自付支出 | `y_oop` | `x_reimb` | IV-2SLS |

### 3.2 变量字典

| 变量 | 角色 | 含义 | 单位/取值 |
|---|---|---|---|
| `city_id` | 个体标识 | 城市编号 | `C001`—`C100` |
| `city_name` | 可读标识 | 城市名称（与编号一一对应） | 文本 |
| `region` | 分组/聚类备选 | 区域 | east / central / west / northeast |
| `year` | 时间 | 年份 | 2017—2026 |
| `y_income` | 结果变量 | 居民人均可支配收入 | 元 |
| `x_digital` | 核心解释变量 | 数字经济发展指数 | 0—10（合成指数） |
| `gdp_pc` | 控制变量 | 人均 GDP | 万元 |
| `edu_years` | 控制变量 | 平均受教育年限 | 年 |
| `fiscal_exp_pct` | 控制变量 | 财政支出占 GDP 比重 | % |
| `fdi_pct` | 控制变量 | 实际利用外资占 GDP 比重 | % |
| `unemployment_pct` | 控制变量 | 城镇调查失业率 | % |
| `pop_density` | 控制变量 | 人口密度 | 人/平方公里 |
| `y_high_coverage` | 结果变量（二元） | 基本医保参保率是否≥90% | 1=是，0=否 |
| `treat_digital` | DID 处理组标识 | 是否为数字经济试点城市 | 1=处理组，0=对照组 |
| `y_green_patent` | DID 结果变量 | 绿色专利授权量（对数） | ln(1+件) |
| `x_reimb` | IV 内生解释变量 | 实际医保报销比例 | % |
| `z_catalog` | IV 工具变量 | 医保目录调整冲击 | 1=当年有调整 |
| `z_pharmacy` | IV 工具变量（过度识别用） | 定点药店扩容冲击 | 1=当年有扩容 |
| `y_oop` | IV 结果变量 | 人均自付医疗支出 | 元 |

> 单位是解释系数的前提。上表单位需在变量字典中确认后，报告中才能写“每增加 1 个单位”；未确认时只能写“单位待核”。

### 3.3 六个模型的设定与预期结果

#### （1）OLS

- `dependent_variable`：`y_income`
- `independent_variables`：`x_digital,gdp_pc,edu_years,fiscal_exp_pct,fdi_pct,unemployment_pct,pop_density`
- 预期：`x_digital` 系数约 **3,700**（HC1 se≈135，p<0.001）；最大 VIF≈2.2；Breusch-Pagan p≈0.98；RESET p≈0.90；DW≈1.84。

**注意**：3,700 不是数据错误。城市存在不可观测“能力”同时影响数字经济指数与收入，OLS 的估计量包含这部分混杂，因此高于结构参数 1,800。这个差异正是面板 FE 的用途；不要把 OLS 的 3,700 当作因果效应，也不要断言它等于 1,800。

#### （2）Logit

- `dependent_variable`：`y_high_coverage`（严格 0/1）
- `independent_variables`：`x_digital,edu_years,unemployment_pct,gdp_pc`
- 预期：事件率 **48.2%**（482/1000），无完全分离；`x_digital` 的平均边际效应约 **0.19**（se≈0.017，p<0.001）。

#### （3）Probit

- 设定同 Logit，`model_type=Probit`（高级模型手动入口）。
- 预期：平均边际效应约 **0.195**（se≈0.017，p<0.001），与 Logit 方向一致、量级接近。这是文档 §3.6“优先比较 AME”的对照数据。

#### （4）面板固定效应

- `dependent_variable`：`y_income`
- `independent_variables`：同 OLS
- `entity_column`：`city_id`；`time_column`：`year`；`cluster_column`：`city_id`
- 预期：`x_digital` 系数 **1,780**（聚类 se≈142，p<0.001），接近结构真值 1,800；个体/时间效应联合检验 F≈8.20，p<0.001。聚类数 100（≥30），不触发“聚类数过少”的警告。

#### （5）DID

- `dependent_variable`：`y_green_patent`
- `treatment_column`：`treat_digital`
- `time_column`：`year`；`entity_column`：`city_id`；`policy_period`：**2021**
- `did_fixed_effects`：`none`（2×2）或 `two_way`（个体+时间 FE），两者都支持
- 预期：交互项 **0.286**（聚类 se≈0.03，p<0.001），真值 0.30；政策前（2017—2019）事件研究系数联合检验 p≈**0.41**，未拒绝平行趋势；政策后各期系数 0.26—0.32。
- 50 个处理城市、50 个对照城市；政策时点统一为 2021，**不是交错处置**，不会触发 v0.10 的“多政策年份报错”。

#### （6）IV-2SLS

- `dependent_variable`：`y_oop`
- `endogenous_variable`：`x_reimb`
- `instrument_variable`：`z_catalog`（单工具）；若接口支持多工具，可填 `z_catalog,z_pharmacy`
- `independent_variables`（外生控制）：`edu_years,fiscal_exp_pct`
- `entity_column`：`city_id`；`time_column`：`year`；`cluster_column`：`city_id`
- 预期（吸收个体+时间 FE 后）：
  - 第一阶段 F：单工具 `z_catalog`≈**482**，双工具≈**544**，远高于 10；
  - 2SLS 系数 **−24.6**（robust se≈2.4，p<0.001），真值 −24；
  - DWH 内生性检验 p≈**0.004**，拒绝外生，支持使用 IV；
  - Sargan 过度识别检验 p≈**0.30**（双工具时），不拒绝工具外生；
  - 对照：未吸收 FE 的混合 OLS 约 −7.6，吸收 FE 的 OLS 约 −19.4。三者差异可用于验证“面板 IV 必须先吸收 FE”这一实现要求。

> DID 的 `treat_digital` 与 IV 的 `x_reimb` 是两类完全不同的变量：前者是 0/1 分组，后者是连续内生解释变量。不要把 `treat_digital` 填进 `endogenous_variable`。

---

## 4. DoubleML 专用表 `dml_cross_section.csv`

### 4.1 主题

> 就业培训时长（连续处理）或是否参加培训（0/1 处理）对收入的影响；控制变量包括 30 项个体、家庭与地区特征，且与结果的关系明显非线性。

### 4.2 变量

| 变量 | 角色 | 说明 |
|---|---|---|
| `obs_id` | 标识 | `O0001`—`O1000` |
| `y_plr` | PLR 结果 | 收入（连续） |
| `d_cont` | PLR 处理 | 培训时长（连续，均值≈1.9，SD≈2.1） |
| `y_irm` | IRM 结果 | 收入（连续） |
| `d_bin` | IRM 处理 | 是否参加培训（0/1，比例≈45.8%） |
| `x1`—`x30` | 控制变量 | 标准化个体/家庭/地区特征，含相关因子结构 |

### 4.3 设定与预期

- PLR：`dependent_variable=y_plr`，`treatment_column=d_cont`，`independent_variables=x1,...,x30`，`dml_learner=random_forest`，`n_folds=5`，`random_state=42`。
- IRM：`dependent_variable=y_irm`，`treatment_column=d_bin`，其余同上。
- 生成机制：`y = θD + g(X) + U`，其中 `g(X)` 含正弦、平方、指数、交互与绝对值项；处理方程 `m(X)` 也非线性。
- 真值：**θ=2.0**，**ATE=0.8**。
- 本机验证：PLR **1.89**（se≈0.05），IRM **0.69**（se≈0.12）；作为对照，“OLS + 30 个线性控制”的 PLR 系数约 **2.09**，存在函数形式偏误。更换学习器（lasso / gradient_boosting）后方向不变，但点估计会有小幅差异，这是 DML-T4 的正常现象。

> 该表 n=1000，满足文档 DML-T1 的“n≥500 建议阈值”；控制变量 30 个，足以体现“高维、非线性”的设定，但不算超大规模。若需测试 lasso 的变量筛选行为，可直接使用同一文件。

---

## 5. RDD 专用表 `rdd_cross_section.csv`

### 5.1 主题

> 录取分数线 60 分对毕业后起薪的影响。执行变量为考试分数，断点为 60，处理为“是否被录取”。

### 5.2 变量

| 变量 | 角色 | 说明 |
|---|---|---|
| `person_id` | 标识 | `P0001`—`P0800` |
| `score` | 执行变量 | 考试分数，均值≈60，SD≈11.7 |
| `admitted` | 精确处理变量 | 1{score≥60} |
| `d_fuzzy` | 模糊 RDD 模板处理变量 | 断点两侧处理概率约 0.91 / 0.07 |
| `y_wage` | 结果变量 | 起薪（元/月） |
| `age` | 前定协变量 | 年龄（岁） |
| `female` | 前定协变量 | 女性=1 |
| `rural` | 前定协变量 | 农村户籍=1 |

### 5.3 设定与预期

- `dependent_variable=y_wage`，`running_variable=score`，`cutoff=60`，`bandwidth` 留空（默认 `0.5×SD≈5.84`）。
- 真值：断点跳跃 **τ=620 元/月**；分数斜率 45 元/分；噪声 SD=700。
- 本机验证：局部线性 + 三角核 + 两侧异斜率，τ≈**550**（稳健 se≈178，p≈0.002）；带宽内左侧 162 人、右侧 148 人（均≥30）。
- 前定协变量连续性：`age`、`female`、`rural` 的断点跳跃 p 分别为 0.15、0.49、0.11，均不显著。
- 带宽敏感性：0.5h / 1.0h / 1.5h 下 τ 分别约 674 / 550 / 539，方向稳定。

> v0.10 只真实执行精确 RDD。`d_fuzzy` 仅用于生成模糊 RDD 代码模板，不用于软件内估计；模板中的两阶段比值不能按“精确 RDD 的 620”去核对。

---

## 6. 空间计量专用表与权重文件

### 6.1 主题

> 地级市医疗资源（每千人医生数）的空间依赖与溢出。81 个城市按 9×9 网格排列，邻接关系由网格定义。

### 6.2 变量

| 变量 | 角色 | 说明 |
|---|---|---|
| `city_id` | 空间单位标识 | `S001`—`S081`，与权重矩阵行列严格对应 |
| `city_name` | 可读标识 | `GridCity001`—`GridCity081` |
| `lon` | 经度 | 110.0—114.0 |
| `lat` | 纬度 | 30.0—34.0 |
| `y_doctors` | 结果变量 | 每千人医生数 |
| `x_health_exp` | 核心解释变量 | 财政卫生支出占比（%） |
| `x_gdp_pc` | 控制变量 | 人均 GDP（万元） |
| `x_pop_density` | 控制变量 | 人口密度（千人/平方公里） |

### 6.3 权重

三种输入方式都可用，任选其一：

1. **同表经纬度**：`weights_source=same_table`，`longitude_column=lon`，`latitude_column=lat`，`weights_type=adjacency` 或 `knn`（`knn_k` 自定）。
2. **邻接矩阵**：`weights_source=adjacency`，上传 `spatial_adjacency.csv`。首列是 `city_id`，其余 81 列按同一顺序排列；若导入器要求纯矩阵，删除首列即可。
3. **边列表**：上传 `spatial_edges.csv`，字段为 `from_city,to_city,weight`，共 272 条无向边。

> 若要与本表 DGP 的 queen 邻接完全一致，优先使用邻接矩阵或边列表；经纬度路径会由软件按 `adjacency`/`knn`/`distance_band` 重新生成权重，适合测试权重接口本身，不保证与生成时的 W 完全相同。

### 6.4 设定与预期

- `dependent_variable=y_doctors`；`independent_variables=x_health_exp,x_gdp_pc,x_pop_density`；`spatial_model_type=lag`（SLM）或 `error`（SEM）。
- 生成机制：`y=(I−ρW)⁻¹(Xβ+ε)`，`ρ=0.45`，`β=(0.12,0.04,0.10)`，`ε~N(0,0.25)`；W 为 queen 邻接、行标准化。
- 本机验证：
  - Moran's I≈**0.160**，p≈**0.004**，空间自相关显著；
  - SLM ρ≈**0.517**，β≈(0.127, 0.049, 0.056)；
  - SEM λ≈**0.578**（对照，预期也显著）。
- 文档要求“不要直接解释 β，要报告直接/间接效应”；该数据可用于检查软件是否输出效应分解。

---

## 7. 模型—文件—变量总对照

| 模型 | `model_type` | 文件 | 因变量 | 核心解释/处理 | 控制变量 | 结构/关键参数 |
|---|---|---|---|---|---|---|
| OLS | `OLS` | main_panel | `y_income` | `x_digital` | `gdp_pc,edu_years,fiscal_exp_pct,fdi_pct,unemployment_pct,pop_density` | 横截面/面板均可；HC1 |
| Logit | `Logit` | main_panel | `y_high_coverage` | `x_digital` | `edu_years,unemployment_pct,gdp_pc` | Y 严格 0/1 |
| Probit | `Probit` | main_panel | `y_high_coverage` | `x_digital` | 同上 | 高级模型手动入口 |
| 面板 FE | `Panel Fixed Effects` | main_panel | `y_income` | `x_digital` | 同 OLS | `city_id` / `year`；按城市聚类 |
| DID | `DID` | main_panel | `y_green_patent` | `treat_digital` | 可选前定变量 | `policy_period=2021`；2×2 或 two_way |
| IV-2SLS | `IV-2SLS` | main_panel | `y_oop` | `x_reimb`（内生） | `edu_years,fiscal_exp_pct` | 工具 `z_catalog`（或 +`z_pharmacy`）；吸收 FE |
| DoubleML | `DoubleML` | dml_cross_section | `y_plr` / `y_irm` | `d_cont` / `d_bin` | `x1`—`x30` | 5 折；RF/lasso/GB；seed=42 |
| RDD | `RDD` | rdd_cross_section | `y_wage` | `score`（执行变量） | `age,female,rural`（仅前定） | `cutoff=60`；带宽默认 0.5×SD |
| 空间计量 | `Spatial` | spatial_cross_section | `y_doctors` | `x_health_exp` | `x_gdp_pc,x_pop_density` | `lag`/`error`；权重见 §6.3 |

---

## 8. 与软件接口字段的对应

按 `model-check-framework.md` §1.6.3 的字段拼写填写，以下是最容易出错的地方：

| 易错点 | 正确做法 |
|---|---|
| 把 DID 的处理组当成 IV 的内生变量 | DID 用 `treatment_column=treat_digital`；IV 用 `endogenous_variable=x_reimb`，两者不得混用 |
| 把年份数值直接当 Post | `policy_period=2021`，由软件生成 `Post=1{year≥2021}`；不要把 `year` 与 `treat_digital` 相乘后当交互项填进 `independent_variables` |
| IV 面板不指定聚类 | `cluster_column=city_id`；不指定时软件应提示补全，不应静默用 HC1 |
| RDD 带宽留空后不核对 | 结果页会显示实际带宽（本表约 5.84），报告必须写实际取值 |
| 空间权重与样本顺序不一致 | 邻接矩阵的行列顺序必须与 `city_id` 顺序一致；删除样本后要同步裁剪 W |
| DoubleML 用默认学习器 | 显式填 `dml_learner`、`n_folds=5`、`random_state=42`，并写入运行快照 |

---

## 9. pytest 断言建议

这些数据适合做“模型能跑通、方向正确、量级在容差内”的回归测试。建议断言语义而非精确小数，避免 BLAS/平台差异导致失败。

| 模型 | 建议断言 | 建议容差 |
|---|---|---|
| OLS | `x_digital` 系数 > 0，p<0.05；VIF<5；RESET p>0.01 | 系数 3,000—4,300 |
| Logit | 事件率 0.4—0.6；AME>0，p<0.05；无完全分离 | AME 0.15—0.23 |
| Probit | 同 Logit；与 Logit 的 AME 差异<0.03 | AME 0.15—0.23 |
| 面板 FE | `x_digital` 系数为正且显著 | 1,600—2,000 |
| DID | 交互项为正且显著；政策前联合检验 p>0.10 | 0.20—0.40 |
| RDD | τ>0，p<0.05；两侧样本≥30；协变量跳跃不显著 | 400—800 |
| IV-2SLS | 第一阶段 F>10；系数为负且显著；DWH p<0.05；Sargan p>0.05 | −30 至 −18 |
| DoubleML PLR | θ>0，p<0.05 | 1.7—2.3 |
| DoubleML IRM | ATE>0，p<0.05 | 0.5—1.0 |
| 空间计量 | Moran's I p<0.05；ρ 显著 | ρ 0.35—0.65 |

数据完整性断言：六个 CSV 无缺失值；`main_panel` 的 `(city_id, year)` 唯一；`spatial_adjacency` 行数 = 列数（除 `city_id`）= 81；`spatial_edges` 无重复边。

---

## 10. 复现与维护

```bash
# 1. 生成数据（覆盖 data/ 下同名文件）
python generate_test_data.py --outdir data

# 2. 跑九个模型的回归验证
python verify_test_data.py --datadir data
```

本机验证环境：Python 3.10，numpy 2.2.6，pandas 2.3.3，statsmodels 0.15.0，linearmodels 7.1，scikit-learn 1.7.2，doubleml 0.11.5，libpysal 4.13.0，spreg（随 libpysal 安装）。生成脚本只依赖 numpy 与 pandas；验证脚本才依赖回归库。

维护规则：

1. 改 DGP 参数时，同步改本文件 §3—§7 的真值与 §9 的容差，并重跑 `verify_test_data.py`。
2. 不要为了让某个估计值“好看”而反复调种子；种子的作用是保证可复现，不是保证每次都与真值完全相等。当前主表种子为 `20261278`。
3. 新增模型时，优先判断它能否复用现有四张表的结构；不能复用再新增专用表，并在 §2 与 §7 补行。
4. 本套数据是“干净数据”，用于模型正确性测试。字段画像中的缺失、重复、异常值、面板结构误判等诊断，应另建“脏数据”fixture，不要在本套数据上制造缺失。

---

## 11. 已知限制

- **OLS 与 FE 系数不同是设计使然**：OLS≈3,700 包含城市不可观测能力的混杂；FE≈1,780 才接近结构参数 1,800。不要断言两者相等。
- **DML 的 IRM 估计有有限样本偏差**：本机 0.69，真值 0.8；随机森林与 30 维控制在 n=1000 下的正常波动。测试容差应放宽到 ±0.25。
- **RDD 是局部估计**：τ≈550 与真值 620 的差异来自断点附近噪声与带宽；不要把它外推到全样本。
- **空间权重是网格构造的示例权重**：用于验证算法与接口，不代表真实地理邻接；实证研究应使用真实邻接或距离权重。
- **主表 100 个城市**：聚类数 100，满足“≥30”的经验要求，但不足以演示“聚类数过少”的警告分支；该分支需另造小样本 fixture。
- **不含时间序列模型**：本套数据不覆盖单一单位多期的时间序列情形；该情形在文档中本就超出范围（C01）。
