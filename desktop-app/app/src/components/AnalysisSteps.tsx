import {
  Activity,
  ArrowRight,
  ArrowRightLeft,
  Cpu,
  Download,
  FileText,
  MessageSquare,
  Play,
  Sparkles,
  TableProperties,
  Wand2
} from "lucide-react";
import { useState, type Ref } from "react";

import { MODEL_OPTIONS } from "../modelOptions";
import type { ModelSettings } from "../modelSettings";
import type { CheckpointTarget, CollaborationCheckpoint, ResearchPath } from "../researchPath";
import type { SpatialMode } from "../modelWorkflow";
import type {
  CaseMatchResponse,
  DataProfile,
  ModelExplanation,
  ModelGuideResponse,
  ModelRecommendation,
  ModelRunCompareResponse,
  ModelRunRecord,
  RunModelResponse,
  VariableDictPatchItem,
  VariableDictPatchPreviewResponse,
  VariableDictionary
} from "../types";
import { ProfileTable, VariableColumnReference } from "./DataStepViews";
import { CaseDesignContrast, CollaborationCheckpoints, RecommendationView, ResearchPathView } from "./ModelPathViews";
import { ModelRunCompare } from "./ModelRunCompare";
import { RelationshipCharts } from "./RelationshipCharts";
import { RunResultPanel } from "./RunResultPanel";
import { VariableDictionaryPanel } from "./VariableDictionaryPanel";
import { WorkspaceDrawer } from "./WorkspaceDrawer";
import { ColumnMultiSelect, ColumnSelect, Input, Panel } from "./WorkbenchChrome";

export type AnalysisStepsProps = {
  activeStep: number;
  modelReady: boolean;
  setSetupMode: (value: boolean) => void;
  setSettingsDraft: (value: ModelSettings) => void;
  setSettingsOpen: (value: boolean) => void;
  modelSettings: ModelSettings;
  question: string;
  updateQuestion: (value: string) => void;
  questionPlaceholder: string;
  questionInputRef: Ref<HTMLTextAreaElement>;
  columnsInput: string;
  setColumnsInput: (value: string) => void;
  columnsPlaceholder: string;
  columnsInputRef: Ref<HTMLInputElement>;
  profile: DataProfile | null;
  dictionary: VariableDictionary | null;
  busy: string | null; // BusyKey | null from App
  dictionaryNotice: string | null;
  inferDictionary: () => void | Promise<void>;
  previewDictionary: (message: string) => Promise<VariableDictPatchPreviewResponse | null>;
  confirmDictionary: (patches: VariableDictPatchItem[]) => Promise<boolean>;
  file: File | null;
  dependentVariable: string;
  infer: () => void;
  recommend: () => void;
  isWorking: boolean;
  dependentInputRef: Ref<HTMLSelectElement>;
  dependentVariablePlaceholder: string;
  setDependentVariable: (value: string) => void;
  independentInputRef: Ref<HTMLElement>;
  independentVariables: string;
  independentVariablesPlaceholder: string;
  setIndependentVariables: (value: string) => void;
  entityColumn: string;
  setEntityColumn: (value: string) => void;
  timeColumn: string;
  setTimeColumn: (value: string) => void;
  treatmentColumn: string;
  setTreatmentColumn: (value: string) => void;
  runningVariable: string;
  setRunningVariable: (value: string) => void;
  instrumentVariable: string;
  setInstrumentVariable: (value: string) => void;
  selectionColumn: string;
  setSelectionColumn: (value: string) => void;
  policyPeriod: string;
  setPolicyPeriod: (value: string) => void;
  quantile: string;
  setQuantile: (value: string) => void;
  rddCutoff: string;
  setRddCutoff: (value: string) => void;
  rddBandwidth: string;
  setRddBandwidth: (value: string) => void;
  rddCutoffSource: "scan" | "user" | null;
  rddCutoffRank: number | null;
  rddBandwidthRule: string | null;
  adoptRddCandidate: (item: Record<string, unknown>, index: number) => void;
  aiSuggested: Record<string, boolean>;
  setAiSuggested: (fn: (current: Record<string, boolean>) => Record<string, boolean>) => void;
  autofillHints: string[];
  runAutofill: () => void | Promise<void>;
  modelType: string;
  setModelType: (value: string) => void;
  modelGuide: ModelGuideResponse | null;
  catalogSummary: string | null;
  activeCheckpointId: string | null;
  batchIntent: "exploratory" | "confirmatory";
  setBatchIntent: (value: "exploratory" | "confirmatory") => void;
  runBatchExplore: () => void | Promise<void>;
  syncBatchSpecsTemplate: () => void;
  compareActiveBatch: () => void | Promise<void>;
  exportActiveBatch: () => void | Promise<void>;
  rerunActiveCheckpoint: () => void | Promise<void>;
  batchSpecsText: string;
  setBatchSpecsText: (value: string) => void;
  batchNotice: string | null;
  batchCompare: Record<string, unknown> | null;
  runIvSkill: () => void | Promise<void>;
  runDesignSkill: () => void | Promise<void>;
  ivSkillMarkdown: string | null;
  designSkillMarkdown: string | null;
  spatialMode: SpatialMode;
  setSpatialMode: (value: SpatialMode) => void;
  spatialLat: string;
  setSpatialLat: (value: string) => void;
  spatialLon: string;
  setSpatialLon: (value: string) => void;
  spatialK: string;
  setSpatialK: (value: string) => void;
  spatialEdgesJson: string;
  setSpatialEdgesJson: (value: string) => void;
  dmlLearner: string;
  setDmlLearner: (value: string) => void;
  dmlFolds: string;
  setDmlFolds: (value: string) => void;
  scanRdd: () => void | Promise<void>;
  rddScanNotice: string | null;
  rddCandidates: Array<Record<string, unknown>>;
  caseMatch: CaseMatchResponse | null;
  applyCaseMapping: (payload?: unknown) => void;
  refreshCaseMatch: () => void | Promise<void>;
  recommendation: ModelRecommendation | null;
  recommendationNotice: string | null;
  confirmedCheckpoints: string[];
  confirmRecommendation: () => void;
  run: () => void;
  researchPath: ResearchPath | null;
  useCandidateQuestion: (question: string) => void;
  collaborationCheckpoints: CollaborationCheckpoint[];
  toggleCheckpoint: (id: string) => void;
  focusCheckpointTarget: (target: CheckpointTarget) => void;
  runResult: RunModelResponse | null;
  runNotice: string | null;
  explanation: ModelExplanation | null;
  explainLoading: boolean;
  requestExplanation: (
    result: RunModelResponse,
    researchQuestion: string,
    variables?: { dependent: string; independent: string[] },
    versionId?: string | null
  ) => void | Promise<void>;
  viewingVersionId: string | null;
  activeVersionId: string | null;
  setViewingVersionId: (value: string | null) => void;
  runs: ModelRunRecord[];
  comparison: ModelRunCompareResponse | null;
  compareIds: { left: string; right: string } | null;
  report: string;
  makeReport: () => void;
  setShowReportPage: (value: boolean) => void;
  exportReportMd: () => void;
  exportReportPdf: () => void;
  exportReportWord: () => void | Promise<void>;
};

function AnalysisStepPanelsInner(props: AnalysisStepsProps) {
  const {
    activeStep,
    modelReady,
    setSetupMode,
    setSettingsDraft,
    setSettingsOpen,
    modelSettings,
    question,
    updateQuestion,
    questionPlaceholder,
    questionInputRef,
    columnsInput,
    setColumnsInput,
    columnsPlaceholder,
    columnsInputRef,
    profile,
    dictionary,
    busy,
    dictionaryNotice,
    inferDictionary,
    previewDictionary,
    confirmDictionary,
    file,
    dependentVariable,
    infer,
    recommend,
    isWorking,
    dependentInputRef,
    dependentVariablePlaceholder,
    setDependentVariable,
    independentInputRef,
    independentVariables,
    independentVariablesPlaceholder,
    setIndependentVariables,
    entityColumn,
    setEntityColumn,
    timeColumn,
    setTimeColumn,
    treatmentColumn,
    setTreatmentColumn,
    runningVariable,
    setRunningVariable,
    instrumentVariable,
    setInstrumentVariable,
    selectionColumn,
    setSelectionColumn,
    policyPeriod,
    setPolicyPeriod,
    quantile,
    setQuantile,
    rddCutoff,
    setRddCutoff,
    rddBandwidth,
    setRddBandwidth,
    rddCutoffSource,
    rddCutoffRank,
    rddBandwidthRule,
    adoptRddCandidate,
    aiSuggested,
    setAiSuggested,
    autofillHints,
    runAutofill,
    modelType,
    setModelType,
    modelGuide,
    catalogSummary,
    activeCheckpointId,
    batchIntent,
    setBatchIntent,
    runBatchExplore,
    syncBatchSpecsTemplate,
    compareActiveBatch,
    exportActiveBatch,
    rerunActiveCheckpoint,
    batchSpecsText,
    setBatchSpecsText,
    batchNotice,
    batchCompare,
    runIvSkill,
    runDesignSkill,
    ivSkillMarkdown,
    designSkillMarkdown,
    spatialMode,
    setSpatialMode,
    spatialLat,
    setSpatialLat,
    spatialLon,
    setSpatialLon,
    spatialK,
    setSpatialK,
    spatialEdgesJson,
    setSpatialEdgesJson,
    dmlLearner,
    setDmlLearner,
    dmlFolds,
    setDmlFolds,
    scanRdd,
    rddScanNotice,
    rddCandidates,
    caseMatch,
    applyCaseMapping,
    refreshCaseMatch,
    recommendation,
    recommendationNotice,
    confirmedCheckpoints,
    confirmRecommendation,
    run,
    researchPath,
    useCandidateQuestion,
    collaborationCheckpoints,
    toggleCheckpoint,
    focusCheckpointTarget,
    runResult,
    runNotice,
    explanation,
    explainLoading,
    requestExplanation,
    viewingVersionId,
    activeVersionId,
    setViewingVersionId,
    runs,
    comparison,
    compareIds,
    report,
    makeReport,
    setShowReportPage,
    exportReportMd,
    exportReportPdf,
    exportReportWord
  } = props;

  return (
    <div className="dynamic-panel">
      {activeStep === 1 ? (
        <Step1DataPanel
          modelReady={modelReady}
          setSetupMode={setSetupMode}
          setSettingsDraft={setSettingsDraft}
          setSettingsOpen={setSettingsOpen}
          modelSettings={modelSettings}
          question={question}
          updateQuestion={updateQuestion}
          questionPlaceholder={questionPlaceholder}
          questionInputRef={questionInputRef}
          columnsInput={columnsInput}
          setColumnsInput={setColumnsInput}
          columnsPlaceholder={columnsPlaceholder}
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
        />
      ) : activeStep === 2 ? (
        <Step2VariablesPanel
          infer={infer}
          runAutofill={runAutofill}
          isWorking={isWorking}
          aiSuggested={aiSuggested}
          setAiSuggested={setAiSuggested}
          autofillHints={autofillHints}
          dependentInputRef={dependentInputRef}
          dependentVariable={dependentVariable}
          dependentVariablePlaceholder={dependentVariablePlaceholder}
          setDependentVariable={setDependentVariable}
          independentVariables={independentVariables}
          independentVariablesPlaceholder={independentVariablesPlaceholder}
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
          setRddCutoff={setRddCutoff}
          rddBandwidth={rddBandwidth}
          setRddBandwidth={setRddBandwidth}
          profile={profile}
        />
      ) : activeStep === 3 ? (
        <Step3ModelPathPanel
          modelType={modelType}
          setModelType={setModelType}
          modelGuide={modelGuide}
          catalogSummary={catalogSummary}
          activeCheckpointId={activeCheckpointId}
          recommend={recommend}
          isWorking={isWorking}
          recommendation={recommendation}
          recommendationNotice={recommendationNotice}
          confirmedCheckpoints={confirmedCheckpoints}
          confirmRecommendation={confirmRecommendation}
          run={run}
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
          rddCutoff={rddCutoff}
          setRddCutoff={setRddCutoff}
          rddBandwidth={rddBandwidth}
          setRddBandwidth={setRddBandwidth}
          rddCutoffSource={rddCutoffSource}
          rddCutoffRank={rddCutoffRank}
          rddBandwidthRule={rddBandwidthRule}
          adoptRddCandidate={adoptRddCandidate}
          runningVariable={runningVariable}
          setRunningVariable={setRunningVariable}
          caseMatch={caseMatch}
          applyCaseMapping={applyCaseMapping}
          refreshCaseMatch={refreshCaseMatch}
          researchPath={researchPath}
          useCandidateQuestion={useCandidateQuestion}
          collaborationCheckpoints={collaborationCheckpoints}
          toggleCheckpoint={toggleCheckpoint}
          focusCheckpointTarget={focusCheckpointTarget}
          runResult={runResult}
          runNotice={runNotice}
          dictionary={dictionary}
          explanation={explanation}
          explainLoading={explainLoading}
          requestExplanation={requestExplanation}
          question={question}
          viewingVersionId={viewingVersionId}
          activeVersionId={activeVersionId}
          setViewingVersionId={setViewingVersionId}
          runs={runs}
          comparison={comparison}
          compareIds={compareIds}
        />
      ) : (
        <Step4ReportPanel
          isWorking={isWorking}
          makeReport={makeReport}
          report={report}
          setShowReportPage={setShowReportPage}
          exportReportMd={exportReportMd}
          exportReportPdf={exportReportPdf}
          exportReportWord={exportReportWord}
          runResult={runResult}
          runNotice={runNotice}
          dictionary={dictionary}
          explanation={explanation}
          explainLoading={explainLoading}
          requestExplanation={requestExplanation}
          question={question}
          viewingVersionId={viewingVersionId}
          activeVersionId={activeVersionId}
        />
      )}
    </div>
  );
}

export function AnalysisSteps(props: AnalysisStepsProps) {
  return <AnalysisStepPanelsInner {...props} />;
}

export type Step1DataPanelProps = Pick<
  AnalysisStepsProps,
  | "modelReady"
  | "setSetupMode"
  | "setSettingsDraft"
  | "setSettingsOpen"
  | "modelSettings"
  | "question"
  | "updateQuestion"
  | "questionPlaceholder"
  | "questionInputRef"
  | "columnsInput"
  | "setColumnsInput"
  | "columnsPlaceholder"
  | "columnsInputRef"
  | "profile"
  | "dictionary"
  | "busy"
  | "dictionaryNotice"
  | "inferDictionary"
  | "previewDictionary"
  | "confirmDictionary"
  | "file"
  | "dependentVariable"
>;

export function Step1DataPanel(props: Step1DataPanelProps) {
  const {
    modelReady,
    setSetupMode,
    setSettingsDraft,
    setSettingsOpen,
    modelSettings,
    question,
    updateQuestion,
    questionPlaceholder,
    questionInputRef,
    columnsInput,
    setColumnsInput,
    columnsPlaceholder,
    columnsInputRef,
    profile,
    dictionary,
    busy,
    dictionaryNotice,
    inferDictionary,
    previewDictionary,
    confirmDictionary,
    file,
    dependentVariable
  } = props;

  return (
    <div className="dynamic-stack">
      {!modelReady ? (
        <div className="setup-banner">
          <div>
            <strong>还没配置自己的模型 API</strong>
            <span>配置后，读数据时小计会用你的模型解释每个字段；对话也能直接操作工作台。</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setSetupMode(true);
              setSettingsDraft({ ...modelSettings, enabled: true });
              setSettingsOpen(true);
            }}
          >
            去配置 API
          </button>
        </div>
      ) : null}
      <Panel title="研究问题" icon={<MessageSquare size={17} />}>
        <textarea
          ref={questionInputRef}
          className="question-input"
          value={question}
          placeholder={questionPlaceholder}
          onChange={(event) => updateQuestion(event.target.value)}
          rows={4}
        />
        <label>字段列表</label>
        <input
          ref={columnsInputRef}
          className="columns-input"
          value={columnsInput}
          placeholder={columnsPlaceholder}
          onChange={(event) => setColumnsInput(event.target.value)}
        />
      </Panel>
      {profile ? (
        <>
          <details className="progressive-section">
            <summary>字段含义核对（默认收起，按需展开）</summary>
            <Panel title="字段含义核对" icon={<Wand2 size={17} />}>
              <VariableDictionaryPanel
                columns={profile.columns}
                dictionary={dictionary}
                busy={busy === "dictionary"}
                notice={dictionaryNotice}
                onInfer={() => void inferDictionary()}
                onPreview={previewDictionary}
                onConfirm={confirmDictionary}
              />
            </Panel>
          </details>
          <Panel title="字段画像" icon={<TableProperties size={17} />}>
            <ProfileTable profile={profile} dictionary={dictionary} />
            <details className="progressive-section">
              <summary>关系图与分布（按需展开）</summary>
              <RelationshipCharts
                file={file}
                profile={profile}
                dictionary={dictionary}
                outcome={dependentVariable.trim() || undefined}
              />
            </details>
          </Panel>
        </>
      ) : (
        <div className="profile-empty-state">
          <TableProperties size={32} />
          <p>尚未生成字段画像</p>
          <span>
            {modelReady
              ? "选择数据文件后点击左侧「生成字段画像」，小计会自动解释每列含义"
              : "建议先配置 API，再生成字段画像"}
          </span>
        </div>
      )}
    </div>
  );
}

export type Step2VariablesPanelProps = Pick<
  AnalysisStepsProps,
  | "infer"
  | "runAutofill"
  | "isWorking"
  | "aiSuggested"
  | "setAiSuggested"
  | "autofillHints"
  | "dependentInputRef"
  | "dependentVariable"
  | "dependentVariablePlaceholder"
  | "setDependentVariable"
  | "independentVariables"
  | "independentVariablesPlaceholder"
  | "setIndependentVariables"
  | "entityColumn"
  | "setEntityColumn"
  | "timeColumn"
  | "setTimeColumn"
  | "treatmentColumn"
  | "setTreatmentColumn"
  | "runningVariable"
  | "setRunningVariable"
  | "instrumentVariable"
  | "setInstrumentVariable"
  | "selectionColumn"
  | "setSelectionColumn"
  | "policyPeriod"
  | "setPolicyPeriod"
  | "quantile"
  | "setQuantile"
  | "rddCutoff"
  | "setRddCutoff"
  | "rddBandwidth"
  | "setRddBandwidth"
  | "profile"
>;

export function Step2VariablesPanel(props: Step2VariablesPanelProps) {
  const {
    infer,
    runAutofill,
    isWorking,
    aiSuggested,
    setAiSuggested,
    autofillHints,
    dependentInputRef,
    dependentVariable,
    dependentVariablePlaceholder,
    setDependentVariable,
    independentVariables,
    independentVariablesPlaceholder,
    setIndependentVariables,
    entityColumn,
    setEntityColumn,
    timeColumn,
    setTimeColumn,
    treatmentColumn,
    setTreatmentColumn,
    runningVariable,
    setRunningVariable,
    instrumentVariable,
    setInstrumentVariable,
    selectionColumn,
    setSelectionColumn,
    policyPeriod,
    setPolicyPeriod,
    quantile,
    setQuantile,
    rddCutoff,
    setRddCutoff,
    rddBandwidth,
    setRddBandwidth,
    profile
  } = props;

  const columnNames = (profile?.columns ?? []).map((column) => column.name);
  const [profileDrawerOpen, setProfileDrawerOpen] = useState(false);

  return (
    <div className="dynamic-stack">
      <Panel title="变量配置" icon={<Wand2 size={17} />}>
        <div className="inline-variable-form">
          <div className="action-row" role="group" aria-label="变量辅助操作">
            <button type="button" onClick={infer} disabled={isWorking} title="根据研究问题推断 Y / X 与面板角色列">
              <Sparkles size={16} />
              <span>识别 Y/X</span>
            </button>
            <button
              type="button"
              onClick={() => void runAutofill()}
              disabled={isWorking}
              title="对照案例库补全角色字段（处理/工具/断点等）"
            >
              <Sparkles size={16} />
              <span>对照案例补全</span>
            </button>
          </div>
          <label className="field">
            <span>
              被解释变量 Y
              {aiSuggested.dependent ? <span className="ai-suggest-badge">AI 建议</span> : null}
            </span>
            <select
              ref={dependentInputRef}
              className="dependent-input"
              value={dependentVariable}
              onChange={(event) => {
                setDependentVariable(event.target.value);
                setAiSuggested((current) => ({ ...current, dependent: false }));
              }}
            >
              <option value="">{dependentVariablePlaceholder || "请选择 Y"}</option>
              {(dependentVariable && !columnNames.includes(dependentVariable)
                ? [dependentVariable, ...columnNames]
                : columnNames
              ).map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <ColumnMultiSelect
            label="解释变量 X（可多选；第一项为核心解释变量）"
            value={independentVariables}
            options={columnNames}
            aiSuggested={aiSuggested.independent}
            onChange={(value) => {
              setIndependentVariables(value);
              setAiSuggested((current) => ({ ...current, independent: false }));
            }}
            hint={independentVariablesPlaceholder || "点选字段即可，不必手打逗号。"}
          />
          <div className="mini-grid">
            <ColumnSelect
              label="个体列"
              value={entityColumn}
              options={columnNames}
              aiSuggested={aiSuggested.entity}
              onChange={(value) => {
                setEntityColumn(value);
                setAiSuggested((current) => ({ ...current, entity: false }));
              }}
            />
            <ColumnSelect
              label="时间列"
              value={timeColumn}
              options={columnNames}
              aiSuggested={aiSuggested.time}
              onChange={(value) => {
                setTimeColumn(value);
                setAiSuggested((current) => ({ ...current, time: false }));
              }}
            />
          </div>
          <details className="progressive-section">
            <summary>进阶角色参数（处理 / 断点 / 工具变量等，默认收起）</summary>
            <div className="mini-grid">
              <ColumnSelect label="处理列" value={treatmentColumn} options={columnNames} onChange={setTreatmentColumn} />
              <ColumnSelect label="断点变量" value={runningVariable} options={columnNames} onChange={setRunningVariable} />
              <ColumnSelect label="工具变量" value={instrumentVariable} options={columnNames} onChange={setInstrumentVariable} />
              <ColumnSelect
                label="选择列 selection"
                value={selectionColumn}
                options={columnNames}
                aiSuggested={aiSuggested.selection}
                onChange={(value) => {
                  setSelectionColumn(value);
                  setAiSuggested((current) => ({ ...current, selection: false }));
                }}
              />
              <Input label="政策时点" value={policyPeriod} onChange={setPolicyPeriod} />
              <Input label="分位数 quantile" value={quantile} onChange={setQuantile} />
              <Input label="RDD cutoff" value={rddCutoff} onChange={setRddCutoff} />
              <Input label="RDD bandwidth" value={rddBandwidth} onChange={setRddBandwidth} />
            </div>
          </details>
          <VariableColumnReference profile={profile} />
          {profile ? (
            <button type="button" className="secondary" onClick={() => setProfileDrawerOpen(true)}>
              <TableProperties size={16} />
              <span>完整字段画像</span>
            </button>
          ) : null}
          {autofillHints.length ? (
            <ul className="note variable-hints-footer">
              {autofillHints.map((hint) => (
                <li key={hint}>{hint}</li>
              ))}
            </ul>
          ) : null}
          <p className="note variable-hints-footer">
            先选好 Y / X 与角色列；确认研究设定后会进入方案页。
          </p>
        </div>
      </Panel>
      <p className="note">字段含义可在第 1 步核对；这里确认 Y / X 角色与进阶列。</p>
      <WorkspaceDrawer
        open={profileDrawerOpen}
        title="完整字段画像"
        onClose={() => setProfileDrawerOpen(false)}
      >
        {profile ? <ProfileTable profile={profile} /> : <p className="note">尚无字段画像。</p>}
      </WorkspaceDrawer>
    </div>
  );
}

export type Step3ModelPathPanelProps = Pick<
  AnalysisStepsProps,
  | "modelType"
  | "setModelType"
  | "modelGuide"
  | "catalogSummary"
  | "activeCheckpointId"
  | "recommend"
  | "isWorking"
  | "recommendation"
  | "recommendationNotice"
  | "confirmedCheckpoints"
  | "confirmRecommendation"
  | "run"
  | "batchIntent"
  | "setBatchIntent"
  | "runBatchExplore"
  | "syncBatchSpecsTemplate"
  | "compareActiveBatch"
  | "exportActiveBatch"
  | "rerunActiveCheckpoint"
  | "batchSpecsText"
  | "setBatchSpecsText"
  | "batchNotice"
  | "batchCompare"
  | "runIvSkill"
  | "runDesignSkill"
  | "ivSkillMarkdown"
  | "designSkillMarkdown"
  | "spatialMode"
  | "setSpatialMode"
  | "spatialLat"
  | "setSpatialLat"
  | "spatialLon"
  | "setSpatialLon"
  | "spatialK"
  | "setSpatialK"
  | "spatialEdgesJson"
  | "setSpatialEdgesJson"
  | "dmlLearner"
  | "setDmlLearner"
  | "dmlFolds"
  | "setDmlFolds"
  | "scanRdd"
  | "rddScanNotice"
  | "rddCandidates"
  | "rddCutoff"
  | "setRddCutoff"
  | "rddBandwidth"
  | "setRddBandwidth"
  | "rddCutoffSource"
  | "rddCutoffRank"
  | "rddBandwidthRule"
  | "adoptRddCandidate"
  | "runningVariable"
  | "setRunningVariable"
  | "caseMatch"
  | "applyCaseMapping"
  | "refreshCaseMatch"
  | "researchPath"
  | "useCandidateQuestion"
  | "collaborationCheckpoints"
  | "toggleCheckpoint"
  | "focusCheckpointTarget"
  | "runResult"
  | "runNotice"
  | "dictionary"
  | "explanation"
  | "explainLoading"
  | "requestExplanation"
  | "question"
  | "viewingVersionId"
  | "activeVersionId"
  | "setViewingVersionId"
  | "runs"
  | "comparison"
  | "compareIds"
>;

function guideSection(guide: ModelGuideResponse | null, key: string, title: string) {
  const text = guide?.sections?.[key]?.trim();
  if (!text) return null;
  return (
    <details className="model-guide-card">
      <summary>{title}</summary>
      <pre className="model-guide-body">{text}</pre>
    </details>
  );
}

export function Step3ModelPathPanel(props: Step3ModelPathPanelProps) {
  const {
    modelType,
    setModelType,
    modelGuide,
    catalogSummary,
    activeCheckpointId,
    recommend,
    isWorking,
    recommendation,
    recommendationNotice,
    confirmedCheckpoints,
    confirmRecommendation,
    run,
    batchIntent,
    setBatchIntent,
    runBatchExplore,
    syncBatchSpecsTemplate,
    compareActiveBatch,
    exportActiveBatch,
    rerunActiveCheckpoint,
    batchSpecsText,
    setBatchSpecsText,
    batchNotice,
    batchCompare,
    runIvSkill,
    runDesignSkill,
    ivSkillMarkdown,
    designSkillMarkdown,
    spatialMode,
    setSpatialMode,
    spatialLat,
    setSpatialLat,
    spatialLon,
    setSpatialLon,
    spatialK,
    setSpatialK,
    spatialEdgesJson,
    setSpatialEdgesJson,
    dmlLearner,
    setDmlLearner,
    dmlFolds,
    setDmlFolds,
    scanRdd,
    rddScanNotice,
    rddCandidates,
    rddCutoff,
    setRddCutoff,
    rddBandwidth,
    setRddBandwidth,
    rddCutoffSource,
    rddCutoffRank,
    rddBandwidthRule,
    adoptRddCandidate,
    runningVariable,
    setRunningVariable,
    caseMatch,
    applyCaseMapping,
    refreshCaseMatch,
    researchPath,
    useCandidateQuestion,
    collaborationCheckpoints,
    toggleCheckpoint,
    focusCheckpointTarget,
    runResult,
    runNotice,
    dictionary,
    explanation,
    explainLoading,
    requestExplanation,
    question,
    viewingVersionId,
    activeVersionId,
    setViewingVersionId,
    runs,
    comparison,
    compareIds
  } = props;

  const spatialModels = modelType === "SpatialLag" || modelType === "SpatialError";
  const dmlModels = modelType.startsWith("DoubleML");
  const ivModels = modelType === "IV-2SLS" || modelType === "GMM" || modelType === "Fuzzy RDD";
  const rddModels = modelType === "RDD" || modelType === "Fuzzy RDD";
  const didModels = modelType === "DID" || modelType === "Staggered DID" || modelType === "Event Study";
  const batchRows = Array.isArray(batchCompare?.rows)
    ? (batchCompare!.rows as Array<Record<string, unknown>>)
    : [];

  return (
    <div className="dynamic-stack">
      <Panel title="模型推荐" icon={<Cpu size={17} />}>
        <div className="model-command-bar">
          <select value={modelType} onChange={(event) => setModelType(event.target.value)}>
            {MODEL_OPTIONS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
          <button type="button" onClick={recommend} disabled={isWorking}>
            <Sparkles size={16} />
            <span>推荐模型</span>
          </button>
          {recommendation && !confirmedCheckpoints.includes("recommendation") ? (
            <button type="button" onClick={confirmRecommendation} title="确认此模型推荐">
              确认 ✓
            </button>
          ) : null}
          <button type="button" onClick={run} disabled={isWorking}>
            <Play size={16} />
            <span>运行模型</span>
          </button>
        </div>
        {activeCheckpointId ? (
          <p className="note">跑前冻结点：<strong>{activeCheckpointId}</strong>（左侧版本图可恢复）</p>
        ) : (
          <p className="note">运行或批跑前将自动创建冻结点。</p>
        )}
        {catalogSummary ? <p className="note">{catalogSummary}</p> : null}
        <RecommendationView recommendation={recommendation} notice={recommendationNotice} />
        {modelGuide ? (
          <div className="model-guide-card">
            <strong>本地指南 · {modelGuide.label || modelType}</strong>
            {modelGuide.summary ? <p className="note">{modelGuide.summary}</p> : null}
            {guideSection(modelGuide, "assumptions", "识别假设")}
            {guideSection(modelGuide, "required_tests", "必做检验")}
            {guideSection(modelGuide, "result_card", "结果解释")}
            {guideSection(modelGuide, "report_writing", "报告写法")}
            {modelGuide.citations?.length ? (
              <p className="note">引用：{modelGuide.citations.join("；")}</p>
            ) : null}
          </div>
        ) : null}
        <CaseDesignContrast
          caseMatch={caseMatch}
          onApply={() => applyCaseMapping()}
          onRefresh={() => void refreshCaseMatch()}
        />
      </Panel>

      {(spatialModels || dmlModels || ivModels || rddModels || didModels) ? (
        <Panel title="模型专属参数" icon={<Wand2 size={17} />}>
          {spatialModels ? (
            <div className="spatial-panel">
              <label>
                空间权重模式
                <select value={spatialMode} onChange={(event) => setSpatialMode(event.target.value as SpatialMode)}>
                  <option value="latlon">经纬度 + k 近邻</option>
                  <option value="edges">edges JSON</option>
                </select>
              </label>
              {spatialMode === "latlon" ? (
                <div className="mini-grid">
                  <Input label="纬度列" value={spatialLat} onChange={setSpatialLat} />
                  <Input label="经度列" value={spatialLon} onChange={setSpatialLon} />
                  <Input label="近邻 k" value={spatialK} onChange={setSpatialK} />
                </div>
              ) : (
                <label className="full-width">
                  edges JSON
                  <textarea value={spatialEdgesJson} onChange={(event) => setSpatialEdgesJson(event.target.value)} />
                </label>
              )}
            </div>
          ) : null}
          {dmlModels ? (
            <div className="dml-panel mini-grid">
              <Input label="learner" value={dmlLearner} onChange={setDmlLearner} />
              <Input label="n_folds" value={dmlFolds} onChange={setDmlFolds} />
            </div>
          ) : null}
          {rddModels ? (
            <div className="rdd-scan-panel">
              <p className="note">处理变量填在「处理列」；断点变量与 cutoff/bandwidth 可在第 2 步填写。</p>
              <div className="mini-grid">
                <Input label="cutoff" value={rddCutoff} onChange={setRddCutoff} />
                <Input label="bandwidth" value={rddBandwidth} onChange={setRddBandwidth} />
              </div>
              {rddCutoffSource ? (
                <p className="note">
                  当前 cutoff 来源：{rddCutoffSource === "scan" ? "扫描采用" : "手动填写"}
                  {rddCutoffSource === "scan" && rddCutoffRank != null ? `（候选 #${rddCutoffRank}）` : ""}
                  {rddBandwidthRule ? `；带宽规则 ${rddBandwidthRule}` : ""}
                </p>
              ) : null}
              <button type="button" className="secondary" onClick={() => void scanRdd()} disabled={isWorking}>
                扫描候选断点
              </button>
              {rddScanNotice ? <p className="note">{rddScanNotice}</p> : null}
              {rddCandidates.length ? (
                <ul className="rdd-candidate-list">
                  {rddCandidates.map((item, index) => {
                    const running = String(item.running_column ?? item.running ?? "");
                    const adjusted = item.p_adjusted ?? item.jump_p;
                    return (
                      <li key={`${running}-${String(item.cutoff)}-${index}`}>
                        <button
                          type="button"
                          className="secondary"
                          onClick={() => adoptRddCandidate(item, index)}
                        >
                          采用
                        </button>
                        <span className="note">
                          候选断点 {index + 1}：{running || "—"} @ {String(item.cutoff)}
                          （左 {String(item.n_left)} / 右 {String(item.n_right)}，跳跃 {String(item.jump)}，校正 p{" "}
                          {String(adjusted)}，带宽 {String(item.bandwidth)}
                          {item.bandwidth_rule ? `，${String(item.bandwidth_rule)}` : ""}）
                        </span>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </div>
          ) : null}
          {ivModels ? (
            <div className="iv-skill-panel">
              <button type="button" className="secondary" onClick={() => void runIvSkill()} disabled={isWorking}>
                IV 识别 skill
              </button>
              {ivSkillMarkdown ? <pre className="model-guide-body">{ivSkillMarkdown}</pre> : null}
            </div>
          ) : null}
          {didModels || rddModels ? (
            <div className="iv-skill-panel">
              <button type="button" className="secondary" onClick={() => void runDesignSkill()} disabled={isWorking}>
                {rddModels ? "RDD" : "DID"} 识别 skill
              </button>
              {designSkillMarkdown ? <pre className="model-guide-body">{designSkillMarkdown}</pre> : null}
            </div>
          ) : null}
        </Panel>
      ) : null}

      <details className="progressive-section">
        <summary>批并行与设定对比（默认收起）</summary>
        <Panel title="批并行（可选）" icon={<TableProperties size={17} />}>
          <p className="note">
            一次试多种设定时再用。日常单次建模可忽略本块，直接点底部「确认方案并运行」。
          </p>
          <div className="mini-grid">
            <label>
              意图
              <select
                value={batchIntent}
                onChange={(event) => setBatchIntent(event.target.value as "exploratory" | "confirmatory")}
              >
                <option value="exploratory">探索性：多设定对比</option>
                <option value="confirmatory">验证性：按冻结点复跑</option>
              </select>
            </label>
          </div>
          <div className="action-row action-row-wrap">
            <button type="button" className="secondary" onClick={syncBatchSpecsTemplate} title="按当前变量生成可编辑批设定">
              1. 生成设定
            </button>
            <button type="button" onClick={() => void runBatchExplore()} disabled={isWorking} title="按下方设定并行跑多组模型">
              2. 提交批跑
            </button>
            <button type="button" className="secondary" onClick={() => void compareActiveBatch()} title="对比最近批次结果">
              对比
            </button>
            <button type="button" className="secondary" onClick={() => void exportActiveBatch()} title="导出批次摘要">
              导出
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => void rerunActiveCheckpoint()}
              disabled={isWorking}
              title="按当前冻结点设定重新跑"
            >
              冻结点重跑
            </button>
          </div>
          <label className="full-width">
            批设定（高级，可改）
            <textarea
              className="batch-specs-editor"
              value={batchSpecsText}
              onChange={(event) => setBatchSpecsText(event.target.value)}
              rows={14}
            />
          </label>
          {batchNotice ? <p className="note">{batchNotice}</p> : null}
          {batchRows.length ? (
            <div className="batch-compare-box">
              <table>
                <thead>
                  <tr>
                    <th>spec</th>
                    <th>model</th>
                    <th>status</th>
                    <th>main coef</th>
                  </tr>
                </thead>
                <tbody>
                  {batchRows.map((item) => (
                    <tr key={String(item.spec_id ?? item.run_id)}>
                      <td>{String(item.spec_id ?? "")}</td>
                      <td>{String(item.model ?? "")}</td>
                      <td>{String(item.status ?? "")}</td>
                      <td>{String(item.main_coef ?? "—")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </Panel>
      </details>

      {researchPath ? (
        <details className="progressive-section">
          <summary>研究路径与协作检查（默认收起）</summary>
          <Panel title="研究路径" icon={<Sparkles size={17} />}>
            <ResearchPathView path={researchPath} onUseQuestion={useCandidateQuestion} />
            <CollaborationCheckpoints
              checkpoints={collaborationCheckpoints}
              confirmedIds={confirmedCheckpoints}
              onToggle={toggleCheckpoint}
              onFocus={focusCheckpointTarget}
            />
          </Panel>
        </details>
      ) : null}
      {runResult ? (
        <Panel title="模型结果" icon={<Activity size={17} />}>
          <RunResultPanel
            result={runResult}
            notice={runNotice}
            dictionary={dictionary}
            explanation={explanation}
            explainLoading={explainLoading}
            onExplain={() =>
              void requestExplanation(runResult!, question.trim(), undefined, viewingVersionId ?? activeVersionId)
            }
          />
        </Panel>
      ) : null}
      {viewingVersionId ? (
        <div className="run-viewing-banner">
          <span>
            正在查看历史版本 <strong>{viewingVersionId}</strong>
            （只读）。模型结果与解读来自该版本，变量字典仍按当前数据。
          </span>
          <button type="button" className="secondary" onClick={() => setViewingVersionId(null)}>
            退出查看
          </button>
        </div>
      ) : null}
      {runs.length > 0 ? (
        <p className="note">完整版本历史在左侧「版本历史」，可像 git 一样回看与对比。</p>
      ) : null}
      {comparison ? (
        <Panel title="版本对比" icon={<ArrowRightLeft size={17} />}>
          <ModelRunCompare
            comparison={comparison}
            left={runs.find((item) => item.version_id === compareIds?.left) ?? null}
            right={runs.find((item) => item.version_id === compareIds?.right) ?? null}
            dictionary={dictionary}
          />
        </Panel>
      ) : null}
    </div>
  );
}

export type Step4ReportPanelProps = Pick<
  AnalysisStepsProps,
  | "isWorking"
  | "makeReport"
  | "report"
  | "setShowReportPage"
  | "exportReportMd"
  | "exportReportPdf"
  | "exportReportWord"
  | "runResult"
  | "runNotice"
  | "dictionary"
  | "explanation"
  | "explainLoading"
  | "requestExplanation"
  | "question"
  | "viewingVersionId"
  | "activeVersionId"
>;

export function Step4ReportPanel(props: Step4ReportPanelProps) {
  const {
    isWorking,
    makeReport,
    report,
    setShowReportPage,
    exportReportMd,
    exportReportPdf,
    exportReportWord,
    runResult,
    runNotice,
    dictionary,
    explanation,
    explainLoading,
    requestExplanation,
    question,
    viewingVersionId,
    activeVersionId
  } = props;

  return (
    <div className="dynamic-stack">
      <Panel title="报告入口" icon={<FileText size={17} />}>
        <div className="inline-report-panel">
          <div className="report-actions report-actions-row">
            <button type="button" onClick={makeReport} disabled={isWorking}>
              <FileText size={16} />
              <span>生成报告</span>
            </button>
            <button
              type="button"
              onClick={() => setShowReportPage(true)}
              disabled={!report.trim()}
              className="secondary"
            >
              <ArrowRight size={16} />
              <span>查看</span>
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
          {report.trim() ? (
            <p className="note">报告已生成。请点「查看」打开独立阅读页，主界面不再铺满预览。</p>
          ) : (
            <div className="report report-empty">尚未生成报告。点击「生成报告」开始。</div>
          )}
        </div>
      </Panel>
      {runResult ? (
        <Panel title="模型结果" icon={<Activity size={17} />}>
          <RunResultPanel
            result={runResult}
            notice={runNotice}
            dictionary={dictionary}
            explanation={explanation}
            explainLoading={explainLoading}
            onExplain={() =>
              void requestExplanation(runResult!, question.trim(), undefined, viewingVersionId ?? activeVersionId)
            }
          />
        </Panel>
      ) : null}
    </div>
  );
}