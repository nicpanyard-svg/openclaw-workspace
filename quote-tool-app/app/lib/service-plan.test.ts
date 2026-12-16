import test from "node:test";
import assert from "node:assert/strict";
import { createBlankQuoteRecord } from "./quote-template";
import { getOrderProcessing } from "./order-processing";
import { getRecurringMonthlyTotal } from "./proposal-commercial-summary";
import { getCustomerQuoteContent } from "./proposal-customer-content";
import { getOverageDefault, resolveOverageTerms, setOveragePrice } from "./overage-terms";
import { deserializeQuoteRecord, serializeQuoteRecord } from "./proposal-state";
import { selectServicePlan, servicePlanWarning } from "./service-plan";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { OverageDisclosure } from "../components/overage-disclosure";

function blocks() {
  const quote = createBlankQuoteRecord();
  quote.metadata.workflowMode = "quick_quote";
  const a = quote.sections.sectionA;
  a.mode = "per_kit";
  a.title = "Business data blocks";
  a.introText = "Each site has a separate 50 GB monthly allowance.";
  a.explanatoryParagraphs = ["Additional data is billed per 50 GB block."];
  a.perKitRows = [
    { id: "data", rowType: "service", description: "Business 50 GB per site", quantity: 10, monthlyRate: 25, totalMonthlyRate: 250 },
    { id: "tac", rowType: "terminal_fee", description: "Access", quantity: 10, totalMonthlyRate: 300 },
    { id: "support", rowType: "support", description: "Support", quantity: 10, totalMonthlyRate: 45 },
    { id: "router", rowType: "service", description: "Managed router", quantity: 10, totalMonthlyRate: 350 },
  ];
  quote.terms.pricingTerms = ["Net 30", "Additional data is $25 per 50 GB per line.", "Taxes excluded."];
  quote.orderProcessing = { ...getOrderProcessing(quote), overageOptIn: "yes", dataPlanDetails: "50 GB per site" };
  const req = quote.orderProcessing.requirements!;
  req.corporatePricing = "no";
  req.pricingStructure = "individual";
  return setOveragePrice(quote, 25);
}

test("switching from blocks seeds common charges once and keeps inactive customer terms out of the pool", () => {
  const q = blocks();
  const before = structuredClone(q);
  selectServicePlan(q, "pool");
  assert.deepEqual(q.sections.sectionA.poolRows.map(row => row.id), ["tac", "support", "router"]);
  assert.equal(getRecurringMonthlyTotal(q), 695);
  assert.match(servicePlanWarning(q), /Add the shared data pool/);
  assert.deepEqual(q.sections.sectionB, before.sections.sectionB);
  assert.deepEqual(q.sections.sectionC, before.sections.sectionC);
  assert.equal(q.orderProcessing!.requirements!.pricingStructure, "pool");
  assert.equal(q.orderProcessing!.dataPlanDetails, "");
  assert.equal(getOverageDefault(q).basis, "per GB");
  assert.equal(resolveOverageTerms(q).amount, null);
  assert.equal(resolveOverageTerms(q).decision, "pending");
  const content = getCustomerQuoteContent(q);
  assert.doesNotMatch([content.serviceIntro, ...content.serviceNotes, ...content.pricingTerms].join(" "), /50 GB|per line|block/);
  assert.deepEqual(q.terms.pricingTerms, ["Net 30", "Taxes excluded."]);
});

test("a save and reopen preserves both prices, allowances, customer copy and overage units", () => {
  let q = blocks();
  const original = structuredClone(q);
  selectServicePlan(q, "pool");
  q.sections.sectionA.poolRows.unshift({ id: "shared", rowType: "service", description: "Shared 2 TB pool", quantity: 1, totalMonthlyRate: 410 });
  q.orderProcessing!.overageOptIn = "yes";
  q.orderProcessing!.dataPlanDetails = "2 TB shared across all sites";
  q.terms.pricingTerms.push("Pool overages are billed per GB.");
  q = setOveragePrice(q, 0.43);
  assert.equal(servicePlanWarning(q), "");
  assert.equal(getRecurringMonthlyTotal(q), 1105);
  for (let i = 0; i < 3; i++) {
    q = deserializeQuoteRecord(serializeQuoteRecord(q))!;
    selectServicePlan(q, "per_kit");
    assert.equal(getRecurringMonthlyTotal(q), 945);
    assert.deepEqual(q.sections.sectionA.perKitRows, original.sections.sectionA.perKitRows);
    assert.deepEqual(q.terms.pricingTerms, original.terms.pricingTerms);
    assert.equal(q.sections.sectionA.introText, original.sections.sectionA.introText);
    assert.deepEqual(q.sections.sectionA.explanatoryParagraphs, original.sections.sectionA.explanatoryParagraphs);
    assert.equal(q.orderProcessing!.dataPlanDetails, "50 GB per site");
    assert.equal(resolveOverageTerms(q).amount, 25);
    assert.equal(resolveOverageTerms(q).basis, "per 50GB block");
    assert.match(renderToStaticMarkup(createElement(OverageDisclosure, { quote: q })), /\$25\.00 per 50GB block/);
    assert.equal(servicePlanWarning(q), "");
    selectServicePlan(q, "pool");
    assert.equal(getRecurringMonthlyTotal(q), 1105);
    assert.equal(q.sections.sectionA.poolRows.length, 4);
    assert.equal(q.orderProcessing!.dataPlanDetails, "2 TB shared across all sites");
    assert.equal(resolveOverageTerms(q).amount, 0.43);
    assert.equal(resolveOverageTerms(q).basis, "per GB");
    const rendered = renderToStaticMarkup(createElement(OverageDisclosure, { quote: q }));
    assert.match(rendered, /\$0\.43 per GB/);
    assert.doesNotMatch(rendered, /50GB|per block/);
    assert.equal(q.terms.pricingTerms.at(-1), "Pool overages are billed per GB.");
    assert.equal(servicePlanWarning(q), "");
  }
});

test("legacy plan mismatches are flagged, previously edited alternatives and opt-outs are preserved", () => {
  const q = blocks();
  q.orderProcessing!.requirements!.pricingStructure = "pool";
  assert.match(servicePlanWarning(q), /different data plans/);
  assert.match(servicePlanWarning(q, "proposal"), /other plan/);
  selectServicePlan(q, "per_kit");
  assert.equal(servicePlanWarning(q), "");
  const a = q.sections.sectionA;
  a.poolRows = [{ id: "existing", rowType: "service", description: "2 TB shared pool", totalMonthlyRate: 300 }];
  selectServicePlan(q, "pool");
  assert.equal(a.poolRows.length, 1);
  assert.equal(getRecurringMonthlyTotal(q), 300);
  q.orderProcessing!.overageOptIn = "no";
  a.introText = "Each site has a separate 50 GB monthly allowance.";
  assert.match(servicePlanWarning(q), /other plan/);
  assert.ok(getCustomerQuoteContent(q).warnings.includes(servicePlanWarning(q)));
  a.poolRows = [];
  selectServicePlan(q, "per_kit");
  selectServicePlan(q, "pool");
  assert.deepEqual(a.poolRows, []);
  assert.equal(q.orderProcessing!.overageOptIn, "no");
});

test("pool-first quotes never copy a usage price or a pooled data item into blocks", () => {
  const q = createBlankQuoteRecord();
  const a = q.sections.sectionA;
  a.mode = "pool";
  a.poolRows = [
    { id: "bundle", rowType: "service", description: "Shared access", unitLabel: "pool", totalMonthlyRate: 145 },
    { id: "over", rowType: "overage", description: "Overages", monthlyRate: 0.45, unitLabel: "GB" },
    { id: "fee", rowType: "terminal_fee", description: "Access", totalMonthlyRate: 60 },
  ];
  selectServicePlan(q, "per_kit");
  assert.deepEqual(a.perKitRows.map(row => row.id), ["fee"]);
  assert.equal(getOverageDefault(q).basis, "per 50GB block");
  assert.equal(resolveOverageTerms(q).amount, null);
  selectServicePlan(q, "pool");
  assert.equal(resolveOverageTerms(q).amount, 0.45);
});

test("a manually renamed pool retains its price when the editor catches up, without relabeling an old overage", () => {
  const q = blocks();
  const data = q.sections.sectionA.perKitRows[0];
  Object.assign(data, { description: "Business 2 TB pool", quantity: 1, monthlyRate: 410, totalMonthlyRate: 410 });
  assert.match(servicePlanWarning(q, "proposal"), /other plan/);
  selectServicePlan(q, "pool");
  assert.equal(q.sections.sectionA.poolRows[0].totalMonthlyRate, 410);
  assert.equal(getRecurringMonthlyTotal(q), 1105);
  assert.equal(resolveOverageTerms(q).amount, null);
  assert.equal(servicePlanWarning(q, "proposal"), "");
  assert.equal(q.sections.sectionA.introText, "");
  assert.deepEqual(q.sections.sectionA.explanatoryParagraphs, []);
});
