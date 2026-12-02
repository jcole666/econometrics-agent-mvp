import type { CheckpointRecord, ModelRunRecord } from "./types";

export type GraphNodeKind = "checkpoint" | "run";

export interface GraphEdge {
  from: string;
  to: string;
  type: "from_checkpoint" | "fork";
}

export interface LayoutNode {
  id: string;
  kind: GraphNodeKind;
  depth: number;
  lane: number;
  cx: number;
  cy: number;
  run?: ModelRunRecord;
  checkpoint?: CheckpointRecord;
  batchId?: string | null;
  onMainline: boolean;
}

export interface LayoutEdge {
  from: string;
  to: string;
  type: GraphEdge["type"];
  path: string;
  batchId?: string | null;
}

export interface VersionGraphLayout {
  nodes: LayoutNode[];
  edges: LayoutEdge[];
  maxLane: number;
  maxDepth: number;
  width: number;
  height: number;
}

const ROW_GAP = 88;
const LANE_GAP = 92;
const PAD_X = 56;
const PAD_Y = 48;
const NODE_R = 16;

export function runNodeId(versionId: string): string {
  return `run:${versionId}`;
}

export function checkpointNodeId(checkpointId: string): string {
  return `checkpoint:${checkpointId}`;
}

/** 真实父子边：parent_id 分叉优先；否则挂检查点；都无则作根。 */
export function buildRealEdges(
  runs: ModelRunRecord[],
  checkpoints: CheckpointRecord[]
): GraphEdge[] {
  const runIds = new Set(runs.map((run) => run.version_id));
  const cpIds = new Set(checkpoints.map((item) => item.checkpoint_id));
  const edges: GraphEdge[] = [];
  for (const run of runs) {
    const child = runNodeId(run.version_id);
    if (run.parent_id && runIds.has(run.parent_id)) {
      edges.push({ from: runNodeId(run.parent_id), to: child, type: "fork" });
    } else if (run.checkpoint_id && cpIds.has(run.checkpoint_id)) {
      edges.push({
        from: checkpointNodeId(run.checkpoint_id),
        to: child,
        type: "from_checkpoint"
      });
    }
  }
  return edges;
}

export function layoutVersionGraph(
  runs: ModelRunRecord[],
  checkpoints: CheckpointRecord[],
  headId: string | null
): VersionGraphLayout {
  const edges = buildRealEdges(runs, checkpoints);
  const children = new Map<string, string[]>();
  const parents = new Map<string, string>();
  for (const edge of edges) {
    parents.set(edge.to, edge.from);
    const list = children.get(edge.from) ?? [];
    list.push(edge.to);
    children.set(edge.from, list);
  }

  const runById = new Map(runs.map((run) => [runNodeId(run.version_id), run]));
  const cpById = new Map(
    checkpoints.map((item) => [checkpointNodeId(item.checkpoint_id), item])
  );

  const allIds = new Set<string>([
    ...checkpoints.map((item) => checkpointNodeId(item.checkpoint_id)),
    ...runs.map((run) => runNodeId(run.version_id))
  ]);

  const roots = [...allIds].filter((id) => !parents.has(id));
  roots.sort((left, right) => createdAtOf(left, runById, cpById).localeCompare(createdAtOf(right, runById, cpById)));

  for (const [, kids] of children) {
    kids.sort((left, right) => createdAtOf(left, runById, cpById).localeCompare(createdAtOf(right, runById, cpById)));
  }

  const headChain = new Set<string>();
  if (headId) {
    let cursor: string | undefined = runNodeId(headId);
    while (cursor && allIds.has(cursor)) {
      headChain.add(cursor);
      cursor = parents.get(cursor);
    }
  }

  const depth = new Map<string, number>();
  const queue = [...roots];
  for (const root of roots) depth.set(root, 0);
  while (queue.length) {
    const id = queue.shift()!;
    const nextDepth = (depth.get(id) ?? 0) + 1;
    for (const child of children.get(id) ?? []) {
      const prev = depth.get(child);
      if (prev == null || nextDepth > prev) {
        depth.set(child, nextDepth);
        queue.push(child);
      }
    }
  }
  for (const id of allIds) {
    if (!depth.has(id)) depth.set(id, 0);
  }

  const lane = new Map<string, number>();
  let nextLane = 0;

  const preferMain = (ids: string[]) =>
    [...ids].sort((left, right) => {
      const leftMain = headChain.has(left) ? 0 : 1;
      const rightMain = headChain.has(right) ? 0 : 1;
      if (leftMain !== rightMain) return leftMain - rightMain;
      return createdAtOf(left, runById, cpById).localeCompare(createdAtOf(right, runById, cpById));
    });

  const assign = (id: string, preferredLane: number | null) => {
    if (lane.has(id)) return lane.get(id)!;
    const kids = preferMain(children.get(id) ?? []);
    if (!kids.length) {
      const selfLane = preferredLane ?? nextLane++;
      lane.set(id, selfLane);
      return selfLane;
    }
    const childLanes: number[] = [];
    kids.forEach((child, index) => {
      const want = preferredLane != null && index === 0 ? preferredLane : null;
      childLanes.push(assign(child, want));
    });
    const selfLane =
      preferredLane != null
        ? preferredLane
        : (Math.min(...childLanes) + Math.max(...childLanes)) / 2;
    lane.set(id, selfLane);
    return selfLane;
  };

  preferMain(roots).forEach((root, index) => {
    assign(root, index === 0 && headChain.size ? 0 : null);
  });

  // 归一化 lane 为整数格，批并行兄弟尽量并排
  const rawLanes = [...lane.values()];
  const uniqueSorted = [...new Set(rawLanes)].sort((a, b) => a - b);
  const laneIndex = new Map(uniqueSorted.map((value, index) => [value, index]));
  for (const [id, value] of lane) {
    lane.set(id, laneIndex.get(value) ?? 0);
  }

  const nodes: LayoutNode[] = [...allIds].map((id) => {
    const d = depth.get(id) ?? 0;
    const l = lane.get(id) ?? 0;
    const run = runById.get(id);
    const checkpoint = cpById.get(id);
    return {
      id,
      kind: run ? "run" : "checkpoint",
      depth: d,
      lane: l,
      cx: PAD_X + l * LANE_GAP,
      cy: PAD_Y + d * ROW_GAP,
      run,
      checkpoint,
      batchId: run?.batch_id ?? null,
      onMainline: headChain.has(id)
    };
  });

  const pos = new Map(nodes.map((node) => [node.id, node]));
  const layoutEdges: LayoutEdge[] = edges
    .filter((edge) => pos.has(edge.from) && pos.has(edge.to))
    .map((edge) => {
      const parent = pos.get(edge.from)!;
      const child = pos.get(edge.to)!;
      const y1 = parent.cy + NODE_R + 2;
      const y2 = child.cy - NODE_R - 2;
      const midY = y1 + (y2 - y1) * 0.45;
      const path =
        Math.abs(parent.cx - child.cx) < 1
          ? `M ${parent.cx} ${y1} L ${child.cx} ${y2}`
          : `M ${parent.cx} ${y1} C ${parent.cx} ${midY}, ${child.cx} ${midY}, ${child.cx} ${y2}`;
      return {
        from: edge.from,
        to: edge.to,
        type: edge.type,
        path,
        batchId: child.batchId
      };
    });

  const maxLane = nodes.reduce((max, node) => Math.max(max, node.lane), 0);
  const maxDepth = nodes.reduce((max, node) => Math.max(max, node.depth), 0);
  return {
    nodes,
    edges: layoutEdges,
    maxLane,
    maxDepth,
    width: Math.max(360, PAD_X * 2 + maxLane * LANE_GAP),
    height: Math.max(220, PAD_Y * 2 + maxDepth * ROW_GAP)
  };
}

function createdAtOf(
  id: string,
  runs: Map<string, ModelRunRecord>,
  checkpoints: Map<string, CheckpointRecord>
): string {
  return runs.get(id)?.created_at || checkpoints.get(id)?.created_at || "";
}

export { NODE_R, PAD_X, PAD_Y, ROW_GAP, LANE_GAP };
