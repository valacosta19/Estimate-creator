import type { Edge, Point } from './domain.js';

export const GRID_BOUNDS = { minX: 1, maxX: 17, minY: 1, maxY: 14 } as const;

export function snapPoint(point: Point): Point {
  return {
    x: Math.max(GRID_BOUNDS.minX, Math.min(GRID_BOUNDS.maxX, Math.round(point.x))),
    y: Math.max(GRID_BOUNDS.minY, Math.min(GRID_BOUNDS.maxY, Math.round(point.y)))
  };
}

export function orthogonalPoint(previous: Point, candidate: Point): Point {
  const snapped = snapPoint(candidate);
  const dx = Math.abs(snapped.x - previous.x);
  const dy = Math.abs(snapped.y - previous.y);
  return dx >= dy ? { x: snapped.x, y: previous.y } : { x: previous.x, y: snapped.y };
}

export function closeOrthogonalPoints(points: Point[]): Point[] {
  if (points.length < 3) return points;
  const first = points[0];
  const last = points.at(-1)!;
  if (first.x === last.x || first.y === last.y) return points;
  const horizontal = { x: first.x, y: last.y };
  const vertical = { x: last.x, y: first.y };
  // Close in whichever direction avoids retracing or crossing existing segments.
  const candidate = [...points, horizontal];
  if (validOutline(edgesFromPoints([...candidate, first], false, () => ''))) return candidate;
  return [...points, vertical];
}

export function edgesFromPoints(points: Point[], closed = false, idFactory: () => string = () => crypto.randomUUID()): Edge[] {
  const path = closed ? closeOrthogonalPoints(points) : points;
  const edges: Edge[] = [];
  for (let index = 1; index < path.length; index++) {
    const start = path[index - 1];
    const end = path[index];
    if (start.x !== end.x || start.y !== end.y) edges.push({ id: idFactory(), start, end, gutter: true });
  }
  if (closed && path.length >= 3) {
    const start = path.at(-1)!;
    const end = path[0];
    if (start.x !== end.x || start.y !== end.y) edges.push({ id: idFactory(), start, end, gutter: true });
  }
  return edges;
}

export function nearestPointOnEdges(point: Point, edges: Edge[], maxDistance = 1.25): Point | null {
  let nearest: { point: Point; distance: number } | null = null;
  for (const edge of edges) {
    const minX = Math.min(edge.start.x, edge.end.x);
    const maxX = Math.max(edge.start.x, edge.end.x);
    const minY = Math.min(edge.start.y, edge.end.y);
    const maxY = Math.max(edge.start.y, edge.end.y);
    const projected = edge.start.y === edge.end.y
      ? { x: Math.max(minX, Math.min(maxX, point.x)), y: edge.start.y }
      : { x: edge.start.x, y: Math.max(minY, Math.min(maxY, point.y)) };
    const distance = Math.hypot(projected.x - point.x, projected.y - point.y);
    if (distance <= maxDistance && (!nearest || distance < nearest.distance)) nearest = { point: projected, distance };
  }
  return nearest?.point ?? null;
}

// Include the closing segment. Adjacent sides can share a point, never a stretch.
export function validOutline(edges: Edge[]) {
  if (edges.length < 4) return false;
  for (let i = 0; i < edges.length; i++) {
    const a = edges[i];
    const next = edges[(i + 1) % edges.length];
    if (a.end.x !== next.start.x || a.end.y !== next.start.y) return false;
    if ((a.start.x === a.end.x) === (a.start.y === a.end.y)) return false;
    for (let j = i + 1; j < edges.length; j++) {
      const b = edges[j];
      const overlap = (axis: keyof Point) =>
        Math.min(Math.max(a.start[axis], a.end[axis]), Math.max(b.start[axis], b.end[axis]))
        - Math.max(Math.min(a.start[axis], a.end[axis]), Math.min(b.start[axis], b.end[axis]));
      const x = overlap('x'), y = overlap('y');
      if (x < 0 || y < 0) continue;
      const neighbours = j === i + 1 || (i === 0 && j === edges.length - 1);
      if (!neighbours || x + y > 0) return false;
    }
  }
  return true;
}
