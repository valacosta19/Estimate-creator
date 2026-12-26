import type { Edge, Downspout, Extra, MaterialItem, Point, Settings } from './domain.js';
import { nearestPointOnEdges } from './geometry.js';

export const edgeLength = (edge: Edge) => edge.lengthFt ?? Math.abs(edge.end.x - edge.start.x) + Math.abs(edge.end.y - edge.start.y);
export const polygonArea = (edges: Edge[]) => Math.abs(edges.reduce((sum, edge) => sum + edge.start.x * edge.end.y - edge.end.x * edge.start.y, 0) / 2);

const hundredths = (value: number) => Math.round((value + Number.EPSILON * value) * 100);
const enabled = (edge: Edge) => edge.gutter && edgeLength(edge) > 0 &&
  (edge.start.x !== edge.end.x || edge.start.y !== edge.end.y);
export const gutterFeet = (edges: Edge[]) =>
  edges.filter(enabled).reduce((sum, edge) => sum + hundredths(edgeLength(edge)), 0) / 100;

export function connectedDownspouts(edges: Edge[], downspouts: Downspout[]) {
  const active = edges.filter(enabled);
  return downspouts.filter(d => nearestPointOnEdges(d, active, 1e-6) !== null);
}

// Endpoints, rather than the order of the sides, determine which pieces meet.
export function gutterLayout(edges: Edge[], spacing: number) {
  const endpoints = new Map<string, Edge[]>();
  const key = (p: Point) => p.x + ',' + p.y;
  const remaining = new Set(edges.filter(enabled));
  for (const edge of remaining) {
    for (const point of [edge.start, edge.end]) {
      const k = key(point);
      if (!endpoints.has(k)) endpoints.set(k, []);
      endpoints.get(k)!.push(edge);
    }
  }

  let corners = 0, endCaps = 0, hangers = 0;
  for (const incident of endpoints.values()) {
    if (incident.length === 1) endCaps++;
    if (incident.length !== 2) continue;
    const [a, b] = incident;
    const cross = (a.end.x - a.start.x) * (b.end.y - b.start.y)
      - (a.end.y - a.start.y) * (b.end.x - b.start.x);
    if (cross !== 0) corners++;
  }

  // A fraction of a hanger cannot be shared across separate runs.
  for (const first of remaining) {
    const stack = [first];
    let length = 0;
    while (stack.length) {
      const edge = stack.pop()!;
      if (!remaining.delete(edge)) continue;
      length += hundredths(edgeLength(edge));
      for (const point of [edge.start, edge.end]) {
        stack.push(...endpoints.get(key(point))!);
      }
    }
    hangers += Math.ceil(length / Math.max(1, hundredths(spacing)));
  }
  // Existing allowance: one tube per six sealed joints or ends.
  return { corners, endCaps, hangers, sealant: Math.ceil((corners + endCaps) / 6) };
}

export const cornerCount = (edges: Edge[]) => gutterLayout(edges, 1).corners;

export function calculateMaterials(edges: Edge[], downspouts: Downspout[], settings: Pick<Settings, 'catalog'>): MaterialItem[] {
  const c = settings.catalog;
  const layout = gutterLayout(edges, c.hangerSpacingFt);
  const dsFt = connectedDownspouts(edges, downspouts).reduce((sum, d) => sum + hundredths(d.lengthFt), 0) / 100;
  return [
    { id: 'gutter', name: 'Seamless gutter', unit: 'ft', quantity: gutterFeet(edges), unitPrice: c.gutterPriceFt, automatic: true },
    { id: 'downspout', name: 'Downspout', unit: 'ft', quantity: dsFt, unitPrice: c.downspoutPriceFt, automatic: true },
    { id: 'hanger', name: 'Hidden hanger', unit: 'ea', quantity: layout.hangers, unitPrice: c.hangerPrice, automatic: true },
    { id: 'corner', name: 'Corners', unit: 'ea', quantity: layout.corners, unitPrice: c.cornerPrice, automatic: true },
    { id: 'end-cap', name: 'End caps', unit: 'ea', quantity: layout.endCaps, unitPrice: c.endCapPrice, automatic: true },
    { id: 'sealant', name: 'Sealant', unit: 'tube', quantity: layout.sealant, unitPrice: c.sealantPrice, automatic: true }
  ];
}

// Unit prices and manual quantity overrides are independent of the drawing.
export function updateMaterials(calculated: MaterialItem[], previous: MaterialItem[]) {
  return calculated.map(item => {
    const old = previous.find(row => row.id === item.id);
    if (!old) return item;
    return {
      ...item, unitPrice: old.unitPrice, automatic: old.automatic,
      quantity: old.automatic ? item.quantity : old.quantity
    };
  });
}

type Line = Pick<MaterialItem, 'quantity' | 'unitPrice'>;
const lineCents = (item: Line) => hundredths(item.quantity * item.unitPrice);
export const lineAmount = (item: Line) => lineCents(item) / 100;
export const depositAmount = (total: number, rate: number) => hundredths(total * rate) / 100;

export function totals(materials: MaterialItem[], extras: Extra[], discount: number, taxRate: number) {
  // Sum the rounded amounts printed on each line. All intermediates are cents.
  const subtotal = [...materials, ...extras].reduce((sum, item) => sum + lineCents(item), 0);
  const applied = Math.min(subtotal, Math.max(0, hundredths(discount)));
  const taxable = subtotal - applied;
  const tax = hundredths(taxable / 100 * taxRate);
  return { subtotal: subtotal / 100, discount: applied / 100, tax: tax / 100, total: (taxable + tax) / 100 };
}
