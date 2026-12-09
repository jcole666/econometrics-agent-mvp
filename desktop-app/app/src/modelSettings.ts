import type { LLMConfig } from "./types";

const SETTINGS_KEY = "econometrics-agent.model-settings";

export interface ModelSettings {
  enabled: boolean;
  baseUrl: string;
  model: string;
  apiKey: string;
  timeout: string;
}

export interface ModelPreset {
  id: string;
  label: string;
  hint: string;
  baseUrl: string;
  model: string;
}

/** 预设只是快捷填充；任意 OpenAI 兼容地址都可以手填。不含华为。 */
export const MODEL_PRESETS: ModelPreset[] = [
  {
    id: "openai",
    label: "OpenAI",
    hint: "gpt-6.2-sol / gpt-5.2 等",
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-5.2"
  },
  {
    id: "anthropic",
    label: "Anthropic",
    hint: "claude-sonnet-5-5 / fable-5.2（兼容网关）",
    baseUrl: "https://api.anthropic.com/v1",
    model: "claude-sonnet-5-5"
  },
  {
    id: "deepseek",
    label: "DeepSeek",
    hint: "deepseek-chat / deepseek-flash / v4",
    baseUrl: "https://api.deepseek.com/v1",
    model: "deepseek-chat"
  },
  {
    id: "gemini",
    label: "Google Gemini",
    hint: "gemini-3.8-flash / gemini-4（OpenAI 兼容）",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    model: "gemini-3.8-flash"
  },
  {
    id: "grok",
    label: "xAI Grok",
    hint: "grok-4.7 / grok-4.6 等",
    baseUrl: "https://api.x.ai/v1",
    model: "grok-4.7"
  },
  {
    id: "qwen",
    label: "通义千问",
    hint: "qwen-max / qwen4-max（DashScope）",
    baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    model: "qwen-max"
  },
  {
    id: "zhipu",
    label: "智谱 GLM",
    hint: "glm-5.4 / glm-4.7 等",
    baseUrl: "https://open.bigmodel.cn/api/paas/v4",
    model: "glm-5.4"
  },
  {
    id: "moonshot",
    label: "月之暗面 Kimi",
    hint: "kimi-k3.1-pro / kimi-k2.5",
    baseUrl: "https://api.moonshot.cn/v1",
    model: "kimi-k2.5"
  },
  {
    id: "minimax",
    label: "MiniMax",
    hint: "MiniMax-M4 / M2.5 等",
    baseUrl: "https://api.minimax.chat/v1",
    model: "MiniMax-M4"
  },
  {
    id: "custom",
    label: "自定义",
    hint: "任意 OpenAI 兼容接口",
    baseUrl: "",
    model: ""
  }
];

export const DEFAULT_MODEL_SETTINGS: ModelSettings = {
  enabled: false,
  baseUrl: "https://api.deepseek.com/v1",
  model: "deepseek-chat",
  apiKey: "",
  timeout: "60"
};

const MODELARTS_BAD_ALIASES = new Set([
  "deepseek",
  "DeepSeek",
  "deepseek-chat",
  "deepseek-reasoner",
  "deepseek-v4-pro-IckBJP",
  "deepseek-v4-pro-ickbjp"
]);

export function loadModelSettings(): ModelSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_MODEL_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<ModelSettings>;
    const migrated = normalizeModelSettings({
      ...DEFAULT_MODEL_SETTINGS,
      ...parsed,
      enabled: parsed.enabled === true
    });
    if (migrated.baseUrl !== parsed.baseUrl || migrated.model !== parsed.model) {
      saveModelSettings(migrated);
    }
    return migrated;
  } catch {
    return DEFAULT_MODEL_SETTINGS;
  }
}

/**
 * 只纠正已知会 400 的填错；自定义厂商模型名一律保留。
 * 空地址不强制回落到某个厂商，方便「自定义」预设。
 */
export function normalizeModelSettings(settings: ModelSettings): ModelSettings {
  const baseUrl = normalizeBaseUrl(settings.baseUrl);
  let model = settings.model.trim();
  const host = safeHost(baseUrl);

  if (host.includes("modelarts-maas.com") && MODELARTS_BAD_ALIASES.has(model)) {
    model = "deepseek-v4-pro";
  } else if (host === "api.deepseek.com" && (!model || model === "deepseek" || model === "deepseek-v4-pro" || model === "deepseek-flash")) {
    model = "deepseek-chat";
  }

  return {
    ...settings,
    baseUrl,
    model
  };
}

export function applyPreset(settings: ModelSettings, preset: ModelPreset): ModelSettings {
  if (preset.id === "custom") {
    // 清空厂商预填，方便自己输入任意兼容网关
    return {
      ...settings,
      enabled: true,
      baseUrl: "",
      model: ""
    };
  }
  return normalizeModelSettings({
    ...settings,
    enabled: true,
    baseUrl: preset.baseUrl,
    model: preset.model
  });
}

export function detectPreset(settings: ModelSettings): string {
  const host = safeHost(settings.baseUrl);
  const path = safePath(settings.baseUrl);
  if (!host) return "custom";
  if (host === "api.openai.com") return "openai";
  if (host === "api.anthropic.com" || host.includes("anthropic")) return "anthropic";
  if (host === "api.deepseek.com") return "deepseek";
  if (host.includes("generativelanguage.googleapis.com") || host.includes("googleapis.com") && path.includes("openai")) {
    return "gemini";
  }
  if (host === "api.x.ai" || host.endsWith(".x.ai")) return "grok";
  if (host.includes("dashscope.aliyuncs.com")) return "qwen";
  if (host.includes("bigmodel.cn")) return "zhipu";
  if (host.includes("moonshot.cn")) return "moonshot";
  if (host.includes("minimax.chat") || host.includes("minimaxi.com")) return "minimax";
  return "custom";
}

function normalizeBaseUrl(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  try {
    const url = new URL(trimmed);
    const host = url.hostname.toLowerCase();
    if (host === "api.deepseek.com" && (url.pathname === "" || url.pathname === "/")) {
      return "https://api.deepseek.com/v1";
    }
    if (host === "api.openai.com" && (url.pathname === "" || url.pathname === "/")) {
      return "https://api.openai.com/v1";
    }
  } catch {
    return trimmed;
  }
  return trimmed;
}

function safeHost(baseUrl: string): string {
  try {
    return new URL(baseUrl).hostname.toLowerCase();
  } catch {
    return "";
  }
}

function safePath(baseUrl: string): string {
  try {
    return new URL(baseUrl).pathname.toLowerCase();
  } catch {
    return "";
  }
}

export function saveModelSettings(settings: ModelSettings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(normalizeModelSettings(settings)));
}

export function resetModelSettings() {
  localStorage.removeItem(SETTINGS_KEY);
}

export function toLLMConfig(settings: ModelSettings): LLMConfig {
  const normalized = normalizeModelSettings(settings);
  if (!normalized.enabled) {
    return { enabled: false };
  }

  const timeout = Number(normalized.timeout);
  return {
    enabled: true,
    api_key: normalized.apiKey.trim() || null,
    base_url: normalized.baseUrl.trim() || null,
    model: normalized.model.trim() || null,
    timeout: Number.isFinite(timeout) && timeout > 0 ? timeout : null
  };
}

export function missingModelSettings(settings: ModelSettings): string[] {
  const normalized = normalizeModelSettings(settings);
  const missing: string[] = [];
  if (!normalized.enabled) missing.push("启用自定义模型");
  if (!normalized.baseUrl.trim()) missing.push("请求地址");
  if (!normalized.model.trim()) missing.push("模型名称");
  if (!normalized.apiKey.trim()) missing.push("API Key");
  return missing;
}
