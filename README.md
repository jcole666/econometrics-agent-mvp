# 小计：计量建模工作台

本地运行的计量建模桌面工具。日常使用不需要打开网页，也不需要进命令行。

**当前产品版本：v0.10.3**  
能力事实来源：[`docs/capability-matrix.md`](docs/capability-matrix.md)（规划备忘见 [`desktop-app/docs/roadmap.md`](desktop-app/docs/roadmap.md)，后者不是宣称清单）。

## 下载发布版

Windows 用户直接下载最新版：

[前往 Releases 下载最新版](https://github.com/jcole666/econometrics-agent-mvp/releases/latest)

产物文件名形如 `Econometrics-Agent-Workbench-<版本号>-portable.exe`，免安装，放在任意目录即可。

下载后双击即可使用。第一次启动会自动拉起本地分析服务，可能需要等待十几秒。

当前版本还没有做代码签名。如果 Windows 弹出安全提示，可以点「更多信息」→「仍要运行」。

旧版本仍保留在 [GitHub Releases](https://github.com/jcole666/econometrics-agent-mvp/releases)。每个 Release 附同名 `.sha256`；下载后可用：

```powershell
Get-FileHash .\<exe> -Algorithm SHA256
```

## 当前能力一览（v0.10.3）

- **22 个模型可估计**（OLS / Logit / 面板 FE / DID / RDD / IV / 空间 / DoubleML 等），数值只来自本地 Python
- **变量字典**（单位/口径/来源与「待核」）、AI 自填 + 人矫正
- **跑前冻结点 + 批并行**、**Git 风格真实版本 DAG**（parent / checkpoint 边，非时间假树）
- **本地指南 + 案例 RAG**（注入聊天/解读/推荐；界面有设计对照，不展示假文献卡）
- **IV / DID / RDD 识别 skill**；RDD 断点扫描；进阶诊断（VIF / 残差 / 类别平衡）
- **报告**：生成 Markdown，导出 MD / PDF / Word
- **工程**：前端模块拆分；CI 含 vitest；无 API Key 时聊天可走本地指令/skill；`.\package-windows.ps1` 支持干净 clone 建环境

诚实边界（交错 DID、GMM、RDD 密度检验等）见能力矩阵第三节。

## 从源码运行

仓库里**不含** `小计.exe`（打包产物已 ignore），clone 后二选一。

**方式一：下载发布版**（推荐）—— 见上一节。

**方式二：源码运行**（Python 3.10+、Node.js 20.19+）：

```powershell
python -m venv .venv
.\.venv\Scripts\python -m pip install -r desktop-app\sidecar\requirements.txt

cd desktop-app\app
npm install
```

两个终端都停在 `desktop-app\app`：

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

干净机需已安装 **Python 3.10+** 与 **Node.js 20.19+**，然后在仓库根目录：

```powershell
.\package-windows.ps1
```

脚本会：若无 `.venv` 则自动创建并安装 sidecar 依赖；缺 sidecar 时构建（已有则复用）；缺 `node_modules` 时优先 `npm ci`；再用 electron-builder 打出免安装 exe，并同步根目录 `小计.exe`。

强制重建 sidecar：

```powershell
.\package-windows.ps1 -RebuildSidecar -ForceRebuild
```

产物：

```text
desktop-app\app\release\Econometrics-Agent-Workbench-<版本号>-portable.exe
```

打包会读取本机 `.env`，但 **不会把 Key 打进 exe**。

## 快速体验

打开后点左侧「示例」：加载城市面板样例（14 城 × 2018–2026，126 行），自动走研究问题 → 变量 → 推荐 → 运行 → 报告草稿。

工作台以中栏 **4 步**为主（读数据 → 确认变量 → 模型路径 → 解读与报告）；左侧有数据与版本历史（含版本图 minimap）；右下角「小计」浮动问答可改字段、跳步、触发操作。

## 项目结构

```text
小计.exe                 本地生成的双击入口（gitignore）
desktop-app/
  app/                   Electron + React
  sidecar/               FastAPI 本地分析服务
  examples/              示例数据
  scripts/               构建脚本
  docs/roadmap.md        规划备忘（非事实源）
docs/
  capability-matrix.md   能力事实来源 ★
  model-guide.md         模型深讲（九模型组稿 + 其余产品模型）
  user-guide.md          使用说明
  architecture.md        架构
  model-check-framework.md
  expert-round-2026-12/  专家/模型组交件（含对拍预案等，非宣称源）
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

推送时 GitHub Actions 会跑后端 pytest 与前端 typecheck（见 `.github/workflows/ci.yml`）。

## 配置

不要把 API Key 写进代码或提交仓库。`.env` 查找顺序（第一个存在的生效）：

1. `XIAOJI_CONFIG_DIR` 指向目录  
2. `%APPDATA%\EconometricsAgent\.env`  
3. 仓库根目录 `.env`（仅源码运行）

键位见 `.env.example`。`MAAS_BASE_URL` 须 HTTPS（本机回环可用 HTTP）。启动后访问 `http://127.0.0.1:8768/health` 可看 `maas.configured`。

## 本机安全边界

- 分析服务只监听 `127.0.0.1`
- 桌面启动时生成随机令牌；请求带 `X-Xiaoji-Token`（`/health` 公开）
- 模型 `base_url` 受 HTTPS / 白名单约束

## 许可

MIT，见 [LICENSE](LICENSE)。
