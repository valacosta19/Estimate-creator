import { openDB } from 'idb';
import type { Quote, Settings } from '../shared/domain';

async function openFieldDatabase() {
  // Reuse the original store so an upgrade never hides unsynced estimates.
  const legacyName = 'rivet-field-v1';
  const databases = await indexedDB.databases?.().catch(() => undefined);
  const reuseLegacy = !databases || databases.some(db => db.name === legacyName);
  return openDB(reuseLegacy ? legacyName : 'knalet-field-v1', 1, {
    upgrade(db) {
      db.createObjectStore('cache');
      db.createObjectStore('queue', { keyPath: 'mutationId' });
    }
  });
}
const dbp = openFieldDatabase();
export async function cachePut<T>(key:string,value:T){(await dbp).put('cache',value,key);}
export async function cacheGet<T>(key:string){return (await dbp).get('cache',key) as Promise<T|undefined>;}
export async function enqueueQuote(quote:Quote,baseVersion:number){await (await dbp).put('queue',{mutationId:crypto.randomUUID(),type:'quote',quote,baseVersion,createdAt:new Date().toISOString()});}
export async function queueCount(){return (await dbp).count('queue');}
export async function flushQueue(){const db=await dbp;const all=await db.getAll('queue');const conflicts:Quote[]=[];for(const item of all){try{const r=await fetch(`/api/quotes/${item.quote.id}`,{method:'PUT',headers:{'content-type':'application/json','if-match':String(item.baseVersion),'x-mutation-id':item.mutationId},body:JSON.stringify(item.quote)});if(r.ok)await db.delete('queue',item.mutationId);else if(r.status===409){conflicts.push((await r.json()).serverQuote);const copy={...item.quote,id:crypto.randomUUID(),number:`${item.quote.number}-C`,version:0,status:'pending',scheduledFor:null,updatedAt:new Date().toISOString()};const kept=await fetch(`/api/quotes/${copy.id}`,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(copy)});if(kept.ok)await db.delete('queue',item.mutationId);}}catch{break;}}return conflicts;}
export async function clearOffline(){const db=await dbp;await db.clear('cache');await db.clear('queue');}
export type CachedState={quotes:Quote[];settings:Settings};
