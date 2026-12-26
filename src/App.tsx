import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, ChevronRight, CircleDollarSign, CloudOff, Download, FileText, Grid3X3, ImageUp, LogOut, Plus, RotateCcw, Search, Settings as SettingsIcon, Share2, Trash2, UserRound, Wrench } from 'lucide-react';
import { api } from './api'; import { clearOffline, flushQueue, queueCount } from './offline';
import { calculateMaterials, depositAmount, totals, updateMaterials } from '../shared/calculations';
import { copy, type Copy } from './i18n';
import { formatDay, formatLongDate, formatMoney, formatMonth, formatShortDate } from './locale';
import { customerSchema, defaultSettings, templateEdges, type Edge, type Language, type Quote, type Settings } from '../shared/domain';
import './editor.css';
import { DrawingStep } from './DrawingStep';
import { PricingStep } from './PricingStep';
import { NumberInput, percent, validNumbers } from './NumberInput';

type View='dashboard'|'quotes'|'editor'|'settings';
const emptyCustomer={name:'',phone:'',email:'',address:'',city:'',state:'',zip:''};
const isoDay=(d=new Date())=>d.toISOString().slice(0,10);
function defaultsFor(language: Language, s: Settings) {
  return { notes: copy[language].defaultNotes, terms: language === 'es' ? s.termsEs : s.termsEn };
}

function newQuote(s: Settings, number: string): Quote {
  // A template is just a guide until the estimator selects the gutter runs.
  const edges = templateEdges('rectangle').map(edge => ({ ...edge, gutter: false }));
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(), number, customer: { ...emptyCustomer }, language: s.defaultLanguage,
    status: 'pending', scheduledFor: null, createdAt: now, updatedAt: now, version: 0,
    edges, downspouts: [], materials: calculateMaterials(edges, [], s), extras: [],
    ...defaultsFor(s.defaultLanguage, s), discount: 0, taxRate: s.catalog.taxRate, depositRate: s.depositRate
  };
}

export default function App(){
  const[auth,setAuth]=useState<'loading'|'setup'|'login'|'ready'>('loading');const[setupTokenRequired,setSetupTokenRequired]=useState(false);const[lang,setLang]=useState<Language>('en');const[view,setView]=useState<View>('dashboard');const[quotes,setQuotes]=useState<Quote[]>([]);const[settings,setSettings]=useState<Settings>(defaultSettings);const[active,setActive]=useState<Quote|null>(null);const[activeBase,setActiveBase]=useState('');const[online,setOnline]=useState(navigator.onLine);const[pending,setPending]=useState(0);const[toast,setToast]=useState('');const t:Copy=copy[lang];
  const dirty=view==='editor'&&active!==null&&JSON.stringify(active)!==activeBase;
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  useEffect(() => { window.scrollTo(0, 0); }, [view]);
  const load=async(override?: Language)=>{const data=await api.load();setQuotes(data.quotes);setSettings(data.settings);setLang(override ?? data.settings.defaultLanguage);setPending(await queueCount());};
  useEffect(()=>{api.setupStatus().then(async s=>{setSetupTokenRequired(s.setupTokenRequired);if(!s.configured)setAuth('setup');else try{await api.session();setAuth('ready');await load();}catch{setAuth('login');}}).catch(()=>setAuth('login'));},[]);
  useEffect(()=>{const on=async()=>{setOnline(true);const conflicts=await flushQueue();setPending(await queueCount());if(conflicts.length)setToast(t.conflict);if(auth==='ready')load();};const off=()=>setOnline(false);addEventListener('online',on);addEventListener('offline',off);return()=>{removeEventListener('online',on);removeEventListener('offline',off)}},[auth,lang]);
  useEffect(()=>{const warn=(event:BeforeUnloadEvent)=>{if(dirty){event.preventDefault();event.returnValue=''}};addEventListener('beforeunload',warn);return()=>removeEventListener('beforeunload',warn)},[dirty]);
  if(auth!=='ready')return <Auth mode={auth} setupTokenRequired={setupTokenRequired} lang={lang} setLang={setLang} onDone={async()=>{setAuth('ready');await load(lang);}}/>;
  const navigate=(next:View)=>{if(dirty&&!confirm(t.unsavedConfirm))return;setActive(null);setActiveBase('');setView(next)};
  const open=(q:Quote)=>{const draft=structuredClone(q);
    if (!draft.materials.length && !draft.lockedAt) {
      draft.materials = calculateMaterials(draft.edges, draft.downspouts, { catalog: draft.catalogSnapshot ?? settings.catalog });
    }
    setActive(draft);setActiveBase(JSON.stringify(draft));setView('editor')};
  const create=async()=>{try{const {number}=await api.reserveQuoteNumber();setSettings(current=>({...current,nextNumber:Math.max(current.nextNumber,Number(number)+1)}));open(newQuote(settings,number))}catch(error:any){if(!navigator.onLine||!error?.status){const number=String(settings.nextNumber);setSettings(current=>({...current,nextNumber:current.nextNumber+1}));open(newQuote(settings,number))}else setToast(t.createFailed)}};
  const save=async(q:Quote)=>{const saved=await api.saveQuote(q);setQuotes(x=>[saved,...x.filter(i=>i.id!==saved.id)]);setActive(saved);setActiveBase(JSON.stringify(saved));setPending(await queueCount());setToast(navigator.onLine?t.saved:t.savedOffline);return saved;};
  const logout=async()=>{if(dirty&&!confirm(t.unsavedConfirm))return;await api.logout();await clearOffline();setAuth('login');};
  return <div className="app-shell" style={{'--accent':settings.accentColor} as any}>
    <aside className="rail"><Brand name={settings.companyName} logo={settings.logoDataUrl}/><nav><Nav active={view==='dashboard'} icon={<Grid3X3/>} label={t.dashboard} onClick={()=>navigate('dashboard')}/><Nav active={view==='quotes'} icon={<FileText/>} label={t.quotes} onClick={()=>navigate('quotes')}/><Nav active={view==='settings'} icon={<SettingsIcon/>} label={t.settings} onClick={()=>navigate('settings')}/></nav><div className="rail-foot"><button className="lang" onClick={()=>setLang(lang==='en'?'es':'en')}>{lang==='en'?'ES':'EN'}</button><button className="icon-button" aria-label={t.logout} title={t.logout} onClick={logout}><LogOut/></button></div></aside>
    <main>{!online&&<div className="network"><CloudOff/> {t.offline}</div>}{pending>0&&online&&<div className="network syncing">{t.syncing} · {pending}</div>}
      {view==='dashboard'&&<Dashboard quotes={quotes} t={t} lang={lang} onOpen={open} onNew={create}/>} {view==='quotes'&&<Quotes quotes={quotes} t={t} lang={lang} onOpen={open} onNew={create}/>} {view==='editor'&&active&&<Editor quote={active} settings={settings} t={t} lang={lang} onBack={()=>navigate('quotes')} onSave={save} onChange={setActive} onDelete={async()=>{if(active.version>0)await api.deleteQuote(active.id);setQuotes(q=>q.filter(x=>x.id!==active.id));setActive(null);setActiveBase('');setView('quotes')}}/>} {view==='settings'&&<SettingsView value={settings} t={t} onSave={async s=>{const saved=await api.saveSettings(s);setSettings(saved);setToast(t.settingsSaved);return saved}}/>}
    </main>{view!=='editor'&&<MobileNav view={view} navigate={navigate} t={t}/>}{toast&&<div className="toast" role="status" onAnimationEnd={()=>setToast('')}><Check/> {toast}</div>}
  </div>
}

function Auth({mode,setupTokenRequired,lang,setLang,onDone}:{mode:string;setupTokenRequired:boolean;lang:Language;setLang:(l:Language)=>void;onDone:()=>void}){const t=copy[lang];const[email,setEmail]=useState('');const[password,setPassword]=useState('');const[token,setToken]=useState('');const[error,setError]=useState('');const[busy,setBusy]=useState(false);const busyRef=useRef(false);const submit=async(e:any)=>{e.preventDefault();if(busyRef.current)return;busyRef.current=true;setError('');setBusy(true);try{mode==='setup'?await api.setup(email,password,token):await api.login(email,password);await onDone()}catch(e:any){setError(e.status===401?t.invalidCredentials:e.status===403?t.invalidSetupToken:t.unable)}finally{busyRef.current=false;setBusy(false)}};return <div className="auth"><div className="auth-mark"><Brand name="Knalet"/><div><span>01</span><p>{t.measure.toUpperCase()}</p><span>02</span><p>{t.estimate.toUpperCase()}</p><span>03</span><p>{t.build.toUpperCase()}</p></div></div><form className="auth-card" onSubmit={submit}><button type="button" className="lang floating" onClick={()=>setLang(lang==='en'?'es':'en')}>{lang==='en'?'ES':'EN'}</button><p className="eyebrow">{t.fieldOps} / v1.0</p><h1>{mode==='setup'?t.setupTitle:t.loginTitle}</h1><label>{t.email}<input type="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label><label>{t.password}<input type="password" required minLength={8} value={password} onChange={e=>setPassword(e.target.value)}/></label>{mode==='setup'&&setupTokenRequired&&<label>{t.setupToken}<input required value={token} onChange={e=>setToken(e.target.value)}/></label>}{error&&<p className="error" role="alert">{error}</p>}<button className="primary" disabled={busy} type="submit">{busy?t.working:mode==='setup'?t.create:t.enter}<ChevronRight/></button></form></div>}
function Brand({name,logo}:{name:string;logo?:string}){return <div className="brand">{logo?<img className="brand-logo" src={logo} alt=""/>:<span className="brand-bolt">K</span>}<strong>{name.split(' ')[0]}</strong></div>}
function Nav({active,icon,label,onClick}:{active:boolean;icon:any;label:string;onClick:()=>void}){return <button className={active?'active':''} onClick={onClick}>{icon}<span>{label}</span></button>}
function MobileNav({view,navigate,t}:{view:View;navigate:(v:View)=>void;t:Copy}){return <nav className="mobile-nav"><Nav active={view==='dashboard'} icon={<Grid3X3/>} label={t.dashboard} onClick={()=>navigate('dashboard')}/><Nav active={view==='quotes'} icon={<FileText/>} label={t.quotes} onClick={()=>navigate('quotes')}/><Nav active={view==='settings'} icon={<SettingsIcon/>} label={t.settings} onClick={()=>navigate('settings')}/></nav>}

function PageHead({kicker,title,action}:{kicker:string;title:string;action?:any}){return <header className="page-head"><div><p className="eyebrow">{kicker}</p><h1>{title}</h1></div>{action}</header>}
function Dashboard({quotes,t,lang,onOpen,onNew}:{quotes:Quote[];t:Copy;lang:Language;onOpen:(q:Quote)=>void;onNew:()=>void}){const today=isoDay();const week=new Date();week.setDate(week.getDate()+7);const upcoming=quotes.filter(q=>q.scheduledFor&&q.scheduledFor>=today&&q.scheduledFor<=isoDay(week)).sort((a,b)=>(a.scheduledFor||'').localeCompare(b.scheduledFor||''));const stats=[{label:t.pending,value:quotes.filter(q=>q.status==='pending').length},{label:t.approved,value:quotes.filter(q=>q.status==='approved').length},{label:t.next7,value:upcoming.length},{label:t.completed,value:quotes.filter(q=>q.status==='completed').length}];return <section className="page"><PageHead kicker={formatLongDate(new Date(),lang)} title={t.dashboard} action={<button className="primary" aria-label={t.newQuote} onClick={onNew}><Plus/>{t.newQuote}</button>}/><div className="stats">{stats.map((s,i)=><div className="stat" key={s.label}><span>0{i+1}</span><strong>{s.value}</strong><p>{s.label}</p></div>)}</div><div className="section-title"><h2>{t.next7}</h2><span>{upcoming.length} {t.jobs.toUpperCase()}</span></div><div className="job-board">{upcoming.length?upcoming.map(q=><JobCard key={q.id} q={q} t={t} lang={lang} onClick={()=>onOpen(q)}/>):<Empty t={t} onNew={onNew}/>}</div></section>}
function JobCard({q,t,lang,onClick}:{q:Quote;t:Copy;lang:Language;onClick:()=>void}){const total=totals(q.materials,q.extras,q.discount,q.taxRate).total;return <button className="job-card" onClick={onClick}><div className={`date-block ${q.scheduledFor?'':'unscheduled'}`}>{q.scheduledFor?<><b>{formatDay(q.scheduledFor,lang)}</b><span>{formatMonth(q.scheduledFor,lang)}</span></>:<><b>—</b><span>{t.unscheduled}</span></>}</div><div><small>#{q.number} · {(t as any)[q.status]}</small><h3>{q.customer.name||t.untitled}</h3><p>{q.customer.address||t.addressPending}</p></div><strong>{formatMoney(total,lang)}</strong><ChevronRight/></button>}
function Empty({t,onNew}:{t:Copy;onNew:()=>void}){return <div className="empty"><Wrench/><h3>{t.noJobs}</h3><p>{t.noJobsBody}</p><button className="secondary" onClick={onNew}><Plus/>{t.newQuote}</button></div>}
function Quotes({quotes,t,lang,onOpen,onNew}:{quotes:Quote[];t:Copy;lang:Language;onOpen:(q:Quote)=>void;onNew:()=>void}){const[filter,setFilter]=useState('all');const[q,setQ]=useState('');const shown=quotes.filter(x=>(filter==='all'||x.status===filter)&&`${x.number} ${x.customer.name} ${x.customer.address}`.toLowerCase().includes(q.toLowerCase()));return <section className="page"><PageHead kicker={t.pipeline} title={t.quotes} action={<button className="primary" aria-label={t.newQuote} onClick={onNew}><Plus/>{t.newQuote}</button>}/><div className="filters"><label className="search"><Search/><input placeholder={t.search} value={q} onChange={e=>setQ(e.target.value)}/></label><div className="pills">{['all','pending','approved','scheduled','completed'].map(f=><button key={f} className={filter===f?'active':''} onClick={()=>setFilter(f)}>{(t as any)[f]}</button>)}</div></div><div className="quote-list">{shown.map(item=><JobCard key={item.id} q={item} t={t} lang={lang} onClick={()=>onOpen(item)}/>)}{!shown.length&&<Empty t={t} onNew={onNew}/>}</div></section>}

function Editor({quote, settings, t, lang, onBack, onSave, onChange, onDelete}: {
  quote: Quote; settings: Settings; t: Copy; lang: Language; onBack: () => void;
  onSave: (q: Quote) => Promise<Quote>; onChange: (q: Quote) => void; onDelete: () => Promise<void>;
}) {
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [error, setError] = useState('');
  const [drawing, setDrawing] = useState(false);
  const steps = [t.customer, t.drawing, t.pricing, t.notes, t.review];
  const catalog = quote.catalogSnapshot ?? settings.catalog;
  const set = (patch: Partial<Quote>) => {
    setError('');
    onChange({ ...quote, ...patch });
  };
  const changeLanguage = (language: Language) => {
    const old = defaultsFor(quote.language, settings);
    const next = defaultsFor(language, settings);
    set({
      language,
      notes: quote.notes === old.notes ? next.notes : quote.notes,
      terms: quote.terms === old.terms ? next.terms : quote.terms
    });
  };
  const recalc = (edges: Edge[], downspouts: Quote['downspouts']) => {
    const calculated = calculateMaterials(edges, downspouts, { catalog });
    set({ edges, downspouts, materials: updateMaterials(calculated, quote.materials) });
  };
  const changeStep = (next: number) => {
    setStep(next);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };
  const validate = () => {
    if (drawing) {
      setError(t.finishFirst);
      return false;
    }
    if (!validNumbers()) return false;
    const customer = quote.customer;
    const missing = !customer.name.trim();
    if (missing || (customer.email && !customerSchema.shape.email.safeParse(customer.email).success)) {
      setError(missing ? t.customerRequired : t.emailInvalid);
      changeStep(0);
      requestAnimationFrame(() => document.getElementById(missing ? 'customer-name' : 'customer-email')?.focus());
      return false;
    }
    return true;
  };
  const persist = async () => {
    if (savingRef.current || !validate()) return null;
    savingRef.current = true;
    setSaving(true);
    setError('');
    try {
      return await onSave({
        ...quote,
        status: quote.status === 'scheduled' && !quote.scheduledFor
          ? (quote.signature ? 'approved' : 'pending') : quote.status,
        catalogSnapshot: catalog
      });
    } catch (e: any) {
      setError(e.status === 423 ? t.lockedError : e.status === 409 ? t.conflict : t.saveFailed);
      return null;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };
  const goTo = (next: number) => {
    if (next === step || !validate()) return;
    setError('');
    changeStep(next);
  };
  const remove = async () => {
    if (savingRef.current || !confirm(t.deleteConfirm)) return;
    savingRef.current = true;
    setSaving(true);
    setError('');
    try {
      await onDelete();
    } catch (e: any) {
      setError(e.status === 409 || e.status === 423 ? t.lockedDelete : t.deleteFailed);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };
  const tt = totals(quote.materials, quote.extras, quote.discount, quote.taxRate);
  return <section className="editor">
    <header className="editor-head">
      <button className="icon-button" aria-label={t.exitEditor} title={t.exitEditor} onClick={onBack}><ArrowLeft/></button>
      <div><p className="eyebrow">{t.estimateLabel} #{quote.number}</p><h1>{quote.customer.name || t.newQuote}</h1></div>
      <div className="editor-actions">
        <button className="danger icon-button" aria-label={t.deleteQuote} title={t.deleteQuote}
          disabled={saving} onClick={remove}><Trash2/></button>
        <button className="primary" aria-label={t.save} disabled={saving} onClick={persist}>
          <Check/>{saving ? t.saving : t.save}</button>
      </div>
    </header>
    <nav className="stepper" aria-label={t.stepLabel}>{steps.map((label, i) =>
      <button key={label} className={step === i ? 'active' : step > i ? 'done' : ''}
        aria-current={step === i ? 'step' : undefined} aria-label={label} disabled={saving}
        onClick={() => goTo(i)}><span>{step > i ? <Check/> : i + 1}</span>{label}</button>)}
    </nav>
    <div className="step-caption">{t.stepLabel} {step + 1} / {steps.length} · {steps[step]}</div>
    {error && <p className="editor-error error" role="alert">{error}</p>}
    <div className="editor-body">
      {step === 0 && <CustomerStep q={quote} set={set} t={t} changeLanguage={changeLanguage} error={error}/>}
      {step === 1 && <DrawingStep q={quote} recalc={recalc} t={t} drawing={drawing}
        setDrawing={value => { setDrawing(value); setError(''); }}/>}
      {step === 2 && <PricingStep q={quote} set={set} total={tt} t={t} lang={lang}
        calculated={calculateMaterials(quote.edges, quote.downspouts, { catalog })}/>}
      {step === 3 && <NotesStep q={quote} set={set} t={t}/>}
      {step === 4 && <ReviewStep q={quote} set={set} persist={persist} total={tt.total} t={t} lang={lang}/>}
    </div>
    <footer className="editor-foot">
      <button className="secondary" disabled={step === 0 || saving} onClick={() => goTo(step - 1)}>{t.back}</button>
      <div className="running-total"><span>{t.total}</span><strong>{formatMoney(tt.total, lang)}</strong></div>
      {step < 4 ? <button className="primary" disabled={saving} onClick={() => goTo(step + 1)}>{t.next}<ChevronRight/></button>
        : <button className="primary" disabled={saving} onClick={persist}>{saving ? t.saving : t.shortSave}<Check/></button>}
    </footer>
  </section>;
}
function CustomerStep({ q, set, t, changeLanguage, error }: {
  q: Quote; set: (patch: Partial<Quote>) => void; t: Copy;
  changeLanguage: (language: Language) => void; error: string;
}) {
  const customer = (patch: Partial<Quote['customer']>) => set({ customer: { ...q.customer, ...patch } });
  return <div className="form-panel">
    <div className="panel-title"><UserRound/><div>
      <p className="eyebrow">01 / {t.contact}</p><h2>{t.customer}</h2>
    </div></div>
    <div className="form-grid">
      <label className="wide">{t.customer}
        <input id="customer-name" aria-invalid={error === t.customerRequired} required
          value={q.customer.name} onChange={e => customer({ name: e.target.value })}/>
      </label>
      <label>{t.email}<input id="customer-email" aria-invalid={error === t.emailInvalid} type="email"
        value={q.customer.email} onChange={e => customer({ email: e.target.value })}/></label>
      <label>{t.phone}<input type="tel" value={q.customer.phone} onChange={e => customer({ phone: e.target.value })}/></label>
      <label className="wide">{t.address}<input value={q.customer.address} onChange={e => customer({ address: e.target.value })}/></label>
      <label>{t.city}<input value={q.customer.city} onChange={e => customer({ city: e.target.value })}/></label>
      <label>{t.state}<input value={q.customer.state} maxLength={2} onChange={e => customer({ state: e.target.value.toUpperCase() })}/></label>
      <label>{t.zip}<input value={q.customer.zip} onChange={e => customer({ zip: e.target.value })}/></label>
      <label>{t.language}
        <select value={q.language} onChange={e => changeLanguage(e.target.value as Language)}>
          <option value="en">English</option><option value="es">Español</option>
        </select>
      </label>
      <label>{t.schedule}
        <input type="date" value={q.scheduledFor || ''} onChange={({ target: { value } }) => set({
          scheduledFor: value || null,
          status: value ? 'scheduled' : q.status === 'scheduled' ? (q.signature ? 'approved' : 'pending') : q.status,
          lockedAt: value ? undefined : q.lockedAt
        })}/>
      </label>
      <label>{t.jobStatus}
        <select value={q.status} onChange={({ target: { value } }) => set({
          status: value as Quote['status'], lockedAt: value === 'completed' ? new Date().toISOString() : undefined
        })}>
          <option value="pending">{t.pending}</option><option value="approved">{t.approved}</option>
          <option value="scheduled" disabled={!q.scheduledFor}>{t.scheduled}</option>
          <option value="completed">{t.completed}</option>
        </select>
      </label>
    </div>
  </div>;
}

function NotesStep({q,set,t}:{q:Quote;set:(p:Partial<Quote>)=>void;t:Copy}){return <div className="form-panel"><div className="panel-title"><FileText/><div><p className="eyebrow">04 / {t.scope.toUpperCase()}</p><h2>{t.notes}</h2></div></div><label>{t.customerScope}<textarea rows={8} value={q.notes} onChange={e=>set({notes:e.target.value})}/></label><label>{t.terms}<textarea rows={6} value={q.terms} onChange={e=>set({terms:e.target.value})}/></label></div>}
function ReviewStep({q,set,persist,total,t,lang}:{q:Quote;set:(p:Partial<Quote>)=>void;persist:()=>Promise<Quote|null>;total:number;t:Copy;lang:Language}){
  const[signer,setSigner]=useState(q.signature?.signerName||'');const[hasStroke,setHasStroke]=useState(false);const[error,setError]=useState('');const[working,setWorking]=useState(false);const canvas=useRef<HTMLCanvasElement>(null);const drawing=useRef(false);
  const pos=(e:React.PointerEvent<HTMLCanvasElement>)=>{const r=canvas.current!.getBoundingClientRect();return{x:(e.clientX-r.left)*(canvas.current!.width/r.width),y:(e.clientY-r.top)*(canvas.current!.height/r.height)}};
  const start=(e:React.PointerEvent<HTMLCanvasElement>)=>{e.currentTarget.setPointerCapture(e.pointerId);drawing.current=true;const p=pos(e),c=canvas.current!.getContext('2d')!;c.beginPath();c.moveTo(p.x,p.y)};
  const move=(e:React.PointerEvent<HTMLCanvasElement>)=>{if(!drawing.current)return;e.preventDefault();const p=pos(e),c=canvas.current!.getContext('2d')!;c.lineWidth=3;c.lineCap='round';c.strokeStyle='#111';c.lineTo(p.x,p.y);c.stroke();setHasStroke(true)};
  const stop=()=>{drawing.current=false};
  const accept=()=>{setError('');if(!signer.trim()){setError(t.signerRequired);return}if(!hasStroke){setError(t.signatureRequired);return}set({signature:{signerName:signer.trim(),dataUrl:canvas.current!.toDataURL(),signedAt:new Date().toISOString()},status:q.scheduledFor?'scheduled':'approved'})};
  const saveAndPdf=async()=>{const saved=q.lockedAt&&q.version>0?q:await persist();if(!saved)return null;return {saved,blob:await api.quotePdf(saved.id)}};
  const downloadBlob=(blob:Blob,number:string)=>{const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download=`estimate-${number}.pdf`;link.click();setTimeout(()=>URL.revokeObjectURL(url),0)};
  const download=async()=>{setWorking(true);setError('');try{const result=await saveAndPdf();if(result)downloadBlob(result.blob,result.saved.number)}catch{setError(t.pdfFailed)}finally{setWorking(false)}};
  const share=async()=>{setWorking(true);setError('');try{const result=await saveAndPdf();if(!result)return;const file=new File([result.blob],`estimate-${result.saved.number}.pdf`,{type:'application/pdf'});if(navigator.canShare?.({files:[file]}))await navigator.share({files:[file],title:`${t.estimateLabel} ${result.saved.number}`});else{downloadBlob(result.blob,result.saved.number);setError(t.shareFallback)}}catch(error:any){if(error?.name!=='AbortError')setError(t.shareFailed)}finally{setWorking(false)}};
  const signatureError=error===t.signerRequired||error===t.signatureRequired;
  return <div className="review-layout"><div className="document-preview"><p className="eyebrow">{t.estimateLabel.toUpperCase()} #{q.number}</p><h2>{q.customer.name}</h2><p>{[q.customer.address,q.customer.city,q.customer.state].filter(Boolean).join(', ')}</p><hr/><div className="preview-metrics"><div><span>{t.total}</span><strong>{formatMoney(total,lang)}</strong></div><div><span>{t.deposit}</span><strong>{formatMoney(depositAmount(total,q.depositRate),lang)}</strong></div></div><p>{q.notes}</p><p>{q.terms}</p><p className="action-help">{q.version===0?t.saveBeforePdf:t.pdfReady}</p><div className="document-actions"><button className="secondary" disabled={working} onClick={download}><Download/>{working?t.working:t.download}</button><button className="secondary" disabled={working} onClick={share}><Share2/>{t.share}</button></div>{error&&!signatureError&&<p className="error" role="alert">{error}</p>}</div><div className="signature-card"><p className="eyebrow">05 / {t.approval.toUpperCase()}</p><h2>{t.sign}</h2><label>{t.signer}<input value={signer} onChange={e=>setSigner(e.target.value)}/></label><canvas aria-label={t.signaturePad} ref={canvas} width="640" height="200" onPointerDown={start} onPointerMove={move} onPointerUp={stop} onPointerCancel={stop} onPointerLeave={stop}/>
      {hasStroke&&<button className="text-button" onClick={()=>{
        const pad=canvas.current!;
        pad.getContext('2d')!.clearRect(0, 0, pad.width, pad.height);
        setHasStroke(false);
      }}>{t.clearSignature}</button>}
      <button className="primary" onClick={accept}><Check/>{t.accept}</button>{signatureError&&<p className="error" role="alert">{error}</p>}{q.signature&&<p className="signed"><Check/> {q.signature.signerName} · {formatShortDate(q.signature.signedAt,lang)}</p>}</div></div>
}

function SettingsView({value,t,onSave}:{value:Settings;t:Copy;onSave:(s:Settings)=>Promise<Settings>}){
  const[s,setS]=useState(value);const[logoError,setLogoError]=useState('');const[error,setError]=useState('');const[saving,setSaving]=useState(false);const savingRef=useRef(false);const set=(p:Partial<Settings>)=>{setError('');setS({...s,...p})};const cat=(p:Partial<Settings['catalog']>)=>set({catalog:{...s.catalog,...p}});
  const save=async()=>{if(savingRef.current||!validNumbers())return;savingRef.current=true;setSaving(true);setError('');try{setS(await onSave(s))}catch{setError(t.settingsFailed)}finally{savingRef.current=false;setSaving(false)}};
  const restore=async(event:any)=>{const file=event.target.files?.[0];if(!file)return;setError('');try{const response=await fetch('/api/restore',{method:'POST',credentials:'include',headers:{'content-type':'application/json'},body:await file.text()});if(!response.ok)throw new Error();location.reload()}catch{setError(t.invalidBackup)}finally{event.target.value=''}};
  const uploadLogo=(event:any)=>{const file:File|undefined=event.target.files?.[0];if(!file)return;setLogoError('');if(!['image/png','image/jpeg'].includes(file.type)){setLogoError(t.logoInvalid);event.target.value='';return}if(file.size>2*1024*1024){setLogoError(t.logoTooLarge);event.target.value='';return}const reader=new FileReader();reader.onload=()=>set({logoDataUrl:String(reader.result)});reader.readAsDataURL(file)};
  return <section className="page"><PageHead kicker={t.systemConfig} title={t.settings} action={<button className="primary" aria-label={t.saveSettings} disabled={saving} onClick={save}><Check/>{saving?t.saving:t.saveSettings}</button>}/>{error&&<p className="error page-error" role="alert">{error}</p>}<div className="settings-grid"><div className="form-panel"><div className="panel-title"><SettingsIcon/><div><p className="eyebrow">01 / {t.identity.toUpperCase()}</p><h2>{t.company}</h2></div></div><div className="logo-field">{s.logoDataUrl?<img src={s.logoDataUrl} alt={t.logo}/>:<div className="logo-placeholder"><ImageUp/></div>}<div><strong>{t.logo}</strong><p>{t.logoHelp}</p><label className="secondary button"><ImageUp/>{t.logo}<input type="file" accept="image/png,image/jpeg" hidden onChange={uploadLogo}/></label>{s.logoDataUrl&&<button className="text-button danger" onClick={()=>set({logoDataUrl:''})}><Trash2/>{t.removeLogo}</button>}{logoError&&<p className="error" role="alert">{logoError}</p>}</div></div><div className="form-grid"><label className="wide">{t.companyName}<input value={s.companyName} onChange={e=>set({companyName:e.target.value})}/></label><label>{t.phone}<input value={s.phone} onChange={e=>set({phone:e.target.value})}/></label><label>{t.email}<input value={s.email} onChange={e=>set({email:e.target.value})}/></label><label className="wide">{t.address}<input value={s.address} onChange={e=>set({address:e.target.value})}/></label><label>{t.accentColor}<input type="color" value={s.accentColor} onChange={e=>set({accentColor:e.target.value})}/></label><label>{t.defaultLanguage}<select value={s.defaultLanguage} onChange={e=>set({defaultLanguage:e.target.value as Language})}><option value="en">English</option><option value="es">Español</option></select></label></div></div><div className="form-panel"><div className="panel-title"><CircleDollarSign/><div><p className="eyebrow">02 / {t.pricingLabel.toUpperCase()}</p><h2>{t.catalog}</h2></div></div><div className="form-grid compact-grid"><NumberField label={t.gutterPerFt} value={s.catalog.gutterPriceFt} onChange={gutterPriceFt=>cat({gutterPriceFt})}/><NumberField label={t.downspoutPerFt} value={s.catalog.downspoutPriceFt} onChange={downspoutPriceFt=>cat({downspoutPriceFt})}/><NumberField label={t.hanger} value={s.catalog.hangerPrice} onChange={hangerPrice=>cat({hangerPrice})}/><NumberField label={t.corner} value={s.catalog.cornerPrice} onChange={cornerPrice=>cat({cornerPrice})}/><NumberField label={t.endCap} value={s.catalog.endCapPrice} onChange={endCapPrice=>cat({endCapPrice})}/><NumberField label={t.sealant} value={s.catalog.sealantPrice} onChange={sealantPrice=>cat({sealantPrice})}/>
      <NumberField label={t.taxRate} max={100} step={.001} value={percent(s.catalog.taxRate)} onChange={rate=>cat({taxRate:rate / 100})}/>
      <NumberField label={t.depositRate} max={100} value={percent(s.depositRate)} onChange={rate=>set({depositRate:rate / 100})}/>
      <NumberField label={t.hangerSpacing} min={.01} value={s.catalog.hangerSpacingFt} onChange={hangerSpacingFt=>cat({hangerSpacingFt})}/></div></div><div className="form-panel"><div className="panel-title"><FileText/><div><p className="eyebrow">03 / {t.data.toUpperCase()}</p><h2>{t.backup}</h2></div></div><p>{t.exportHelp}</p><div className="backup-actions"><a className="secondary button" href="/api/backup" download><Download/>{t.downloadBackup}</a><label className="secondary button"><RotateCcw/>{t.restore}<input type="file" accept="application/json" hidden onChange={restore}/></label></div></div></div></section>
}
function NumberField(props: React.ComponentProps<typeof NumberInput>) {
  return <label>{props.label}<NumberInput {...props}/></label>;
}
