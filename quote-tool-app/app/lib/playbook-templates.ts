import {getOrderProcessing} from "./order-processing";
import { createBlankQuoteRecord } from "./quote-template";
import { createDefaultIntegrationState } from "./crm";
import { applyCustomerProfileToQuote, type SavedCustomerProfile } from "./customer-profiles";
import { assignQuoteOwner } from "./proposal-saving";
import { createProposalFromQuote, type ProposalStoreData } from "./proposal-store";
import { startPlaybook } from "./playbook-builder";
import { kits, type PracticeCase, type PrivateRates } from "./private-rates";
import { setOveragePrice } from "./overage-terms";
import type { QuoteRecord } from "./quote-record";

export type CopyParty = {name:string; contact?:string; email?:string; phone?:string; profile?:SavedCustomerProfile};

// Never use a saved customer quote, a preview record or editable form state as a
// template. The caller supplies the identifier of a canonical rate-file case.
export function sampleByCode(rates: PrivateRates, code: string) {
  const item=rates.cases.find(c=>c.code===code);
  if (!item) throw new Error("This example is unavailable. Reopen the playbook.");
  return item;
}

export function uniformCount(item: PracticeCase) {
  const rows=item.rows.filter(r=>!r.opt && r.k!=="setup");
  const count=rows[0]?.q;
  if (item.hold || !count || !rows.every(r=>r.q===count)) return undefined;
  return count;
}

export function scopedSample(item:PracticeCase, quantity?:number) {
  const initial=uniformCount(item);
  if (quantity===undefined || quantity===initial) return item;
  if (!initial || !Number.isSafeInteger(quantity) || quantity<1 || quantity>999999) throw new Error("Enter a whole quantity from 1 to 999,999.");
  const adjustVolume=item.rows.some(r=>kits[r.k]);
  return {...item,count:adjustVolume ? item.count-initial+quantity : item.count,
    rows:item.rows.map(r=>r.opt || r.k==="setup" ? r : {...r,q:quantity})};
}

function draftFromCase(rates: PrivateRates, code: string, existing:string[], sample:boolean, quantity?:number, active?:number) {
  let item=scopedSample(sampleByCode(rates,code),quantity);
  if (!sample && item.count) {
    const quoted=item.rows.reduce((n,r)=>n+(!r.opt && kits[r.k]?r.q:0),0);
    const count=active ?? quoted;
    if (!Number.isSafeInteger(count) || count<quoted || count<1 || count>999999) throw new Error("Confirm the total active account terminals.");
    item={...item,count};
  }
  const blank=createBlankQuoteRecord(undefined,existing);
  blank.integrations=createDefaultIntegrationState();
  blank.integrations.quoteReferences={};
  const q=startPlaybook(blank,item,rates,sample?"sample":"review");
  const secure=item.rows.some(r=>r.k==="sl");
  const data=item.mode==="blocks" || item.mode==="pool";
  const global=item.rows.some(r=>r.k==="gtac");
  const title=data ? (global?"Starlink Global Business":"Starlink Business")+(secure?" and SecureLynk":"") :
    secure?"SecureLynk service": item.mode==="hardware"?"Equipment proposal": item.mode==="change"?"Terminal transfer":"Project services";
  q.metadata.documentTitle=title;
  q.documentation.proposalTitle=title;
  if (!data) {
    q.orderProcessing={...getOrderProcessing(q),overageOptIn:"not_applicable"};
    q.terms.generalStarlinkServiceTerms=[];
    q.terms.pricingTerms=q.terms.pricingTerms.filter(t=>!/Starlink|individual Kits|pool plan/i.test(t));
  }
  if (q.orderProcessing && data) {
    q.orderProcessing.dataPlanDetails=item.mode==="pool" ? "1 TB shared across active terminals" :
      item.rows.filter(r=>["50","500","g50","g500"].includes(r.k)).map(r=>r.q+" × "+r.name).join(", ");
    q.orderProcessing.overageOptIn=sample && (item.usage==="no" || item.usage==="yes") ? item.usage : "pending";
  }
  if (secure) q.terms.pricingTerms.push("Each SecureLynk subscription includes an iNet-owned Secure Edge Router. Internet service is separate.");
  if (item.hold) q.internal.internalNotes="For pricing review. Verify the scope, rates and applicable terms before issuing a customer offer.";
  return q;
}

export function sampleQuote(rates:PrivateRates,code:string,quantity?:number): QuoteRecord {
  const item=sampleByCode(rates,code);
  let q=draftFromCase(rates,code,[],true,quantity);
  q.metadata.proposalNumber=q.documentation.proposalNumberLabel=code;
  q.customer.name=item.account || "Sample customer";
  q.metadata.customerShortName=q.metadata.accountName=q.customer.name;
  q.customer.contactName="Sample buyer";
  q.customer.contactEmail="buyer@example.com";
  q.customer.contactPhone="202-555-0100";
  q.customer.addressLines=["Sample service location"];
  q.inet.contactName="iNet Sales";
  q.inet.contactEmail="sales@example.com";
  q.inet.contactPhone="202-555-0101";
  if (item.over && q.orderProcessing?.requirements && item.usage==="yes") q=setOveragePrice(q,item.over/100,"per 50GB block");
  return q;
}

export function copyToCustomer(store:ProposalStoreData,rates:PrivateRates,code:string,party:CopyParty,quantity?:number,active?:number) {
  const name=party.profile?.companyName.trim() || party.name.trim();
  if (!name) throw new Error("Enter a customer name or choose a saved customer.");
  const q=draftFromCase(rates,code,store.proposals.map(p=>p.quote.metadata.proposalNumber),false,quantity,active);
  if (party.profile) {
    applyCustomerProfileToQuote(q,structuredClone(party.profile));
  } else {
    q.customer.name=q.customer.logoText=q.metadata.accountName=q.metadata.customerShortName=name;
    q.customer.contactName=party.contact?.trim() ?? "";
    q.customer.contactEmail=party.email?.trim() ?? "";
    q.customer.contactPhone=party.phone?.trim() ?? "";
    for (const addr of [q.billTo,q.shipTo]) {
      addr.companyName=name;
      addr.attention=q.customer.contactName;
    }
  }
  const owner=store.currentUser;
  assignQuoteOwner(q,owner);
  q.inet.contactName=owner.name;
  q.inet.contactEmail=owner.email;
  q.inet.contactPhone="";
  return createProposalFromQuote({quote:q,owner,currentUser:owner});
}
