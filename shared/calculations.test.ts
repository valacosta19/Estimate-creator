import { describe, expect, it } from 'vitest';
import { calculateMaterials, gutterFeet, polygonArea, totals } from './calculations.js';
import { defaultSettings, type Edge } from './domain.js';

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
