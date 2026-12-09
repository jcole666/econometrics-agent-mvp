# 小计：计量建模工作台

本地桌面工具，用来做计量建模与结果整理。双击即可用。

**当前版本：v0.10.17**  
功能一览：[`docs/capability-matrix.md`](docs/capability-matrix.md)  
规划备忘：[`desktop-app/docs/roadmap.md`](desktop-app/docs/roadmap.md)

## 下载

Windows：[Releases 最新版](https://github.com/jcole666/econometrics-agent-mvp/releases/latest)

文件名类似 `Econometrics-Agent-Workbench-<版本号>-portable.exe`，免安装。第一次启动会拉起本地分析服务，大约十几秒。

尚未做代码签名。若系统提示未知发布者，可在「更多信息」里选择继续运行。

历史版本也在 [Releases](https://github.com/jcole666/econometrics-agent-mvp/releases)。每个包附同名 `.sha256`：

```powershell
Get-FileHash .\<exe> -Algorithm SHA256
```

## v0.10.17 里有什么

- 四步主路径：导入 → 研究问题 → 方案运行 → 读结果；底部固定页脚（确认 / 小计 / 引导）；首次欢迎可先体验
- 「示例」三选一（主题 + 模型）：城市面板 FE、工资截面 OLS、分数门槛 RDD；离线演示结果标明非实证
- 模型预设：OpenAI / Anthropic / DeepSeek / Gemini / Grok / 千问 / GLM / Kimi / MiniMax + 自定义
- 22 个可估计模型（OLS、Logit、面板 FE、DID、RDD、IV、空间、DoubleML 等），系数在本地 Python 里算
- 变量字典（单位 / 口径 / 来源；未确认显示「待核」），支持建议填写后再人工改
- 跑前冻结点、批跑对比、版本图（parent / checkpoint）；版本历史默认展开
- 本地模型说明与案例对照；IV / DID / RDD 识别助手
- RDD 断点扫描加严：局部线性 HC1、Bonferroni 校正；未通过则「未发现」；点「采用」后才写入 cutoff
- 报告统一正式文档版式，可导出 Markdown / PDF / Word
- 无 API Key 时仍可用本地指令与识别助手；`.\package-windows.ps1` 支持干净环境打包

实现细节见能力矩阵第三节。

## 从源码运行

打包产物已 ignore，clone 后可用发布版，或按下面起开发环境（Python 3.10+、Node.js 20.19+）：

```powershell
python -m venv .venv
.\.venv\Scripts\python -m pip install -r desktop-app\sidecar\requirements.txt

cd desktop-app\app
npm install
```

两个终端都在 `desktop-app\app`：

```powershell
npm run dev:renderer   # Vite：127.0.0.1:5173
npm run dev:electron   # Electron + sidecar：127.0.0.1:8768
```

只起后端：

```powershell
cd desktop-app
..\.venv\Scripts\python -m sidecar.serve --port 8768
```

## 自行打包

仓库根目录：

```powershell
.\package-windows.ps1
```

脚本会在缺少环境时创建 `.venv`、按需构建 sidecar、安装前端依赖，再打出免安装 exe，并同步根目录 `小计.exe`。

强制重建 sidecar：

```powershell
.\package-windows.ps1 -RebuildSidecar -ForceRebuild
```

产物路径：

```text
desktop-app\app\release\Econometrics-Agent-Workbench-<版本号>-portable.exe
```

打包可读本机 `.env` 做联调检查；Key 只留在本机配置里。

## 快速体验

打开后点左侧「示例」：加载城市面板样例（14 城 × 2018–2026），走完研究问题 → 变量 → 推荐 → 运行 → 报告草稿。

中栏四步：读数据 → 确认变量 → 模型路径 → 解读与报告。左侧有数据与版本历史，右下角有浮动问答。

## 项目结构

```text
小计.exe                 本地生成的双击入口（gitignore）
desktop-app/
  app/                   Electron + React
  sidecar/               FastAPI 本地分析服务
  examples/              示例数据
  scripts/               构建脚本
  docs/roadmap.md        规划备忘
docs/
  capability-matrix.md   功能一览
  model-guide.md         模型说明
  user-guide.md          使用说明
  architecture.md        架构
  model-check-framework.md
  expert-round-2026-12/  专家轮交件与对拍材料
```

## 开发与检查

细节见 [`desktop-app/README.md`](desktop-app/README.md)。使用说明见 [`docs/user-guide.md`](docs/user-guide.md)。

```powershell
cd desktop-app
$env:PYTHONPATH = "."
..\.venv\Scripts\python.exe -m pytest sidecar\tests -q

cd app
npm run typecheck
npm run test
```

推送时 GitHub Actions 会跑后端 pytest 与前端 typecheck（`.github/workflows/ci.yml`）。

## 配置

API Key 只放本机。查找顺序（先命中先生效）：

1. `XIAOJI_CONFIG_DIR` 指向的目录  
2. `%APPDATA%\EconometricsAgent\.env`  
3. 仓库根目录 `.env`（源码运行）

键名见 `.env.example`。`MAAS_BASE_URL` 使用 HTTPS（本机回环可用 HTTP）。启动后访问 `http://127.0.0.1:8768/health` 可看 `maas.configured`。

## 本机安全

- 分析服务监听 `127.0.0.1`
- 桌面启动时生成随机令牌；业务请求带 `X-Xiaoji-Token`（`/health` 公开）
- 模型 `base_url` 有 HTTPS / 白名单约束

## 许可

MIT，见 [LICENSE](LICENSE)。

