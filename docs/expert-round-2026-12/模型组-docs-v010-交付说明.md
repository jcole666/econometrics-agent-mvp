# 模型文档 v3.0 交付说明与整合清单（致汇总人）

**交付人**：模型组　**日期**：2026-12-05　**对应软件版本**：v0.10

---

## 一、这份包是什么

v0.10 的模型文档，共**五个交付文件**（本说明不计），覆盖九个模型（OLS、Logit、Probit、面板固定效应、DID、RDD、IV-2SLS、DoubleML、空间计量）。其中四份进仓库 `docs/`，一份（对拍预案）随包附给验收。

与旧版的根本区别：**把"一份内容抄三处"改成"一份正文 + 三份引用"**。旧结构里，检验清单和代码模板同时存在于框架文档、用户文档和能力矩阵，每加一个模型要改三处，改漏一处就出现互相矛盾的说明——DID 模板的错误就是这么留下来的（见第八节）。

因此这次的文件之间有严格的层级：内容只有一个出处，其余文件只能引用。合并时请按下面的顺序落位，不要打乱。

---

## 二、文件清单与落位

| 文件 | 放入仓库位置 | 变更方式 | 规模 |
|---|---|---|---|
| `model-guide.md` | `docs/model-guide.md` | **新增** | 约 790 行，九模型正文 |
| `model-check-framework.md` | `docs/model-check-framework.md` | **整篇替换**（v2.1 → v3.0） | 约 200 行 |
| `capability-matrix.md` | `docs/capability-matrix.md` | **整篇替换**（v0.7.0 → v0.10） | 约 110 行 |
| `user-guide.md` | `docs/user-guide.md` | **整篇替换** | 约 180 行 |
| `12-08对拍与降级预案.md` | 交接包 `_internal/`（不强制进仓库） | **新增** | 约 160 行 |

前四份放进 `docs/` 即可；`model-guide.md` 是新增，其余三份是覆盖，旧版本建议在提交信息里注明以便回溯。第五份是验收用的执行文件，放在交接包里即可，不必进仓库。

---

## 三、五个文件分别管什么

### `model-guide.md` — 唯一正文

结构：第 0 章是总则（九模型总览表、选模型的四个问题、状态符号图例），第 1—9 章是一个模型一章，第 10 章是跨模型共同事项（单位、聚类、报告口径），第 11 章是维护约定，第 12 章是文献依据。

每个模型固定十节，顺序完全一致：定位 → 什么时候用/别用 → 模型设定 → 前提检验清单 → 变量要求 → 结果怎么看 → 报告怎么写 → 常见误用 → 软件实现位置 → 与相邻模型的区别。

**改动时注意**：第 9 节写的接口标识（`model_type`）、参数、函数名、回退行为必须和代码同批修改。文档里写 `_run_did()`，代码里就得有 `_run_did()`；`model_type` 的精确拼写以 `model-check-framework.md` §1.6.2 为准。

### `model-check-framework.md` — 执行协议

只剩协议：五步执行流程、路由表、严重级别、C01—C11 交互节点、**§1.6 接口字典**、与代码的对应关系。§1.6 是端点、`model_type`、表单字段与 schema 字段的唯一拼写来源。所有检验阈值、代码模板、结果解释都删掉了，改为引用 `model-guide.md` 的章节号。

**改动时注意**：路由表必须和 `model_selector.py` 的 `select_model()` 一致。**发布前必须一致；不一致时阻塞发布**，不以任何一方单独为准。这是为了防止再次出现文档和代码各说各话。

其中三条是新设计，需要你在代码里落实：

1. **Logit 自动、Probit 手动**：R05 只把 Logit 放进自动候选；Probit 不进推荐池，只在“高级模型”手动选择；不按 AIC 细差自动判定。
2. **Probit、DoubleML 与空间计量不做关键词路由**：只允许用户在“高级模型”里显式选择，选中后先跑前置检查（Probit 要 Y 为 0/1；DML 建议 n≥500 且处理变量低维；空间计量要权重矩阵且数据为横截面），不通过就拦下或请用户确认。
3. **R04 必须排除二元 Y**：否则二值面板会被面板 FE 截走，Logit/Probit 永远推荐不到。

### `capability-matrix.md` — 状态

只管一件事：每个模型现在能不能跑。九个模型一行一个，状态符号全库统一为 ● ◐ ○ ◇ ✗，另有 **●（实验性）** 表示真实执行但未完成外部对拍。

写死了三条发布纪律：新增能力先改这张表；没通过对拍当天降级为 ◇；发布版不允许留 ◐ 和 ○。打包当天请重点核这一项，它最容易在最后一刻出错。

### `user-guide.md` — 操作

面向使用者，只讲点哪里、填什么。模型部分改成"自动推荐 7 个 + 高级模型 2 个"两张表（或一组两栏），带状态列；补了"如果要做空间计量需要第二份数据""示例只覆盖面板 FE"这类操作上会卡住的地方；把"协作检查点"与"运行快照"两个概念分开。

### `12-08对拍与降级预案.md` — 交接给验收用

定义对拍的三关（点估计还原、与参考实现一致、边界行为）、三档处置（通过 / 实验性 / 仅模板）、六个模型各自的失败概率与处置路径，以及 12/7 12:00 这个状态冻结点。**12/6 之后就按这份文件执行，不再临场讨论标准。**

---

## 四、整合清单（按文件逐项勾选）

文档落位之后，仓库里还有一批位置会与它不一致。**只做前六条不够**——P0-3/P0-4/P0-2 都不在原清单里。请按下面 20 条逐项勾选。

### A. 仓库文档与工程配置

| # | 位置 | 改什么 |
|---|---|---|
| 1 | `README.md` | "内置 6 类模型"改为 9 类；删除"DID/RDD/IV 只给模板"；测试数改为实际值；校验值换 v0.10 SHA256；`docs/` 列表加 model-guide/capability-matrix/user-guide |
| 2 | `CHANGELOG.md` | 增加 v0.10 条目：九模型、检查点、并行、单位、断点候选、工具变量提示、诊断阻断 |
| 3 | `docs/architecture.md` | 补 `diagnostics.py`、`rdd_scan.py`、`iv_candidates.py`、`spatial_weights.py` 与新模型执行路径 |
| 4 | `desktop-app/README.md` | 模型清单、测试命令、打包说明与根 README 对齐 |
| 5 | `desktop-app/sidecar/requirements.txt` | 加 `doubleml`、`scikit-learn`、`spreg`、`libpysal`（版本锁定） |
| 6 | `desktop-app/packaging/econometrics-sidecar.spec` | 补 hiddenimports / data；12/4 打包冒烟测试覆盖 doubleml、spreg、libpysal |

### B. 路由、schema 与端点

| # | 位置 | 改什么 |
|---|---|---|
| 7 | `model_selector.py` | 按新路由表实现**多候选**，返回 `list[ModelCandidate]`（保留 `select_model()` 返回首选）；`model_type` 用 §1.6.2 精确值；**白名单六个模型**（`OLS/Logit/Panel Fixed Effects/DID/RDD/IV-2SLS`），`Probit/DoubleML/Spatial` 越界即抛错；R04 排除二元 Y；补至少 30 组断言用例 |
| 8 | `api.py` | `/recommend-model` 返回 `candidates` 列表（1—3 个）并保留 `model` 首选，加白名单过滤与越界抛错；`/run-model` 表单参数补 `endogenous_variable`、`weights_source/weights_type/longitude_column/latitude_column/weights_file/knn_k/distance_band/spatial_model_type`、`dml_learner/n_folds/random_state`、`fuzzy_treatment/cluster_column/did_fixed_effects/analysis_mode` |
| 9 | `schemas.py` | `ModelRecommendation` 增加 `candidates`/`ModelCandidate`；`ModelRequest` 增加 `y_type`/`column_kinds`、`endogenous_variable`、权重与 DML 参数、`did_fixed_effects`；`ModelRunResults` 增加 `marginal_effects`（AME）；新增 `DiagnosticItem`/`DiagnosticReport`，`RunModelResponse` 增加 `diagnostics`；`VariableDictEntry` 增加 `unit_meta`/`unit_source` |
| 10 | `model_runs.py` | `ModelRunConfig` 同步新增参数（带宽、学习器、权重、聚类、`did_fixed_effects`、`analysis_mode`）；批次并行与快照写入这些字段 |
| 11 | `model_runner.py` | `normalize_model_type()` 补 `probit/doubleml/spatial`；`_run_did` 默认 2×2、可选个体/时间 FE；`_run_rdd` 默认 0.5×SD、fuzzy 仅模板；`_run_iv` 面板吸收 FE+聚类，内生变量读 `endogenous_variable`（兼容旧 `treatment_column`）；新增 `_run_probit/_run_doubleml/_run_spatial`；严重失败返回 `blocked` |
| 12 | `code_generator.py` | 新增 `Probit`、`DoubleML`、`Spatial` 分支，**不得落回 OLS**；DID 模板默认 2×2、可选 FE；RDD 模板默认 0.5×SD；IV 模板用 `Q()` 包列名，内生变量用 `endogenous_variable` |
| 13 | `diagnostics.py`（新增） | 按 `model-guide.md` 各模型第 4 节实现逐项检验，返回 `DiagnosticItem`，含严重级别与处置建议 |
| 14 | `rdd_scan.py`、`iv_candidates.py`、`spatial_weights.py`（新增） | 断点候选、工具候选筛查、空间权重生成；各自补边界用例 |

### C. 展示、解释与测试

| # | 位置 | 改什么 |
|---|---|---|
| 15 | `report_generator.py` | 接纳九个模型的结果、诊断、单位与参数；未估计/blocked 不写成"结果" |
| 16 | `model_explainer.py` | 补 Probit/DID/RDD/IV/DoubleML/空间计量的术语与提示词；数值白名单覆盖 AME、ρ、λ、θ |
| 17 | `desktop-app/app/src/types.ts` + 结果页 | 补模型类型、状态符号、诊断面板、参数展示、`blocked` 状态；推荐与高级模型两栏不混排 |
| 18 | `sidecar/tests/` | 新增：白名单断言 ≥30 组、模板分支（Probit/DML/Spatial 不落 OLS）、DID K1（2×2 用无个体异质性 DGP；FE 用含异质性 DGP）、RDD K1、诊断阻断、单位三处贯通 |
| 19 | `examples/` 与示例入口 | 明确示例只覆盖面板 FE；如需演示 RDD/空间/DML，另备小数据或提示用户自备 |
| 20 | `docs/_baseline_test_ids.csv` + `tests/test_docs_consistency.py`（新增） | 冻结 57 个检验 ID 的“ID→项目”映射；机检三处状态一致、§引用存在、旧口径无残留 |

> 第 7、11、12 条最容易漏。路由表在文档里改了、代码没改，表现是"推荐出来的模型和研究问题对不上"，而且测试不会报错。第 12 条漏了，Probit 会生成 OLS 模板，这比报错更危险。

---

## 五、验收：五条基础机检 + 五条新增机检

合并完成后在仓库根目录跑一遍，十条全过即可交付：

```bash
# 1 不允许残留旧状态符号（应无输出）
python3 - <<'PY'
import glob, io
bad = {0x2705, 0x23F3, 0x274C}   # 对勾 / 沙漏 / 红叉
for f in sorted(glob.glob("docs/*.md")):
    for i, line in enumerate(io.open(f, encoding="utf-8"), 1):
        if any(ord(c) in bad for c in line):
            print(f"{f}:{i}: {line.strip()}")
PY

# 2 能力矩阵应有 9 行模型（期望输出 9）
grep -c "^| [0-9] |" docs/capability-matrix.md

# 3 每个模型都有"软件能力与实现位置"一节（期望输出 9）
grep -c "^### [0-9]*\.9 " docs/model-guide.md

# 4 检验 ID 总数（本版为 57，增减应说明原因）
grep -o "| [A-Z]\+-T[0-9]\+ |" docs/model-guide.md | sort -u | wc -l

# 5 框架文档的外部引用必须在 model-guide 里能找到（本版为 §0.5 §1.2 §1.5 §2.4 §3.4）
grep -o "§[0-9]\+\(\.[0-9]\+\)*" docs/model-check-framework.md | sort -u
```

```bash
# 6 检验 ID 语义冻结：与 baseline 的 ID→项目映射逐行比对（不是只数个数）
python3 - <<'PY'
import csv, re, io
base = dict(csv.reader(io.open("docs/_baseline_test_ids.csv", encoding="utf-8")))
text = io.open("docs/model-guide.md", encoding="utf-8").read()
cur = dict(re.findall(r"\| ([A-Z]+-T\d+) \| ([^|]+?) \|", text))
changed = {k: (base.get(k), cur.get(k)) for k in base if base.get(k) != cur.get(k)}
print(changed or "OK: no semantic drift")
PY

# 7 三处状态一致：matrix 第1节 vs model-guide §x.9 vs user-guide §6.1
python3 -m pytest tests/test_docs_consistency.py -q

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

# 9 仓库内不允许残留"六类模型/六种模型/DID/RDD/IV 仅模板"旧口径
grep -rn "六类模型\|六种模型\|仅代码模板\|只给模板" README.md CHANGELOG.md docs/ desktop-app/README.md || true

# 10 新增模型在 code_generator 里必须有分支（不是落回 OLS）
grep -n "if model == \"Probit\"\|if model == \"DoubleML\"\|if model == \"Spatial\"" desktop-app/sidecar/services/code_generator.py
```

另有三条机器查不了、需要人工过的：**能力矩阵每行状态与 model-guide 对应模型第 9 节一致**；**user-guide §6.1 与能力矩阵一致**；**README/CHANGELOG 与能力矩阵一致**。九行逐行对一遍，五分钟能完成。

---

## 六、两项已定事项

**第一，Probit、DoubleML 与空间计量不进自动推荐——已定，不再讨论。** 自动推荐的模型集合固定为六个（OLS、Logit、面板固定效应、DID、RDD、IV-2SLS），这三个只从“高级模型”手动进入。落地要求写在 `model-check-framework.md` §1.4 的四个强制点：路由层、端点层、测试层、界面层，四者缺一不可。特别注意端点层要"越界抛错"而不是"静默剔除"——静默剔除会掩盖路由逻辑的错误，测试也发现不了。

**第二，若模型没通过对拍，按 `12-08对拍与降级预案.md` 执行。** 核心是三点：三档处置（通过 / 实验性 / 仅模板）、12/7 12:00 状态冻结、以及按实际通过与数选择对外话术。通过数掉到六个以下时改叙事而不是硬凑数字。

---

## 七、一个已知问题，请勿改回去

旧版 `model-check-framework.md` §2.3.5 的 DID 代码模板是错的：

```python
df["did"] = df['<<TREATMENT_VAR>>'] * df['<<TIME_VAR>>']   # 年份被当成 0/1 直接相乘
```

`code_generator.py` 在 v0.7.0 已改为"先把年份换算成 0/1 时期虚拟变量，再与处理组相乘"。文档晚修一版，一直留在那里，用户照着文档手写就会得到偏误估计——模拟数据上真实效应 6.0，旧写法只得 0.80。

新文档 §5.3 已把这一点写进正文，§11 也把它列为漂移的反面案例。但还要注意第二层：**v0.9.0 的新模板虽然修了年份相乘，却没有个体/时间固定效应；若用它去估含个体异质性的 DGP，模拟数据上只有 4.83**，会落在 K1 的 5.7—6.3 之外。这不是算法错误，是 DGP 与设定不匹配。按 2026-12-05 决定，DID 默认 2×2：2×2 必须配无个体异质性的 DGP；若 DGP 含个体异质性，应改用固定效应变体，或调整 K1 目标。不要把含异质性的 DGP 拿去卡 2×2 的 5.7—6.3。

---

## 八、发布日状态冻结清单（12/7 12:00 后执行）

1. 按 `12-08对拍与降级预案.md` 锁定九个模型档位；
2. 一次性替换 `capability-matrix.md` §一状态列、`model-guide.md` 各模型 §9、`user-guide.md` §6.1 三处；
3. 把 ◐ 与 ○ 清零：通过改 ●（未完全对齐加"实验性"），未通过改 ◇；
4. 重跑 §五的十条机检；
5. 重打 exe，更新 README 的 SHA256 与测试数；
6. 演示脚本按最终档位删改，不演示 ◇ 模型的"结果页"。

---

## 九、联系方式

文档内容有问题找模型组；路由与状态符号的实现问题找开发。改文档请遵守统一顺序：**model-guide（内容与检验）→ capability-matrix（状态）→ 代码/schema → user-guide（操作）→ 测试与机检**。顺序不要颠倒。
