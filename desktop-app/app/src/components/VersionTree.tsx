import { useEffect, useMemo, useRef, useState } from "react";

import type { CheckpointRecord, ModelRunRecord, VariableDictionary } from "../types";
import { displayName } from "../variableDictionary";
import {
  NODE_R,
  layoutVersionGraph,
  type LayoutNode
} from "../versionGraphLayout";

interface Props {
  runs: ModelRunRecord[];
  checkpoints?: CheckpointRecord[];
  activeVersionId: string | null;
  viewingVersionId: string | null;
  dictionary: VariableDictionary | null;
  onOpen: (record: ModelRunRecord) => void;
  onContinue: (record: ModelRunRecord) => void;
  onRestoreCheckpoint?: (checkpointId: string) => void;
  compact?: boolean;
}

const BATCH_PALETTE = ["#8fa398", "#9a8f7a", "#7a8fa3", "#a38f9a", "#8f9a7a"] as const;
const CP_FILL = "#ebe4d6";
const RUN_FILL = "#d5e6dc";

export function VersionTree({
  runs,
  checkpoints = [],
  activeVersionId,
  viewingVersionId,
  dictionary,
  onOpen,
  onContinue,
  onRestoreCheckpoint,
  compact = false
}: Props) {
  // 默认只展示最近一段，避免示例反复跑后一打开就铺满 004–013。
  const recentRuns = useMemo(() => {
    if (runs.length <= 12) return runs;
    return runs.slice(-12);
  }, [runs]);
  const recentCheckpoints = useMemo(() => {
    if (!checkpoints.length) return checkpoints;
    const linked = new Set(recentRuns.map((run) => run.checkpoint_id).filter(Boolean));
    const kept = checkpoints.filter((item) => linked.has(item.checkpoint_id));
    return kept.length ? kept : checkpoints.slice(-6);
  }, [checkpoints, recentRuns]);
  const layout = useMemo(
    () => layoutVersionGraph(recentRuns, recentCheckpoints, activeVersionId),
    [recentRuns, recentCheckpoints, activeVersionId]
  );
  const truncated = runs.length > recentRuns.length;
  const [hoverId, setHoverId] = useState<string | null>(null);
  const hideTimer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (hideTimer.current) window.clearTimeout(hideTimer.current);
    };
  }, []);

  function showHover(id: string) {
    if (hideTimer.current) {
      window.clearTimeout(hideTimer.current);
      hideTimer.current = null;
    }
    setHoverId(id);
  }

  function scheduleHide(id: string) {
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => {
      setHoverId((current) => (current === id ? null : current));
      hideTimer.current = null;
    }, 220);
  }

  if (!runs.length && !checkpoints.length) {
    return <div className="empty compact-empty">还没有版本图。跑一次模型或改设定后再跑，才会出现检查点与运行节点。</div>;
  }

  const hoverNode = layout.nodes.find((node) => node.id === hoverId) ?? null;
  const batchTone = batchColorMap(layout.nodes);

  return (
    <div className={`version-tree version-tree-dots version-tree-git ${compact ? "is-minimap" : ""}`}>
      <div className="version-tree-scroll">
        <div className="version-tree-canvas" style={{ width: layout.width, height: layout.height }}>
          <svg
            className="version-tree-wires"
            viewBox={`0 0 ${layout.width} ${layout.height}`}
            width={layout.width}
            height={layout.height}
            role="img"
            aria-label="Git 风格版本图"
          >
            {layout.edges.map((edge) => (
              <path
                key={`${edge.from}-${edge.to}`}
                d={edge.path}
                className={`version-tree-edge ${edge.type === "from_checkpoint" ? "is-checkpoint-edge" : "is-fork-edge"}`}
                stroke={edge.batchId ? batchTone.get(edge.batchId) : undefined}
                fill="none"
              />
            ))}
            {layout.nodes.map((node) => {
              const isHead = node.run?.version_id === activeVersionId;
              const isViewing = node.run?.version_id === viewingVersionId;
              const isHover = node.id === hoverId;
              const batchStroke = node.batchId ? batchTone.get(node.batchId) : undefined;
              return (
                <g
                  key={node.id}
                  transform={`translate(${node.cx}, ${node.cy})`}
                  className={[
                    "version-dot",
                    node.kind === "checkpoint" ? "is-checkpoint" : "is-run",
                    isHead ? "is-head" : "",
                    isViewing ? "is-viewing" : "",
                    isHover ? "is-hover" : "",
                    node.onMainline ? "is-mainline" : ""
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  onMouseEnter={() => showHover(node.id)}
                  onMouseLeave={() => scheduleHide(node.id)}
                  onFocus={() => showHover(node.id)}
                  onBlur={() => scheduleHide(node.id)}
                  onClick={() => {
                    if (node.run) onOpen(node.run);
                    else if (node.checkpoint?.checkpoint_id && onRestoreCheckpoint) {
                      onRestoreCheckpoint(node.checkpoint.checkpoint_id);
                    }
                  }}
                  tabIndex={0}
                  role="button"
                  aria-label={
                    node.kind === "checkpoint"
                      ? `冻结点 ${node.checkpoint?.checkpoint_id}`
                      : `${node.run?.version_id} ${shortQuestion(node.run!, 40)}`
                  }
                >
                  <circle r={NODE_R + 10} className="version-dot-halo" />
                  {node.kind === "checkpoint" ? (
                    <rect
                      x={-NODE_R}
                      y={-NODE_R}
                      width={NODE_R * 2}
                      height={NODE_R * 2}
                      rx={3}
                      transform="rotate(45)"
                      fill={CP_FILL}
                      className="version-dot-core version-checkpoint-core"
                    />
                  ) : (
                    <circle
                      r={NODE_R}
                      fill={isHead ? "#d9e8df" : RUN_FILL}
                      stroke={batchStroke}
                      className="version-dot-core"
                    />
                  )}
                  <text y={4} textAnchor="middle" className="version-dot-mark">
                    {node.kind === "checkpoint"
                      ? shortCheckpoint(node.checkpoint?.checkpoint_id || "")
                      : shortId(node.run?.version_id || "")}
                  </text>
                  {isHead ? (
                    <text y={NODE_R + 14} textAnchor="middle" className="version-head-label">
                      HEAD
                    </text>
                  ) : null}
                  {node.batchId ? (
                    <text y={-(NODE_R + 10)} textAnchor="middle" className="version-batch-label">
                      {shortBatch(node.batchId)}
                    </text>
                  ) : null}
                </g>
              );
            })}
          </svg>

          {hoverNode ? (
            <aside
              className={`version-hover-card ${hoverCardSide(hoverNode, layout.width)}`}
              style={hoverCardStyle(hoverNode, layout.width, layout.height)}
              onMouseEnter={() => showHover(hoverNode.id)}
              onMouseLeave={() => scheduleHide(hoverNode.id)}
            >
              <span className="version-hover-bridge" aria-hidden="true" />
              {hoverNode.kind === "checkpoint" ? (
                <>
                  <header>
                    <strong>{hoverNode.checkpoint?.checkpoint_id}</strong>
                    <span className="run-chip soft">冻结点</span>
                  </header>
                  <p className="version-hover-vars">
                    {hoverNode.checkpoint?.research_question?.trim() || "跑前冻结的数据与字典快照"}
                  </p>
                  <p className="version-hover-parent">
                    hash={(hoverNode.checkpoint?.dataset_hash || "—").slice(0, 12)}
                  </p>
                  {onRestoreCheckpoint && hoverNode.checkpoint?.checkpoint_id ? (
                    <div className="version-hover-actions">
                      <button
                        type="button"
                        className="secondary"
                        onClick={() => onRestoreCheckpoint(hoverNode.checkpoint!.checkpoint_id)}
                      >
                        恢复工作区
                      </button>
                    </div>
                  ) : null}
                </>
              ) : hoverNode.run ? (
                <>
                  <header>
                    <strong>{hoverNode.run.version_id}</strong>
                    {hoverNode.run.version_id === activeVersionId ? (
                      <span className="run-chip soft">HEAD</span>
                    ) : null}
                    <span>{hoverNode.run.model}</span>
                    {hoverNode.run.batch_id ? (
                      <span className="run-chip soft">批 {hoverNode.run.batch_id}</span>
                    ) : null}
                  </header>
                  <p className="version-hover-vars">
                    Y={displayName(hoverNode.run.config.dependent_variable, dictionary) || "—"}
                  </p>
                  <p className="version-hover-vars">
                    X=
                    {hoverNode.run.config.independent_variables.length
                      ? hoverNode.run.config.independent_variables
                          .map((item) => displayName(item, dictionary))
                          .join("、")
                      : "—"}
                  </p>
                  <p className="version-hover-parent">
                    {[
                      hoverNode.run.checkpoint_id ? `检查点 ${hoverNode.run.checkpoint_id}` : null,
                      hoverNode.run.parent_id ? `分叉自 ${hoverNode.run.parent_id}` : null,
                      !hoverNode.run.parent_id && !hoverNode.run.checkpoint_id ? "根运行" : null
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  <div className="version-hover-actions">
                    <button type="button" className="secondary" onClick={() => onOpen(hoverNode.run!)}>
                      查看结果
                    </button>
                    <button type="button" className="secondary" onClick={() => onContinue(hoverNode.run!)}>
                      接着探究
                    </button>
                  </div>
                </>
              ) : null}
            </aside>
          ) : (
            <p className="version-tree-hint">
              {compact
                ? "迷你版本图：菱形=冻结点，圆点=运行"
                : truncated
                  ? `仅显示最近 ${recentRuns.length} 次运行（共 ${runs.length}）；悬停节点可看完整 Y/X`
                  : "真实 DAG：菱形=冻结点，圆点=运行；悬停可看详情，改设定再跑才会新增节点"}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function batchColorMap(nodes: LayoutNode[]) {
  const map = new Map<string, string>();
  let index = 0;
  for (const node of nodes) {
    if (!node.batchId || map.has(node.batchId)) continue;
    map.set(node.batchId, BATCH_PALETTE[index % BATCH_PALETTE.length]);
    index += 1;
  }
  return map;
}

function hoverCardSide(node: LayoutNode, width: number) {
  return node.cx + 28 + 248 < width - 8 ? "is-right" : "is-left";
}

function hoverCardStyle(node: LayoutNode, width: number, height: number) {
  const cardW = 280;
  const cardH = 220;
  const preferRight = hoverCardSide(node, width) === "is-right";
  const left = preferRight ? node.cx + 26 : Math.max(8, node.cx - cardW - 26);
  const top = clamp(node.cy - 24, 8, Math.max(8, height - cardH - 8));
  return { left, top, width: cardW, maxHeight: cardH };
}

function shortQuestion(run: ModelRunRecord, max = 28) {
  const text = (run.research_question || run.model).trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function shortId(id: string) {
  const match = id.match(/(\d+)$/);
  return match ? match[1] : id.slice(-3);
}

function shortCheckpoint(id: string) {
  const match = id.match(/(\d+)$/);
  return match ? `C${match[1]}` : id.slice(0, 3);
}

function shortBatch(id: string) {
  const match = id.match(/(\d+)$/);
  return match ? `b${match[1]}` : id.slice(0, 4);
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}
