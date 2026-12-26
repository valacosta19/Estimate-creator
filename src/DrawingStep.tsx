import { useRef, useState } from 'react';
import { Check, ChevronDown, PencilRuler, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { connectedDownspouts, edgeLength, gutterFeet, polygonArea } from '../shared/calculations';
import { templateEdges, type Edge, type Point, type Quote } from '../shared/domain';
import { edgesFromPoints, nearestPointOnEdges, orthogonalPoint, snapPoint, validOutline } from '../shared/geometry';
import type { Copy } from './i18n';
import { NumberInput, validNumbers } from './NumberInput';
import { clientPointToSvg } from './roofCoordinates';

type Plan = Pick<Quote, 'edges' | 'downspouts'>;
type Props = {
  q: Quote;
  recalc: (edges: Edge[], downspouts: Quote['downspouts']) => void;
  t: Copy;
  drawing: boolean;
  setDrawing: (value: boolean) => void;
};

const templates = [
  { id: 'rectangle', label: 'rectangle', path: 'M2 4H22V20H2Z' },
  { id: 'l', label: 'lShape', path: 'M2 4H22V12H12V20H2Z' },
  { id: 'step', label: 'step', path: 'M2 4H22V10H16V15H9V20H2Z' }
] as const;

export function DrawingStep({ q, t, recalc, drawing, setDrawing }: Props) {
  const history = useRef<Plan[]>([]);
  const [placing, setPlacing] = useState(false);
  const [points, setPoints] = useState<Point[]>([]);
  const [message, setMessage] = useState('');
  const { edges, downspouts } = q;
  const active = edges.filter(e => e.gutter);
  const all = active.length === edges.length;
  const mode = drawing ? 'draw' : placing ? 'downspout' : 'select';
  const visibleEdges = drawing ? edgesFromPoints(points, false, () => 'draft') : edges;
  const finishMode = () => {
    setDrawing(false);
    setPlacing(false);
    setPoints([]);
    setMessage('');
  };

  const commit = (next: Edge[], drops = downspouts) => {
    history.current.push({ edges, downspouts });
    finishMode();
    recalc(next, connectedDownspouts(next, drops));
  };
  const toggle = (id: string) => {
    if (validNumbers()) commit(edges.map(e => e.id === id ? { ...e, gutter: !e.gutter } : e));
  };
  const undo = () => {
    setMessage('');
    if (drawing) {
      setPoints(points.slice(0, -1));
      return;
    }
    const previous = history.current.pop();
    if (previous) {
      finishMode();
      recalc(previous.edges, previous.downspouts);
    }
  };
  const finish = () => {
    const outline = edgesFromPoints(points, true);
    if (!validOutline(outline)) return setMessage(t.invalidShape);
    commit(outline, []);
  };
  const place = (raw: Point) => {
    if (placing) {
      const point = nearestPointOnEdges(raw, active, .7);
      if (!point) return setMessage(t.outsideRun);
      if (downspouts.some(d => Math.hypot(d.x - point.x, d.y - point.y) < .35)) {
        return setMessage(t.duplicateDrop);
      }
      commit(edges, [...downspouts, { id: crypto.randomUUID(), ...point, lengthFt: 10 }]);
    } else if (drawing) {
      if (points.length >= 3 && Math.hypot(raw.x - points[0].x, raw.y - points[0].y) < .65) return finish();
      const last = points.at(-1);
      const point = last ? orthogonalPoint(last, raw) : snapPoint(raw);
      if (last?.x === point.x && last.y === point.y) return;
      setMessage('');
      setPoints([...points, point]);
    }
  };
  const hint = drawing ? t.drawInstructions : placing ? t.downspoutHint : edges.length ? t.selectHint : t.noEdges;

  return <div className="plan">
    <div className="plan-tools">
      {!drawing && templates.map(({ id, label, path }) =>
        <button key={id} onClick={() => commit(templateEdges(id), [])}>
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d={path} stroke="currentColor" strokeWidth="2" fill="none" /></svg>
          {t[label]}
        </button>)}
      {drawing ? <>
        <button className="highlight" disabled={points.length < 3} onClick={finish}><Check/>{t.finishOutline}</button>
        <button onClick={finishMode}><X/>{t.cancel}</button>
      </> : <button onClick={() => { setMessage(''); setPlacing(false); setDrawing(true); }}><PencilRuler/>{t.customOutline}</button>}
      <div className="plan-history">
        <button onClick={undo} disabled={drawing ? !points.length : !history.current.length}><RotateCcw/>{t.undo}</button>
        {!drawing && <button onClick={() => commit([], [])} disabled={!edges.length}><Trash2/>{t.clear}</button>}
      </div>
    </div>
    <div className="drawing-layout">
      <div className="plan-board">
        <div className="plan-hint" role="status">
          <p className={message ? 'error' : ''}>{message || hint}</p>
          {!drawing && <button className="secondary" disabled={!active.length} aria-pressed={placing}
            onClick={() => { if (validNumbers()) { setMessage(''); setPlacing(!placing); } }}>
            {placing ? <X/> : <Plus/>}{placing ? t.cancel : t.addDownspout}
          </button>}
        </div>
        <RoofCanvas edges={visibleEdges} downspouts={drawing ? [] : downspouts} points={points}
          mode={mode} toggle={toggle} place={place} t={t}/>
        <div className="measure-strip">
          <div><strong>{gutterFeet(visibleEdges)}</strong><span>{t.feet}</span></div>
          <div><strong>{drawing ? '—' : active.length + ' / ' + edges.length}</strong><span>{t.activeSides}</span></div>
          <div><strong>{drawing ? '—' : downspouts.length}</strong><span>{t.downspouts}</span></div>
        </div>
      </div>
      <div className="segments">
        <div className="segment-title">
          <h2>{t.sides}</h2>
          {!drawing && edges.length > 0 && <button className="text-button" onClick={() => {
            if (validNumbers()) commit(edges.map(edge => ({ ...edge, gutter: !all })));
          }}>{all ? t.selectNone : t.selectAll}</button>}
        </div>
        {drawing && <p>{t.finishFirst}</p>}
        {!drawing && !edges.length && <p>{t.noEdges}</p>}
        {visibleEdges.map((edge, i) =>
          <div className="segment" key={drawing ? i : edge.id}>
            <label><input type="checkbox" checked={edge.gutter} disabled={drawing} onChange={() => toggle(edge.id)}/>
              {t.side} {i + 1}</label>
            {drawing ? <strong>{edgeLength(edge)}</strong> :
              <NumberInput label={t.sideLength + ' ' + (i + 1)} min={.01} value={edgeLength(edge)}
                onChange={lengthFt => commit(edges.map(e => e.id === edge.id ? { ...e, lengthFt } : e))}/>}
            <small>ft</small>
          </div>)}
        {!drawing && downspouts.length > 0 && <div className="segment-title"><h2>{t.downspouts}</h2></div>}
        {!drawing && downspouts.map((drop, i) =>
          <div className="segment drop" key={drop.id}>
            <span><ChevronDown/>{t.downspoutPerFt.split(' /')[0]} {i + 1}</span>
            <NumberInput label={t.downspoutLength + ' ' + (i + 1)} min={.01} value={drop.lengthFt}
              onChange={lengthFt => commit(edges, downspouts.map(d => d.id === drop.id ? { ...d, lengthFt } : d))}/>
            <small>ft</small>
            <button className="icon-button danger" aria-label={t.removeDownspout + ' ' + (i + 1)}
              onClick={() => commit(edges, downspouts.filter(d => d.id !== drop.id))}><X/></button>
          </div>)}
        {!drawing && edges.length > 0 && edges.every(e => e.lengthFt == null) &&
          <p>{polygonArea(edges)} {t.area}</p>}
      </div>
    </div>
  </div>;
}

type CanvasProps = Plan & {
  points: Point[];
  mode: 'select' | 'draw' | 'downspout';
  toggle: (id: string) => void;
  place: (point: Point) => void;
  t: Copy;
};

function RoofCanvas({ edges, points, downspouts, mode, toggle, place, t }: CanvasProps) {
  const vertices = mode === 'draw' ? points : edges.map(edge => edge.start);
  return <svg className={'roof-canvas mode-' + mode} viewBox="0 0 18 15" role="img" aria-label={t.drawing}
    onClick={event => {
      const mapped = clientPointToSvg(event.currentTarget, event.clientX, event.clientY);
      if (mapped) place(mapped);
    }}>
    <defs><pattern id="grid" width="1" height="1" patternUnits="userSpaceOnUse">
      <path d="M 1 0 L 0 0 0 1" fill="none" stroke="currentColor" strokeWidth=".03"/>
    </pattern></defs>
    <rect width="18" height="15" fill="url(#grid)"/>
    {mode !== 'draw' && <polygon points={vertices.map(p => p.x + ',' + p.y).join(' ')} fill="#343e3010"/>}
    {edges.map((edge, i) => {
      const { start, end } = edge;
      const position = { x1: start.x, y1: start.y, x2: end.x, y2: end.y };
      return <g key={i} className="run" onClick={() => { if (mode === 'select') toggle(edge.id); }}>
        <line {...position} className={edge.gutter ? 'gutter on' : 'gutter'}/>
        <line {...position} stroke="transparent" strokeWidth="1.15"/>
      </g>;
    })}
    {vertices.map((vertex, i) => <circle pointerEvents="none" key={i} className={mode === 'draw' && i === 0 ? 'vertex first' : 'vertex'}
      cx={vertex.x} cy={vertex.y} r={mode === 'draw' ? .2 : .12}/>)}
    {edges.map(({ start, end, gutter, id }, i) => {
      const x = (start.x + end.x) / 2, y = (start.y + end.y) / 2;
      const vertical = start.x === end.x;
      const length = edgeLength(edges[i]);
      const space = Math.abs(start.x - end.x) + Math.abs(start.y - end.y);
      const crowded = downspouts.some(d => Math.hypot(d.x - x, d.y - y) < 1);
      const offset = crowded ? ((vertical ? x : y) > 7 ? -.95 : .95) : 0;
      return <g key={i} className={'run-label' + (gutter ? ' selected' : '')}
        transform={'translate(' + x + ' ' + y + ') rotate(' + (vertical ? -90 : 0) + ') translate(0 ' + offset + ')'}
        onClick={() => { if (mode === 'select') toggle(id); }}>
        <rect x="-.43" y="-.43" width=".86" height=".86" rx=".16"/>
        <text textAnchor="middle" y=".16">{i + 1}</text>
        {space >= 3 && <text className="dimension" textAnchor="middle" y={offset > 0 ? 1.05 : -.6}>{length} ft</text>}
      </g>;
    })}
    {downspouts.map((d, i) => <g key={d.id} className="downspout" pointerEvents="none">
      <circle cx={d.x} cy={d.y} r=".42"/>
      <text x={d.x} y={d.y + .16} textAnchor="middle">{i + 1}</text>
    </g>)}
  </svg>;
}
