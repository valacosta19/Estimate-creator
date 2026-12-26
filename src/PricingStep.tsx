import { Plus, RotateCcw, Wrench, X } from 'lucide-react';
import { depositAmount, gutterFeet, lineAmount, totals } from '../shared/calculations';
import type { Extra, Language, MaterialItem, Quote } from '../shared/domain';
import type { Copy } from './i18n';
import { formatMoney } from './locale';
import { NumberInput, percent } from './NumberInput';

type Props = {
  q: Quote;
  set: (patch: Partial<Quote>) => void;
  total: ReturnType<typeof totals>;
  calculated: MaterialItem[];
  t: Copy;
  lang: Language;
};

export function PricingStep({ q, set, total, calculated, t, lang }: Props) {
  const prices = (amount: number) => formatMoney(amount, lang);
  const names: Record<string, string> = {
    gutter: t.gutterPerFt.split(' /')[0], downspout: t.downspoutPerFt.split(' /')[0],
    hanger: t.hanger, corner: t.corner, 'end-cap': t.endCap, sealant: t.sealant
  };
  const changeMaterial = (id: string, patch: Partial<MaterialItem>) =>
    set({ materials: q.materials.map(row => row.id === id ? { ...row, ...patch } : row) });
  const changeExtra = (id: string, patch: Partial<Extra>) =>
    set({ extras: q.extras.map(row => row.id === id ? { ...row, ...patch } : row) });

  const fields = (name: string, row: MaterialItem | Extra, update: (patch: Partial<Pick<Extra, 'quantity' | 'unitPrice'>>) => void) => <>
    <label><span>{t.quantity}</span>
      <NumberInput label={name + ' · ' + t.quantity} value={row.quantity}
        onChange={quantity => update({ quantity })}/>
    </label>
    <label><span>{t.price}</span>
      <NumberInput label={name + ' · ' + t.unitPrice} value={row.unitPrice}
        onChange={unitPrice => update({ unitPrice })}/>
    </label>
    <strong>{prices(lineAmount(row))}</strong>
  </>;

  return <div className="pricing-layout">
    <div className="form-panel">
      <div className="panel-title"><Wrench/><div>
        <p className="eyebrow">03 / {t.takeoff}</p><h2>{t.materials}</h2>
      </div></div>
      {!gutterFeet(q.edges) && <p className="price-note">{t.noGutters}</p>}
      <div className="line-head"><span>{t.description}</span><span>{t.quantity}</span>
        <span>{t.unitPrice}</span><span>{t.amount}</span></div>
      {q.materials.map(row => {
        const name = names[row.id] ?? row.name;
        const base = calculated.find(item => item.id === row.id);
        const modified = base && (!row.automatic || row.unitPrice !== base.unitPrice || row.quantity !== base.quantity);
        return <div className="line-item" key={row.id}>
          <div className="item-name">{name} <small>{row.unit === 'ea' ? t.unitEach : row.unit === 'tube' ? t.unitTube : row.unit}</small>
            {modified && <small className="manual">{t.manual}</small>}
          </div>
          {fields(name, row, patch => changeMaterial(row.id, patch.quantity === undefined
            ? patch : { quantity: patch.quantity, automatic: patch.quantity === base?.quantity }))}
          {modified && <button className="icon-button" aria-label={t.resetLine + ' · ' + name}
            title={t.resetLine} onClick={() => changeMaterial(row.id, base)}><RotateCcw/></button>}
        </div>;
      })}
      <div className="section-title compact"><h3>{t.extras}</h3>
        <button className="text-button" onClick={() => set({ extras: [...q.extras, {
          id: crypto.randomUUID(), description: t.customCharge, quantity: 1, unitPrice: 0
        }] })}><Plus/>{t.addCharge}</button>
      </div>
      {q.extras.map((extra, i) => <div className="line-item extra" key={extra.id}>
        <input aria-label={t.description + ' ' + (i + 1)} value={extra.description}
          onChange={event => changeExtra(extra.id, { description: event.target.value })}/>
        {fields(t.customCharge + ' ' + (i + 1), extra, patch => changeExtra(extra.id, patch))}
        <button className="icon-button danger" aria-label={t.removeCharge + ' ' + (i + 1)}
          title={t.removeCharge} onClick={() => set({ extras: q.extras.filter(item => item.id !== extra.id) })}><X/></button>
      </div>)}
    </div>
    <aside className="totals-card">
      <p className="eyebrow">{t.estimateSummary}</p>
      <dl>
        <div><dt>{t.subtotal}</dt><dd>{prices(total.subtotal)}</dd></div>
        <div><dt>{t.discount} ($)</dt><dd>
          <NumberInput label={t.discount} value={q.discount} onChange={discount => set({ discount })}/>
        </dd></div>
        {q.discount > total.subtotal && <div className="discount-note">
          <dt>{t.appliedDiscount}</dt><dd>−{prices(total.discount)}</dd>
        </div>}
        <div><dt>{t.taxRate}</dt><dd>
          <NumberInput label={t.taxRate} max={100} step={.001} value={percent(q.taxRate)}
            onChange={value => set({ taxRate: value / 100 })}/>
        </dd></div>
        <div><dt>{t.tax}</dt><dd>{prices(total.tax)}</dd></div>
        <div className="grand"><dt>{t.total}</dt><dd>{prices(total.total)}</dd></div>
        <div><dt>{t.depositRate}</dt><dd>
          <NumberInput label={t.depositRate} max={100} value={percent(q.depositRate)}
            onChange={value => set({ depositRate: value / 100 })}/>
        </dd></div>
        <div><dt>{t.deposit}</dt><dd>{prices(depositAmount(total.total, q.depositRate))}</dd></div>
      </dl>
    </aside>
  </div>;
}
