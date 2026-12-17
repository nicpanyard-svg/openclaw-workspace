import { useState } from "react";
import { netCents, type Band } from "../lib/inet-playbook";

export function InetDiscount({ band, net, label, change }: {
  band: Band; net: number; label: string; change: (input: string) => void;
}) {
  const [edit, setEdit] = useState<{ text: string; cents: number } | null>(null);
  const cents = Math.round(net * 100);
  const atFloor = cents === band.min;
  const effective = ((1 - cents / band.max) * 100).toFixed(2);
  const text = edit?.cents === cents ? edit.text : atFloor ? "" : effective;
  const invalid = edit?.cents === cents && netCents(band, text) == null;
  const apply = (value: string) => {
    const next = netCents(band, value);
    setEdit({ text: value, cents: next ?? cents });
    if (next !== null) change(value);
  };
  return <div className="rq-internal-pricing">
    <small>Max {money(band.max)}</small>
    <input aria-label={label + " discount percent"} inputMode="decimal" value={text}
      placeholder={atFloor ? "Min " + effective + "%" : "0"} aria-invalid={invalid}
      onFocus={event => event.target.select()} onChange={event => apply(event.target.value)}
      onBlur={() => { if (invalid) setEdit(null); }} />
    {invalid && <small role="alert">Outside range or invalid. Price unchanged.</small>}
    <button type="button" onClick={() => { setEdit(null); change("floor"); }}>Use min {money(band.min)}</button>
    <button type="button" onClick={() => apply("0")}>Reset to max</button>
  </div>;
}
const money = (cents: number) => "$" + (cents / 100).toFixed(2);
