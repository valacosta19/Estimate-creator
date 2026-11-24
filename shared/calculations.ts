import type { Edge, Downspout, Extra, MaterialItem, Settings } from './domain.js';

export const edgeLength = (edge: Edge) => edge.lengthFt ?? Math.abs(edge.end.x - edge.start.x) + Math.abs(edge.end.y - edge.start.y);
export const gutterFeet = (edges: Edge[]) => edges.filter(e => e.gutter).reduce((sum, e) => sum + edgeLength(e), 0);
export const polygonArea = (edges: Edge[]) => Math.abs(edges.reduce((sum, edge) => sum + edge.start.x * edge.end.y - edge.end.x * edge.start.y, 0) / 2);
export const cornerCount = (edges: Edge[]) => edges.length;

export function calculateMaterials(edges: Edge[], downspouts: Downspout[], settings: Settings): MaterialItem[] {
  const ft = gutterFeet(edges);
  const dsFt = downspouts.reduce((s,d) => s + d.lengthFt, 0);
  const corners = cornerCount(edges);
  const c = settings.catalog;
  return [
    { id: 'gutter', name: 'Seamless gutter', unit: 'ft', quantity: round(ft), unitPrice: c.gutterPriceFt, automatic: true },
    { id: 'downspout', name: 'Downspout', unit: 'ft', quantity: round(dsFt), unitPrice: c.downspoutPriceFt, automatic: true },
    { id: 'hanger', name: 'Hidden hanger', unit: 'ea', quantity: Math.ceil(ft/c.hangerSpacingFt), unitPrice: c.hangerPrice, automatic: true },
    { id: 'corner', name: 'Corners', unit: 'ea', quantity: corners, unitPrice: c.cornerPrice, automatic: true },
    { id: 'end-cap', name: 'End caps', unit: 'ea', quantity: edges.filter(e=>e.gutter).length > 0 ? 2 : 0, unitPrice: c.endCapPrice, automatic: true },
    { id: 'sealant', name: 'Sealant', unit: 'tube', quantity: Math.max(1, Math.ceil((corners + 2) / 6)), unitPrice: c.sealantPrice, automatic: true }
  ];
}

export function totals(materials: MaterialItem[], extras: Extra[], discount: number, taxRate: number) {
  const subtotal = materials.reduce((s,i)=>s+i.quantity*i.unitPrice,0)+extras.reduce((s,i)=>s+i.quantity*i.unitPrice,0);
  const discounted = Math.max(0, subtotal-discount);
  const tax = discounted*taxRate;
  return { subtotal: roundMoney(subtotal), discount: roundMoney(discount), tax: roundMoney(tax), total: roundMoney(discounted+tax) };
}
const round = (n:number) => Math.round(n*10)/10;
const roundMoney = (n:number) => Math.round(n*100)/100;
