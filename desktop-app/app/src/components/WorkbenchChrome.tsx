import { ChevronDown, RotateCcw, Save, X } from "lucide-react";
import { CSSProperties, PointerEvent as ReactPointerEvent, type ReactNode } from "react";

import {
  MODEL_PRESETS,
  detectPreset,
  type ModelPreset,
  type ModelSettings
} from "../modelSettings";

export function Panel({
  title,
  icon,
  children,
  className,
  style
}: {
  title: string;
  icon: ReactNode;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  const classes = ["panel", style ? "resizable-panel" : "", className ?? ""].filter(Boolean).join(" ");
  return (
    <section className={classes} style={style}>
      <div className="panel-title">
        {icon}
        <h2>{title}</h2>
      </div>
      {children}
    </section>
  );
}

export function UserGuideView() {
  const sections = [
    {
      title: "1. 填写你的模型 API",
      text: "第一次打开会先要求填写自己的模型 API：请求地址、模型名称和 API Key。配置保存在本机，不写进代码。也可以点「稍后再说」先用本地规则；之后随时可在右上角齿轮修改。"
    },
    {
      title: "2. 打开和确认状态",
      text: "双击项目根目录的 小计.exe。启动后看顶部状态条：显示「后端服务在线」时，本地分析服务已经准备好。工作台以中栏 4 步分析流程为主轴，左侧放数据端信息，右侧是浮动问答小窗。"
    },
    {
      title: "3. 选择数据或使用示例",
      text: "自己的数据点击左侧「选择」，支持 CSV、xlsx、xls。想快速体验完整流程时点击「示例」，它会加载城市面板示例数据，并自动准备研究问题、变量、模型推荐、运行结果和报告草稿。"
    },
    {
      title: "4. 生成字段画像并核对含义",
      text: "选择文件后点击左侧「生成字段画像」。小计会先读字段类型与质量，再用你的模型解释每一列是什么意思。请在第 1 步「字段含义核对」里判断对不对，改完后点「全部确认」。同时还能看关系网络、散点、热力、直方、箱线和分类柱状图。"
    },
    {
      title: "5. 填写研究问题和变量（第 1-2 步）",
      text: "中栏第 1 步填写研究问题并确认字段含义（单位未确认会在结果中显示「待核」）。第 2 步填写 Y / X（首项为核心 X）、个体/时间/处理/断点/工具变量/选择列，以及政策时点、分位、cutoff 等。可用「识别变量」自填后人工矫正，或对小计说：「把创新指数设为 Y 并识别变量」。"
    },
    {
      title: "6. 推荐并运行模型（第 3 步）",
      text: "第 3 步可选 22 个可估计模型。选定后拉取本地指南四件套；案例「设计对照」可看相似度并套用映射（无 DOI/系数）。支持冻结点批跑（可编辑设定）、RDD 扫描、IV/DID/RDD skill、空间与 DoubleML 参数。结果含 warnings、VIF/残差等进阶诊断与单位「待核」。边界见 docs/capability-matrix.md。"
    },
    {
      title: "7. 研究路径与版本图",
      text: "第 3 步展示研究路径与协作确认。左侧版本历史含真实 Git 风格版本图（冻结点菱形、运行圆点、HEAD、分叉/批并行）；可回看、接着探究或恢复冻结点工作区。"
    },
    {
      title: "8. 使用小计问答（右侧浮动窗）",
      text: "点击右下角「小计」打开问答。可提问或下指令（如「把创新指数设为 Y」「推荐模型」「运行 OLS」）。上下文含画像、变量、推荐、结果、项目记忆与指南/案例要点；IV/DID/RDD 关键词可走识别 skill。"
    },
    {
      title: "9. 解读与导出报告（第 4 步）",
      text: "第 4 步合并结构化解读与报告。可生成报告并全屏查看；支持导出 Markdown、PDF 与 Word。附录可能列出指南中尚未覆盖的检验。"
    },
    {
      title: "10. 常见问题",
      text: "后端离线时先关闭再打开；端口 8768 被占用时关掉其他小计窗口；Excel 需未被占用且表头在第一行；问答需配置 API（估计与 skill 可离线）；跑模型失败时先查列名、数值类型、缺失与样本量。"
    }
  ];

  return (
    <div className="guide-body">
      <div className="guide-lead">
        <strong>从数据到报告的完整流程（v0.10.5）</strong>
        <span>按下面顺序走一遍，就能完成一次建模练习或论文建模草稿。能力边界见 docs/capability-matrix.md。</span>
      </div>
      <div className="guide-grid">
        {sections.map((section) => (
          <details className="guide-section" key={section.title}>
            <summary>
              <span className="guide-section-number">{section.title}</span>
              <div className="guide-section-copy">
                <strong>{section.title}</strong>
                <span>{section.text?.substring(0, 40)}</span>
              </div>
              <span className="guide-section-icon">
                <ChevronDown size={16} />
              </span>
            </summary>
            <p>{section.text}</p>
          </details>
        ))}
      </div>
    </div>
  );
}

export function ColumnResizeHandle({
  active,
  label,
  onPointerDown
}: {
  active: boolean;
  label: string;
  onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void;
}) {
  return (
    <div
      className={active ? "column-resizer active" : "column-resizer"}
      role="separator"
      aria-label={label}
      aria-orientation="vertical"
      onPointerDown={onPointerDown}
    />
  );
}

export function PanelResizeHandle({
  active,
  label,
  onPointerDown,
  onDoubleClick
}: {
  active: boolean;
  label: string;
  onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void;
  onDoubleClick: () => void;
}) {
  return (
    <div
      className={active ? "panel-resizer active" : "panel-resizer"}
      role="separator"
      aria-label={label}
      aria-orientation="horizontal"
      title="拖动调整当前板块高度，双击恢复本列高度"
      onPointerDown={onPointerDown}
      onDoubleClick={onDoubleClick}
    />
  );
}

export function SettingsDialog({
  settings,
  setupMode,
  onChange,
  onApplyPreset,
  onSave,
  onReset,
  onSkip,
  onClose
}: {
  settings: ModelSettings;
  setupMode: boolean;
  onChange: <K extends keyof ModelSettings>(key: K, value: ModelSettings[K]) => void;
  onApplyPreset: (preset: ModelPreset) => void;
  onSave: () => void;
  onReset: () => void;
  onSkip: () => void;
  onClose: () => void;
}) {
  const activePreset = detectPreset(settings);
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <section
        className={`settings-dialog ${setupMode ? "settings-dialog-setup" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="settings-head">
          <div>
            <p className="eyebrow">{setupMode ? "使用前第一步" : "模型连接"}</p>
            <h2 id="settings-title">{setupMode ? "填写你的模型 API" : "设置"}</h2>
          </div>
          {!setupMode ? (
            <button className="icon-button" type="button" onClick={onClose} title="关闭" aria-label="关闭">
              <X size={18} />
            </button>
          ) : null}
        </div>

        <p className="settings-lead">
          支持任意 OpenAI 兼容接口：填「请求地址 + 模型名称 + API Key」即可。下面预设只是快捷填充，也可选「自定义」手填学校/公司网关。
        </p>

        <div className="settings-presets">
          {MODEL_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className={activePreset === preset.id ? "settings-preset settings-preset-active" : "settings-preset"}
              onClick={() => onApplyPreset(preset)}
            >
              <strong>{preset.label}</strong>
              <span>{preset.hint}</span>
            </button>
          ))}
        </div>

        {!setupMode ? (
          <div className="settings-switch">
            <label className="toggle-field">
              <input type="checkbox" checked={settings.enabled} onChange={(event) => onChange("enabled", event.target.checked)} />
              <span>启用自定义模型</span>
            </label>
            <span className="settings-mode">{settings.enabled ? "自定义模型" : "本地规则"}</span>
          </div>
        ) : null}

        <div className="settings-form">
          <label className="field">
            <span>请求地址</span>
            <input
              value={settings.baseUrl}
              placeholder="https://api.example.com/v1"
              onChange={(event) => onChange("baseUrl", event.target.value)}
            />
          </label>
          <label className="field">
            <span>模型名称</span>
            <input
              value={settings.model}
              placeholder="按服务商控制台填写，如 gpt-4o-mini / qwen-plus"
              onChange={(event) => onChange("model", event.target.value)}
            />
          </label>
          <label className="field">
            <span>API Key</span>
            <input
              value={settings.apiKey}
              type="password"
              placeholder="sk-..."
              onChange={(event) => onChange("apiKey", event.target.value)}
            />
          </label>
          <label className="field">
            <span>超时秒数</span>
            <input
              value={settings.timeout}
              min="5"
              step="1"
              type="number"
              onChange={(event) => onChange("timeout", event.target.value)}
            />
          </label>
        </div>

        <div className="settings-note">
          只要服务商提供 OpenAI Chat Completions 兼容接口就能用。配置只保存在本机，不会写入项目代码。
        </div>

        <div className="settings-actions">
          {setupMode ? (
            <button className="secondary" type="button" onClick={onSkip}>
              <span>稍后再说</span>
            </button>
          ) : (
            <button className="secondary" type="button" onClick={onReset}>
              <RotateCcw size={16} />
              <span>恢复默认</span>
            </button>
          )}
          <button type="button" onClick={onSave}>
            <Save size={16} />
            <span>{setupMode ? "保存并开始" : "保存"}</span>
          </button>
        </div>
      </section>
    </div>
  );
}

export function Input({
  label,
  value,
  onChange,
  aiSuggested
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  aiSuggested?: boolean;
}) {
  return (
    <label className="field">
      <span>
        {label}
        {aiSuggested ? <span className="ai-suggest-badge">AI 建议</span> : null}
      </span>
      <input value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

/** 从数据列里单选；空选项表示「不填」。 */
export function ColumnSelect({
  label,
  value,
  options,
  onChange,
  aiSuggested,
  allowEmpty = true,
  emptyLabel = "（不选）"
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
  aiSuggested?: boolean;
  allowEmpty?: boolean;
  emptyLabel?: string;
}) {
  const merged = value && !options.includes(value) ? [value, ...options] : options;
  return (
    <label className="field">
      <span>
        {label}
        {aiSuggested ? <span className="ai-suggest-badge">AI 建议</span> : null}
      </span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {allowEmpty ? <option value="">{emptyLabel}</option> : null}
        {merged.map((name) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}

/** 多选列：点标签切换；结果仍是逗号分隔字符串，兼容现有请求构造。 */
export function ColumnMultiSelect({
  label,
  value,
  options,
  onChange,
  aiSuggested,
  hint
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
  aiSuggested?: boolean;
  hint?: string;
}) {
  const selected = value
    .split(/[,，]/)
    .map((item) => item.trim())
    .filter(Boolean);

  function toggle(name: string) {
    const next = selected.includes(name) ? selected.filter((item) => item !== name) : [...selected, name];
    onChange(next.join(", "));
  }

  return (
    <div className="field column-multi">
      <span>
        {label}
        {aiSuggested ? <span className="ai-suggest-badge">AI 建议</span> : null}
      </span>
      <div className="column-multi-chips" role="group" aria-label={label}>
        {options.map((name) => {
          const active = selected.includes(name);
          return (
            <button
              key={name}
              type="button"
              className={active ? "chip is-active" : "chip"}
              aria-pressed={active}
              onClick={() => toggle(name)}
            >
              {name}
            </button>
          );
        })}
      </div>
      {hint ? <span className="note field-hint">{hint}</span> : null}
    </div>
  );
}