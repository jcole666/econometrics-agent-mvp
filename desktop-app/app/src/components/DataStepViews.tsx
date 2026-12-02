import { dtypeLabel } from "../dtypeLabel";
import { formatPercent } from "../resultFormatters";
import { dataQualityRisks } from "../researchPath";
import { isSampleProfile, SAMPLE_SCENARIO, type SampleStage } from "../sampleScenario";
import type { DataProfile, VariableDictionary } from "../types";
import { RelationshipNetwork } from "./RelationshipNetwork";

export function SampleScenarioBrief({
  profile,
  stage
}: {
  profile: DataProfile | null;
  stage: SampleStage;
}) {
  if (stage === "idle" && !isSampleProfile(profile)) return null;

  return (
    <details className="scenario-brief">
      <summary>
        <span>示例说明</span>
        <strong>{SAMPLE_SCENARIO.brief.title}</strong>
      </summary>
      <p>
        这份示例数据把多个城市跨年份数据放在一起，用来学习从字段画像、变量设定到模型运行的完整流程。你可以直接换成自己的 CSV 或 Excel。
      </p>
      <div className="scenario-learning-list">
        {SAMPLE_SCENARIO.learningSteps.map((step, index) => (
          <div key={step}>
            <strong>{index + 1}</strong>
            <span>{step}</span>
          </div>
        ))}
      </div>
      <div className="scenario-grid">
        <div>
          <span>研究对象</span>
          <strong>{SAMPLE_SCENARIO.brief.subject}</strong>
        </div>
        <div>
          <span>识别路径</span>
          <strong>{SAMPLE_SCENARIO.brief.method}</strong>
        </div>
        <div>
          <span>学习重点</span>
          <strong>{SAMPLE_SCENARIO.brief.focus}</strong>
        </div>
      </div>
      <div className="scenario-field-list">
        {SAMPLE_SCENARIO.fields.map(([name, label]) => (
          <span key={name}>
            <strong>{name}</strong>
            {label}
          </span>
        ))}
      </div>
    </details>
  );
}

export function VariableColumnReference({ profile }: { profile: DataProfile | null }) {
  if (!profile) {
    return (
      <div className="variable-reference variable-reference-empty">
        生成字段画像后，这里会显示可用字段参考。
      </div>
    );
  }

  const numericColumns = profile.columns.filter((column) => (
    column.kind === "数值" || /int|float|double|number|decimal/i.test(column.dtype)
  ));
  const entityNames = new Set([
    ...(profile.diagnostics?.possible_entity_columns ?? []),
    profile.diagnostics?.panel_hint?.entity_column
  ].filter(Boolean));
  const timeNames = new Set([
    ...(profile.diagnostics?.possible_time_columns ?? []),
    profile.diagnostics?.panel_hint?.time_column
  ].filter(Boolean));
  const structureColumns = profile.columns.filter((column) => entityNames.has(column.name) || timeNames.has(column.name));
  const used = new Set([...numericColumns, ...structureColumns].map((column) => column.name));
  const otherColumns = profile.columns.filter((column) => !used.has(column.name));
  const groups = [
    { title: "Y / X 候选", columns: numericColumns.slice(0, 10) },
    { title: "个体 / 时间", columns: structureColumns.slice(0, 8) },
    { title: "其他字段", columns: otherColumns.slice(0, 8) }
  ].filter((group) => group.columns.length > 0);

  return (
    <div className="variable-reference">
      <div className="variable-reference-head">
        <span>字段参考</span>
        <strong>{profile.columns.length} 列</strong>
      </div>
      <div className="variable-reference-groups">
        {groups.map((group) => (
          <div className="variable-reference-group" key={group.title}>
            <span>{group.title}</span>
            <div>
              {group.columns.map((column) => (
                <span className="variable-chip" key={`${group.title}-${column.name}`} title={`${column.name} · ${dtypeLabel(column.dtype)}`}>
                  {column.name}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DataQualityBrief({
  profile
}: {
  profile: DataProfile | null;
}) {
  if (!profile) return null;

  const diagnostics = profile.diagnostics;
  const riskItems = dataQualityRisks(profile);

  if (!diagnostics) {
    return (
      <div className="quality-brief">
        <div className="quality-head">
          <span>数据体检</span>
          <strong>基础</strong>
        </div>
        <div className="quality-metrics">
          <div>
            <strong>{profile.rows}</strong>
            <span>样本量</span>
          </div>
          <div>
            <strong>{profile.columns_count}</strong>
            <span>字段数</span>
          </div>
        </div>
      </div>
    );
  }

  const panel = diagnostics.panel_hint;
  const riskCount = (
    (diagnostics.duplicate_rows > 0 ? 1 : 0) +
    diagnostics.high_missing_columns.length +
    diagnostics.constant_columns.length +
    diagnostics.outlier_columns.length +
    diagnostics.modeling_warnings.length
  );

  return (
    <div className="quality-brief">
      <div className="quality-head">
        <span>数据体检</span>
        <strong>概览</strong>
      </div>
      <div className="quality-metrics">
        <div>
          <strong>{formatPercent(diagnostics.missing_rate)}</strong>
          <span>缺失率</span>
        </div>
        <div>
          <strong>{diagnostics.duplicate_rows}</strong>
          <span>重复行</span>
        </div>
        <div>
          <strong>{riskCount}</strong>
          <span>风险项</span>
        </div>
        <div>
          <strong>{diagnostics.relationship_hints.length}</strong>
          <span>关系线索</span>
        </div>
      </div>
      {panel ? (
        <div className="quality-panel-line">
          <strong>{panel.entity_column} × {panel.time_column}</strong>
          <span>{panel.units} 个个体，{panel.periods} 期，{panel.is_balanced ? "平衡面板" : `缺 ${panel.missing_cells} 格`}</span>
        </div>
      ) : null}
      <ul className="quality-risk-list">
        {(riskItems.length ? riskItems : ["暂未发现明显质量风险。"]).map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

export function ProfileTable({ profile, dictionary }: { profile: DataProfile | null; dictionary?: VariableDictionary | null }) {
  if (!profile) {
    return <div className="empty">尚未生成字段画像。</div>;
  }

  const diagnostics = profile.diagnostics;

  return (
    <div className="profile-stack">
      {diagnostics ? (
        <DataDiagnosticsView profile={profile} dictionary={dictionary} />
      ) : (
        <div className="metric-row">
          <span>{profile.rows} 行</span>
          <span>{profile.columns_count} 列</span>
        </div>
      )}

      <details className="profile-details">
        <summary>字段明细（{profile.columns_count} 列）</summary>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>字段</th>
                <th>类型</th>
                <th>缺失</th>
                <th>样例</th>
              </tr>
            </thead>
            <tbody>
              {profile.columns.map((column) => {
                const entry = dictionary?.entries?.[column.name];
                return (
                  <tr key={column.name}>
                    <td title={entry?.description ?? column.name}>
                      <strong>{entry?.label || column.name}</strong>
                      {entry?.label && entry.label !== column.name ? (
                        <span className="note"> · {column.name}</span>
                      ) : null}
                    </td>
                    <td>{column.kind ?? dtypeLabel(column.dtype)}</td>
                    <td>{formatPercent(column.missing_rate)}</td>
                    <td title={column.sample_values.join(", ")}>{column.sample_values.slice(0, 3).join(", ")}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

export function DataDiagnosticsView({ profile, dictionary }: { profile: DataProfile; dictionary?: VariableDictionary | null }) {
  const diagnostics = profile.diagnostics;
  if (!diagnostics) return null;

  const panel = diagnostics.panel_hint;
  const riskItems = [
    ...diagnostics.modeling_warnings.map((item) => `${item.name}：${item.reason}`),
    ...diagnostics.outlier_columns.map((item) => `${item.name}：发现 ${item.outliers} 个 IQR 异常值`),
  ];

  if (diagnostics.duplicate_rows > 0) {
    riskItems.unshift(`重复行：${diagnostics.duplicate_rows} 行`);
  }

  if (riskItems.length === 0) {
    riskItems.push("暂未发现明显质量风险。");
  }

  return (
    <div className="diagnostics">
      <div className="diagnostic-cards">
        <div className="diagnostic-card">
          <span>样本量</span>
          <strong>{profile.rows}</strong>
          <small>{profile.columns_count} 个字段</small>
        </div>
        <div className="diagnostic-card">
          <span>总缺失</span>
          <strong>{formatPercent(diagnostics.missing_rate)}</strong>
          <small>{diagnostics.total_missing} 个单元格</small>
        </div>
        <div className="diagnostic-card">
          <span>重复行</span>
          <strong>{diagnostics.duplicate_rows}</strong>
          <small>{diagnostics.duplicate_rows ? "需要核查" : "未发现"}</small>
        </div>
        <div className="diagnostic-card">
          <span>字段类型</span>
          <strong>{diagnostics.numeric_columns}/{diagnostics.categorical_columns}</strong>
          <small>数值 / 分类文本</small>
        </div>
      </div>

      <div className="diagnostic-section">
        <div className="diagnostic-title">结构识别</div>
        <div className="diagnostic-tags">
          <span>时间列：{diagnostics.possible_time_columns.join(", ") || "未识别"}</span>
          <span>个体/地区列：{diagnostics.possible_entity_columns.join(", ") || "未识别"}</span>
          <span>时间类型字段：{diagnostics.datetime_columns}</span>
        </div>
        {panel ? (
          <div className="panel-hint">
            <strong>{panel.entity_column} × {panel.time_column}</strong>
            <span>{panel.units} 个个体，{panel.periods} 期，{panel.is_balanced ? "平衡面板" : `缺 ${panel.missing_cells} 个观测格`}</span>
          </div>
        ) : null}
      </div>

      <div className="diagnostic-section">
        <div className="diagnostic-title">分类字段</div>
        <div className="diagnostic-tags">
          {diagnostics.categorical_summaries.length ? (
            diagnostics.categorical_summaries.slice(0, 6).map((item) => (
              <span key={item.name}>{item.name}：{item.unique} 类</span>
            ))
          ) : (
            <span>暂无分类字段</span>
          )}
        </div>
      </div>

      <div className="diagnostic-section">
        <div className="diagnostic-title">关系线索</div>
        {diagnostics.relationship_hints?.length ? (
          <>
            <RelationshipNetwork hints={diagnostics.relationship_hints.slice(0, 8)} dictionary={dictionary} />
            <div className="relationship-list">
              {diagnostics.relationship_hints.slice(0, 5).map((item) => (
                <div className="relationship-item" key={`${item.left}-${item.right}`}>
                  <div>
                    <strong>{item.left}</strong>
                    <span>{item.direction}</span>
                    <strong>{item.right}</strong>
                  </div>
                  <p>{item.method} = {item.score.toFixed(3)}；{item.note}</p>
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="empty compact-empty">暂未发现明显变量关系。</div>
        )}
      </div>

      <div className="diagnostic-section">
        <div className="diagnostic-title">风险提示</div>
        <ul className="diagnostic-list">
          {riskItems.slice(0, 8).map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}