import { modelLabel, providerLabel } from "../resultFormatters";
import type { CollaborationCheckpoint, CheckpointTarget, ResearchPath } from "../researchPath";
import type { CaseMatchResponse, ModelRecommendation } from "../types";

export type { CheckpointTarget };

export function ResearchPathView({
  path,
  onUseQuestion
}: {
  path: ResearchPath | null;
  onUseQuestion: (question: string) => void;
}) {
  if (!path) {
    return <div className="empty">等待数据画像。</div>;
  }

  return (
    <div className="research-path">
      <div className="path-question">
        <span>当前主线</span>
        <strong>{path.question}</strong>
      </div>

      <div className="path-section">
        <div className="path-title">候选研究问题</div>
        <div className="question-candidate-list">
          {path.questionCandidates.map((item) => (
            <div className="question-candidate" key={item}>
              <p>{item}</p>
              <div>
                <button type="button" onClick={() => onUseQuestion(item)}>采用</button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="path-grid">
        <div className="path-card">
          <span>数据结构</span>
          <p>{path.structure}</p>
        </div>
        <div className="path-card">
          <span>变量设定</span>
          <p>Y：{path.outcome}</p>
          <p>X：{path.coreVariables.join(", ") || "待确认"}</p>
          {path.controls.length ? <p>控制：{path.controls.join(", ")}</p> : null}
        </div>
        <div className="path-card">
          <span>推荐方向</span>
          <strong>{modelLabel(path.model)}</strong>
          <p>{path.model === "Panel Fixed Effects" ? "适合先整理固定效应模型，再讨论因果解释边界。" : "适合先建立基准模型，再逐步加入识别设计。"}</p>
        </div>
      </div>

      <div className="path-columns">
        <div className="path-section">
          <div className="path-title">关键假设</div>
          <ul className="path-list">
            {path.assumptions.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
        <div className="path-section">
          <div className="path-title">风险边界</div>
          <ul className="path-list">
            {path.risks.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      </div>

      <div className="path-section">
        <div className="path-title">下一步判断</div>
        <div className="path-tags">
          {path.nextSteps.map((item) => (
            <span key={item}>{item}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

export function CollaborationCheckpoints({
  checkpoints,
  confirmedIds,
  onToggle,
  onFocus
}: {
  checkpoints: CollaborationCheckpoint[];
  confirmedIds: string[];
  onToggle: (id: string) => void;
  onFocus: (target: CheckpointTarget) => void;
}) {
  if (!checkpoints.length) return null;

  const confirmedCount = checkpoints.filter((item) => confirmedIds.includes(item.id)).length;

  return (
    <div className="checkpoints">
      <div className="checkpoints-head">
        <div>
          <span>协作确认</span>
          <strong>{confirmedCount}/{checkpoints.length} 已确认</strong>
        </div>
      </div>
      <div className="checkpoint-list">
        {checkpoints.map((checkpoint) => {
          const checked = confirmedIds.includes(checkpoint.id);
          return (
            <div className={`checkpoint-item ${checked ? "checkpoint-item-done" : ""}`} key={checkpoint.id}>
              <label className="checkpoint-check">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => onToggle(checkpoint.id)}
                  aria-label={`确认${checkpoint.title}`}
                />
              </label>
              <div className="checkpoint-copy">
                <div className="checkpoint-title-row">
                  <strong>{checkpoint.title}</strong>
                  <span>{checked ? "已确认" : checkpoint.badge}</span>
                </div>
                <p>{checkpoint.detail}</p>
              </div>
              <button className="checkpoint-action" type="button" onClick={() => onFocus(checkpoint.target)}>
                去处理
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function CaseDesignContrast({
  caseMatch,
  onApply,
  onRefresh
}: {
  caseMatch: CaseMatchResponse | null;
  onApply: () => void;
  onRefresh: () => void;
}) {
  const matches = caseMatch?.matches?.slice(0, 3) ?? [];
  if (!matches.length) {
    return (
      <details className="case-design-contrast">
        <summary>与本地教学案例的设计相似度</summary>
        <p className="note">尚无匹配。识别变量或填写研究问题后可刷新；不展示 DOI/系数。</p>
        <button type="button" className="secondary" onClick={onRefresh}>
          刷新案例对照
        </button>
      </details>
    );
  }
  return (
    <details className="case-design-contrast" open>
      <summary>与本地教学案例的设计相似度</summary>
      <p className="note">仅对照识别设计与角色映射，禁止当作文献引用或真实估计结果。</p>
      <ul className="case-design-list">
        {matches.map((item) => {
          const study =
            item.study && typeof item.study === "object"
              ? String((item.study as Record<string, unknown>).question || item.title || item.case_id)
              : String(item.title || item.case_id);
          const sim =
            item.similarity != null
              ? `${Math.round(Number(item.similarity) * 100)}%`
              : item.score != null
                ? String(item.score)
                : "—";
          return (
            <li key={item.case_id}>
              <strong>{item.model_id || "模型"}</strong> · 相似度 {sim}
              <p>{item.design_summary || study}</p>
              {item.identification ? <p className="note">{item.identification}</p> : null}
            </li>
          );
        })}
      </ul>
      <div className="two-buttons">
        <button type="button" className="secondary" onClick={onApply} disabled={!caseMatch?.apply_payload}>
          套用映射
        </button>
        <button type="button" className="secondary" onClick={onRefresh}>
          刷新
        </button>
      </div>
    </details>
  );
}

export function RecommendationView({
  recommendation,
  notice
}: {
  recommendation: ModelRecommendation | null;
  notice: string | null;
}) {
  if (notice) {
    return <div className="empty">{notice}</div>;
  }

  if (!recommendation) {
    return <div className="empty">模型推荐会给出适合的模型、推荐理由、检查清单和可运行代码。</div>;
  }

  return (
    <div className="stack">
      <div className="model-line">
        <strong>{modelLabel(recommendation.model)}</strong>
        <span>{providerLabel(recommendation.provider)}</span>
      </div>
      <p>{recommendation.reason}</p>
      <ul>
        {recommendation.required_checks.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      {recommendation.maas_error ? <p className="note">{recommendation.maas_error}</p> : null}
      {recommendation.maas_note ? <p className="note">{recommendation.maas_note}</p> : null}
      <pre className="code">{recommendation.generated_code}</pre>
    </div>
  );
}