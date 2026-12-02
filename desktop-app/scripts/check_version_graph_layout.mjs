/**
 * 布局边语义自检：必须跟 parent_id / checkpoint_id 真实关系一致，
 * 禁止按时间切层假父子（旧 shapeTree 行为）。
 */
function buildRealEdges(runs, checkpoints) {
  const runIds = new Set(runs.map((run) => run.version_id));
  const cpIds = new Set(checkpoints.map((item) => item.checkpoint_id));
  const edges = [];
  for (const run of runs) {
    const child = `run:${run.version_id}`;
    if (run.parent_id && runIds.has(run.parent_id)) {
      edges.push({ from: `run:${run.parent_id}`, to: child, type: "fork" });
    } else if (run.checkpoint_id && cpIds.has(run.checkpoint_id)) {
      edges.push({ from: `checkpoint:${run.checkpoint_id}`, to: child, type: "from_checkpoint" });
    }
  }
  return edges;
}

const checkpoints = [{ checkpoint_id: "cp001", created_at: "2026-12-01T10:00:00+08:00" }];
const runs = [
  {
    version_id: "v001",
    parent_id: null,
    checkpoint_id: "cp001",
    batch_id: "b001",
    created_at: "2026-12-01T10:01:00+08:00"
  },
  {
    version_id: "v002",
    parent_id: null,
    checkpoint_id: "cp001",
    batch_id: "b001",
    created_at: "2026-12-01T10:02:00+08:00"
  },
  {
    version_id: "v003",
    parent_id: "v001",
    checkpoint_id: "cp001",
    batch_id: null,
    created_at: "2026-12-01T10:03:00+08:00"
  }
];

const edges = buildRealEdges(runs, checkpoints);
const edgeSet = new Set(edges.map((edge) => `${edge.from}->${edge.to}:${edge.type}`));

function assert(cond, message) {
  if (!cond) {
    console.error("FAIL:", message);
    process.exitCode = 1;
  }
}

assert(edgeSet.has("checkpoint:cp001->run:v001:from_checkpoint"), "v001 hangs under checkpoint");
assert(edgeSet.has("checkpoint:cp001->run:v002:from_checkpoint"), "v002 hangs under checkpoint");
assert(edgeSet.has("run:v001->run:v003:fork"), "v003 forks from v001");
assert(!edgeSet.has("run:v002->run:v003:fork"), "no fake time-layer parent between v002 and v003");
assert(edges.length === 3, `expected 3 real edges, got ${edges.length}`);

if (!process.exitCode) {
  console.log("version graph layout edge semantics OK");
}
