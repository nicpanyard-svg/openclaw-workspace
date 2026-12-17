import type { CatalogItem } from "./catalog";
import type { PerKitPricingRow, PoolPricingRow, QuoteRecord } from "./quote-record";

import { kits, supportRate, loadRates, type Band } from "./private-rates";
export type { Band } from "./private-rates";
export const getBands = () => loadRates()?.bands ?? [];
export const bandFor = (row: { inetRateKey?: string }) => getBands().find(b => b.key === row.inetRateKey);
export function playbookCatalog(items: CatalogItem[], pool: boolean): CatalogItem[] {
  const bands = getBands();
  return [...bands.filter(b => !pool || b.id === "terminal-access-fee").map(b => ({
    id: b.id, label: b.label, source: "iNet", kind: "service" as const,
    category: b.id.endsWith("fee") ? "Recurring Fee" : "Per Kit Data",
    unitLabel: b.id.endsWith("fee") ? "terminal" : "block", defaultUnitPrice: b.max / 100,
  })), ...items.filter(item => !bands.some(b => b.id === item.id))];
}

export function netCents(band: Band, input: string): number | null {
  if (input === "floor") return band.min;
  if (!/^(?:\d{1,2}(?:\.\d{0,2})?|\.\d{1,2})$/.test(input)) return null;
  const bps = Math.round(Number(input) * 100);
  const numerator = band.max * (10000 - bps);
  // Reject a discount beyond the limit even if the cent rounding would mask it.
  return numerator < band.min * 10000 ? null : Math.round(numerator / 10000);
}

export function setNetRate(row: PoolPricingRow | PerKitPricingRow, input: string) {
  const b = bandFor(row);
  const cents = b && netCents(b, input);
  if (cents == null) return false;
  row.unitPrice = row.monthlyRate = cents / 100;
  row.totalMonthlyRate = Math.round(cents * (row.quantity ?? 1)) / 100;
  return true;
}

export function rateProblem(row: Omit<Partial<PoolPricingRow>, "rowType">) {
  if (!row.inetRateKey || typeof window === "undefined") return null;
  const band = bandFor(row);
  const cents = Math.round((row.monthlyRate ?? NaN) * 100);
  if (!band || !Number.isSafeInteger(cents) || cents < band.min || cents > band.max ||
    row.monthlyRate !== cents / 100 || row.unitPrice !== row.monthlyRate ||
    !Number.isSafeInteger(row.quantity) || (row.quantity ?? 0) <= 0 ||
    row.totalMonthlyRate !== Math.round(cents * (row.quantity ?? 0)) / 100 ||
    (row.billing && row.billing.cadence !== "monthly")) return "Review the monthly quantity and selling price against the current rate sheet.";
  return null;
}

export function canUsePlaybook(q: QuoteRecord) {
  return q.metadata.companyKey === "inet" && (q.metadata.currencyCode || "USD") === "USD" && q.metadata.workflowMode !== "major_project";
}

export function topUpBand(q: QuoteRecord) {
  const a=q.sections.sectionA;
  if (a.mode==="pool" || !canUsePlaybook(q)) return undefined;
  const plans = a.perKitRows.filter(r=>!r.optional && r.inetRateKey && r.rowType==="service");
  if (!plans.length) return undefined;
  const global = plans.some(r=>bandFor(r)?.id.startsWith("global-"));
  return getBands().find(b=>b.id===(global?"global-block-50gb":"block-50gb"));
}

export function playbookProblem(q: QuoteRecord) {
  if (q.internal.playbook?.reviewOnly) return "Pricing review draft. Confirm missing rates before creating an offer.";
  if (typeof window === "undefined") return null;
  const plan=q.internal.playbook;
  const {sectionA:a,sectionB:b,sectionC:c}=q.sections;
  const rows=a.enabled ? (a.mode==="pool"?a.poolRows:a.perKitRows) : [];
  if (!plan && !rows.some(r=>r.inetRateKey)) return null;
  if (!canUsePlaybook(q)) return "Review playbook pricing in an iNet USD Quick Quote.";
  const rates=loadRates();
  if (!rates || (plan && rates.version!==plan.rateVersion)) return "Load matching private pricing in the Sales Playbook.";
  if (rates.validThrough && new Date(rates.validThrough+"T23:59:59") < new Date()) return "Rate sheet expired. Confirm updated rates.";
  if (plan && a.enabled && a.mode==="pool") return "Shared pool pricing needs confirmation before release.";
  if (plan) {
    for (const r of [...rows,...(b.enabled?b.lineItems:[]),...(c.enabled?c.lineItems:[])]) {
      if (!r.inetFixedKey) {
        if (!("inetRateKey" in r && r.inetRateKey)) return "This added line has no playbook price. Confirm its pricing in a separate quote.";
        continue;
      }
      const model=kits[r.inetFixedKey];
      if (model && !(plan.active>0 && Number.isSafeInteger(plan.active))) return "Confirm account volume.";
      const expected=model ? supportRate(model,plan.active,rates) : rates.fixed[r.inetFixedKey]/100;
      const monthly="rowType" in r;
      if (expected!==r.unitPrice || (monthly && expected!==r.monthlyRate) ||
          (r.billing && r.billing.cadence!==(monthly?"monthly":"one_time")) ||
          !Number.isSafeInteger(r.quantity) || (r.quantity ?? 0)<1 ||
          (monthly?r.totalMonthlyRate:r.totalPrice)!==Math.round(expected*(r.quantity ?? 0)*100)/100) return "Review the fixed rate, quantity or billing cycle.";
    }
    const included = rows.filter(r=>!r.optional);
    const sum=(list: typeof included) => list.reduce((s,r)=>s+(r.quantity ?? 0),0);
    const terminals=sum(included.filter(r=>r.rowType==="terminal_fee"));
    if (terminals!==sum(included.filter(r=>r.rowType==="service" && r.inetRateKey)) ||
      terminals!==sum(included.filter(r=>kits[r.inetFixedKey ?? ""])) || terminals>plan.active) return "Reconcile active units, access, data and support.";
    const hardware=b.enabled?b.lineItems:[];
    const fees=c.enabled?c.lineItems:[];
    if (fees.filter(r=>r.inetFixedKey==="act" && !r.optional).reduce((n,r)=>n+r.quantity,0)>terminals) return "Check activation quantity against active lines.";
    for (const [key,freight] of [["mini","freight"],["standard","freightStandard"],["performance","freightPerformance"]]) {
      for (const optional of [false,true]) {
        const kitsOrdered=hardware.filter(r=>r.inetFixedKey===key && !!r.optional===optional).reduce((n,r)=>n+r.quantity,0);
        const inbound=fees.filter(r=>r.inetFixedKey===freight && !!r.optional===optional).reduce((n,r)=>n+r.quantity,0);
        if (kitsOrdered!==inbound) return "Match inbound freight to the corresponding equipment, including optional spares.";
      }
    }
    if (plan.deployments && !included.some(r=>r.inetFixedKey==="sl")) return "Check the SecureLynk subscription quantity.";
    if (plan.deployments && (!c.enabled || c.lineItems.filter(r=>r.inetFixedKey==="setup" && !r.optional).reduce((n,r)=>n+r.quantity,0)!==plan.deployments)) return "Review the deployment setup quantity.";
  }
  const global=rows.some(r=>bandFor(r)?.id.startsWith("global-"));
  if (global && (a.mode==="pool" || rows.some(r=>r.inetRateKey && !bandFor(r)?.id.startsWith("global-")))) return "Use individual Global Business data and access together.";
  const over=topUpBand(q);
  if (over && q.orderProcessing?.overageOptIn==="yes") {
    const rate=q.orderProcessing.requirements?.rates.overages;
    const amount=rate?.amount ?? NaN;
    const cents=Math.round(amount*100);
    if (!Number.isSafeInteger(cents) || cents<over.min || cents>over.max || cents/100!==amount ||
      !/50\s*gb/i.test(rate?.basis ?? "")) return "Verify the additional 50 GB block price and unit.";
  }
  return null;
}

// The isolated PDF renderer has no access to a rep's private browser data.
// Send only the checked net amounts to that renderer.
export function forCustomerPrint(quote: QuoteRecord) {
  const copy = structuredClone(quote);
  delete copy.internal.playbook;
  delete copy.internal.internalNotes;
  const { sectionA: a, sectionB: b, sectionC: c } = copy.sections;
  for (const row of [...a.perKitRows, ...a.poolRows]) delete row.inetRateKey;
  for (const row of [...a.perKitRows, ...a.poolRows, ...b.lineItems, ...c.lineItems]) delete row.inetFixedKey;
  return copy;
}
