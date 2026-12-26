import { describe, expect, it } from 'vitest';
import { calculateMaterials, connectedDownspouts, depositAmount, gutterFeet, gutterLayout, lineAmount, polygonArea, totals, updateMaterials } from './calculations.js';
import { defaultSettings, settingsSchema, templateEdges, type Edge } from './domain.js';

const edges: Edge[] = [
  {id:'1',start:{x:0,y:0},end:{x:10,y:0},gutter:true}, {id:'2',start:{x:10,y:0},end:{x:10,y:5},gutter:true},
  {id:'3',start:{x:10,y:5},end:{x:0,y:5},gutter:false}, {id:'4',start:{x:0,y:5},end:{x:0,y:0},gutter:true}
];
describe('estimate calculations',()=>{
  it('measures only enabled gutter edges',()=>expect(gutterFeet(edges)).toBe(20));
  it('calculates footprint area independent of gutter selection',()=>expect(polygonArea(edges)).toBe(50));
  it('derives materials using catalog rules',()=>{ const items=calculateMaterials(edges,[{id:'d',x:0,y:0,lengthFt:10}],defaultSettings); expect(items.find(i=>i.id==='hanger')?.quantity).toBe(10); expect(items.find(i=>i.id==='downspout')?.quantity).toBe(10); });
  it('applies discount before tax',()=>expect(totals([{id:'x',name:'x',unit:'ea',quantity:2,unitPrice:50,automatic:false}],[],10,.1)).toEqual({subtotal:100,discount:10,tax:9,total:99}));
});

const rectangle = (...sides: number[]) =>
  templateEdges('rectangle').map((edge, i) => ({ ...edge, gutter: sides.includes(i) }));
const drop = { id: 'd', x: 8, y: 2, lengthFt: 10 };

describe('gutter runs', () => {
  it.each([{ shape: [] }, { shape: rectangle() }])('does not bill unused materials with no active gutter %#', ({ shape }) => {
    const items = calculateMaterials(shape, [drop], defaultSettings);
    expect(items.every(item => item.quantity === 0)).toBe(true);
    expect(totals(items, [], 0, .1).total).toBe(0);
  });

  it.each([
    { active: [0], corners: 0, endCaps: 2, price: 193.50 },
    { active: [0, 3], corners: 1, endCaps: 2, price: 326.50 },
    { active: [0, 2], corners: 0, endCaps: 4, price: 378 },
    { active: [0, 1, 2, 3], corners: 4, endCaps: 0, price: 656 },
  ])('counts only joints and exposed ends for sides $active', ({ active, corners, endCaps, price }) => {
    const shape = rectangle(...active);
    expect(gutterLayout(shape, 2)).toMatchObject({ corners, endCaps, sealant: 1 });
    expect(totals(calculateMaterials(shape, [], defaultSettings), [], 0, 0).total).toBe(price);
  });

  it('rounds hanger quantities up separately for independent runs', () => {
    const shape = rectangle(0, 2).map(edge => ({ ...edge, lengthFt: 4.25 }));
    expect(gutterLayout(shape, 2).hangers).toBe(6);
    expect(gutterFeet(shape)).toBe(8.5);
  });

  it('does not add a hanger at an exact decimal spacing boundary', () => {
    expect(gutterLayout([{ ...rectangle(0)[0], lengthFt: 2.9 }], .29).hangers).toBe(10);
  });

  it('does not treat a straight split as a corner or a pair of ends', () => {
    const [a] = rectangle(0);
    const join = { x: 8, y: 2 };
    const split = [{ ...a, start: join }, { ...a, end: join }];
    expect(gutterLayout(split, 2)).toEqual({ corners: 0, endCaps: 2, hangers: 6, sealant: 1 });
  });

  it('allows a tube for each six joints', () => {
    expect(gutterLayout(templateEdges('l'), 2).sealant).toBe(1);
    expect(gutterLayout(templateEdges('step'), 2).sealant).toBe(2);
  });

  it('keeps downspouts on shared corners, ignoring ones on disabled sides', () => {
    const atCorner = { ...drop, id: 'c', x: 14, lengthFt: 13.5 };
    expect(connectedDownspouts(rectangle(1), [drop, atCorner])).toEqual([atCorner]);
    const items = calculateMaterials(rectangle(1), [drop, atCorner], defaultSettings);
    expect(items.find(row => row.id === 'downspout')?.quantity).toBe(13.5);
  });

  it('preserves manual prices and quantities independently when changing the drawing', () => {
    const old = calculateMaterials(rectangle(0), [], defaultSettings);
    old[0].unitPrice = 9;
    Object.assign(old[2], { quantity: 17, automatic: false });
    const next = updateMaterials(calculateMaterials(rectangle(0, 1), [], defaultSettings), old);
    expect(next[0]).toMatchObject({ quantity: 20, unitPrice: 9 });
    expect(next[2]).toMatchObject({ quantity: 17, automatic: false });
  });
});

describe('quote amounts', () => {
  const extra = { id: '1', description: 'Labor', unitPrice: 20, quantity: 3 };
  it('calculates tax on the discounted subtotal, then deposit on the total', () => {
    const sum = totals([], [extra], 10, .0825);
    expect(sum).toEqual({ subtotal: 60, discount: 10, tax: 4.13, total: 54.13 });
    expect(depositAmount(sum.total, .35)).toBe(18.95);
  });
  it('sums the displayed cents and rounds half cents consistently', () => {
    const half = { ...extra, quantity: .5, unitPrice: 2.01 };
    expect(lineAmount(half)).toBe(1.01);
    expect(totals([], [half, half], 0, 0).total).toBe(2.02);
    expect(depositAmount(2.01, .5)).toBe(1.01);
  });
  it('never applies more discount than the subtotal', () => {
    expect(totals([], [extra], 100, .12)).toEqual({ subtotal: 60, discount: 60, tax: 0, total: 0 });
  });
  it('rejects invalid rates and hanger spacing', () => {
    for (const patch of [{ taxRate: -1 }, { taxRate: 1.01 }, { hangerSpacingFt: 0 }]) {
      expect(settingsSchema.safeParse({ ...defaultSettings, catalog: { ...defaultSettings.catalog, ...patch } }).success).toBe(false);
    }
    expect(settingsSchema.safeParse({ ...defaultSettings, depositRate: 1.5 }).success).toBe(false);
  });
});
