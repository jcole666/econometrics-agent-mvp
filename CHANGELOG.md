# Changelog

本项目从 v0.7.0 开始记录变更。版本号遵循语义化版本：主版本用于不兼容变更，次版本用于功能或行为变更，修订版本用于修复。

## 0.10.17 — 示例菜单、模型预设、页脚与正式报告

- 「示例」改为主题 + 计量模型三选一菜单（城市面板 FE、工资截面 OLS、分数门槛 RDD），门户弹出避免裁切。
- 模型预设扩展：OpenAI / Anthropic / DeepSeek / Gemini / Grok / 千问 / GLM / Kimi / MiniMax，以及自定义手填；默认 DeepSeek。
- 渐进折叠条配色与案例设计对照一致；版本历史默认展开。
- 右下角浮动按钮改为固定页脚：确认 / 小计问答 / 使用引导；引导改为右侧抽屉，不再灰幕空白。
- 设置过期时「运行模型」不再强制跳回第 2 步。
- 报告预览统一正式文档版式；离线演示报告与 sidecar 报告模板改为封面信息、设定、结果、诊断、边界结构。

## 0.10.8 — 流程条可读性与多演示包

- 修正主题把流程步骤按钮整块刷成深绿、字看不清的问题；改为白底深字，当前步用琥珀色高亮。
- 步骤条文案压缩：导入数据 / 研究设定 / 选模型 / 看结果；去掉「第 1 步」字样。
- 离线演示改为下拉三选一：城市面板、工资截面 OLS、分数门槛 RDD；点击后状态与推荐模型一致。
- 步骤条「当前 / 已完成」互斥，减少点选后显示不一致。

## 0.10.7 — 前端工作流与离线演示

- 四步主路径改为：导入数据 → 明确研究问题 → 确认分析方案 → 阅读研究结果；底部固定主按钮，未满足前置条件不能跳步。
- 首次启动改为「欢迎使用小计」（配置 API / 先体验），不再强制弹出完整 API 表单。
- 新增显式「离线演示」：合成 126 行面板与固定模拟 OLS/面板 FE 结果，横幅标明非实证；不写入真实运行历史。
- 示例数据只载入与预填，不再自动推荐、估计和写报告。
- 「重置布局」改为「恢复列宽」，只恢复默认列宽。
- 字段字典、批并行、研究路径默认折叠；字段画像可用抽屉查看；报告主界面不再铺满预览。
- 绿色主题与固定工作区框：流程与底部操作常驻，中间内容滚动。
- 有结果提醒时仍保留系数表；历史版本可直接进入结果页回看。

## 0.10.6 — 文档与实现对账

- RDD 默认带宽改为 `0.5×SD(X)`。此前代码用 1×SD，和文档、向导里的说法都不一致；`/run-model` 的 warnings 现在写明带宽以及它是默认值还是用户指定。
- 模型推荐文案删掉「规划中 / 仅模板」：这 11 个模型（模糊 RDD、交错 DID、GMM、合成控制、空间、DoubleML、Heckman、PSM、Tobit、负二项、分位数）都已能真实估计。
- `model-guide.md` 对齐实现：RDD 不再是「三角核 + 可加二次项」，DID / IV / 面板 FE 的参数名与代码一致（去掉并不存在的 `did_fixed_effects`、`cluster_column`、`endogenous_variable`、`fuzzy_treatment`），模糊 RDD 标为真实执行。
- RDD 报告模板不再写「未发现操纵证据」，改为按二项近似的密度提示表述。
- 使用说明的开头改成 Release 里的实际文件名。
- `docs/expert-round-2026-12/04-rdd-candidates` 规格对齐 v0.10.5 扫描（HC1、Bonferroni、采用后写入）。
- 冻结点 `model_defaults` 增加 RDD 快照：`cutoff_source`、`cutoff_rank`、`bandwidth_rule`、`scan_id`、`scan_timestamp`、`scan_parameters`。
- 解读校验禁止「识别出断点 / 已通过操纵检验 / 最优断点」等断点断言。

## 0.10.5 — RDD 候选扫描加严

- `POST /rdd/scan` 改为局部线性（HC1）并按候选数做 Bonferroni 校正。没有通过校正时 `message` 仍是「未发现」，不再把 p 最小的位置当成建议断点。
- 带宽默认 `0.5×标准差`，结果里带 `bandwidth_rule`、`p_adjusted` 和 `density_p`。默认带宽下的候选还要在 1.5 倍带宽上通过同一校正，避免把平滑趋势上的单点起伏收进来。样本可以少于 200 行，但会在 `notes` 里说明标准误偏粗。
- 不填因变量时只做结构筛查（`structural_only`），不报告跳跃显著性。
- 界面不再扫完就填入 cutoff。候选列表点「采用」才写入执行变量、cutoff 和带宽。

## 0.10.4 — 工作台板块展开

- 中栏分析步骤与左侧版本历史改为随内容完整展开，滚动放在板块之间，减少小窗内上下滑动。
- 左侧版本摘要在窄栏换行显示完整变量信息。

## 0.10.3 — 工程打磨（拆分 / CI / 离线聊天 / 打包）

- 前端拆分：`resultFormatters` / `researchPath` / `modelOptions` / `modelWorkflow`，以及 `WorkbenchChrome`、`DataStepViews`、`ModelPathViews`、`AnalysisFlow`、`AnalysisSteps`；`RunResultPanel` 共用 formatters。
- CI：前端 job 增加 `npm run test` 与版本图边语义脚本。
- 聊天无 Key fallback：skill 优先；UI 配置不全时可用环境变量 Key；否则本地指令/`actions` + 上下文摘要（`provider: local-fallback`）。
- 打包：干净 clone 自动建 `.venv` 并装依赖；默认复用 sidecar；`-RebuildSidecar -ForceRebuild` 可强制重建；无 `node_modules` 时优先 `npm ci`。
- 文档合并（续）：吸收模型组 `docs_models`——新增 `docs/model-guide.md`（九模型深讲 + 其余产品模型同结构展开）；对拍 CSV 入 `sidecar/tests/fixtures/docs_models/`；矩阵与用户指南差分更新；sidecar `model_guides` 与检索六节对齐加深；Logit/Probit 导出 AME（`marginal_effects`）。
- 文档语气：能力矩阵 / README / 用户指南 / 模型手册改为正常项目说明口吻，去掉「答辩」等表述。

## 0.10.2 — 教学主干 RAG 闭环 + 研究补强

- 指南 RAG 统一出口 `guide_context_for_llm`，注入聊天 / 解读 / 推荐；`missing_checks` 对照必报检验。
- 聊天上下文增加项目记忆（字典确认进度、HEAD、最近 runs、冻结点/批）；报告附录对齐指南与未覆盖检验。
- 案例「设计对照」折叠条（相似度 + 套用映射，无 DOI/系数）；步骤主 CTA；第 4 步合并解读与报告。
- 版本图左侧 minimap；冻结点可恢复工作区；批跑改为可编辑设定表；文案区分冻结点与协作确认。
- 新增 DID / RDD 识别 skill（聊天短路 + HTTP）。
- 进阶诊断：VIF / 残差摘要 / 二值类别平衡；结果区折叠展示。
- Word 导出：`/export-report-docx`（OOXML）+ 桌面保存 / 浏览器下载。
- 工程：抽出 `chatContextBuilders`、`RunResultPanel`；补 vitest；`roadmap.md` 标明非事实来源。

## 0.10.1 — 分析实验版 Git 风格版本图

- 版本图改为真实 DAG：检查点节点 + 运行节点；边来自 `parent_id` 分叉与 `checkpoint_id` 挂载，不再按时间硬切四层假父子。
- 前端 Git lane 布局：HEAD 祖先走左主干，批并行兄弟并排；列表文案标明检查点 / 批并行 / 分叉自 / HEAD。
- `GET /checkpoints?dataset_id=` 列出检查点；可选 `GET /version-graph` 一次返回 nodes/edges。

## 0.10.0 — 专家意见五项落地 + 估计器加固

- 变量单位/口径/来源三处同步；未确认一律「待核」，结论句不引用未确认单位。
- 跑前检查点 + 批并行（intent、0.05N 假阳性提示、整批导出 JSON）。
- 目录 22 个模型均可估计；薄弱项已加固：Tobit MLE+SE、PSM 卡尺+bootstrap、合成控制凸权重+安慰剂、交错 DID 组-时 ATT、事件研究扩窗+前导检验、空间优先 spreg ML、DID 前导联合检验、RDD 密度对称检验。
- 选定模型后本地四件套 RAG + 案例匹配；资料自建，不上网抓文献。
- 案例匹配 `/cases/match` + 自填人矫正：Y/X、个体/时间/处理、选择列、政策时点、分位、断点变量/cutoff/带宽；字段旁「AI 建议」，并给出识别提示。
- 表格×案例相似度 RAG：用数据列/结构与本地案例库对比，返回 top-k `similarity`，注入聊天与模型推荐上下文辅助 AI。
- RDD 自填后可自动扫描断点候选并建议 cutoff/带宽（非正式 McCrary，须确认）。
- `POST /rdd/scan` 输出候选断点（含 density_p）；无显著返回「未发现」。
- IV 识别 skill（聊天或 `/skills/iv-identify`）：两层提示 + 固定免责声明；已合并更细的场景策略卡与核查清单（见 `05-iv-skill/SKILL.md`）。
- 前端接线补齐：空间权重（经纬度 kNN / 邻接边）、DoubleML 学习器与折数、IV skill 面板、RDD density_p、批次对比表/导出/重跑、结果区诊断 warnings 与解释边界；关键模型跑前必填校验。案例相似度仅后台辅助 AI，界面不展示案例卡。
- 批并行落盘加锁 + Windows `os.replace` 重试，避免双设定同时写版本文件失败。
- 不包含模型 API Key。

## 0.9.0 — 字段含义自动填写，版本树可展示

- 生成画像后自动填写列含义。已经确认过、但含义是空的，不再把推断锁死。
- 版本历史默认是紧凑列表；树形图单独弹出，可拖动、可缩放。节点按四层展开，父节点居中，方便演示。
- 任意 HTTPS 的 OpenAI 兼容接口都可以用，不再限制在少数厂商地址。
- 启动时会清掉占着本机分析端口的残留进程，界面会一直重试，避免一直显示离线。
- 不包含模型 API Key。Key 仍只留在本机配置里。

## 未发布 — 验收残留补齐（G1–G3）

定位：P0–P5 验收判定为「有条件通过」，本轮只清残留缺口，不重做主干。

### 改进

- **画像取值范围可见**：字段画像表新增「最小值」「最大值」两列，只对数值列显示；文本列一律「—」，不假装有范围。
- **变量字典编码可编**：字典面板新增「编码」列，用单行文本 `1=高一;2=高二` 编辑（中文分号、顿号、逗号都能当分隔符），保存后写入 `value_labels` 并落盘；确认后重读一致，也能整体清空。**只改元数据，不动原始数据。**
- **编码的下游用起来**：画像表「样例值」按编码还原（如 `1,2,1` → 编码：高一、高二），不再只躺在字典里。
- **版本对比有本地摘要**：`POST /model-runs/compare` 的 `ai_diff_summary` 由程序模板生成，说清「改了什么 → 哪些数跟着动」（新增/移除变量、核心系数与 p 值变化、R² 与样本量变化），末尾固定提醒「机械差异≠模型更好」。不可比时只复述原因，**不出现「提升 x%」这类跨设定话术**；UI 上标注「本地模板生成，未调用模型」。
- **解读区分核心与控制变量**：解释变量输入框约定第一项为核心 X、其余进 `controls`；prompt 增加分区要求（主要发现只围绕核心变量），fallback 文案补「同时控制了 …」。输入框下方补一行说明，避免心智错位。

### 顺手修掉的问题

- **全角逗号导致「列不存在」**：`splitList` 只按 ASCII 逗号切分，用户打 `，`「、」「；」时整串被当成一个列名，模型直接报错。现四类分隔符都识别。
- **对比表出现一行全「—」**：面板固定效应常没有调整后 R²，服务端把两边都为空的指标也下发了。现两边皆空就不下发。
- **样例值编码重复**：`上海, 上海, 上海` 会解码成「上海市、上海市、上海市」，现去重。

### 测试

- 用例 98 → **105**：新增编码持久化/清空、编码不污染画像、对比摘要引用真实差异、不可比摘要无指标话术、p 值不写 0.000、prompt 核心/控制分区、fallback 提控制变量，E2E 补摘要断言。
- 真机 UI 走查（sidecar + vite + headless Chromium）：画像范围列、编码保存后落盘、第二次运行生成 v002、对比摘要与差异表数字一致，控制台无报错。

## 未发布 — 教学闭环四项能力（P0–P5）

定位：v0.7.0 解决「装得上、跑得通」，本轮解决「看得懂、可追溯」。补上变量语义、关系图形、结构化解读、运行版本四件事，全部围绕同一个教学闭环：**看懂变量 → 看清关系 → 跑出结果 → 读懂结论 → 对比迭代**。

数据边界没有放松：系数、SE、p 值、样本量、R²、相关系数一律只由 Python 计算；AI 只做命名猜测、教学叙述与结构组织，且输出要过数值白名单校验。

### P1 变量字典（新增）

- **语义层与角色层分离**：新增 `VariableDictionary`（列 → 标签 / 说明 / 类型 / 单位 / 取值标签 / 置信度 / 是否确认），与既有 `/infer-variables` 的 Y/X 角色推断互不影响，后者语义未被改造污染。
- **推断**：`POST /variable-dict/infer`。中文列名走规则（label 用列名，conf 0.9）；`Q1`、`var_3` 这类代码式列名留空并给低置信度，交给模型猜。已 `confirmed` 的条目不会被后续推断覆盖。
- **对话核对**：`POST /variable-dict/patch-preview` 把「『创新指数』是城市创新水平，单位是分」切成小句，按「出现最早、名字最长」匹配列，生成 `before/after` 差异供勾选；规则无收获才调模型。
- **持久化**：`POST /variable-dict/confirm` 落盘并 `version+1`，`GET /variable-dict` 按 `dataset_hash` 取回；文件换了（hash 不匹配）返回 404 而不是套用旧标签。
- **下游生效**：画像表、关系图、系数表、版本快照统一用 `displayName()` 显示标签，图表坐标轴也换成人话。

### P2 关系图增强（新增）

- `POST /relationship/scatter`：成对删除缺失后算 Pearson r、p 值与线性拟合；展示点上限 1200（抽样只影响画图，不影响统计量）。
- `POST /relationship/corr-heatmap`：对称相关矩阵 + 每格样本量矩阵。
- **三段图注**：怎么读 / 本次发现 / 边界提醒，其中数字（n、r、p、斜率）全部来自本次计算，不是模板占位。
- 前端纯 SVG 自绘散点（含拟合线）与热力图，支持 SVG → canvas → PNG（2 倍分辨率）导出，经 Electron `save-image-file` 落盘；未引入 echarts，包体不变。

### P3 结构化模型解读（新增）

- `POST /explain/model` 输出固定五段：模型与问题 / 主要发现 / 统计量说明 / 可靠性与边界 / 下一步建议。
- **数值白名单校验**：解读里出现的每个数字必须能在本次结果中找到（容差按小数位），百分比形式允许；小整数（≤10）与年份豁免，避免「四个变量」这类叙述被误杀。
- **口径守卫**：禁因果断言词；未跑的检验不得写「通过」。
- 校验不过或模型不可用 → 仍返回 200，`status=fallback`，用既有报告生成的模板文案兜底，前端照常展示并标注来源。

### P4 运行版本管理（新增）

- 每次成功运行自动存一个版本，`v001` 单调递增，旧结果与字典快照只读保留，`parent_id` 记录迭代链。
- `POST /model-runs`、`GET /model-runs`、`GET /model-runs/{version_id}`、`POST /model-runs/{version_id}/explanation`（回写解读，`revision+1`）、`POST /model-runs/compare`。
- **不可比保护**：模型类型或 `dataset_hash` 不同时，`comparable=false` 并给出原因，只列配置差异、不计算变化幅度——避免把两次不同设定的结果当成「改进」。
- 前端历史列表支持只读回看（结果与解读取自该版本，字典仍用当前值）、「继续」以其为父版本、双选并排对比（配置差异 / 拟合指标 / 系数变化 / 解读对照）。

### P0 基础设施

- `services/project_store.py`：原子写（临时文件 → fsync → `os.replace`）、损坏文件隔离为 `.corrupt.<ts>` 后重建、`index.json` 丢失时按 `v*.json` 自愈重建；`dataset_id` 正则校验阻断路径穿越。
- 数据目录：`XIAOJI_PROJECT_DATA_DIR` → 默认 `~/.econometrics-agent-mvp/projects/{dataset_id}/`；`variable_dictionary.json` + `model_runs/v001.json` 分文件存储。
- 前端 `dataset_hash` 用 WebCrypto SHA-256（无 crypto.subtle 时退化 FNV-1a 并降级提示）。

### 测试

- 用例从 49 个增加到 98 个：字典推断/patch/confirm/持久化隔离、相关统计与图注数字、解读白名单与禁词、版本单调与索引自愈、对比可比值与不可比分支。
- 新增 `test_e2e_teaching_loop.py`：按交接稿 §八 的 8 步演示串完整闭环（画像 → 字典核对 → 散点/热力 → 面板 FE 运行 → 解读 → 存 V1 → 加变量跑 V2 → 对比 → 换新 client 验证重启恢复），并单独回归旧能力（角色推断、推荐、规则报告、聊天）。

## v0.7.0 — 交付修复版（2026-11-06）

定位：不加新功能，把已有能力变成「装得上、跑得通、口径诚实、不泄密」。共 9 个提交，26 个文件、约 1000 行改动。

### 修复（会让发布版不可用的问题）

- **打包版 CORS**：应用以 `file://` 加载页面，浏览器 `Origin` 为 `null`，而原白名单只有 `127.0.0.1:5173`。发布版所有请求会被 CORS 拦掉，开发模式正常因此不易发现。现放行 `null`，并将 `allow_credentials` 置为 `false`、方法收窄为 GET/POST/OPTIONS。
- **服务端模型配置不生效**：`maas_client` 用 `parents[2]` 定位 `.env`，实际指向 `desktop-app/`，导致 `get_maas_status()` 长期返回 `configured=false`；打包版还会去找从未打包的 `_MEIPASS/.env`。新增 `services/config_paths.py`，按 `XIAOJI_CONFIG_DIR` → `%APPDATA%\EconometricsAgent` → 仓库根 顺序查找。
- **源码模式起不来**：Electron 以仓库根为 cwd 执行 `python -m sidecar.serve`，而包在 `desktop-app/` 下，实测 `ModuleNotFoundError: No module named 'sidecar'`。现以 `desktop-app` 作为工作目录。

### 修复（会误导使用者的计量问题）

- **DID 模板估计量错误**：旧模板把年份列直接与处理组相乘，`年份=2018..2026` 时交互项实际是 `treated × 年份`。模拟面板（真实效应 6.0）上旧模板只得 0.80，新模板 4.83（p=0.014）。现先把年份转成 0/1 政策后虚拟变量，支持传入政策年份，个体列存在时按个体聚类。
- **RDD 模板**：`cutoff` 硬编码为 0、用全样本全局 OLS。现断点与带宽参数化，按带宽筛局部样本；缺省带宽退化为 running 列标准差（生成器侧先算好，避免 `H = None` 运行时崩溃）。
- **公式列名**：统一用 `Q("列名")` 包装，带空格、括号的列名不再触发 patsy 语法错误；DID/IV 的控制变量改用真实传入列表，不再凭空引用 `X1`/`X2` 占位符。
- **能力标注**：`/run-model` 增加 `execution_status`（`executed` / `planned`）与 `code_template`。DID、RDD、IV-2SLS 不再只说「暂不支持」，而是返回可运行模板并标明「仅方案」。

### 安全

- **模型地址白名单**：服务端会带着用户的 API Key 请求前端指定的 `base_url`，此前可指向任意主机。现仅允许 HTTPS、必须命中域名白名单、禁止 URL 内嵌账号密码；本机回环可用 HTTP，便于接本地推理服务。
- **本机访问令牌**：接口此前无鉴权，本机任意进程都能调用。现每次启动生成随机 UUID，注入 sidecar 环境变量，前端经 preload 取到后带在 `X-Xiaoji-Token`；`/health` 保持公开。未设置该环境变量时校验整段跳过，源码调试与测试不受影响。

### 文档与仓库治理

- 新增 `docs/capability-matrix.md`：按「真实执行 / 仅代码模板 / 未实现」逐项对齐，作为能力宣称的唯一事实来源。
- README：下载入口改为 `releases/latest`；新增「从源码运行」「自行打包」「本机安全边界」「测试与持续集成」；删除对 clone 用户无效的「根目录双击 小计.exe」。
- 新增 MIT `LICENSE`；新增 GitHub Actions CI（pytest + 前端 typecheck）。
- `.gitignore` 增加 `*.lnk`；`.env.example` 补充 `MAAS_ALLOWED_HOSTS` 说明。

### 测试

- 从 11 个用例增加到 49 个，覆盖 CORS（含 `Origin: null`）、本机令牌（含预检不被拦、401 带 CORS 头）、配置候选链、模型模板真实执行（DID 还原 6.0 效应、RDD 还原 0.25 跳跃）。
- 冻结版 sidecar 实测：2 秒内健康检查通过；无令牌 401、带令牌 200；`Origin: null` 预检返回 `ACAO: null`；示例数据 126 行、平衡面板；面板双向固定效应估计成功；RDD 返回含 `CUTOFF` 的模板。

### 已知限制

- 仍未实现：平行趋势检验、事件研究图、安慰剂检验、PSM-DID、McCrary 密度检验、最优带宽选择、LangGraph 编排、Docker 沙箱、报告 Jinja2 模板、代码签名。
- 打包版没有内置模型配置，用户需在设置面板填写 API Key，或把 `.env` 放到 `%APPDATA%\EconometricsAgent\`。
