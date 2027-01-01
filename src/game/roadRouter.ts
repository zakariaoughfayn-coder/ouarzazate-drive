// Road-graph shortest-path router built strictly on real OpenStreetMap Tabounte roads.
// Ensures GPS blue routes ALWAYS follow actual streets & tracks and NEVER cut through buildings.
import { OSM_ROADS } from './tabounteOsmData';

interface GraphNode {
  id: number;
  x: number;
  z: number;
  edges: { to: number; cost: number; dist: number }[];
}

let cachedNodes: GraphNode[] | null = null;

function buildGraph(): GraphNode[] {
  if (cachedNodes) return cachedNodes;
  const nodes: GraphNode[] = [];
  const snapRadiusSq = 3.2 * 3.2;

  const getOrCreate = (x: number, z: number): number => {
    for (let i = 0; i < nodes.length; i++) {
      const dx = nodes[i].x - x;
      const dz = nodes[i].z - z;
      if (dx * dx + dz * dz <= snapRadiusSq) return i;
    }
    const id = nodes.length;
    nodes.push({ id, x, z, edges: [] });
    return id;
  };

  for (const road of OSM_ROADS) {
    const speedWeight = road.asphalt ? 0.62 : road.highway === 'track' ? 1.15 : 1.0;
    for (let i = 0; i < road.points.length - 1; i++) {
      const [ax, az] = road.points[i];
      const [bx, bz] = road.points[i + 1];
      const a = getOrCreate(ax, az);
      const b = getOrCreate(bx, bz);
      if (a === b) continue;
      const dist = Math.hypot(nodes[b].x - nodes[a].x, nodes[b].z - nodes[a].z);
      const cost = dist * speedWeight;
      nodes[a].edges.push({ to: b, cost, dist });
      nodes[b].edges.push({ to: a, cost, dist });
    }
  }

  cachedNodes = nodes;
  return nodes;
}

function nearestNode(nodes: GraphNode[], x: number, z: number): number {
  let best = 0;
  let bestSq = Infinity;
  for (let i = 0; i < nodes.length; i++) {
    const dx = nodes[i].x - x;
    const dz = nodes[i].z - z;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestSq) {
      bestSq = dSq;
      best = i;
    }
  }
  return best;
}

export interface OsmRouteResult {
  worldPath: [number, number][];
  distanceMeters: number;
  durationMillis: number;
}

/**
 * Computes a shortest road-only path strictly along OpenStreetMap Tabounte roads.
 * Never returns straight-line shortcuts cutting across building footprints.
 */
export function computeOsmRoute(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number
): OsmRouteResult | null {
  const nodes = buildGraph();
  if (nodes.length < 2) return null;

  const start = nearestNode(nodes, fromX, fromZ);
  const goal = nearestNode(nodes, toX, toZ);

  const distArr = new Float64Array(nodes.length).fill(Infinity);
  const prev = new Int32Array(nodes.length).fill(-1);
  const visited = new Uint8Array(nodes.length);
  distArr[start] = 0;

  for (let iter = 0; iter < nodes.length; iter++) {
    let u = -1;
    let best = Infinity;
    for (let i = 0; i < nodes.length; i++) {
      if (!visited[i] && distArr[i] < best) {
        best = distArr[i];
        u = i;
      }
    }
    if (u === -1 || u === goal) break;
    visited[u] = 1;

    const edges = nodes[u].edges;
    for (let e = 0; e < edges.length; e++) {
      const edge = edges[e];
      if (visited[edge.to]) continue;
      const alt = distArr[u] + edge.cost;
      if (alt < distArr[edge.to]) {
        distArr[edge.to] = alt;
        prev[edge.to] = u;
      }
    }
  }

  if (prev[goal] === -1 && start !== goal) {
    return null;
  }

  const path: [number, number][] = [];
  let cur = goal;
  while (cur !== -1) {
    path.push([nodes[cur].x, nodes[cur].z]);
    if (cur === start) break;
    cur = prev[cur];
  }
  path.reverse();

  let totalMeters = 0;
  for (let i = 0; i < path.length - 1; i++) {
    totalMeters += Math.hypot(path[i + 1][0] - path[i][0], path[i + 1][1] - path[i][1]);
  }
  // Average ~32 km/h (8.9 m/s) across neighborhood streets + RN9
  const durationMillis = Math.max(15000, Math.round((totalMeters / 8.9) * 1000));
  return { worldPath: path, distanceMeters: totalMeters, durationMillis };
}
