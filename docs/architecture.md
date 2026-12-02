# Architecture（v0.10.3）

当前只保留桌面应用主线。能力事实见 [`capability-matrix.md`](capability-matrix.md)。

```text
Econometrics-Agent-Workbench.exe / 小计.exe
        |
        v
Electron main process
        |
        +-- React renderer（四步工作台 + 版本图 + 浮动聊天）
        |
        +-- packaged / 开发态 sidecar（FastAPI · 127.0.0.1）
              |
              +-- 数据画像 / 变量字典 / 角色推断
              +-- 模型目录 · 推荐 · 22 模型估计
              +-- 冻结点 · 批并行 · 版本 runs DAG
              +-- 指南 RAG · 案例匹配 · IV/DID/RDD skill
              +-- 进阶诊断 · 解释 · 报告（MD/DOCX）
              +-- 聊天（含项目记忆 / missing_checks）
```

## 入口

| 路径 | 职责 |
|---|---|
| `desktop-app/app/electron/main.ts` | 窗口、菜单、导出 PDF/二进制、单实例 |
| `desktop-app/app/electron/sidecar.ts` | 启动 sidecar、健康检查、令牌 |
| `desktop-app/app/src/App.tsx` | 工作台编排 |
| `desktop-app/sidecar/api.py` | 本地 HTTP API |
| `desktop-app/sidecar/services/` | 估计、RAG、检查点、诊断、报告等 |

## 关键数据流

1. **估计**：前端上传/表单 → `run_model` → 系数与 diagnostics 只由 Python 产出 → 可选 `create_model_run` 落盘并挂 `parent_id` / `checkpoint_id` / `batch_id`。
2. **版本图**：`list_checkpoints` + `list_runs`（或 `/version-graph`）→ 前端 `versionGraphLayout` 用真实边布局。
3. **RAG**：`model_guides/*.md`、`model_cases/*.json` 本地检索；注入 chat / explain / recommend；界面案例对照不含 DOI/系数。
4. **报告**：`generate_markdown_report`；Word 经 `/export-report-docx` 生成 OOXML。

## 打包

`desktop-app/scripts/package-windows.ps1`（根目录 `package-windows.ps1` 为入口）：

1. 构建或复用 `sidecar-dist/econometrics-sidecar`
2. 构建 React + Electron
3. electron-builder 产出 portable exe

## 运行时

启动后等 `/health == ok`。失败时中文提示，不静默白屏。分析服务仅监听本机；业务请求需桌面令牌。
