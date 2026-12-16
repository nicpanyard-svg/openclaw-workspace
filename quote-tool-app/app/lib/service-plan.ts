import type { PerKitPricingRow, PoolPricingRow, QuoteRecord, SectionAMode } from "./quote-record";
import { getOrderProcessing } from "./order-processing";
import { getOveragePlan } from "./overage-terms";
import { getRecurringMonthlyTotal } from "./proposal-commercial-summary";
import { isManagedServiceTerm } from "./quote-pricing-terms";

type ServiceRow = PoolPricingRow | PerKitPricingRow;

export function isDataAllowance(row: ServiceRow) {
  return row.rowType === "service" && (
    /^(?:pool|blocks?)$/i.test(row.unitLabel?.trim() ?? "") ||
    /\b(?:pool(?:ed)?|blocks?|data allowance)\b|\d\s*(?:GB|TB)\b/i.test(row.description)
  );
}

function explicitlyMatchesPlan(row: ServiceRow, target: SectionAMode) {
  // A user may have renamed a data line before locating the switch. Only
  // carry that price if the description unambiguously names the target plan.
  const pool = /\bpool(?:ed)?\b/i.test(row.description);
  const blocks = /\bblocks?\b|\d+\s*GB per (?:site|kit|line)\b/i.test(row.description);
  return pool !== blocks && (target === "pool" ? pool : blocks);
}

// Keep payment, currency and commitment clauses shared. Move data-specific
// clauses intact, including their original position, rather than rewriting prices.
function isPlanClause(text: string) {
  return !isManagedServiceTerm(text.trim()) &&
    /\b(?:pool(?:ed)?|data blocks?|additional data|overage[s]?)\b|\d\s*(?:GB|TB)\b/i.test(text);
}

export function servicePlanWarning(quote: QuoteRecord, context: "editor" | "proposal" = "editor"): string {
  const a = quote.sections.sectionA;
  if (!a.enabled || quote.metadata.workflowMode === "major_project") return "";
  // Older quotes may intentionally use an explicit contract plan with generic
  // service rows. In proposals, check the text against the actual billing basis.
  const pool = getOveragePlan(quote) === "pool";
  const order = quote.orderProcessing;
  if (context === "editor" && pool !== (a.mode === "pool")) {
    return "The order and monthly services use different data plans. Select the intended plan to align them.";
  }
  const rows = (a.mode === "pool" ? a.poolRows : a.perKitRows).filter(row => !row.optional && isDataAllowance(row));
  const copy = [a.introText, ...(a.explanatoryParagraphs ?? []), order?.dataPlanDetails,
    ...quote.terms.pricingTerms.filter(isPlanClause), ...rows.map(row => row.description)].join("\n");
  const incompatible = pool
    ? /\b(?:data blocks?|per (?:\d+\s*GB )?block|(?:each|per) (?:site|line|kit).{0,36}\d+\s*GB|\d+\s*GB per (?:site|line|kit))\b/i
    : /\bpool(?:ed)?\b|shared (?:data )?allowance/i;
  if (incompatible.test(copy)) return "Review the data allowance and pricing terms. They still refer to the other plan.";
  if (a.inactivePlan && !rows.length && (pool ? a.perKitRows : a.poolRows).some(isDataAllowance)) {
    return pool ? "Add the shared data pool and its monthly price." : "Add the data blocks and confirm the number of sites.";
  }
  return "";
}

/** Both the builder and order setup pass an editable draft to this function. */
export function selectServicePlan(draft: QuoteRecord, mode: SectionAMode): QuoteRecord {
  const order = getOrderProcessing(draft);
  draft.orderProcessing = order;
  const req = order.requirements!;
  const structure = mode === "pool" ? "pool" : "individual";
  const basis = mode === "pool" ? "per GB" : "per 50GB block";
  req.pricingStructure = structure;
  const a = draft.sections.sectionA;
  if (draft.metadata.workflowMode === "major_project" || a.mode === mode) return draft;

  const previous = a.inactivePlan?.mode === mode ? a.inactivePlan : undefined;
  const clauses = draft.terms.pricingTerms;
  a.inactivePlan = {
    mode: a.mode, title: a.title, introText: a.introText, explanatoryParagraphs: a.explanatoryParagraphs,
    dataPlanDetails: order.dataPlanDetails, overageOptIn: order.overageOptIn, overage: req.rates.overages,
    pricingClauses: clauses.flatMap((text, index) => isPlanClause(text) ? [{ index, text }] : []),
  };
  const shared = clauses.filter(text => !isPlanClause(text));
  for (const { index, text } of previous?.pricingClauses ?? []) shared.splice(index, 0, text);
  draft.terms.pricingTerms = shared;

  const source = a.mode === "pool" ? a.poolRows : a.perKitRows;
  const target = mode === "pool" ? a.poolRows : a.perKitRows;
  // Seed a new alternative once. Never overwrite an existing alternative,
  // resurrect deliberately deleted lines or copy usage prices across units.
  if (!previous && target.length === 0) {
    for (const row of source) {
      if (row.rowType === "overage") continue;
      if (isDataAllowance(row) && !explicitlyMatchesPlan(row, mode)) continue;
      target.push(structuredClone({ ...row, rowType: row.rowType }));
    }
  }
  a.mode = mode;
  a.title = previous?.title ?? (mode === "pool" ? "Shared data pool" : "Data blocks per site");
  a.introText = previous ? previous.introText : "";
  a.explanatoryParagraphs = previous?.explanatoryParagraphs ?? [];
  order.dataPlanDetails = previous?.dataPlanDetails ?? "";
  order.overageOptIn = previous?.overageOptIn ?? "pending";
  req.rates.overages = previous?.overage ?? { status: "pending", basis, amount: null };
  a.computed.monthlyRecurringTotal = getRecurringMonthlyTotal(draft);
  return draft;
}
