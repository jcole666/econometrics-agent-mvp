import { BookOpen, ChevronDown, RotateCcw, Save, X } from "lucide-react";
import { CSSProperties, PointerEvent as ReactPointerEvent, type ReactNode, useState } from "react";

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

const GUIDE_STEPS = [
  {
    title: "配置模型 API",
    blurb: "填请求地址、模型名与 Key",
    text: "右上角齿轮打开「模型连接」。可选 OpenAI / Anthropic / DeepSeek / Gemini / Grok / 千问 / GLM / Kimi / MiniMax，或点「自定义」手填任意 OpenAI 兼容网关。配置只保存在本机。"
  },
  {
    title: "导入数据或选示例",
    blurb: "选择文件，或从三个示例里挑一个",
    text: "左侧「选择」导入 CSV / Excel。点「示例」会弹出三个选项，每项写清主题与计量模型（城市面板固定效应、截面 OLS、分数门槛 RDD）。演示数据可离线走通流程，结果仅供学习。"
  },
  {
    title: "生成字段画像并核对",
    blurb: "先看字段含义，再进入研究设定",
    text: "导入后点「生成字段画像」。在第 1 步核对每列含义，改完后点「全部确认」。可同时查看关系网络与基础图表。"
  },
  {
    title: "填写研究问题与变量",
    blurb: "Y / X、面板与识别设定",
    text: "第 2 步写清研究问题，确认因变量、自变量、个体/时间列，以及 DID / RDD / IV 等所需字段。可用「识别变量」预填，再人工改准。"
  },
  {
    title: "推荐并运行模型",
    blurb: "选模型、核对参数后运行",
    text: "第 3 步从模型目录选择或点「推荐模型」。若提示设定已变更，直接点「运行模型」即可按当前设定重跑，不必再跳回第 2 步。运行前会自动建冻结点。"
  },
  {
    title: "看结果、问小计、出报告",
    blurb: "解读系数，导出 Markdown / PDF / Word",
    text: "第 4 步阅读结果与风险提示。右下角「小计」与「？」可拖到任意位置，避免挡住按钮。小计可提问或下指令；需要时可生成报告并导出。"
  }
];

export function UserGuideView({ onClose }: { onClose?: () => void }) {
  const [openIndex, setOpenIndex] = useState(0);

  return (
    <div className="guide-body">
      <div className="guide-lead">
        <div className="guide-lead-icon" aria-hidden="true">
          <BookOpen size={22} />
        </div>
        <div>
          <strong>新手引导</strong>
          <span>按下面 6 步走完：导入 → 设定 → 跑模型 → 看结果。底栏「小计」可提问，「？」可打开本引导。</span>
        </div>
      </div>

      <ol className="guide-steps">
        {GUIDE_STEPS.map((step, index) => {
          const open = openIndex === index;
          return (
            <li key={step.title} className={open ? "guide-step guide-step-open" : "guide-step"}>
              <button
                type="button"
                className="guide-step-toggle"
                aria-expanded={open}
                onClick={() => setOpenIndex(open ? -1 : index)}
              >
                <span className="guide-step-index">{index + 1}</span>
                <span className="guide-step-copy">
                  <strong>{step.title}</strong>
                  <span>{step.blurb}</span>
                </span>
                <ChevronDown size={16} className="guide-step-chevron" />
              </button>
              {open ? <p className="guide-step-body">{step.text}</p> : null}
            </li>
          );
        })}
      </ol>

      <div className="guide-foot">
        <p>卡住时先看顶部状态条是否「后端服务在线」；问答需已配置 API。</p>
        {onClose ? (
          <button type="button" onClick={onClose}>
            知道了，开始使用
          </button>
        ) : null}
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