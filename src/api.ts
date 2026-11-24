import type { Quote, Settings } from '../shared/domain';
import { cacheGet, cachePut, enqueueQuote, type CachedState } from './offline';
async function json<T>(url:string,init?:RequestInit):Promise<T>{const r=await fetch(url,{credentials:'include',...init,headers:{...(init?.body?{'content-type':'application/json'}:{}),...init?.headers}});if(!r.ok){const e=await r.json().catch(()=>({error:r.statusText}));throw Object.assign(new Error(typeof e.error==='string'?e.error:'Request failed'),{status:r.status,data:e});}return (r.status===204?undefined:await r.json()) as T;}
export const api={
  setupStatus:()=>json<{configured:boolean;setupTokenRequired:boolean}>('/api/setup/status'), session:()=>json('/api/session'),
  setup:(email:string,password:string,setupToken:string)=>json('/api/setup',{method:'POST',body:JSON.stringify({email,password,setupToken})}),
  login:(email:string,password:string)=>json('/api/login',{method:'POST',body:JSON.stringify({email,password})}), logout:()=>json('/api/logout',{method:'POST'}),
  reserveQuoteNumber:()=>json<{number:string}>('/api/quotes/number',{method:'POST'}),
  async load():Promise<CachedState>{try{const [quotes,settings]=await Promise.all([json<Quote[]>('/api/quotes'),json<Settings>('/api/settings')]);const state={quotes,settings};await cachePut('state',state);return state;}catch(e){const cached=await cacheGet<CachedState>('state');if(cached)return cached;throw e;}},
  async saveQuote(q:Quote){let saved:Quote;try{saved=await json<Quote>(`/api/quotes/${q.id}`,{method:'PUT',headers:{'if-match':String(q.version)},body:JSON.stringify(q)});}catch(e:any){if(!navigator.onLine||!e.status){await enqueueQuote(q,q.version);saved={...q,updatedAt:new Date().toISOString()};}else throw e;}const state=await cacheGet<CachedState>('state');if(state)await cachePut('state',{...state,quotes:[saved,...state.quotes.filter(x=>x.id!==saved.id)]});return saved;},
  deleteQuote:(id:string)=>json<void>(`/api/quotes/${id}`,{method:'DELETE'}),
  async quotePdf(id:string){const response=await fetch(`/api/quotes/${id}/pdf`,{credentials:'include'});if(!response.ok){const body=await response.json().catch(()=>({error:response.statusText}));throw Object.assign(new Error(body.error||'Request failed'),{status:response.status,data:body});}return response.blob();},
  saveSettings:(s:Settings)=>json<Settings>('/api/settings',{method:'PUT',body:JSON.stringify(s)})
};
