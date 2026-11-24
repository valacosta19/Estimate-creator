import pg from 'pg';
import { defaultSettings, type Quote, type Settings } from '../shared/domain.js';

const { Pool } = pg;
export const pool = process.env.DATABASE_URL ? new Pool({ connectionString: process.env.DATABASE_URL }) : null;

const memory = { owner: null as null | { email:string; passwordHash:string }, settings: structuredClone(defaultSettings), quotes: new Map<string,Quote>(), mutations: new Map<string,unknown>() };

export async function migrate() {
  if (!pool) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS app_state (key text PRIMARY KEY, value jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE IF NOT EXISTS owners (id int PRIMARY KEY DEFAULT 1 CHECK(id=1), email text UNIQUE NOT NULL, password_hash text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE IF NOT EXISTS quotes (id uuid PRIMARY KEY, number text NOT NULL, status text NOT NULL, scheduled_for date, version int NOT NULL DEFAULT 1, data jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
    CREATE INDEX IF NOT EXISTS quotes_status_idx ON quotes(status);
    CREATE INDEX IF NOT EXISTS quotes_scheduled_idx ON quotes(scheduled_for);
    CREATE TABLE IF NOT EXISTS revisions (id bigserial PRIMARY KEY, quote_id uuid NOT NULL, version int NOT NULL, data jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE IF NOT EXISTS mutations (id uuid PRIMARY KEY, result jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
  `);
}

export const repo = {
  async setupStatus() { if (!pool) return !!memory.owner; return (await pool.query('SELECT 1 FROM owners LIMIT 1')).rowCount === 1; },
  async createOwner(email:string,passwordHash:string) { if (!pool) { memory.owner={email,passwordHash}; return; } await pool.query('INSERT INTO owners(email,password_hash) VALUES($1,$2)',[email,passwordHash]); },
  async owner(email:string) { if (!pool) return memory.owner?.email===email?memory.owner:null; return (await pool.query('SELECT email,password_hash AS "passwordHash" FROM owners WHERE email=$1',[email])).rows[0] ?? null; },
  async settings(): Promise<Settings> { if (!pool) return memory.settings; const r=await pool.query("SELECT value FROM app_state WHERE key='settings'"); return r.rows[0]?.value ?? defaultSettings; },
  async saveSettings(settings:Settings) { if (!pool) { memory.settings=settings; return; } await pool.query("INSERT INTO app_state(key,value) VALUES('settings',$1) ON CONFLICT(key) DO UPDATE SET value=$1,updated_at=now()",[settings]); },
  async list(): Promise<Quote[]> { if (!pool) return [...memory.quotes.values()]; return (await pool.query('SELECT data FROM quotes ORDER BY updated_at DESC')).rows.map(r=>r.data); },
  async get(id:string): Promise<Quote|null> { if (!pool) return memory.quotes.get(id)??null; return (await pool.query('SELECT data FROM quotes WHERE id=$1',[id])).rows[0]?.data??null; },
  async save(q:Quote, baseVersion?:number): Promise<{ok:true;quote:Quote}|{ok:false;conflict:Quote}> {
    const existing=await this.get(q.id); if(existing && baseVersion!==undefined && existing.version!==baseVersion) return {ok:false,conflict:existing};
    const next={...q,version:(existing?.version??0)+1,updatedAt:new Date().toISOString()};
    if(!pool){memory.quotes.set(q.id,next);return{ok:true,quote:next};}
    const client=await pool.connect(); try { await client.query('BEGIN'); if(existing) await client.query('INSERT INTO revisions(quote_id,version,data) VALUES($1,$2,$3)',[existing.id,existing.version,existing]); await client.query(`INSERT INTO quotes(id,number,status,scheduled_for,version,data) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(id) DO UPDATE SET number=$2,status=$3,scheduled_for=$4,version=$5,data=$6,updated_at=now()`,[next.id,next.number,next.status,next.scheduledFor,next.version,next]); await client.query('COMMIT'); return{ok:true,quote:next}; } catch(e){await client.query('ROLLBACK');throw e;} finally{client.release();}
  },
  async remove(id:string){ if(!pool){memory.quotes.delete(id);return;} await pool.query('DELETE FROM quotes WHERE id=$1',[id]); },
  async export(){return{version:1,exportedAt:new Date().toISOString(),settings:await this.settings(),quotes:await this.list()};},
  async restore(data:{settings:Settings;quotes:Quote[]}){await this.saveSettings(data.settings);for(const q of data.quotes) await this.save(q);}
};
