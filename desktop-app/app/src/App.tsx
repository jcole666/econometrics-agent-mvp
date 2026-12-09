import {
  Activity,
  ArrowLeft,
  ArrowRight,
  ArrowRightLeft,
  ChevronDown,
  Cpu,
  Database,
  Download,
  FileText,
  FileUp,
  HelpCircle,
  History,
  MessageSquare,
  Minimize2,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  Settings,
  Sparkles,
  TableProperties,
  Wand2,
  X
} from "lucide-react";
import { ChangeEvent, CSSProperties, PointerEvent as ReactPointerEvent, useEffect, useMemo, useRef, useState } from "react";

import {
  chat,
  compareBatch,
  compareModelRuns,
  confirmVariableDict,
  createCheckpoint,
  createModelRun,
  explainModel,
  exportBatch,
  exportReportDocx,
  fetchModelCatalog,
  fetchModelGuide,
  generateReport,
  getCheckpoint,
  getHealth,
  getVariableDict,
  identifyDidSkill,
  identifyIvSkill,
  identifyRddSkill,
  inferVariableDict,
  inferVariables,
  listCheckpoints,
  listModelRuns,
  clearProjectHistory,
  loadSampleFile,
  loadSampleProfile,
  matchCases,
  previewVariableDictPatch,
  profileData,
  recommendModel,
  rerunCheckpoint,
  runModel,
  scanRddCandidates,
  submitBatch,
  updateModelRunExplanation
} from "./api";
import {
  actionSummary,
  normalizeActions,
  type ChatAction
} from "./chatActions";
import {
  chatPreview,
  createChatSession,
  formatChatTime,
  loadChatState,
  saveChatState,
  updateChatMessages,
  type ChatState
} from "./chatSessions";
import {
  DEFAULT_MODEL_SETTINGS,
  MODEL_PRESETS,
  applyPreset,
  detectPreset,
  loadModelSettings,
  missingModelSettings,
  normalizeModelSettings,
  resetModelSettings as clearStoredModelSettings,
  saveModelSettings as saveStoredModelSettings,
  toLLMConfig,
  type ModelPreset,
  type ModelSettings
} from "./modelSettings";
import { ChatMessageBody, MarkdownBody, ThinkingMessage } from "./markdown";
import { saveReportDocx, saveReportMarkdown, saveReportPdf } from "./reportExport";
import { dtypeLabel } from "./dtypeLabel";
import { ExplanationCard } from "./components/ExplanationCard";
import { ModelRunCompare } from "./components/ModelRunCompare";
import { ModelRunHistory } from "./components/ModelRunHistory";
import { RelationshipCharts } from "./components/RelationshipCharts";
import { RelationshipNetwork } from "./components/RelationshipNetwork";
import { VariableDictionaryPanel } from "./components/VariableDictionaryPanel";
import {
  datasetIdentity,
  readCachedDictionary,
  writeCachedDictionary,
  type DatasetIdentity
} from "./projectStore";
import { displayName } from "./variableDictionary";
import {
  buildSampleRequest,
  isSampleProfile,
  SAMPLE_PANEL_HEIGHTS,
  SAMPLE_RAIL_WIDTHS,
  SAMPLE_SCENARIO,
  SAMPLE_STATUS,
  type SampleStage
} from "./sampleScenario";
import {
  COLUMN_RESIZER_WIDTH,
  DEFAULT_PANEL_HEIGHTS,
  DEFAULT_RAIL_WIDTHS,
  MIN_LEFT_RAIL,
  MIN_MAIN_RAIL,
  MIN_RIGHT_RAIL,
  clamp,
  defaultPanelHeight,
  fitRailWidths,
  loadPanelHeights,
  loadRailWidths,
  panelMinHeight,
  savePanelHeights,
  saveRailWidths,
  type PanelHeights,
  type PanelId,
  type RailId,
  type RailWidths
} from "./workbenchLayout";
import {
  applyCaseMappingPayload,
  buildSpatialWeights,
  clientMissingChecks,
  defaultBatchSpecs,
  mergeSuggestedMapping,
  parseBatchSpecs,
  type SpatialMode
} from "./modelWorkflow";
import type {
  CaseMatchResponse,
  ChatContext,
  ChatMessage,
  CoefficientResult,
  CheckpointRecord,
  DataProfile,
  InferVariablesResponse,
  ModelExplanation,
  ModelGuideResponse,
  ModelRecommendation,
  ModelRequest,
  ModelRunCompareResponse,
  ModelRunConfig,
  ModelRunRecord,
  ProfileColumn,
  RelationshipHint,
  RunModelResponse,
  VariableDictPatchItem,
  VariableDictPatchPreviewResponse,
  VariableDictionary
} from "./types";

import { buildChatContext, buildProjectMemory, splitList } from "./chatContextBuilders";
import { RunResultPanel } from "./components/RunResultPanel";
import { MODEL_OPTIONS } from "./modelOptions";
import { formatNumber, providerLabel } from "./resultFormatters";
import {
  buildCollaborationCheckpoints,
  buildReportNotes,
  buildResearchPath,
  dataFileType,
  type CheckpointTarget,
} from "./researchPath";
import { AnalysisFlow } from "./components/AnalysisFlow";
import { FirstLaunchPrompt } from "./components/FirstLaunchPrompt";
import { ImportDataPanel } from "./components/ImportDataPanel";
import { SampleDemoMenu } from "./components/SampleDemoMenu";
import {
  OFFLINE_DEMO_OPTIONS,
  OFFLINE_DEMO_WARNING,
  applyOfflineDemoScenario,
  buildOfflineDemoDictionary,
  buildOfflineDemoProfile,
  buildOfflineDemoRecommendation,
  buildOfflineDemoReport,
  buildOfflineDemoRun,
  createOfflineDemoFile,
  offlineDemoSupportedModel,
  type OfflineDemoId
} from "./offlineDemo";
import {
  canEnterStep,
  primaryActionForStep,
  runSucceeded,
  variablesReady
} from "./workflowNavigation";
import { AnalysisSteps } from "./components/AnalysisSteps";
import { SampleScenarioBrief, DataQualityBrief } from "./components/DataStepViews";
import {
  ColumnResizeHandle,
  Panel,
  PanelResizeHandle,
  SettingsDialog,
  UserGuideView,
} from "./components/WorkbenchChrome";

const QUESTION_PLACEHOLDER = `例如：${SAMPLE_SCENARIO.question}`;
const COLUMNS_PLACEHOLDER = `例如：${SAMPLE_SCENARIO.columns}`;
const DEPENDENT_VARIABLE_PLACEHOLDER = `例如：${SAMPLE_SCENARIO.dependentVariable}`;
const INDEPENDENT_VARIABLES_PLACEHOLDER = `例如：${SAMPLE_SCENARIO.independentVariables}`;
const CHAT_PLACEHOLDER = "例如：把创新指数设为 Y，并推荐模型";
const SETUP_SKIP_KEY = "econometrics-agent.setup-skipped";
const WELCOME_SEEN_KEY = "econometrics-agent.welcome-seen";
type ResizeEdge = "left" | "right";

interface ResizeSession {
  edge: ResizeEdge;
  startX: number;
  left: number;
  right: number;
}

interface PanelResizeSession {
  rail: RailId;
  panelId: PanelId;
  startY: number;
  height: number;
}

type BusyKey = "profile" | "infer" | "recommend" | "run" | "chat" | "report" | "sample" | "dictionary";

export default function App() {
  const [health, setHealth] = useState<"checking" | "online" | "offline">("checking");
  const [bootMessage, setBootMessage] = useState<string | null>("正在连接本地分析服务…");
  const [file, setFile] = useState<File | null>(null);
  const [profile, setProfile] = useState<DataProfile | null>(null);
  const [question, setQuestion] = useState("");
  const [columnsInput, setColumnsInput] = useState("");
  const [dependentVariable, setDependentVariable] = useState("");
  const [independentVariables, setIndependentVariables] = useState("");
  const [entityColumn, setEntityColumn] = useState("");
  const [timeColumn, setTimeColumn] = useState("");
  const [treatmentColumn, setTreatmentColumn] = useState("");
  const [runningVariable, setRunningVariable] = useState("");
  const [instrumentVariable, setInstrumentVariable] = useState("");
  const [selectionColumn, setSelectionColumn] = useState("");
  const [policyPeriod, setPolicyPeriod] = useState("");
  const [quantile, setQuantile] = useState("");
  const [rddCutoff, setRddCutoff] = useState("");
  const [rddBandwidth, setRddBandwidth] = useState("");
  const [rddCutoffSource, setRddCutoffSource] = useState<"scan" | "user" | null>(null);
  const [rddCutoffRank, setRddCutoffRank] = useState<number | null>(null);
  const [rddBandwidthRule, setRddBandwidthRule] = useState<string | null>(null);
  const [rddScanMeta, setRddScanMeta] = useState<{
    scan_id: string;
    scan_timestamp: string;
    tested_cutoffs?: number;
    alpha?: number;
    min_side_n?: number;
    parameters?: Record<string, unknown>;
  } | null>(null);
  const [spatialMode, setSpatialMode] = useState<SpatialMode>("latlon");
  const [spatialLat, setSpatialLat] = useState("");
  const [spatialLon, setSpatialLon] = useState("");
  const [spatialK, setSpatialK] = useState("4");
  const [spatialEdgesJson, setSpatialEdgesJson] = useState("");
  const [dmlLearner, setDmlLearner] = useState("lasso_cv");
  const [dmlFolds, setDmlFolds] = useState("3");
  const [activeCheckpointId, setActiveCheckpointId] = useState<string | null>(null);
  const [checkpointRecords, setCheckpointRecords] = useState<CheckpointRecord[]>([]);
  const [activeBatchId, setActiveBatchId] = useState<string | null>(null);
  const [batchIntent, setBatchIntent] = useState<"exploratory" | "confirmatory">("exploratory");
  const [batchSpecsText, setBatchSpecsText] = useState("");
  const [batchNotice, setBatchNotice] = useState<string | null>(null);
  const [batchCompare, setBatchCompare] = useState<Record<string, unknown> | null>(null);
  const [modelGuide, setModelGuide] = useState<ModelGuideResponse | null>(null);
  const [catalogSummary, setCatalogSummary] = useState<string | null>(null);
  const [caseMatch, setCaseMatch] = useState<CaseMatchResponse | null>(null);
  const [ivSkillMarkdown, setIvSkillMarkdown] = useState<string | null>(null);
  const [designSkillMarkdown, setDesignSkillMarkdown] = useState<string | null>(null);
  const [rddScanNotice, setRddScanNotice] = useState<string | null>(null);
  const [rddCandidates, setRddCandidates] = useState<Array<Record<string, unknown>>>([]);
  const [aiSuggested, setAiSuggested] = useState<Record<string, boolean>>({});
  const [autofillHints, setAutofillHints] = useState<string[]>([]);
  const [inference, setInference] = useState<InferVariablesResponse | null>(null);
  const [recommendation, setRecommendation] = useState<ModelRecommendation | null>(null);
  const [recommendationNotice, setRecommendationNotice] = useState<string | null>(null);
  const [modelType, setModelType] = useState("OLS");
  const [runResult, setRunResult] = useState<RunModelResponse | null>(null);
  const [runNotice, setRunNotice] = useState<string | null>(null);
  const [identity, setIdentity] = useState<DatasetIdentity | null>(null);
  // 文件也用 ref 留一份：示例场景在同一段异步流程里刚设好文件就要算 hash / 存版本，
  // 此时 state 还是旧值，读 ref 才拿得到当前文件。
  const fileRef = useRef<File | null>(null);
  const [dictionary, setDictionary] = useState<VariableDictionary | null>(null);
  const [dictionaryNotice, setDictionaryNotice] = useState<string | null>(null);
  const [explanation, setExplanation] = useState<ModelExplanation | null>(null);
  const [explainLoading, setExplainLoading] = useState(false);
  const [runs, setRuns] = useState<ModelRunRecord[]>([]);
  const [activeVersionId, setActiveVersionId] = useState<string | null>(null);
  const [viewingVersionId, setViewingVersionId] = useState<string | null>(null);
  const [compareIds, setCompareIds] = useState<{ left: string; right: string } | null>(null);
  const [comparison, setComparison] = useState<ModelRunCompareResponse | null>(null);
  const [compareBusy, setCompareBusy] = useState(false);
  const [runSaveNotice, setRunSaveNotice] = useState<string | null>(null);
  const [chatInput, setChatInput] = useState("");
  const [chatSearch, setChatSearch] = useState("");
  const [chatHistoryOpen, setChatHistoryOpen] = useState(false);
  const [chatState, setChatState] = useState<ChatState>(() => loadChatState());
  const [pendingChatId, setPendingChatId] = useState<string | null>(null);
  const [report, setReport] = useState("");
  const [status, setStatus] = useState("就绪");
  const [busy, setBusy] = useState<BusyKey | null>(null);
  const [sampleStage, setSampleStage] = useState<SampleStage>("idle");
  const [activeStep, setActiveStep] = useState<number>(1);
  const [showReportPage, setShowReportPage] = useState(false);
  const [showGuideDrawer, setShowGuideDrawer] = useState(false);
  const [showWelcome, setShowWelcome] = useState(() => {
    try {
      if (localStorage.getItem(WELCOME_SEEN_KEY) === "1") return false;
      if (localStorage.getItem(SETUP_SKIP_KEY) === "1") return false;
      const settings = loadModelSettings();
      return !(settings.enabled && settings.baseUrl.trim() && settings.model.trim() && settings.apiKey.trim());
    } catch {
      return true;
    }
  });
  const [offlineDemoActive, setOfflineDemoActive] = useState(false);
  const [offlineDemoId, setOfflineDemoId] = useState<OfflineDemoId>("city-panel");
  const [stepTipDismissed, setStepTipDismissed] = useState(false);
  const [settingsSnapshot, setSettingsSnapshot] = useState<string | null>(null);
  const [viewingHistoryResult, setViewingHistoryResult] = useState(false);
  const [showChat, setShowChat] = useState(false);
  const [reportAiOpen, setReportAiOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [setupMode, setSetupMode] = useState(false);
  const [modelSettings, setModelSettings] = useState<ModelSettings>(() => loadModelSettings());
  const [settingsDraft, setSettingsDraft] = useState<ModelSettings>(() => loadModelSettings());
  const modelReady = missingModelSettings(modelSettings).length === 0;
  const [railWidths, setRailWidths] = useState<RailWidths>(() => loadRailWidths());
  const [panelHeights, setPanelHeights] = useState<PanelHeights>(() => loadPanelHeights());
  const [resizeEdge, setResizeEdge] = useState<ResizeEdge | null>(null);
  const [panelResizeKey, setPanelResizeKey] = useState<string | null>(null);
  const [confirmedCheckpoints, setConfirmedCheckpoints] = useState<string[]>([]);
  const workspaceRef = useRef<HTMLElement | null>(null);
  const resizeSessionRef = useRef<ResizeSession | null>(null);
  const panelResizeSessionRef = useRef<PanelResizeSession | null>(null);
  const chatLogRef = useRef<HTMLDivElement | null>(null);
  const chatHistoryRef = useRef<HTMLDivElement | null>(null);
  const questionInputRef = useRef<HTMLTextAreaElement | null>(null);
  const columnsInputRef = useRef<HTMLInputElement | null>(null);
  const dependentInputRef = useRef<HTMLSelectElement | null>(null);
  const independentInputRef = useRef<HTMLElement | null>(null);
  const chatInputRef = useRef<HTMLInputElement | null>(null);

  const columns = useMemo(() => splitList(columnsInput), [columnsInput]);
  const llmConfig = useMemo(() => toLLMConfig(modelSettings), [modelSettings]);
  const currentChat = useMemo(
    () => chatState.sessions.find((session) => session.id === chatState.activeId) ?? chatState.sessions[0],
    [chatState]
  );
  const chatHistory = currentChat?.messages ?? [];
  const workspaceStyle = {
    "--left-rail-width": `${railWidths.left}px`,
    "--right-rail-width": `${railWidths.right}px`,
    "--left-rail-min": `${MIN_LEFT_RAIL}px`,
    "--main-rail-min": `${MIN_MAIN_RAIL}px`,
    "--right-rail-min": `${MIN_RIGHT_RAIL}px`
  } as CSSProperties;
  const workspaceClassName = showReportPage ? "workspace workspace-focused" : "workspace";
  const isWorking = busy !== null;
  const filteredChatSessions = useMemo(() => {
    const keyword = chatSearch.trim().toLowerCase();
    return [...chatState.sessions]
      .sort((left, right) => right.updatedAt - left.updatedAt)
      .filter((session) => {
        if (!keyword) return true;
        const text = [session.title, ...session.messages.map((message) => message.content)].join("\n").toLowerCase();
        return text.includes(keyword);
      });
  }, [chatSearch, chatState.sessions]);
  const researchPath = useMemo(
    () =>
      buildResearchPath({
        profile,
        question,
        dependentVariable,
        independentVariables,
        entityColumn,
        timeColumn,
        modelType,
        recommendation,
      }),
    [dependentVariable, entityColumn, independentVariables, modelType, profile, question, recommendation, timeColumn]
  );
  const collaborationCheckpoints = useMemo(
    () =>
      buildCollaborationCheckpoints({
        profile,
        path: researchPath,
        question,
        dependentVariable,
        independentVariables,
        recommendation,
      }),
    [dependentVariable, independentVariables, profile, question, recommendation, researchPath]
  );

  const contextSummary = useMemo(() => {
    const parts: string[] = [];
    if (profile) parts.push(`已加载字段画像(${profile.columns?.length ?? 0}列)`);
    if (question.trim()) parts.push("已填写研究问题");
    if (dependentVariable) parts.push(`Y=${dependentVariable}`);
    if (independentVariables) parts.push(`X=${independentVariables}`);
    if (recommendation) parts.push("已生成模型推荐");
    if (runResult) parts.push("已有模型结果");
    if (report.trim()) parts.push("已有报告草稿");
    return parts.length > 0 ? `当前上下文：${parts.join("，")}` : "";
  }, [profile, question, dependentVariable, independentVariables, recommendation, runResult, report]);

  function workspaceRailSpace() {
    const node = workspaceRef.current;
    if (!node) return 0;

    const rect = node.getBoundingClientRect();
    const style = window.getComputedStyle(node);
    const padding = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
    return Math.max(0, rect.width - padding - COLUMN_RESIZER_WIDTH * 2);
  }

  function startColumnResize(edge: ResizeEdge, event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;

    event.preventDefault();
    resizeSessionRef.current = {
      edge,
      startX: event.clientX,
      left: railWidths.left,
      right: railWidths.right
    };
    setResizeEdge(edge);
    document.body.classList.add("resizing-columns");
  }

  function currentPanelHeight(rail: RailId, panelId: PanelId): number {
    return panelHeights[rail]?.[panelId] ?? defaultPanelHeight(rail, panelId);
  }

  function panelStyle(rail: RailId, panelId: PanelId): CSSProperties {
    return {
      "--panel-height": `${currentPanelHeight(rail, panelId)}px`,
      "--panel-min-height": `${panelMinHeight(panelId)}px`
    } as CSSProperties;
  }

  function workflowFlags() {
    return {
      profile: Boolean(profile),
      question: question.trim().length > 0,
      variables: variablesReady(dependentVariable, independentVariables),
      success: runSucceeded(runResult),
      report: report.trim().length > 0
    };
  }

  function showStep(step: number) {
    const gate = canEnterStep(step, workflowFlags(), { allowHistoryResult: viewingHistoryResult });
    if (!gate.ok) {
      setStatus(gate.reason || "请先完成上一步。");
      return;
    }
    setActiveStep(step);
    if (step === 1) setStatus(profile ? "正在查看导入数据。" : "先选择数据、示例或离线演示。");
    if (step === 2) setStatus("请确认研究问题、字段与变量。");
    if (step === 3) setStatus(recommendation ? "请确认分析方案并运行。" : "确认研究设定后将准备方案。");
    if (step === 4) setStatus(report.trim() ? "报告已生成，可查看或导出。" : "查看结果后可生成报告。");
  }

  function startPanelResize(rail: RailId, panelId: PanelId, event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;

    event.preventDefault();
    panelResizeSessionRef.current = {
      rail,
      panelId,
      startY: event.clientY,
      height: currentPanelHeight(rail, panelId)
    };
    setPanelResizeKey(`${rail}:${panelId}`);
    document.body.classList.add("resizing-panels");
  }

  function resetPanelRail(rail: RailId) {
    setPanelHeights((current) => ({
      ...current,
      [rail]: { ...(DEFAULT_PANEL_HEIGHTS[rail] as Partial<Record<PanelId, number>>) }
    }));
    setStatus("已恢复当前列的板块高度。");
  }

  function resetWorkspaceLayout() {
    setRailWidths(fitRailWidths(DEFAULT_RAIL_WIDTHS, workspaceRailSpace()));
    setStatus("已恢复默认列宽；当前步骤与分析内容未改动。");
  }

  function markWelcomeSeen() {
    try {
      localStorage.setItem(WELCOME_SEEN_KEY, "1");
    } catch {
      setStatus("无法记住首次选择，仍可继续使用工作台。");
    }
    setShowWelcome(false);
  }

  function handleWelcomeConfigure() {
    markWelcomeSeen();
    setSetupMode(false);
    setSettingsDraft({ ...loadModelSettings(), enabled: true });
    setSettingsOpen(true);
  }

  function handleWelcomeTry() {
    markWelcomeSeen();
    localStorage.setItem(SETUP_SKIP_KEY, "1");
    setStatus("已先进入体验。可随时从右上角配置 API，或使用离线演示。");
  }

  function currentSettingsKey() {
    return JSON.stringify({
      question: question.trim(),
      dependent: dependentVariable.trim(),
      independent: independentVariables.trim(),
      model: modelType,
      entity: entityColumn.trim(),
      time: timeColumn.trim(),
      cutoff: rddCutoff.trim(),
      bandwidth: rddBandwidth.trim()
    });
  }

  function settingsAreStale() {
    return Boolean(settingsSnapshot && settingsSnapshot !== currentSettingsKey() && runResult);
  }

  function enterOfflineDemo(id: OfflineDemoId = "city-panel") {
    const demoFile = createOfflineDemoFile(id);
    const demoProfile = buildOfflineDemoProfile(id);
    const scenario = applyOfflineDemoScenario(id);
    const option = OFFLINE_DEMO_OPTIONS.find((item) => item.id === id);
    fileRef.current = demoFile;
    setFile(demoFile);
    setProfile(demoProfile);
    setOfflineDemoActive(true);
    setOfflineDemoId(id);
    setViewingHistoryResult(false);
    setQuestion(scenario.question);
    setColumnsInput(scenario.columnsInput);
    setDependentVariable(scenario.dependentVariable);
    setIndependentVariables(scenario.independentVariables);
    setEntityColumn(scenario.entityColumn);
    setTimeColumn(scenario.timeColumn);
    setRunningVariable(scenario.runningVariable);
    setModelType(scenario.modelType);
    setDictionary(buildOfflineDemoDictionary(id));
    setRecommendation(null);
    setRunResult(null);
    setRunNotice(null);
    setExplanation(null);
    setReport("");
    setSettingsSnapshot(null);
    setActiveStep(1);
    setShowReportPage(false);
    setStatus(
      option
        ? `已载入示例「${option.theme}」· ${option.model}。点「继续」进入研究设定；演示结果不会写入真实历史。`
        : "已载入示例。点「继续」进入研究设定。"
    );
  }

  function exitOfflineDemo() {
    setOfflineDemoActive(false);
    setOfflineDemoId("city-panel");
    setSelectedFile(null);
    setStatus("已退出演示，请导入真实数据。");
  }

  useEffect(() => {
    let cancelled = false;
    let attempts = 0;
    let timer = 0;

    const ping = () => {
      getHealth()
        .then(() => {
          if (cancelled) return;
          setHealth("online");
          setBootMessage(null);
          attempts = 0;
          // 在线后仍低频巡检，避免 sidecar 中途挂掉后界面一直显示在线
          timer = window.setTimeout(ping, 8000);
        })
        .catch(() => {
          if (cancelled) return;
          attempts += 1;
          setHealth(attempts > 8 ? "offline" : "checking");
          setBootMessage(
            attempts > 8
              ? "本地服务未就绪，正在继续重试…若长时间如此请关掉所有小计窗口再开一次。"
              : "正在启动本地分析服务…"
          );
          const delay = attempts < 6 ? 400 : attempts < 20 ? 1000 : 2000;
          timer = window.setTimeout(ping, delay);
        });
    };

    ping();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    return window.workbench?.onSidecarStatus?.((payload) => {
      if (payload.ready) {
        setHealth("online");
        setBootMessage(null);
        setStatus(payload.message);
        void getHealth().then(() => setHealth("online")).catch(() => setHealth("offline"));
      } else {
        setBootMessage(payload.message);
      }
    });
  }, []);

  useEffect(() => {
    saveRailWidths(railWidths);
  }, [railWidths]);

  useEffect(() => {
    savePanelHeights(panelHeights);
  }, [panelHeights]);

  useEffect(() => {
    setConfirmedCheckpoints([]);
  }, [dependentVariable, entityColumn, independentVariables, instrumentVariable, profile, question, recommendation?.model, runningVariable, timeColumn, treatmentColumn]);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([fetchModelGuide(modelType), fetchModelCatalog()])
      .then(([guide, catalog]) => {
        if (cancelled) return;
        setModelGuide(guide.status === "ok" ? guide : null);
        setCatalogSummary(`模型目录：${catalog.executed_count} 个可估计 · ${catalog.planned_count} 个规划中`);
      })
      .catch(() => {
        if (!cancelled) {
          setModelGuide(null);
          setCatalogSummary(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [modelType]);

  useEffect(() => {
    const fitToWindow = () => {
      setRailWidths((current) => fitRailWidths(current, workspaceRailSpace()));
    };

    const moveResize = (event: PointerEvent) => {
      const session = resizeSessionRef.current;
      if (session) {
        const railSpace = workspaceRailSpace();
        const dx = event.clientX - session.startX;

        if (session.edge === "left") {
          const maxLeft = railSpace - session.right - MIN_MAIN_RAIL;
          setRailWidths((current) => ({
            ...current,
            left: clamp(session.left + dx, MIN_LEFT_RAIL, maxLeft)
          }));
          return;
        }

        const maxRight = railSpace - session.left - MIN_MAIN_RAIL;
        setRailWidths((current) => ({
          ...current,
          right: clamp(session.right - dx, MIN_RIGHT_RAIL, maxRight)
        }));
        return;
      }

      const panelSession = panelResizeSessionRef.current;
      if (!panelSession) return;

      const dy = event.clientY - panelSession.startY;
      const minHeight = panelMinHeight(panelSession.panelId);
      const nextHeight = clamp(panelSession.height + dy, minHeight, Math.max(minHeight, window.innerHeight * 1.6));

      setPanelHeights((current) => ({
        ...current,
        [panelSession.rail]: {
          ...current[panelSession.rail],
          [panelSession.panelId]: nextHeight
        }
      }));
    };

    const stopResize = () => {
      if (!resizeSessionRef.current && !panelResizeSessionRef.current) return;
      resizeSessionRef.current = null;
      panelResizeSessionRef.current = null;
      setResizeEdge(null);
      setPanelResizeKey(null);
      document.body.classList.remove("resizing-columns");
      document.body.classList.remove("resizing-panels");
    };

    window.addEventListener("pointermove", moveResize);
    window.addEventListener("pointerup", stopResize);
    window.addEventListener("pointercancel", stopResize);
    window.addEventListener("resize", fitToWindow);
    window.addEventListener("blur", stopResize);
    fitToWindow();

    return () => {
      window.removeEventListener("pointermove", moveResize);
      window.removeEventListener("pointerup", stopResize);
      window.removeEventListener("pointercancel", stopResize);
      window.removeEventListener("resize", fitToWindow);
      window.removeEventListener("blur", stopResize);
      document.body.classList.remove("resizing-columns");
      document.body.classList.remove("resizing-panels");
    };
  }, []);

  useEffect(() => {
    saveChatState(chatState);
  }, [chatState]);

  useEffect(() => {
    const node = chatLogRef.current;
    if (node) {
      node.scrollTop = node.scrollHeight;
    }
  }, [busy, currentChat?.id, chatHistory.length]);

  useEffect(() => {
    if (!chatHistoryOpen) return;

    const closeHistory = (event: MouseEvent) => {
      const target = event.target;
      if (target instanceof Node && !chatHistoryRef.current?.contains(target)) {
        setChatHistoryOpen(false);
      }
    };

    document.addEventListener("mousedown", closeHistory);
    return () => document.removeEventListener("mousedown", closeHistory);
  }, [chatHistoryOpen]);

  useEffect(() => {
    return window.workbench?.onOpenModelSettings?.(() => {
      setSetupMode(false);
      setSettingsDraft(loadModelSettings());
      setSettingsOpen(true);
    });
  }, []);

  /** 首次进入改由欢迎提示处理；不再强制弹出 API 表单。 */
  useEffect(() => {
    if (!showWelcome && modelReady) {
      setSetupMode(false);
    }
  }, [modelReady, showWelcome]);

  useEffect(() => {
    return window.workbench?.onDataFileSelected?.((payload) => {
      const next = new File([payload.data], payload.name, { type: dataFileType(payload.name) });
      setSelectedFile(next);
      setStatus(`已选择 ${payload.name}`);
    });
  }, []);

  function setVariablesFromInference(next: InferVariablesResponse, options?: { fromAi?: boolean }) {
    setInference(next);
    setDependentVariable(next.dependent_variable ?? "");
    setIndependentVariables(next.independent_variables.join(", "));
    setEntityColumn(next.entity_column ?? "");
    setTimeColumn(next.time_column ?? "");
    setTreatmentColumn(next.treatment_column ?? "");
    setRunningVariable(next.running_variable ?? "");
    setInstrumentVariable(next.instrument_variable ?? "");
    if (next.selection_column) setSelectionColumn(next.selection_column);
    if (next.policy_period != null && Number.isFinite(next.policy_period)) {
      setPolicyPeriod(String(next.policy_period));
    }
    if (next.quantile != null && Number.isFinite(next.quantile)) setQuantile(String(next.quantile));
    if (next.cutoff != null && Number.isFinite(next.cutoff)) {
      setRddCutoff(String(next.cutoff));
      setRddCutoffSource("user");
      setRddCutoffRank(null);
    }
    if (next.bandwidth != null && Number.isFinite(next.bandwidth)) {
      setRddBandwidth(String(next.bandwidth));
      setRddBandwidthRule("user");
    }
    if (options?.fromAi) {
      setAiSuggested({
        dependent: Boolean(next.dependent_variable),
        independent: next.independent_variables.length > 0,
        entity: Boolean(next.entity_column),
        time: Boolean(next.time_column),
        treatment: Boolean(next.treatment_column),
        running: Boolean(next.running_variable),
        instrument: Boolean(next.instrument_variable),
        selection: Boolean(next.selection_column),
        policyPeriod: next.policy_period != null,
        quantile: next.quantile != null,
        cutoff: next.cutoff != null,
        bandwidth: next.bandwidth != null
      });
    }
  }

  function requireResearchQuestion() {
    const text = question.trim();
    if (!text) {
      setStatus("请先填写研究问题。");
      return null;
    }
    return text;
  }

  function spatialWeights() {
    return buildSpatialWeights({
      mode: spatialMode,
      lat: spatialLat,
      lon: spatialLon,
      k: spatialK,
      edgesJson: spatialEdgesJson
    });
  }

  function buildRequest(researchQuestion: string): ModelRequest {
    const policyValue = policyPeriod.trim() === "" ? null : Number(policyPeriod);
    const quantileValue = quantile.trim() === "" ? null : Number(quantile);
    const cutoffValue = rddCutoff.trim() === "" ? null : Number(rddCutoff);
    const bandwidthValue = rddBandwidth.trim() === "" ? null : Number(rddBandwidth);
    const foldValue = dmlFolds.trim() === "" ? null : Number(dmlFolds);
    return {
      research_question: researchQuestion,
      columns,
      dependent_variable: dependentVariable.trim() || null,
      independent_variables: splitList(independentVariables),
      entity_column: entityColumn.trim() || null,
      time_column: timeColumn.trim() || null,
      treatment_column: treatmentColumn.trim() || null,
      running_variable: runningVariable.trim() || null,
      instrument_variable: instrumentVariable.trim() || null,
      selection_column: selectionColumn.trim() || null,
      policy_period: policyValue != null && Number.isFinite(policyValue) ? policyValue : null,
      quantile: quantileValue != null && Number.isFinite(quantileValue) ? quantileValue : null,
      cutoff: cutoffValue != null && Number.isFinite(cutoffValue) ? cutoffValue : null,
      bandwidth: bandwidthValue != null && Number.isFinite(bandwidthValue) ? bandwidthValue : null,
      spatial_weights: spatialWeights(),
      doubleml_learner: dmlLearner.trim() || null,
      doubleml_n_folds: foldValue != null && Number.isFinite(foldValue) ? foldValue : null,
      llm_config: llmConfig
    };
  }

  async function loadCheckpointList(datasetId: string) {
    try {
      const items = await listCheckpoints(datasetId);
      setCheckpointRecords(items);
    } catch {
      setCheckpointRecords([]);
    }
  }

  async function ensureCheckpoint(researchQuestion: string): Promise<string | null> {
    const identityNow = await ensureIdentity();
    if (!identityNow) return null;
    if (activeCheckpointId) {
      try {
        await getCheckpoint(identityNow.dataset_id, activeCheckpointId);
        return activeCheckpointId;
      } catch {
        setActiveCheckpointId(null);
      }
    }
    const checkpoint = await createCheckpoint({
      project_id: identityNow.dataset_id,
      dataset_id: identityNow.dataset_id,
      dataset_hash: identityNow.dataset_hash,
      dictionary_version: dictionary?.version,
      dictionary_snapshot: dictionary,
      research_question: researchQuestion,
      model_defaults: {
        model: modelType,
        dependent: dependentVariable.trim(),
        independent: splitList(independentVariables),
        entity: entityColumn.trim() || null,
        time: timeColumn.trim() || null,
        treatment: treatmentColumn.trim() || null,
        running: runningVariable.trim() || null,
        instrument: instrumentVariable.trim() || null,
        selection: selectionColumn.trim() || null,
        policy_period: policyPeriod.trim() === "" ? null : Number(policyPeriod),
        quantile: quantile.trim() === "" ? null : Number(quantile),
        cutoff: rddCutoff.trim() === "" ? null : Number(rddCutoff),
        bandwidth: rddBandwidth.trim() === "" ? null : Number(rddBandwidth),
        cutoff_source: rddCutoff.trim() === "" ? null : rddCutoffSource,
        cutoff_rank: rddCutoffSource === "scan" ? rddCutoffRank : null,
        bandwidth_rule: rddBandwidth.trim() === "" ? null : rddBandwidthRule,
        scan_id: rddCutoffSource === "scan" ? rddScanMeta?.scan_id ?? null : null,
        scan_timestamp: rddCutoffSource === "scan" ? rddScanMeta?.scan_timestamp ?? null : null,
        scan_parameters:
          rddCutoffSource === "scan" && rddScanMeta
            ? {
                alpha: rddScanMeta.alpha,
                min_side_n: rddScanMeta.min_side_n,
                tested_cutoffs: rddScanMeta.tested_cutoffs,
                ...(rddScanMeta.parameters ?? {})
              }
            : null
      }
    });
    setActiveCheckpointId(checkpoint.checkpoint_id);
    setCheckpointRecords((current) => [
      ...current.filter((item) => item.checkpoint_id !== checkpoint.checkpoint_id),
      checkpoint
    ]);
    return checkpoint.checkpoint_id;
  }

  async function restoreFreezeCheckpoint(checkpointId: string) {
    const identityNow = await ensureIdentity();
    if (!identityNow) {
      setStatus("请先选择数据文件。");
      return;
    }
    try {
      const checkpoint = await getCheckpoint(identityNow.dataset_id, checkpointId);
      setActiveCheckpointId(checkpoint.checkpoint_id);
      if (checkpoint.research_question?.trim()) setQuestion(checkpoint.research_question);
      if (checkpoint.dictionary_snapshot) {
        setDictionary(checkpoint.dictionary_snapshot);
        writeCachedDictionary(checkpoint.dictionary_snapshot);
      }
      const defaults = checkpoint.model_defaults ?? {};
      if (defaults.model) setModelType(String(defaults.model));
      if (defaults.dependent) setDependentVariable(String(defaults.dependent));
      if (Array.isArray(defaults.independent)) {
        setIndependentVariables((defaults.independent as string[]).join(", "));
      }
      if (defaults.entity) setEntityColumn(String(defaults.entity));
      if (defaults.time) setTimeColumn(String(defaults.time));
      if (defaults.treatment) setTreatmentColumn(String(defaults.treatment));
      if (defaults.running) setRunningVariable(String(defaults.running));
      if (defaults.instrument) setInstrumentVariable(String(defaults.instrument));
      if (defaults.selection) setSelectionColumn(String(defaults.selection));
      if (defaults.policy_period != null) setPolicyPeriod(String(defaults.policy_period));
      if (defaults.quantile != null) setQuantile(String(defaults.quantile));
      if (defaults.cutoff != null) setRddCutoff(String(defaults.cutoff));
      if (defaults.bandwidth != null) setRddBandwidth(String(defaults.bandwidth));
      const source = defaults.cutoff_source === "scan" || defaults.cutoff_source === "user"
        ? defaults.cutoff_source
        : defaults.cutoff != null
          ? "user"
          : null;
      setRddCutoffSource(source);
      setRddCutoffRank(
        source === "scan" && defaults.cutoff_rank != null && Number.isFinite(Number(defaults.cutoff_rank))
          ? Number(defaults.cutoff_rank)
          : null
      );
      setRddBandwidthRule(
        defaults.bandwidth_rule != null ? String(defaults.bandwidth_rule) : source === "user" ? "user" : null
      );
      if (source === "scan" && defaults.scan_id) {
        const params =
          defaults.scan_parameters && typeof defaults.scan_parameters === "object"
            ? (defaults.scan_parameters as Record<string, unknown>)
            : {};
        setRddScanMeta({
          scan_id: String(defaults.scan_id),
          scan_timestamp: defaults.scan_timestamp ? String(defaults.scan_timestamp) : "",
          tested_cutoffs:
            params.tested_cutoffs != null && Number.isFinite(Number(params.tested_cutoffs))
              ? Number(params.tested_cutoffs)
              : undefined,
          alpha:
            params.alpha != null && Number.isFinite(Number(params.alpha)) ? Number(params.alpha) : undefined,
          min_side_n:
            params.min_side_n != null && Number.isFinite(Number(params.min_side_n))
              ? Number(params.min_side_n)
              : undefined,
          parameters: params
        });
      } else {
        setRddScanMeta(null);
      }
      setViewingVersionId(null);
      setActiveStep(2);
      setStatus(`已恢复冻结点 ${checkpointId} 的工作区（字典与变量默认值）。`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "恢复冻结点失败。");
    }
  }

  function syncBatchSpecsTemplate() {
    const specs = defaultBatchSpecs({
      modelType,
      dependentVariable,
      independentVariables,
      entityColumn,
      timeColumn,
      treatmentColumn,
      runningVariable,
      instrumentVariable,
      spatialWeights: spatialWeights(),
      dmlLearner,
      dmlFolds,
      quantile,
      bandwidth: rddBandwidth
    });
    setBatchSpecsText(JSON.stringify(specs, null, 2));
  }

  async function runBatchExplore() {
    if (!file) {
      setBatchNotice("请先选择数据文件。");
      return;
    }
    const researchQuestion = requireResearchQuestion();
    if (!researchQuestion) return;
    const specs = parseBatchSpecs(batchSpecsText);
    if (!specs?.length) {
      setBatchNotice("批设定 JSON 无效或为空。");
      return;
    }
    setBusy("run");
    setBatchNotice(null);
    try {
      const checkpointId = await ensureCheckpoint(researchQuestion);
      if (!checkpointId) {
        setBatchNotice("无法创建冻结点。");
        return;
      }
      const batch = await submitBatch({ file, checkpoint_id: checkpointId, intent: batchIntent, specs });
      const batchId = String(batch.batch_id ?? "");
      setActiveBatchId(batchId || null);
      const n = Number(batch.spec_count || specs.length);
      setBatchNotice(
        `本批 ${n} 个设定、预期假阳性约 ${Number(batch.expected_false_positives ?? 0.05 * n).toFixed(2)}（intent=${batchIntent}）。状态：${String(batch.status)}；batch=${batchId || "—"}`
      );
      if (identity) await loadRuns(identity.dataset_id);
    } catch (error) {
      setBatchNotice(error instanceof Error ? error.message : "批运行失败。");
    } finally {
      setBusy(null);
    }
  }

  async function compareActiveBatch() {
    if (!activeBatchId) {
      setBatchNotice("还没有可对比的批运行。");
      return;
    }
    try {
      const compared = await compareBatch(activeBatchId, identity?.dataset_id);
      setBatchCompare(compared);
      setBatchNotice("批对比表已更新。");
    } catch (error) {
      setBatchNotice(error instanceof Error ? error.message : "批对比失败。");
    }
  }

  async function exportActiveBatch() {
    if (!activeBatchId) {
      setBatchNotice("还没有可导出的批运行。");
      return;
    }
    try {
      const exported = await exportBatch(activeBatchId, identity?.dataset_id);
      const anchor = document.createElement("a");
      anchor.href = URL.createObjectURL(
        new Blob([JSON.stringify(exported, null, 2)], { type: "application/json" })
      );
      anchor.download = `${activeBatchId}.json`;
      anchor.click();
      anchor.remove();
      setBatchNotice("批结果已导出 JSON。");
    } catch (error) {
      setBatchNotice(error instanceof Error ? error.message : "批导出失败。");
    }
  }

  async function rerunActiveCheckpoint() {
    if (!file) {
      setBatchNotice("请先选择数据文件。");
      return;
    }
    if (!activeCheckpointId) {
      setBatchNotice("请先运行模型或批跑以创建冻结点。");
      return;
    }
    const specs = parseBatchSpecs(batchSpecsText);
    if (!specs?.length) {
      setBatchNotice("批设定 JSON 无效或为空。");
      return;
    }
    setBusy("run");
    try {
      const batch = await rerunCheckpoint({
        checkpoint_id: activeCheckpointId,
        file,
        intent: batchIntent,
        specs
      });
      const batchId = String(batch.batch_id ?? "");
      setActiveBatchId(batchId || null);
      setBatchNotice(`已从冻结点 ${activeCheckpointId} 重跑批；batch=${batchId || "—"}`);
      if (identity) await loadRuns(identity.dataset_id);
    } catch (error) {
      setBatchNotice(error instanceof Error ? error.message : "冻结点重跑失败。");
    } finally {
      setBusy(null);
    }
  }

  async function refreshCaseMatch() {
    const researchQuestion = question.trim();
    if (!researchQuestion || columns.length === 0) return;
    try {
      const matched = await matchCases({
        research_question: researchQuestion,
        columns,
        model_id: modelType,
        structure_hints: {
          entity_column: entityColumn.trim() || null,
          time_column: timeColumn.trim() || null,
          treatment_column: treatmentColumn.trim() || null
        }
      });
      setCaseMatch(matched);
    } catch (error) {
      setCaseMatch({ status: "error", matches: [], message: error instanceof Error ? error.message : "案例匹配失败。" });
    }
  }

  function applyCaseMapping(payload?: unknown) {
    const mapping = mergeSuggestedMapping(
      caseMatch,
      typeof payload === "string" ? payload : undefined
    );
    const applied = applyCaseMappingPayload(
      (payload as Record<string, unknown> | null) ?? mapping,
      {
        setDependentVariable,
        setIndependentVariables,
        setEntityColumn,
        setTimeColumn,
        setTreatmentColumn,
        setRunningVariable,
        setInstrumentVariable,
        setSelectionColumn,
        setModelType
      }
    );
    if (applied) setStatus("已套用案例映射（仅变量角色，非真实估计结果）。");
  }

  async function scanRdd() {
    if (!file || !dependentVariable.trim()) {
      setRddScanNotice("请先填写被解释变量并选择数据。");
      return;
    }
    setRddScanNotice(null);
    setBusy("run");
    try {
      const bandwidth = rddBandwidth.trim() === "" ? null : Number(rddBandwidth);
      const scanCols = runningVariable.trim()
        ? [runningVariable.trim(), ...columns.filter((name) => name !== runningVariable.trim())]
        : columns;
      const result = await scanRddCandidates(
        file,
        dependentVariable.trim(),
        scanCols.slice(0, 20),
        0.05,
        20,
        bandwidth != null && Number.isFinite(bandwidth) ? bandwidth : null
      );
      const candidates = result.candidates ?? [];
      setRddCandidates(candidates);
      const stamp = new Date().toISOString();
      setRddScanMeta({
        scan_id: `rdd-scan-${stamp.replace(/[:.]/g, "-")}`,
        scan_timestamp: stamp,
        tested_cutoffs:
          result.tested_cutoffs != null && Number.isFinite(Number(result.tested_cutoffs))
            ? Number(result.tested_cutoffs)
            : undefined,
        alpha: result.alpha != null && Number.isFinite(Number(result.alpha)) ? Number(result.alpha) : 0.05,
        min_side_n:
          result.min_side_n != null && Number.isFinite(Number(result.min_side_n))
            ? Number(result.min_side_n)
            : 20,
        parameters:
          result.parameters && typeof result.parameters === "object"
            ? (result.parameters as Record<string, unknown>)
            : undefined
      });
      if (candidates.length > 0) {
        setRddScanNotice(
          result.message ||
            `扫描得到 ${candidates.length} 个候选断点。点「采用」后才会写入执行变量、cutoff 和带宽。`
        );
      } else {
        setRddScanNotice(result.message || "未发现");
      }
    } catch (error) {
      setRddScanNotice(error instanceof Error ? error.message : "断点扫描失败。");
    } finally {
      setBusy(null);
    }
  }

  function adoptRddCandidate(item: Record<string, unknown>, index: number) {
    const running = String(item.running_column ?? item.running ?? "");
    if (running) setRunningVariable(running);
    if (item.cutoff != null) setRddCutoff(String(item.cutoff));
    if (item.bandwidth != null) setRddBandwidth(String(item.bandwidth));
    setRddCutoffSource("scan");
    const rank =
      item.rank != null && Number.isFinite(Number(item.rank)) ? Number(item.rank) : index + 1;
    setRddCutoffRank(rank);
    setRddBandwidthRule(item.bandwidth_rule != null ? String(item.bandwidth_rule) : "0.5×SD");
    setStatus(`已采用扫描候选 #${rank}${running ? `（${running}）` : ""}。`);
  }

  function editRddCutoff(value: string) {
    setRddCutoff(value);
    setRddCutoffSource(value.trim() === "" ? null : "user");
    setRddCutoffRank(null);
  }

  function editRddBandwidth(value: string) {
    setRddBandwidth(value);
    setRddBandwidthRule(value.trim() === "" ? null : "user");
  }

  async function runIvSkill() {
    const researchQuestion = requireResearchQuestion();
    if (!researchQuestion) return;
    setBusy("chat");
    try {
      const result = await identifyIvSkill({
        research_question: researchQuestion,
        candidate_variables: columns,
        context: caseMatch?.llm_context ?? undefined
      });
      setIvSkillMarkdown(result.markdown || null);
    } catch (error) {
      setIvSkillMarkdown(error instanceof Error ? error.message : "IV skill 失败。");
    } finally {
      setBusy(null);
    }
  }

  async function runDesignSkill() {
    const researchQuestion = requireResearchQuestion();
    if (!researchQuestion) return;
    setBusy("chat");
    try {
      const runner =
        modelType === "RDD" || modelType === "Fuzzy RDD"
          ? identifyRddSkill
          : identifyDidSkill;
      const result = await runner({
        research_question: researchQuestion,
        candidate_variables: columns,
        context: caseMatch?.llm_context ?? undefined
      });
      setDesignSkillMarkdown(result.markdown ?? null);
    } catch (error) {
      setDesignSkillMarkdown(error instanceof Error ? error.message : "识别 skill 失败。");
    } finally {
      setBusy(null);
    }
  }

  async function runAutofill() {
    const researchQuestion = requireResearchQuestion();
    if (!researchQuestion || !requireColumns()) return;
    setBusy("infer");
    setAutofillHints([]);
    try {
      const matched = await matchCases({
        research_question: researchQuestion,
        columns,
        model_id: modelType
      });
      setCaseMatch(matched);
      const next = await inferVariables({
        research_question: researchQuestion,
        columns: inferenceColumns(),
        model_id: modelType,
        merge_case_match: Boolean(matched.matches?.length),
        llm_config: llmConfig
      });
      setVariablesFromInference(next, { fromAi: true });
      if (file && dependentVariable.trim() && (modelType === "RDD" || modelType === "Fuzzy RDD")) {
        try {
          const scan = await scanRddCandidates(file, dependentVariable.trim(), columns, 0.05, 20);
          if (scan.candidates?.length) {
            setRddCandidates(scan.candidates);
            setAutofillHints((current) => [
              ...current,
              "扫描到候选断点，请在模型页点「采用」后再估计。"
            ]);
          }
        } catch {
          // 自动填表失败时保持用户已填内容
        }
      }
      if (next.hints?.length) setAutofillHints((current) => [...current, ...next.hints!]);
      setStatus("已根据问题与案例映射自动填表，请核对。");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "自动填表失败。");
    } finally {
      setBusy(null);
    }
  }

  function updateModelSetting<K extends keyof ModelSettings>(key: K, value: ModelSettings[K]) {
    setSettingsDraft((current) => ({ ...current, [key]: value }));
  }

  function openModelSettings() {
    setSetupMode(false);
    setSettingsDraft(modelSettings);
    setSettingsOpen(true);
  }

  function saveModelSettings() {
    let next = normalizeModelSettings({ ...settingsDraft });
    const credentialMissing = [
      !next.baseUrl.trim() ? "请求地址" : "",
      !next.model.trim() ? "模型名称" : "",
      !next.apiKey.trim() ? "API Key" : ""
    ].filter(Boolean);
    if (setupMode && credentialMissing.length > 0) {
      setStatus(`请先补全：${credentialMissing.join("、")}。`);
      return;
    }
    if (setupMode || (next.baseUrl.trim() && next.model.trim() && next.apiKey.trim())) {
      next = { ...next, enabled: true };
    }
    setModelSettings(next);
    setSettingsDraft(next);
    saveStoredModelSettings(next);
    localStorage.removeItem(SETUP_SKIP_KEY);
    setSetupMode(false);
    setSettingsOpen(false);
    const preset = detectPreset(next);
    const tip =
      preset === "openai"
        ? `已按 OpenAI 保存（模型 ${next.model}）。`
        : preset === "anthropic"
          ? `已按 Anthropic 保存（模型 ${next.model}）。`
          : preset === "deepseek"
            ? `已按 DeepSeek 保存（模型 ${next.model}）。`
            : "模型 API 已就绪。";
    setStatus(next.enabled ? tip : "已切换为本地规则。");
  }

  function applyModelPreset(preset: ModelPreset) {
    setSettingsDraft((current) => applyPreset(current, preset));
  }

  function skipModelSetup() {
    localStorage.setItem(SETUP_SKIP_KEY, "1");
    setSetupMode(false);
    setSettingsOpen(false);
    setStatus("已跳过模型配置。字段解释与对话会退回本地规则，可随时在右上角补全 API。");
  }

  function resetModelSettings() {
    clearStoredModelSettings();
    setModelSettings(DEFAULT_MODEL_SETTINGS);
    setSettingsDraft(DEFAULT_MODEL_SETTINGS);
    setStatus("已恢复默认模型配置。");
  }

  function inferenceColumns() {
    if (profile) {
      return profile.columns.map((column) => ({
        name: column.name,
        dtype: column.dtype,
        sample_values: column.sample_values
      }));
    }
    return columns.map((name) => ({ name }));
  }

  function resetAnalysisForNewFile() {
    setProfile(null);
    setIdentity(null);
    setDictionary(null);
    setDictionaryNotice(null);
    setColumnsInput("");
    setDependentVariable("");
    setIndependentVariables("");
    setEntityColumn("");
    setTimeColumn("");
    setTreatmentColumn("");
    setRunningVariable("");
    setInstrumentVariable("");
    setSelectionColumn("");
    setPolicyPeriod("");
    setQuantile("");
    setRddCutoff("");
    setRddBandwidth("");
    setRddCutoffSource(null);
    setRddCutoffRank(null);
    setRddBandwidthRule(null);
    setRddScanMeta(null);
    setSpatialLat("");
    setSpatialLon("");
    setSpatialEdgesJson("");
    setActiveCheckpointId(null);
    setCheckpointRecords([]);
    setActiveBatchId(null);
    setBatchNotice(null);
    setBatchCompare(null);
    setBatchSpecsText("");
    setModelGuide(null);
    setCaseMatch(null);
    setIvSkillMarkdown(null);
    setDesignSkillMarkdown(null);
    setRddCandidates([]);
    setRddScanNotice(null);
    setRddCutoffSource(null);
    setRddCutoffRank(null);
    setRddBandwidthRule(null);
    setRddScanMeta(null);
    setAiSuggested({});
    setAutofillHints([]);
    setInference(null);
    setRecommendation(null);
    setRecommendationNotice(null);
    setModelType("OLS");
    setRunResult(null);
    setRunNotice(null);
    setExplanation(null);
    setRuns([]);
    setActiveVersionId(null);
    setViewingVersionId(null);
    setCompareIds(null);
    setComparison(null);
    setRunSaveNotice(null);
    setReport("");
    setSampleStage("idle");
    setActiveStep(1);
    setShowReportPage(false);
    setConfirmedCheckpoints([]);
  }

  function setSelectedFile(next: File | null) {
    fileRef.current = next;
    setFile(next);
    resetAnalysisForNewFile();
  }

  function requireColumns() {
    if (columns.length > 0) return true;
    const message = "请先选择数据文件并生成字段画像，或手动填写字段列表。";
    setStatus(message);
    return false;
  }

  function requireRunVariables() {
    const y = dependentVariable.trim();
    const xs = splitList(independentVariables);

    if (y && xs.length > 0) return true;

    const message = !y && xs.length === 0
      ? "请先填写被解释变量 Y 和解释变量 X。"
      : !y
        ? "请先填写被解释变量 Y。"
        : "请先填写至少一个解释变量 X。";

    setActiveStep(2);
    setRunNotice(message);
    setStatus(message);
    return false;
  }

  function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    const next = event.target.files?.[0] ?? null;
    setSelectedFile(next);
    setStatus(next ? `已选择 ${next.name}` : "就绪");
  }

  function updateQuestion(value: string) {
    setQuestion(value);
    setRecommendationNotice(null);
    setRunNotice(null);
  }

  function useCandidateQuestion(questionText: string) {
    setActiveStep(2);
    updateQuestion(questionText);
    setStatus("已采用候选研究问题。");
    window.setTimeout(() => questionInputRef.current?.focus(), 0);
  }

  function confirmRecommendation() {
    if (!recommendation) return;
    setConfirmedCheckpoints((current) => {
      const withoutRec = current.filter((id) => id !== "recommendation");
      return [...withoutRec, "recommendation"];
    });
    setStatus("已确认模型推荐。");
  }

  function toggleCheckpoint(id: string) {
    setConfirmedCheckpoints((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
    );
  }

  function focusCheckpointTarget(target: CheckpointTarget) {
    if (target === "question") {
      setActiveStep(1);
      window.setTimeout(() => questionInputRef.current?.focus(), 0);
      setStatus("请确认研究问题。");
      return;
    }

    if (target === "data") {
      setActiveStep(1);
      if (!file) {
        setStatus(SAMPLE_STATUS.needsData);
        return;
      }
      window.setTimeout(() => columnsInputRef.current?.focus(), 0);
      setStatus(profile ? "字段画像已生成，可以继续确认数据结构。" : "点击「生成字段画像」查看数据结构。");
      return;
    }

    if (target === "variables") {
      setActiveStep(2);
      window.setTimeout(() => {
        dependentInputRef.current?.focus();
      }, 0);
      setStatus("请确认变量设定。");
      return;
    }

    if (target === "recommendation") {
      setActiveStep(3);
      setStatus(recommendation ? "请检查模型推荐和识别策略。" : "点击「推荐模型」生成识别策略建议。");
      return;
    }

    setActiveStep(3);
    setStatus("请确认风险边界，必要时回到变量配置或继续向小计提问。");
  }

  async function loadProfile() {
    if (!file) {
      setStatus("请先选择一个数据文件。");
      return;
    }
    setBusy("profile");
    try {
      const next = await profileData(file);
      setProfile(next);
      setOfflineDemoActive(false);
      setColumnsInput(next.columns.map((column) => column.name).join(", "));
      setActiveStep(1);
      setStatus("字段画像已生成，正在自动填写含义…");
      await refreshDatasetContext(file);

      // 先用本地规则立刻填一版，避免空白表等 AI；再后台用模型润色。
      const identityNow = await ensureIdentity();
      if (!identityNow) {
        setStatus("字段画像已生成，但未能建立数据集标识。");
        return;
      }

      setBusy("dictionary");
      const quick = await inferVariableDict({
        research_question: question.trim(),
        dataset_id: identityNow.dataset_id,
        dataset_hash: identityNow.dataset_hash,
        columns: next.columns,
        existing: null,
        reuse_stored: false,
        llm_config: { enabled: false }
      });
      setDictionary(quick.dictionary);
      writeCachedDictionary(quick.dictionary);
      setDictionaryNotice("已先按列名自动填写，正在用你的模型补充更准确的含义…");

      if (modelReady) {
        const polished = await inferVariableDict({
          research_question: question.trim(),
          dataset_id: identityNow.dataset_id,
          dataset_hash: identityNow.dataset_hash,
          columns: next.columns,
          existing: quick.dictionary,
          reuse_stored: false,
          llm_config: llmConfig
        });
        setDictionary(polished.dictionary);
        writeCachedDictionary(polished.dictionary);
        setDictionaryNotice(
          polished.maas_error
            ? `模型润色未成功，已保留自动释义：${polished.maas_error}`
            : "AI 已填好各列含义，请核对不对的再改，然后点「确认无误」。"
        );
        setStatus("字段含义已自动填写，请核对。");
      } else {
        setDictionaryNotice("已按列名自动填写。配置 API 后可点「重新推断」让模型补充。");
        setStatus("字段画像已生成（本地自动释义）。");
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "字段画像生成失败。");
    } finally {
      setBusy(null);
    }
  }

  function applySampleState(sampleFile: File, sampleProfile: DataProfile) {
    fileRef.current = sampleFile;
    setFile(sampleFile);
    setProfile(sampleProfile);
    setOfflineDemoActive(false);
    void refreshDatasetContext(sampleFile);
    setQuestion(SAMPLE_SCENARIO.question);
    setColumnsInput(sampleProfile.columns.map((column) => column.name).join(", "));
    setDependentVariable(SAMPLE_SCENARIO.dependentVariable);
    setIndependentVariables(SAMPLE_SCENARIO.independentVariables);
    setEntityColumn(SAMPLE_SCENARIO.entityColumn);
    setTimeColumn(SAMPLE_SCENARIO.timeColumn);
    setTreatmentColumn("");
    setRunningVariable("");
    setInstrumentVariable("");
    setModelType(SAMPLE_SCENARIO.modelType);
    setInference(null);
    setRecommendation(null);
    setRecommendationNotice(null);
    setRunResult(null);
    setRunNotice(null);
    setExplanation(null);
    setReport("");
    setSampleStage("data");
  }

  /**
   * 示例演示专用：先按规则把变量字典推断出来，让画像、关系图、结果表一路都显示中文标签。
   * 失败不阻断演示，只是回到「没有字典」的原始列名状态。
   */
  async function prepareSampleDictionary(targetProfile: DataProfile, targetIdentity: DatasetIdentity) {
    try {
      const response = await inferVariableDict({
        research_question: SAMPLE_SCENARIO.question,
        dataset_id: targetIdentity.dataset_id,
        dataset_hash: targetIdentity.dataset_hash,
        columns: targetProfile.columns,
        existing: null,
        reuse_stored: false,
        llm_config: llmConfig
      });
      setDictionary(response.dictionary);
      writeCachedDictionary(response.dictionary);
      setDictionaryNotice(
        response.maas_error
          ? `示例字典已按本地规则生成：${response.maas_error}`
          : "示例变量字典已生成，可在「变量字典」里逐列核对。"
      );
    } catch {
      setDictionary(null);
    }
  }

  async function loadSampleScenario() {
    setBusy("sample");
    setActiveStep(1);
    setSampleStage("data");
    setOfflineDemoActive(false);
    setViewingHistoryResult(false);
    try {
      const [sampleFile, sampleProfile] = await Promise.all([loadSampleFile(), loadSampleProfile()]);
      applySampleState(sampleFile, sampleProfile);
      const sampleIdentity = await datasetIdentity(sampleFile);
      await prepareSampleDictionary(sampleProfile, sampleIdentity);
      setSampleStage("data");
      setStatus("示例已载入并预填建议。请点击「继续：明确研究问题」进入第 2 步；不会自动运行模型。");
    } catch (error) {
      setSampleStage("error");
      setStatus(error instanceof Error ? error.message : SAMPLE_STATUS.failed);
    } finally {
      setBusy(null);
    }
  }

  async function infer() {
    const researchQuestion = requireResearchQuestion();
    if (!researchQuestion) return;
    if (!requireColumns()) return;

    setBusy("infer");
    try {
      const next = await inferVariables({
        research_question: researchQuestion,
        columns: inferenceColumns(),
        llm_config: llmConfig
      });
      setVariablesFromInference(next);
      setStatus("变量识别完成。");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "变量识别失败。");
    } finally {
      setBusy(null);
    }
  }

  /**
   * 换了文件就重算 dataset_id / dataset_hash，并尝试恢复已保存的变量字典。
   * 字典服务端是权威，localStorage 只是首屏缓存。
   */
  async function refreshDatasetContext(nextFile: File | null) {
    if (!nextFile) {
      setIdentity(null);
      setDictionary(null);
      setDictionaryNotice(null);
      return;
    }
    try {
      const nextIdentity = await datasetIdentity(nextFile);
      setIdentity(nextIdentity);
      void loadRuns(nextIdentity.dataset_id);
      void loadCheckpointList(nextIdentity.dataset_id);
      const cached = readCachedDictionary(nextIdentity.dataset_id, nextIdentity.dataset_hash);
      setDictionary(cached);
      setDictionaryNotice(null);
      const stored = await getVariableDict(nextIdentity.dataset_id, nextIdentity.dataset_hash);
      if (stored) {
        setDictionary(stored);
        writeCachedDictionary(stored);
      }
    } catch (error) {
      setIdentity(null);
      setDictionary(null);
      setDictionaryNotice(error instanceof Error ? `变量字典读取失败：${error.message}` : "变量字典读取失败。");
    }
  }

  async function ensureIdentity(): Promise<DatasetIdentity | null> {
    if (identity) return identity;
    const currentFile = fileRef.current ?? file;
    if (!currentFile) return null;
    const next = await datasetIdentity(currentFile);
    setIdentity(next);
    return next;
  }

  async function inferDictionary(targetProfile?: DataProfile) {
    const source = targetProfile ?? profile;
    if (!source) {
      setDictionaryNotice("请先生成字段画像，再推断变量含义。");
      return;
    }
    const current = await ensureIdentity();
    if (!current) {
      setDictionaryNotice("请先选择数据文件。");
      return;
    }

    setBusy("dictionary");
    setDictionaryNotice(null);
    try {
      const response = await inferVariableDict({
        research_question: question.trim(),
        dataset_id: current.dataset_id,
        dataset_hash: current.dataset_hash,
        columns: source.columns,
        existing: dictionary,
        reuse_stored: false,
        llm_config: llmConfig
      });
      setDictionary(response.dictionary);
      writeCachedDictionary(response.dictionary);
      setDictionaryNotice(
        response.maas_error
          ? `已用本地规则生成：${response.maas_error}`
          : `字段含义已由${response.provider === "rules" ? "本地规则" : "你的模型"}生成，请逐列判断对不对，再点「全部确认」。`
      );
      setStatus("字段含义已生成，请核对。");
    } catch (error) {
      const message = error instanceof Error ? error.message : "变量字典生成失败。";
      setDictionaryNotice(message);
      setStatus(message);
    } finally {
      setBusy(null);
    }
  }

  async function previewDictionary(message: string): Promise<VariableDictPatchPreviewResponse | null> {
    if (!dictionary) return null;
    try {
      const response = await previewVariableDictPatch(message, dictionary, llmConfig);
      if (response.maas_error) {
        setDictionaryNotice(`仅用本地规则解析：${response.maas_error}`);
      }
      return response;
    } catch (error) {
      const text = error instanceof Error ? error.message : "解析修改失败。";
      setDictionaryNotice(text);
      return null;
    }
  }

  async function confirmDictionary(patches: VariableDictPatchItem[]): Promise<boolean> {
    if (!dictionary) return false;
    const current = await ensureIdentity();
    if (!current) return false;

    setBusy("dictionary");
    setDictionaryNotice(null);
    try {
      const response = await confirmVariableDict({
        dataset_id: current.dataset_id,
        dataset_hash: current.dataset_hash,
        patches,
        dictionary
      });
      setDictionary(response.dictionary);
      writeCachedDictionary(response.dictionary);
      setStatus("变量字典已更新并保存。");
      return true;
    } catch (error) {
      const text = error instanceof Error ? error.message : "变量字典保存失败。";
      setDictionaryNotice(text);
      setStatus(text);
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function loadRuns(datasetId: string) {
    try {
      const list = await listModelRuns(datasetId);
      setRuns(list);
    } catch {
      setRuns([]);
    }
  }

  /** 每次成功运行新建一个版本，绝不覆盖旧结果。 */
  async function saveRun(snapshot: {
    researchQuestion: string;
    model: string;
    config: ModelRunConfig;
    result: RunModelResponse;
    identity: DatasetIdentity;
  }): Promise<ModelRunRecord | null> {
    try {
      const record = await createModelRun({
        parent_id: activeVersionId,
        research_question: snapshot.researchQuestion,
        dataset_id: snapshot.identity.dataset_id,
        dataset_hash: snapshot.identity.dataset_hash,
        variable_dictionary_snapshot: dictionary,
        model: snapshot.model,
        config: snapshot.config,
        result: snapshot.result,
        diagnostics: profile
          ? { rows: profile.rows, columns_count: profile.columns_count }
          : null,
        ai_explanation: null,
        checkpoint_id: activeCheckpointId,
        batch_id: activeBatchId
      });
      setRuns((current) => [...current, record]);
      setActiveVersionId(record.version_id);
      setRunSaveNotice(`已保存为 ${record.version_id}。`);
      return record;
    } catch (error) {
      setRunSaveNotice(error instanceof Error ? `版本保存失败：${error.message}` : "版本保存失败。");
      return null;
    }
  }

  function openVersion(record: ModelRunRecord) {
    setViewingVersionId(record.version_id);
    setViewingHistoryResult(true);
    setOfflineDemoActive(false);
    setRunResult(record.result);
    setRunNotice(null);
    setExplanation(record.ai_explanation);
    setModelType(record.model);
    setDependentVariable(record.config.dependent_variable ?? "");
    setIndependentVariables(record.config.independent_variables.join(", "));
    setEntityColumn(record.config.entity_column ?? "");
    setTimeColumn(record.config.time_column ?? "");
    setTreatmentColumn(record.config.treatment_column ?? "");
    setRunningVariable(record.config.running_variable ?? "");
    setInstrumentVariable(record.config.instrument_variable ?? "");
    setActiveStep(4);
    setStatus(`正在查看 ${record.version_id}（历史结果可直接回看）。字典与数据仍按当前状态，不随快照回滚。`);
  }

  function continueFromVersion(record: ModelRunRecord) {
    setActiveVersionId(record.version_id);
    setViewingVersionId(null);
    setRunResult(record.result);
    setExplanation(record.ai_explanation);
    setModelType(record.model);
    setDependentVariable(record.config.dependent_variable ?? "");
    setIndependentVariables(record.config.independent_variables.join(", "));
    setEntityColumn(record.config.entity_column ?? "");
    setTimeColumn(record.config.time_column ?? "");
    setTreatmentColumn(record.config.treatment_column ?? "");
    setRunningVariable(record.config.running_variable ?? "");
    setInstrumentVariable(record.config.instrument_variable ?? "");
    setActiveStep(2);
    setStatus(
      `已载入 ${record.version_id} 的变量选择。你可以继续增删自变量，再运行；新结果会作为它的分叉保存。`
    );
  }

  async function compareVersions(leftId: string, rightId: string) {
    const current = await ensureIdentity();
    if (!current) {
      setStatus("请先选择数据文件。");
      return;
    }
    setCompareBusy(true);
    try {
      const result = await compareModelRuns(current.dataset_id, leftId, rightId);
      setCompareIds({ left: leftId, right: rightId });
      setComparison(result);
      setStatus(result.comparable ? "版本对比已生成。" : `两个版本不可比：${result.incomparable_reason ?? ""}`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "版本对比失败。");
    } finally {
      setCompareBusy(false);
    }
  }

  async function recommend() {
    const researchQuestion = requireResearchQuestion();
    if (!researchQuestion) {
      setRecommendationNotice("请先填写研究问题，再生成模型推荐。");
      return;
    }
    if (!requireColumns()) {
      setRecommendationNotice("请先补全字段列表，再生成模型推荐。");
      return;
    }

    setBusy("recommend");
    setRecommendationNotice(null);
    try {
      const next = await recommendModel(buildRequest(researchQuestion));
      setRecommendation(next);
      setModelType(next.model);
      void refreshCaseMatch();
      setStatus("模型推荐已生成。");
    } catch (error) {
      const message = error instanceof Error ? error.message : "模型推荐失败。";
      setRecommendationNotice(message);
      setStatus(message);
    } finally {
      setBusy(null);
    }
  }

  async function run() {
    if (!file) {
      const message = SAMPLE_STATUS.needsData;
      setRunNotice(message);
      setStatus(message);
      return;
    }
    const researchQuestion = requireResearchQuestion();
    if (!researchQuestion) {
      setRunNotice("请先填写研究问题，再运行模型。");
      return;
    }
    if (!requireRunVariables()) return;

    // 设定/模型变更后横幅会提示「重新确认并运行」；点运行本身即确认，不再强制跳回第 2 步。

    if (offlineDemoActive) {
      if (!offlineDemoSupportedModel(modelType, offlineDemoId)) {
        setRunNotice("当前离线演示包不支持此模型，请切换到推荐模型或退出演示。");
        setStatus("当前离线演示包不支持此模型。");
        return;
      }
      const next = buildOfflineDemoRun(modelType, splitList(independentVariables), offlineDemoId);
      setRunResult(next);
      setRunNotice(OFFLINE_DEMO_WARNING);
      setRecommendation((current) => current ?? buildOfflineDemoRecommendation(offlineDemoId));
      setExplanation(null);
      setReport("");
      setViewingHistoryResult(false);
      setSettingsSnapshot(currentSettingsKey());
      setActiveStep(4);
      setStatus("模拟运行完成，未写入真实历史。");
      return;
    }

    setBusy("run");
    setRunNotice(null);
    try {
      const checkpointId = await ensureCheckpoint(researchQuestion);
      if (!checkpointId) {
        setRunNotice("无法创建跑前冻结点。");
        return;
      }
      const next = await runModel(file, buildRequest(researchQuestion), modelType);
      setRunResult(next);
      setViewingVersionId(null);
      setStatus(next.success ? "模型运行完成。" : next.error ?? "模型运行已停止。");
      if (next.success) {
        setSettingsSnapshot(currentSettingsKey());
        setViewingHistoryResult(false);
        setActiveStep(4);
        const current = await ensureIdentity();
        let versionId: string | null = null;
        if (current) {
          const record = await saveRun({
            researchQuestion,
            model: next.model_type,
            config: {
              dependent_variable: dependentVariable.trim(),
              independent_variables: splitList(independentVariables),
              entity_column: entityColumn.trim() || null,
              time_column: timeColumn.trim() || null,
              treatment_column: treatmentColumn.trim() || null,
              running_variable: runningVariable.trim() || null,
              instrument_variable: instrumentVariable.trim() || null
            },
            result: next,
            identity: current
          });
          versionId = record?.version_id ?? null;
        }
        void requestExplanation(next, researchQuestion, undefined, versionId);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "模型运行失败。";
      setRunNotice(message);
      setStatus(message);
    } finally {
      setBusy(null);
    }
  }

  /**
   * 生成结构化解读。数字全部来自本次 RunModelResponse，模型输出由后端校验；
   * 失败时后端仍返回 200 + fallback 文案，这里照常展示。
   */
  async function requestExplanation(
    result: RunModelResponse,
    researchQuestion: string,
    variables?: { dependent: string; independent: string[] },
    versionId?: string | null
  ) {
    if (!result.success || !result.results) return;
    const dependent = variables?.dependent ?? dependentVariable.trim();
    const independent = variables?.independent ?? splitList(independentVariables);
    if (!dependent || independent.length === 0) return;

    // 约定：解释变量输入框的第一项是核心 X，其余都是控制变量。
    // 与「先看核心系数、控制变量只看符号与显著性」的教学口径一致。
    const coreVariable = independent[0];
    const controlColumns = independent.slice(1);

    setExplainLoading(true);
    setExplanation(null);
    try {
      const next = await explainModel({
        research_question: researchQuestion,
        model: result.model_type,
        variables: {
          dependent: { column: dependent, label: displayName(dependent, dictionary) },
          independent: [{ column: coreVariable, label: displayName(coreVariable, dictionary) }],
          controls: controlColumns.map((column) => displayName(column, dictionary))
        },
        model_results: result.results,
        diagnostics: null,
        llm_config: llmConfig
      });
      setExplanation(next);
      if (versionId) {
        const current = identity ?? (await ensureIdentity());
        if (current) {
          try {
            const updated = await updateModelRunExplanation(current.dataset_id, versionId, next);
            setRuns((list) => list.map((item) => (item.version_id === updated.version_id ? updated : item)));
          } catch {
            // 解读已经展示，写不进版本不阻断主流程
          }
        }
      }
      if (next.status !== "completed") {
        setStatus(next.error ? `已生成本地基础解读：${next.error}` : "已生成本地基础解读。");
      } else {
        setStatus("结构化解读已生成。");
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "解读生成失败。");
    } finally {
      setExplainLoading(false);
    }
  }

  function saveChatMessages(sessionId: string, messages: ChatMessage[]) {
    setChatState((current) => updateChatMessages(current, sessionId, messages));
  }

  function newChat() {
    if (currentChat && currentChat.messages.length === 0) {
      setChatInput("");
      setChatSearch("");
      setChatHistoryOpen(false);
      setChatState((current) => ({ ...current, activeId: currentChat.id }));
      setStatus("已切换到空白会话。");
      return;
    }

    const session = createChatSession();
    setChatInput("");
    setChatSearch("");
    setChatHistoryOpen(false);
    setChatState((current) => ({
      sessions: [session, ...current.sessions],
      activeId: session.id
    }));
    setStatus("已新建会话。");
  }

  function openChat(sessionId: string) {
    setChatInput("");
    setChatHistoryOpen(false);
    setChatState((current) => ({ ...current, activeId: sessionId }));
    setStatus("已打开历史会话。");
  }

  function valueAsText(value: ChatAction["value"]): string {
    if (Array.isArray(value)) return value.join(", ");
    if (value == null) return "";
    return String(value);
  }

  async function confirmDictionaryAllFromChat() {
    if (!dictionary || !profile) return;
    const patches = profile.columns.map((column) => {
      const entry = dictionary.entries?.[column.name];
      return {
        column: column.name,
        before: {
          label: entry?.label ?? null,
          description: entry?.description ?? null,
          type: entry?.type ?? "unknown",
          unit: entry?.unit ?? null,
          value_labels: entry?.value_labels ?? {}
        },
        after: {},
        op: "confirm" as const
      };
    });
    await confirmDictionary(patches);
  }

  async function applyChatActions(actions: ChatAction[]) {
    if (!actions.length) return;
    const summary = actionSummary(actions);
    for (const action of actions) {
      switch (action.type) {
        case "set_question":
          updateQuestion(valueAsText(action.value));
          break;
        case "set_dependent":
          setDependentVariable(valueAsText(action.value));
          break;
        case "set_independent":
          setIndependentVariables(valueAsText(action.value));
          break;
        case "set_entity":
          setEntityColumn(valueAsText(action.value));
          break;
        case "set_time":
          setTimeColumn(valueAsText(action.value));
          break;
        case "set_treatment":
          setTreatmentColumn(valueAsText(action.value));
          break;
        case "set_running":
          setRunningVariable(valueAsText(action.value));
          break;
        case "set_instrument":
          setInstrumentVariable(valueAsText(action.value));
          break;
        case "set_selection":
          setSelectionColumn(valueAsText(action.value));
          break;
        case "set_policy_period":
          setPolicyPeriod(valueAsText(action.value));
          break;
        case "set_quantile":
          setQuantile(valueAsText(action.value));
          break;
        case "set_cutoff":
          editRddCutoff(valueAsText(action.value));
          break;
        case "set_bandwidth":
          editRddBandwidth(valueAsText(action.value));
          break;
        case "match_cases":
          await refreshCaseMatch();
          break;
        case "set_model": {
          const nextModel = valueAsText(action.value);
          if (MODEL_OPTIONS.some((item) => item.value === nextModel)) {
            setModelType(nextModel);
          }
          break;
        }
        case "goto_step": {
          const step = action.step ?? Number(action.value);
          if (step >= 1 && step <= 4) setActiveStep(step);
          break;
        }
        case "open_settings":
          openModelSettings();
          break;
        case "run_profile":
          await loadProfile();
          break;
        case "infer_dictionary":
          await inferDictionary();
          break;
        case "infer_variables":
          await infer();
          break;
        case "recommend_model":
          await recommend();
          break;
        case "run_model":
          await run();
          break;
        case "confirm_dictionary":
          await confirmDictionaryAllFromChat();
          break;
        default:
          break;
      }
    }
    if (summary) {
      setStatus(`小计已执行：${summary}。`);
    }
  }

  async function sendChat() {
    const message = chatInput.trim();
    if (!message || !currentChat) return;

    const missing = missingModelSettings(modelSettings);
    if (missing.length > 0) {
      setSetupMode(true);
      setSettingsDraft({ ...modelSettings, enabled: true });
      setSettingsOpen(true);
      setStatus(`请先补全模型 API：${missing.join("、")}。`);
      return;
    }

    const context = buildChatContext({
      columns,
      profile,
      path: researchPath,
      recommendation,
      modelType,
      runResult,
      dependentVariable,
      independentVariables,
      entityColumn,
      timeColumn,
      matchedCases: caseMatch?.matches ?? [],
      researchQuestion: question,
      projectMemory: buildProjectMemory({
        dictionary,
        runs,
        activeVersionId,
        activeCheckpointId,
        activeBatchId,
        runResult
      }),
      missingChecks: clientMissingChecks(recommendation, runResult)
    });
    const visibleHistory = [...chatHistory, { role: "user" as const, content: message }];
    const sessionId = currentChat.id;
    saveChatMessages(sessionId, visibleHistory);
    setChatInput("");
    setPendingChatId(sessionId);
    setBusy("chat");
    try {
      const response = await chat(message, chatHistory.slice(-8), context, llmConfig);
      const actions = normalizeActions(response.actions);
      const replyText =
        actions.length > 0
          ? `${response.reply}\n\n> 已安排操作：${actionSummary(actions)}`
          : response.reply;
      saveChatMessages(sessionId, [...visibleHistory, { role: "assistant", content: replyText }]);
      setStatus(
        response.maas_error
          ? `回答来源：${providerLabel(response.provider)}。${response.maas_error}`
          : `回答来源：${providerLabel(response.provider)}。`
      );
      setBusy(null);
      setPendingChatId(null);
      if (actions.length > 0) {
        await applyChatActions(actions);
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "问答失败。");
      setPendingChatId(null);
      setBusy(null);
    }
  }

  async function makeReport() {
    const researchQuestion = requireResearchQuestion();
    if (!researchQuestion) return;
    if (!runSucceeded(runResult)) {
      setStatus("请先成功运行模型后再生成报告。");
      return;
    }

    if (offlineDemoActive) {
      const markdown = buildOfflineDemoReport(
        researchQuestion,
        dependentVariable.trim(),
        splitList(independentVariables),
        modelType,
        offlineDemoId
      );
      setReport(markdown);
      setShowReportPage(true);
      setActiveStep(4);
      setStatus("离线演示报告已生成（非实证结论）。");
      return;
    }

    setBusy("report");
    try {
      const notes = buildReportNotes({
        profile,
        path: researchPath,
        recommendation,
        inferenceReasoning: inference?.reasoning
      });
      const response = await generateReport(researchQuestion, modelType, runResult?.results ?? null, notes, llmConfig);
      setReport(response.markdown);
      setShowReportPage(true);
      setActiveStep(4);
      setStatus("报告已生成。");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "报告生成失败。");
    } finally {
      setBusy(null);
    }
  }

  async function exportReportMd() {
    const message = await saveReportMarkdown(report, question);
    if (message) setStatus(message);
  }

  async function exportReportPdf() {
    const message = await saveReportPdf(report, question);
    if (message) setStatus(message);
  }

  async function exportReportWord() {
    const researchQuestion = requireResearchQuestion();
    if (!researchQuestion) return;
    const notes = buildReportNotes({
      profile,
      path: researchPath,
      recommendation,
      inferenceReasoning: inference?.reasoning
    });
    const message = await saveReportDocx(researchQuestion, () =>
      exportReportDocx({
        research_question: researchQuestion,
        model_type: modelType,
        model_results: runResult?.results ?? null,
        inference_notes: notes,
        diagnostics: runResult?.diagnostics ?? null,
        warnings: runResult?.warnings ?? []
      })
    );
    if (message) setStatus(message);
  }


  async function confirmResearchSettings() {
    if (!profile) {
      setStatus("请先导入并读取数据。");
      return;
    }
    if (!question.trim() || !variablesReady(dependentVariable, independentVariables)) {
      setStatus("请先填写研究问题与 Y / X。");
      return;
    }
    setBusy("recommend");
    try {
      if (offlineDemoActive) {
        const next = buildOfflineDemoRecommendation(offlineDemoId);
        setRecommendation(next);
        setModelType(next.model);
        setRunResult(null);
        setReport("");
        setExplanation(null);
        setSettingsSnapshot(currentSettingsKey());
        setActiveStep(3);
        setStatus("离线演示方案已准备，可确认并运行。");
        return;
      }
      await recommend();
      setRunResult(null);
      setReport("");
      setExplanation(null);
      setSettingsSnapshot(currentSettingsKey());
      setActiveStep(3);
      setStatus("研究设定已确认，请核对方案后运行。");
    } finally {
      setBusy(null);
    }
  }

  async function handlePrimaryWorkflowAction() {
    const action = primaryActionForStep(activeStep, workflowFlags());
    if (action.disabled || isWorking) {
      setStatus(action.disabled ? "请先补全当前步骤所需内容。" : "请等待当前操作完成。");
      return;
    }
    if (activeStep === 1) {
      if (!profile) {
        if (offlineDemoActive) {
          setProfile(buildOfflineDemoProfile(offlineDemoId));
          setStatus("离线画像已就绪，可继续。");
          return;
        }
        await loadProfile();
        return;
      }
      showStep(2);
      return;
    }
    if (activeStep === 2) {
      await confirmResearchSettings();
      return;
    }
    if (activeStep === 3) {
      await run();
      return;
    }
    if (report.trim()) {
      setShowReportPage(true);
      return;
    }
    await makeReport();
  }

  function stepTipText() {
    if (activeStep === 1) return "导入数据：官方示例只预填；离线演示可点开列表选择不同场景。";
    if (activeStep === 2) return "研究设定：核对问题与 Y / X，确认后准备方案。";
    if (activeStep === 3) return "选模型：核对参数后运行；成功才进入结果。";
    return "看结果：阅读系数与风险，需要时再生成报告。";
  }

  return (
    <main className="shell">
      <header className="topbar">
        <div className="topbar-left">
          <div>
            <p className="eyebrow">计量建模小计 · v0.10.17</p>
            <h1>研究工作台</h1>
          </div>
        </div>
        <div className="topbar-actions">
          <div className="status-strip">
            <span className={`health health-${health}`} />
            <span>{health === "online" ? "后端服务在线" : health === "offline" ? "后端服务离线" : "正在检查后端"}</span>
            <span className={`model-badge ${modelSettings.enabled ? "model-badge-on" : ""}`}>
              {modelSettings.enabled ? modelSettings.model || "自定义模型" : "本地规则"}
            </span>
            <span className="status-text">{status}</span>
          </div>
          <button
            className="topbar-tool-button"
            type="button"
            onClick={resetWorkspaceLayout}
            title="仅恢复默认列宽，不改变当前步骤和分析内容"
          >
            <RotateCcw size={16} />
            <span>恢复列宽</span>
          </button>
          <button
            className={`icon-button settings-button ${modelSettings.enabled ? "settings-active" : ""}`}
            type="button"
            onClick={openModelSettings}
            title="模型设置"
            aria-label="模型设置"
          >
            <Settings size={18} />
          </button>
        </div>
      </header>

      {showWelcome ? (
        <FirstLaunchPrompt onConfigure={handleWelcomeConfigure} onTry={handleWelcomeTry} />
      ) : null}

      {offlineDemoActive ? (
        <div className="offline-demo-banner" role="status">
          <strong>离线演示</strong>
          <span>{OFFLINE_DEMO_WARNING} 字段关系网络可看；高级检验与批跑未模拟。</span>
          <button className="secondary" type="button" onClick={exitOfflineDemo}>
            退出演示
          </button>
        </div>
      ) : null}

      {settingsOpen ? (
        <SettingsDialog
          settings={settingsDraft}
          setupMode={setupMode}
          onChange={updateModelSetting}
          onApplyPreset={applyModelPreset}
          onSave={saveModelSettings}
          onReset={resetModelSettings}
          onSkip={skipModelSetup}
          onClose={() => {
            if (setupMode) return;
            setSettingsOpen(false);
          }}
        />
      ) : null}

      {bootMessage && health !== "online" ? (
        <div className="boot-banner" role="status">
          <span className="boot-spinner" aria-hidden="true" />
          <strong>{bootMessage}</strong>
          <span>窗口已打开，本地分析服务正在后台启动。</span>
        </div>
      ) : null}

      <section className={workspaceClassName} ref={workspaceRef} style={workspaceStyle}>
        {showReportPage ? (
          <div className="report-page">
            <div className="report-page-topbar">
              <button className="secondary" type="button" onClick={() => setShowReportPage(false)} title="返回工作台">
                <ArrowLeft size={16} />
                <span>返回工作台</span>
              </button>
              <h2>分析报告</h2>
              <div className="report-actions report-actions-row">
                <button type="button" onClick={makeReport} disabled={isWorking}>
                  <RefreshCw size={16} />
                  <span>生成/刷新</span>
                </button>
                <button className="secondary" type="button" onClick={exportReportMd} disabled={!report.trim()}>
                  <Download size={16} />
                  <span>MD</span>
                </button>
                <button className="secondary" type="button" onClick={exportReportPdf} disabled={!report.trim()}>
                  <Download size={16} />
                  <span>PDF</span>
                </button>
                <button className="secondary" type="button" onClick={() => void exportReportWord()} disabled={!report.trim() && !runResult}>
                  <Download size={16} />
                  <span>Word</span>
                </button>
              </div>
            </div>
            <div className="report-page-body">
              <aside className="report-outline">
                <h3>报告目录</h3>
                {report.trim() ? (
                  <nav>
                    {report.split("\n").filter((line) => /^#{1,4}\s/.test(line)).map((line, i) => {
                      const level = line.match(/^(#{1,4})\s/)?.[1]?.length ?? 1;
                      const title = line.replace(/^#{1,4}\s/, "");
                      const slug = title.replace(/[^一-龥a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase();
                      return (
                        <a key={i} style={{ paddingLeft: (level - 1) * 12 }} href={`#report-h-${slug}`} onClick={(e) => {
                          e.preventDefault();
                          const el = document.getElementById(`report-h-${slug}`);
                          if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
                        }}>
                          <span>{i + 1}</span>
                          {title}
                        </a>
                      );
                    })}
                  </nav>
                ) : (
                  <div className="report-outline-empty">尚未生成报告。</div>
                )}
              </aside>
              <section className="report-preview-pane">
                {report.trim() ? (
                  <article className="report-document">
                    <header className="report-document-masthead">
                      <p>Econometrics Agent Workbench</p>
                      <strong>计量分析报告</strong>
                      <span>自动整理 · 可导出 Markdown / PDF / Word</span>
                    </header>
                    <MarkdownBody value={report} className="report report-rendered chat-markdown" />
                    <footer className="report-document-foot">
                      本页为工作台预览样式；导出文件将保留 Markdown 结构与表格。
                    </footer>
                  </article>
                ) : (
                  <div className="report report-empty">尚未生成报告。点击上方「生成/刷新」开始。</div>
                )}
              </section>
              <aside className="report-ai-tools" style={reportAiOpen ? { flex: 1 } : undefined}>
                <h3>AI 辅助润色</h3>
                {reportAiOpen ? (
                  <div className="report-chat-embedded" style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0, gap: 8 }}>
                    <div className="chat-tools">
                      <button className="secondary chat-new-button" type="button" onClick={newChat} title="新建会话">
                        <Plus size={15} />
                        <span>新会话</span>
                      </button>
                      <button className="secondary" type="button" onClick={() => setReportAiOpen(false)} title="收起对话">
                        <Minimize2 size={15} />
                        <span>收起</span>
                      </button>
                    </div>
                    <div className="chat-log" ref={chatLogRef} style={{ flex: "1 1 0", minHeight: 120 }}>
                      {chatHistory.length === 0 ? <div className="empty">在这里和小计讨论报告润色。</div> : null}
                      {chatHistory.map((item, index) => (
                        <div className={`chat-item chat-${item.role}`} key={`${item.role}-${index}`}>
                          <strong>{item.role === "user" ? "我" : "小计"}</strong>
                          <ChatMessageBody message={item} />
                        </div>
                      ))}
                      {busy === "chat" && pendingChatId === currentChat?.id ? <ThinkingMessage /> : null}
                    </div>
                    <div className="send-row" style={{ marginTop: 0 }}>
                      <input
                        ref={chatInputRef}
                        className="chat-input"
                        value={chatInput}
                        placeholder="输入润色指令..."
                        onChange={(event) => setChatInput(event.target.value)}
                        onKeyDown={(event) => event.key === "Enter" && sendChat()}
                      />
                      <button type="button" onClick={sendChat} disabled={busy === "chat"} title="发送">
                        <Send size={16} />
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    {report.trim() ? (
                      <>
                        <p className="report-ai-head">选择报告段落后，可以在这里让 AI 帮你润色表达、调整结构或补充说明。</p>
                        <button className="secondary wide" type="button" onClick={() => setReportAiOpen(true)}>
                          <MessageSquare size={16} />
                          <span>打开小计对话润色</span>
                        </button>
                      </>
                    ) : (
                      <p className="report-ai-head">生成报告后可以使用 AI 辅助润色。</p>
                    )}
                  </>
                )}
              </aside>
            </div>
          </div>
        ) : (
          <>
            <aside className="rail rail-left">
              <Panel title="数据" icon={<Database size={17} />} style={panelStyle("left", "data")}>
                <div className="file-row">
                  <label className="file-button" title="选择数据文件">
                    <FileUp size={16} />
                    <span>选择</span>
                    <input type="file" accept=".csv,.xlsx,.xls" onChange={onFileChange} />
                  </label>
                  <SampleDemoMenu disabled={isWorking} onSelect={enterOfflineDemo} />
                </div>
                <div className="filename">{file?.name ?? "尚未选择文件"}</div>
                <SampleScenarioBrief profile={profile} stage={sampleStage} />
                <DataQualityBrief profile={profile} />
                <button className="wide" type="button" onClick={loadProfile} disabled={!file || isWorking || health !== "online"}>
                  <RefreshCw size={16} />
                  <span>{busy === "profile" || busy === "dictionary" ? "处理中…" : "生成字段画像"}</span>
                </button>
              </Panel>
              <PanelResizeHandle
                active={panelResizeKey === "left:data"}
                label="调整数据板块高度"
                onPointerDown={(event) => startPanelResize("left", "data", event)}
                onDoubleClick={() => resetPanelRail("left")}
              />
              <details
                className="progressive-section"
                ref={(node) => {
                  if (node && node.dataset.defaultOpened !== "1") {
                    node.open = true;
                    node.dataset.defaultOpened = "1";
                  }
                }}
              >
                <summary>版本历史（默认可折叠）</summary>
                <Panel title="版本历史" icon={<History size={17} />}>
                  <ModelRunHistory
                    runs={runs}
                    checkpoints={checkpointRecords}
                    activeVersionId={activeVersionId}
                    viewingVersionId={viewingVersionId}
                    dictionary={dictionary}
                    busy={compareBusy}
                    notice={runSaveNotice}
                    onOpen={openVersion}
                    onContinue={continueFromVersion}
                    onCompare={compareVersions}
                    onRestoreCheckpoint={(checkpointId) => void restoreFreezeCheckpoint(checkpointId)}
                    showMinimap
                    compact
                  />
                </Panel>
              </details>
            </aside>

            <ColumnResizeHandle
              active={resizeEdge === "left"}
              label="拖动调整左侧宽度"
              onPointerDown={(event) => startColumnResize("left", event)}
            />

            <section className="rail rail-main">
              <div className="workspace-frame">
              <AnalysisFlow
                activeStep={activeStep}
                profile={profile}
                question={question}
                dependentVariable={dependentVariable}
                independentVariables={independentVariables}
                recommendation={recommendation}
                runResult={runResult}
                onShowStep={showStep}
                onRun={run}
                onMakeReport={makeReport}
                isWorking={isWorking}
                file={file}
              />
              {!stepTipDismissed ? (
                <div className="step-tip">
                  <span>{stepTipText()}</span>
                  <button type="button" className="secondary" onClick={() => setStepTipDismissed(true)}>
                    关闭提示
                  </button>
                </div>
              ) : null}
              {settingsAreStale() ? (
                <div className="workflow-stale" role="status">
                  研究设定或模型已变更，旧结果仅供回看；直接点「运行模型」即可按当前设定重跑。已保存的历史版本不受影响。
                </div>
              ) : null}
              <div className="workspace-scroll">
              {activeStep === 1 ? (
                <ImportDataPanel
                  file={file}
                  profile={profile}
                  isWorking={isWorking}
                  onPickFile={() => {
                    const input = document.querySelector('.rail-left input[type="file"]') as HTMLInputElement | null;
                    input?.click();
                  }}
                  onOfflineDemo={enterOfflineDemo}
                />
              ) : null}
                            <AnalysisSteps
                activeStep={activeStep}
                modelReady={modelReady}
                setSetupMode={setSetupMode}
                setSettingsDraft={setSettingsDraft}
                setSettingsOpen={setSettingsOpen}
                modelSettings={modelSettings}
                question={question}
                updateQuestion={updateQuestion}
                questionPlaceholder={QUESTION_PLACEHOLDER}
                questionInputRef={questionInputRef}
                columnsInput={columnsInput}
                setColumnsInput={setColumnsInput}
                columnsPlaceholder={COLUMNS_PLACEHOLDER}
                columnsInputRef={columnsInputRef}
                profile={profile}
                dictionary={dictionary}
                busy={busy}
                dictionaryNotice={dictionaryNotice}
                inferDictionary={inferDictionary}
                previewDictionary={previewDictionary}
                confirmDictionary={confirmDictionary}
                file={file}
                dependentVariable={dependentVariable}
                infer={infer}
                recommend={recommend}
                isWorking={isWorking}
                dependentInputRef={dependentInputRef}
                dependentVariablePlaceholder={DEPENDENT_VARIABLE_PLACEHOLDER}
                setDependentVariable={setDependentVariable}
                independentInputRef={independentInputRef}
                independentVariables={independentVariables}
                independentVariablesPlaceholder={INDEPENDENT_VARIABLES_PLACEHOLDER}
                setIndependentVariables={setIndependentVariables}
                entityColumn={entityColumn}
                setEntityColumn={setEntityColumn}
                timeColumn={timeColumn}
                setTimeColumn={setTimeColumn}
                treatmentColumn={treatmentColumn}
                setTreatmentColumn={setTreatmentColumn}
                runningVariable={runningVariable}
                setRunningVariable={setRunningVariable}
                instrumentVariable={instrumentVariable}
                setInstrumentVariable={setInstrumentVariable}
                selectionColumn={selectionColumn}
                setSelectionColumn={setSelectionColumn}
                policyPeriod={policyPeriod}
                setPolicyPeriod={setPolicyPeriod}
                quantile={quantile}
                setQuantile={setQuantile}
                rddCutoff={rddCutoff}
                setRddCutoff={editRddCutoff}
                rddBandwidth={rddBandwidth}
                setRddBandwidth={editRddBandwidth}
                rddCutoffSource={rddCutoffSource}
                rddCutoffRank={rddCutoffRank}
                rddBandwidthRule={rddBandwidthRule}
                adoptRddCandidate={adoptRddCandidate}
                aiSuggested={aiSuggested}
                setAiSuggested={setAiSuggested}
                autofillHints={autofillHints}
                runAutofill={runAutofill}
                modelType={modelType}
                setModelType={setModelType}
                modelGuide={modelGuide}
                catalogSummary={catalogSummary}
                activeCheckpointId={activeCheckpointId}
                batchIntent={batchIntent}
                setBatchIntent={setBatchIntent}
                runBatchExplore={runBatchExplore}
                syncBatchSpecsTemplate={syncBatchSpecsTemplate}
                compareActiveBatch={compareActiveBatch}
                exportActiveBatch={exportActiveBatch}
                rerunActiveCheckpoint={rerunActiveCheckpoint}
                batchSpecsText={batchSpecsText}
                setBatchSpecsText={setBatchSpecsText}
                batchNotice={batchNotice}
                batchCompare={batchCompare}
                runIvSkill={runIvSkill}
                runDesignSkill={runDesignSkill}
                ivSkillMarkdown={ivSkillMarkdown}
                designSkillMarkdown={designSkillMarkdown}
                spatialMode={spatialMode}
                setSpatialMode={setSpatialMode}
                spatialLat={spatialLat}
                setSpatialLat={setSpatialLat}
                spatialLon={spatialLon}
                setSpatialLon={setSpatialLon}
                spatialK={spatialK}
                setSpatialK={setSpatialK}
                spatialEdgesJson={spatialEdgesJson}
                setSpatialEdgesJson={setSpatialEdgesJson}
                dmlLearner={dmlLearner}
                setDmlLearner={setDmlLearner}
                dmlFolds={dmlFolds}
                setDmlFolds={setDmlFolds}
                scanRdd={scanRdd}
                rddScanNotice={rddScanNotice}
                rddCandidates={rddCandidates}
                caseMatch={caseMatch}
                applyCaseMapping={applyCaseMapping}
                refreshCaseMatch={refreshCaseMatch}
                recommendation={recommendation}
                recommendationNotice={recommendationNotice}
                confirmedCheckpoints={confirmedCheckpoints}
                confirmRecommendation={confirmRecommendation}
                run={run}
                researchPath={researchPath}
                useCandidateQuestion={useCandidateQuestion}
                collaborationCheckpoints={collaborationCheckpoints}
                toggleCheckpoint={toggleCheckpoint}
                focusCheckpointTarget={focusCheckpointTarget}
                runResult={runResult}
                runNotice={runNotice}
                explanation={explanation}
                explainLoading={explainLoading}
                requestExplanation={requestExplanation}
                viewingVersionId={viewingVersionId}
                activeVersionId={activeVersionId}
                setViewingVersionId={setViewingVersionId}
                runs={runs}
                comparison={comparison}
                compareIds={compareIds}
                report={report}
                makeReport={makeReport}
                setShowReportPage={setShowReportPage}
                exportReportMd={exportReportMd}
                exportReportPdf={exportReportPdf}
                exportReportWord={exportReportWord}
              />
              </div>
              <div className="workflow-footer">
                <button
                  type="button"
                  className="secondary"
                  disabled={isWorking || activeStep <= 1}
                  onClick={() => showStep(Math.max(1, activeStep - 1))}
                >
                  <ArrowLeft size={16} />
                  <span>上一步</span>
                </button>
                <div className="primary-actions">
                  <button
                    type="button"
                    disabled={isWorking || primaryActionForStep(activeStep, workflowFlags()).disabled}
                    onClick={() => void handlePrimaryWorkflowAction()}
                  >
                    <Play size={16} />
                    <span>{primaryActionForStep(activeStep, workflowFlags()).label}</span>
                  </button>
                  {!showChat ? (
                    <button
                      type="button"
                      className="footer-chat-button"
                      onClick={() => setShowChat(true)}
                      title="打开小计回答"
                    >
                      <MessageSquare size={18} />
                      <span>小计</span>
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="footer-guide-button"
                    onClick={() => {
                      setShowGuideDrawer(true);
                      setStepTipDismissed(false);
                    }}
                    title="使用引导"
                  >
                    <HelpCircle size={20} />
                  </button>
                </div>
              </div>
              </div>
            </section>

            {showChat ? (
              <aside className="floating-chat">
                <div className="panel">
                  <h3>小计回答</h3>
                  <button
                    className="floating-chat-minimize"
                    type="button"
                    onClick={() => setShowChat(false)}
                    title="收起小计"
                  >
                    <Minimize2 size={16} />
                  </button>
                  <div className="chat-tools">
                    <button className="secondary chat-new-button" type="button" onClick={newChat} title="新建会话">
                      <Plus size={15} />
                      <span>新会话</span>
                    </button>
                    <div className="chat-history-wrap" ref={chatHistoryRef}>
                      <button
                        className={`secondary chat-history-button ${chatHistoryOpen ? "chat-history-open" : ""}`}
                        type="button"
                        onClick={() => setChatHistoryOpen((open) => !open)}
                        title="查看历史对话"
                      >
                        <Search size={15} />
                        <span>历史对话</span>
                        <ChevronDown size={14} />
                      </button>
                      {chatHistoryOpen ? (
                        <div className="chat-history-popover">
                          <label className="chat-search-field" title="查找历史对话">
                            <Search size={15} />
                            <input
                              value={chatSearch}
                              placeholder="搜索历史对话"
                              onChange={(event) => setChatSearch(event.target.value)}
                            />
                          </label>
                          {filteredChatSessions.length > 0 ? (
                            <div className="chat-session-list">
                              {filteredChatSessions.map((session) => (
                                <button
                                  className={`chat-session ${session.id === currentChat?.id ? "chat-session-active" : ""}`}
                                  type="button"
                                  key={session.id}
                                  onClick={() => openChat(session.id)}
                                  title={session.title}
                                >
                                  <strong>{session.title}</strong>
                                  <span>{formatChatTime(session.updatedAt)} · {chatPreview(session)}</span>
                                </button>
                              ))}
                            </div>
                          ) : (
                            <div className="chat-session-empty">没有找到相关历史。</div>
                          )}
                        </div>
                      ) : null}
                    </div>
                  </div>
                  <div className="assistant-context">
                    {contextSummary ? (
                      <span className="assistant-context-line">{contextSummary}</span>
                    ) : null}
                  </div>
                  <div className="chat-log" ref={chatLogRef}>
                    {chatHistory.length === 0 ? <div className="empty">还没有对话。</div> : null}
                    {chatHistory.map((item, index) => (
                      <div className={`chat-item chat-${item.role}`} key={`${item.role}-${index}`}>
                        <strong>{item.role === "user" ? "我" : "小计"}</strong>
                        <ChatMessageBody message={item} />
                      </div>
                    ))}
                    {busy === "chat" && pendingChatId === currentChat?.id ? <ThinkingMessage /> : null}
                  </div>
                  <div className="send-row">
                    <input
                      ref={chatInputRef}
                      className="chat-input"
                      value={chatInput}
                      placeholder={CHAT_PLACEHOLDER}
                      onChange={(event) => setChatInput(event.target.value)}
                      onKeyDown={(event) => event.key === "Enter" && sendChat()}
                    />
                    <button type="button" onClick={sendChat} disabled={busy === "chat"} title="发送">
                      <Send size={16} />
                    </button>
                  </div>
                </div>
              </aside>
            ) : null}
          </>
        )}

        {showGuideDrawer ? (
          <div className="guide-drawer-backdrop" onClick={() => setShowGuideDrawer(false)}>
            <aside
              className="guide-drawer"
              role="dialog"
              aria-modal="true"
              aria-labelledby="guide-drawer-title"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="guide-drawer-head">
                <h2 id="guide-drawer-title">新手引导</h2>
                <button className="icon-button" type="button" onClick={() => setShowGuideDrawer(false)} title="关闭">
                  <X size={18} />
                </button>
              </div>
              <div className="guide-panel">
                <UserGuideView onClose={() => setShowGuideDrawer(false)} />
              </div>
            </aside>
          </div>
        ) : null}
      </section>
    </main>
  );
}


