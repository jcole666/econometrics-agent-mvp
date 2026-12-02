# Econometrics Agent Workbench（desktop-app）

桌面版计量建模工作台。Electron 管窗口生命周期，Python sidecar 管本地数据分析、估计、RAG、报告。

**产品版本：v0.10.3** · 能力事实来源：仓库根目录 [`docs/capability-matrix.md`](../docs/capability-matrix.md)

## 目录

```text
app/          React 界面 + Electron 主进程（当前 package.json = 0.10.3）
sidecar/      FastAPI 本地分析服务
examples/     示例数据
scripts/      构建 / 打包脚本
docs/roadmap.md   规划备忘（非宣称清单）
```

## 已具备的主线能力（摘要）

- 22 模型可估计；变量字典与自填；冻结点 + 批并行；真实版本 DAG
- 指南/案例本地 RAG；IV/DID/RDD skill；VIF/残差/类别平衡诊断
- 报告 MD / PDF / Word；聊天可带项目记忆与 missing_checks

细节与诚实边界以能力矩阵为准。

## 打包

仓库根目录：

```powershell
.\package-windows.ps1
```

或：

```powershell
.\scripts\package-windows.ps1
```

输出大致在：

```text
app\release\Econometrics-Agent-Workbench-<版本号>-portable.exe
```

强制重建 sidecar（会删除已有 dist/work）：

```powershell
.\scripts\package-windows.ps1 -RebuildSidecar -ForceRebuild
```

默认会复用已有 `sidecar-dist\econometrics-sidecar`；干净 clone 时若无 `.venv` 会自动创建并安装依赖。

## 开发

```powershell
cd desktop-app
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r sidecar\requirements.txt

cd app
npm install
```

两个终端：

```powershell
# 终端 1
cd desktop-app\app
npm run dev:renderer

# 终端 2
cd desktop-app\app
npm run dev:electron
```

仅跑 sidecar：

```powershell
cd desktop-app
$env:PYTHONPATH = "."
.\.venv\Scripts\python -m sidecar.serve --port 8768
```

## 检查

```powershell
cd desktop-app
$env:PYTHONPATH = "."
..\.venv\Scripts\python.exe -m pytest sidecar\tests -q

npm --prefix app run typecheck
npm --prefix app run test
```

前端单测为 vitest（版本图边语义、`chatContextBuilders` 等）。布局边亦可跑：

```powershell
node scripts\check_version_graph_layout.mjs
```

## 配置

密钥放在 `.env` / 环境变量 / 本机配置目录，不要进仓库。常用：

```text
MAAS_ENABLED=auto
MAAS_BASE_URL=https://api.modelarts-maas.com/openai/v1
MAAS_MODEL=...
MAAS_API_KEY=...
```

## 文档索引

| 文档 | 用途 |
|---|---|
| [`../docs/capability-matrix.md`](../docs/capability-matrix.md) | 能力事实来源 |
| [`../docs/user-guide.md`](../docs/user-guide.md) | 用户使用说明 |
| [`../docs/architecture.md`](../docs/architecture.md) | 架构 |
| [`docs/roadmap.md`](docs/roadmap.md) | 规划备忘 |
| [`../CHANGELOG.md`](../CHANGELOG.md) | 版本变更 |
