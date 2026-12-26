import { z } from 'zod';

export const quoteStatuses = ['pending', 'approved', 'scheduled', 'completed'] as const;
export type QuoteStatus = typeof quoteStatuses[number];
export type Language = 'en' | 'es';

export interface Point { x: number; y: number }
export interface Edge { id: string; start: Point; end: Point; gutter: boolean; lengthFt?: number }
export interface Downspout { id: string; x: number; y: number; lengthFt: number }
export interface MaterialItem { id: string; name: string; unit: string; quantity: number; unitPrice: number; automatic: boolean }
export interface Extra { id: string; description: string; quantity: number; unitPrice: number }
export interface Customer { name: string; phone: string; email: string; address: string; city: string; state: string; zip: string }
export interface Signature { dataUrl: string; signerName: string; signedAt: string }

export interface Quote {
  id: string; number: string; customer: Customer; language: Language; status: QuoteStatus;
  scheduledFor: string | null; createdAt: string; updatedAt: string; version: number;
  edges: Edge[]; downspouts: Downspout[]; materials: MaterialItem[]; extras: Extra[];
  notes: string; terms: string; discount: number; taxRate: number; depositRate: number;
  signature?: Signature; lockedAt?: string; catalogSnapshot?: Settings['catalog'];
}

export interface Settings {
  companyName: string; phone: string; email: string; address: string; logoDataUrl: string;
  accentColor: string; nextNumber: number; defaultLanguage: Language; showUnitPrices: boolean;
  validityDays: number; depositRate: number; termsEn: string; termsEs: string;
  catalog: {
    gutterPriceFt: number; downspoutPriceFt: number; hangerPrice: number; cornerPrice: number;
    endCapPrice: number; sealantPrice: number; hangerSpacingFt: number; taxRate: number;
  };
}

export const defaultSettings: Settings = {
  companyName: 'Knalet Exterior Systems', phone: '(555) 014-8622', email: 'quotes@knalet.example', address: '128 Foundry Road',
  logoDataUrl: '', accentColor: '#e1ff3d', nextNumber: 1001, defaultLanguage: 'en', showUnitPrices: true,
  validityDays: 30, depositRate: 0.35, termsEn: 'Pricing is valid for 30 days. Work area must be accessible on the scheduled date.',
  termsEs: 'El precio es válido por 30 días. El área de trabajo debe estar accesible en la fecha programada.',
  catalog: { gutterPriceFt: 12.5, downspoutPriceFt: 10, hangerPrice: 3.75, cornerPrice: 18, endCapPrice: 6, sealantPrice: 9, hangerSpacingFt: 2, taxRate: 0 }
};

export const customerSchema = z.object({ name: z.string().min(1), phone: z.string().default(''), email: z.string().email().or(z.literal('')), address: z.string().default(''), city: z.string().default(''), state: z.string().default(''), zip: z.string().default('') });
const pointSchema = z.object({ x: z.number(), y: z.number() });
const edgeSchema = z.object({ id: z.string(), start: pointSchema, end: pointSchema, gutter: z.boolean(), lengthFt: z.number().positive().optional() });
const downspoutSchema = z.object({ id: z.string(), x: z.number(), y: z.number(), lengthFt: z.number().nonnegative() });
const materialSchema = z.object({ id: z.string(), name: z.string(), unit: z.string(), quantity: z.number().nonnegative(), unitPrice: z.number().nonnegative(), automatic: z.boolean() });
const extraSchema = z.object({ id: z.string(), description: z.string(), quantity: z.number().nonnegative(), unitPrice: z.number().nonnegative() });
const catalogSchema = z.object({
  gutterPriceFt: z.number().nonnegative(), downspoutPriceFt: z.number().nonnegative(),
  hangerPrice: z.number().nonnegative(), cornerPrice: z.number().nonnegative(),
  endCapPrice: z.number().nonnegative(), sealantPrice: z.number().nonnegative(),
  hangerSpacingFt: z.number().positive(), taxRate: z.number().min(0).max(1)
});
export const quoteSchema = z.object({
  id: z.string().uuid(), number: z.string(), customer: customerSchema, language: z.enum(['en', 'es']), status: z.enum(quoteStatuses), scheduledFor: z.string().nullable(),
  createdAt: z.string(), updatedAt: z.string(), version: z.number().int().nonnegative(), edges: z.array(edgeSchema), downspouts: z.array(downspoutSchema),
  materials: z.array(materialSchema), extras: z.array(extraSchema), notes: z.string(), terms: z.string(), discount: z.number().nonnegative(), taxRate: z.number().min(0).max(1), depositRate: z.number().min(0).max(1),
  signature: z.object({ dataUrl: z.string(), signerName: z.string(), signedAt: z.string() }).optional(), lockedAt: z.string().optional(), catalogSnapshot: catalogSchema.optional()
});
export const settingsSchema: z.ZodType<Settings> = z.object({ companyName: z.string().min(1), phone: z.string(), email: z.string(), address: z.string(), logoDataUrl: z.string(), accentColor: z.string(), nextNumber: z.number().int().positive(), defaultLanguage: z.enum(['en','es']), showUnitPrices: z.boolean(), validityDays: z.number().int().positive(), depositRate: z.number().min(0).max(1), termsEn: z.string(), termsEs: z.string(), catalog: catalogSchema });

export const templateEdges = (kind: 'rectangle' | 'l' | 'step'): Edge[] => {
  const points = kind === 'rectangle' ? [[2,2],[14,2],[14,10],[2,10]] : kind === 'l' ? [[2,2],[14,2],[14,7],[9,7],[9,12],[2,12]] : [[2,2],[15,2],[15,6],[12,6],[12,9],[8,9],[8,12],[2,12]];
  return points.map((p, i) => ({ id: crypto.randomUUID(), start: { x:p[0], y:p[1] }, end: { x:points[(i+1)%points.length][0], y:points[(i+1)%points.length][1] }, gutter: true }));
};
