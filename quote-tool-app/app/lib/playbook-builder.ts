import type { QuoteRecord } from "./quote-record";
import { selectServicePlan } from "./service-plan";
import { getRecurringMonthlyTotal, getCustomerFacingOneTimeTotal } from "./proposal-commercial-summary";
import { getOrderProcessingSummary } from "./order-processing";
import { getQuotePricingSummary } from "./quote-price-status";
import { canUsePlaybook } from "./inet-playbook";
import { supportRate, kits, type PracticeCase, type PrivateRates } from "./private-rates";

export function emptyQuote(q: QuoteRecord) {
  const {sectionA:a, sectionB:b, sectionC:c} = q.sections;
  return canUsePlaybook(q) && q.metadata.quoteType === "purchase" && !q.internal.playbook &&
    !a.perKitRows.length && !a.poolRows.length && !a.inactivePlan && !b.lineItems.length && !c.lineItems.length;
}
export function startPlaybook(q: QuoteRecord, sample: PracticeCase, rates: PrivateRates, mode: "priced" | "review" | "sample" = "priced") {
  if (!emptyQuote(q) || (sample.hold && mode === "priced")) throw new Error("Use a blank purchase and a fully priced template.");
  const draft = structuredClone(q);
  const pool = sample.mode === "pool";
  if (pool || sample.mode === "blocks") selectServicePlan(draft, pool ? "pool" : "per_kit");
  const {sectionA:a,sectionB:b,sectionC:c} = draft.sections;
  // A customer draft never inherits a practice concession, account, notes or usage consent.
  draft.internal.playbook = { reviewOnly: sample.hold, code: sample.code, active: sample.count, deployments: sample.rows.find(r=>r.k === "setup")?.q ?? 0, approval: false, rateVersion: rates.version };
  for (const row of sample.rows) {
    const band = rates.bands.find(band => band.id === rates.mapping[row.k]);
    const pending = row.r == null;
    if (pending && !sample.hold) throw new Error("Price missing in a priced template.");
    const value = pending ? 0 : band ? (mode === "sample" ? row.r! : band.max) / 100 : kits[row.k] ? supportRate(kits[row.k], sample.count, rates) : rates.fixed[row.k] / 100;
    if (!Number.isFinite(value)) throw new Error("Missing template price.");
    const common = {
      id: crypto.randomUUID(), quantity: row.q, optional: row.opt, unitPrice: value,
      priceStatus: pending ? "tbd" as const : value === 0 ? "included" as const : "confirmed" as const,
      ...(pending ? {} : band ? {inetRateKey: band.key} : {inetFixedKey: row.k}),
    };
    const totalPrice = Math.round(row.q * value * 100) / 100;
    if (row.cycle === "month") {
      const items = pool ? a.poolRows : a.perKitRows;
      items.push({...common, description: row.name, monthlyRate: value, totalMonthlyRate: totalPrice,
        rowType: row.k.endsWith("tac") ? "terminal_fee" : "service", unitLabel: pool && pending && /allowance/i.test(row.name) ? "pool" : row.k.endsWith("0") ? "block" : row.k === "sl" ? "site" : "terminal"});
    } else if (["mini","standard","performance"].includes(row.k) || (pending && /equipment|kit|hardware/i.test(row.name))) {
      b.lineItems.push({...common, itemName: row.name, sourceType: "custom", totalPrice});
    } else {
      c.lineItems.push({...common, description: row.name, sourceType: "custom", totalPrice, lineType: "service", billing: {cadence: row.cycle === "annual" ? "annual" : "one_time"}});
    }
  }
  a.enabled = a.perKitRows.length + a.poolRows.length > 0;
  if (a.enabled) {
    a.mode = pool ? "pool" : "per_kit";
    a.title = "Monthly services";
    a.introText = "";
    a.computed.monthlyRecurringTotal = getRecurringMonthlyTotal(draft);
  }
  b.enabled = !!b.lineItems.length;
  c.enabled = !!c.lineItems.length;
  b.computed.equipmentTotal = b.lineItems.reduce((t,r) => t+(r.optional ? 0 : r.totalPrice),0);
  c.computed.serviceTotal = c.lineItems.reduce((t,r) => t+(r.optional ? 0 : r.totalPrice),0);
  return draft;
}
export function updateSupport(q: QuoteRecord, count: number, rates: PrivateRates) {
  if (!q.internal.playbook || !Number.isSafeInteger(count) || count <= 0) return q;
  q.internal.playbook.active = count;
  const a = q.sections.sectionA;
  for (const r of [...a.perKitRows,...a.poolRows]) {
    const model = kits[r.inetFixedKey ?? ""];
    if (!model) continue;
    r.monthlyRate = r.unitPrice = supportRate(model, count, rates);
    r.totalMonthlyRate = Math.round((r.quantity ?? 0)*r.unitPrice*100)/100;
  }
  a.computed.monthlyRecurringTotal = getRecurringMonthlyTotal(q);
  return q;
}
export function handoff(q: QuoteRecord) {
  const items = [...getOrderProcessingSummary(q).missingFields];
  const plan = q.internal.playbook;
  const a=q.sections.sectionA;
  const rows=(a.mode === "pool" ? a.poolRows : a.perKitRows).filter(r=>!r.optional);
  const quantity=rows.filter(r=>r.rowType==="terminal_fee").reduce((sum,r)=>sum+(r.quantity ?? 0),0);
  if (quantity && new Set((q.orderProcessing?.terminals ?? []).map(s=>s.trim()).filter(Boolean)).size !== quantity) items.push("Verify "+quantity+" unique terminal IDs");
  if (quantity && !["yes","no"].includes(q.orderProcessing?.overageOptIn ?? "")) items.push("Record overage consent");
  if (plan?.deployments) {
    if (!plan.approval) items.push("SecureLynk deployment approval");
    if (q.sections.sectionC.lineItems.find(r=>r.inetFixedKey==="setup")?.quantity !== plan.deployments) items.push("Reconcile deployment count");
  }
  if (q.metadata.expirationDate && Date.parse(q.metadata.expirationDate) < new Date().setHours(0,0,0,0)) items.push("Quote expired. Reconfirm rates");
  if (getQuotePricingSummary(q).issues.length) items.push("Review incomplete pricing");
  return Array.from(new Set(items));
}
export function revisionDelta(current: QuoteRecord, prior: QuoteRecord) {
  if (prior.metadata.currencyCode !== current.metadata.currencyCode) return "Currency changed";
  const money = new Intl.NumberFormat("en-US", {style: "currency", currency: current.metadata.currencyCode || "USD", signDisplay:"exceptZero"});
  return "Change since this version · " + money.format(getRecurringMonthlyTotal(current)-getRecurringMonthlyTotal(prior)) + " monthly · " +
    money.format(getCustomerFacingOneTimeTotal(current)-getCustomerFacingOneTimeTotal(prior))+" once";
}
