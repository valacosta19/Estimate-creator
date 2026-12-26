import { useState } from 'react';

type Props = {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
};

// Keep an incomplete edit local. Only valid numbers participate in the live quote.
export function NumberInput({ label, value, onChange, min = 0, max, step = .01 }: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  return <input type="number" required inputMode="decimal" aria-label={label}
    min={min} max={max} step={step} value={draft ?? value}
    aria-invalid={draft !== null}
    onChange={({ currentTarget: input }) => {
      if (!input.validity.valid) {
        setDraft(input.value);
        return;
      }
      setDraft(null);
      onChange(input.valueAsNumber);
    }} />;
}

export function validNumbers() {
  const invalid = document.querySelector<HTMLInputElement>('.app-shell input[type=number]:invalid');
  if (!invalid) return true;
  invalid.scrollIntoView({ block: 'center' });
  invalid.reportValidity();
  return false;
}

export const percent = (rate: number) => Number((rate * 100).toFixed(6));
