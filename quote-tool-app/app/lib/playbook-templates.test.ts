import {test} from "node:test";
import assert from "node:assert/strict";
import {copyToCustomer, sampleQuote} from "./playbook-templates";
import {lockTemplates, publishedCases, type PrivateRates} from "./private-rates";
import {createCustomerProfileFromQuote} from "./customer-profiles";
import {getQuotePricingSummary} from "./quote-price-status";
import type {ProposalStoreData} from "./proposal-store";

test("the USD library keeps published IDs in order across earlier and incomplete editions",()=>{
  const sample = rates.cases[0];
  const legacy = ["PB-30","PB-09","PB-10","PB-03","PB-02","PB-01"].map(code=>({...sample,code,name:"Example "+code}));
  const current = publishedCases(legacy);
  assert.deepEqual(current.map(c=>c.code),["PB-01","PB-03","PB-10","PB-30"]);
  assert.equal(current[1].name,"Example PB-03");
  assert.equal(legacy.length,6);
  assert.deepEqual(publishedCases(current),current);
});

const owner={id:"rep",name:"Test Rep",email:"rep@example.com"};
const store:ProposalStoreData={currentUser:owner,users:[owner],proposals:[]};
const rates=lockTemplates<PrivateRates>({
  version:"test",bands:[{key:"test/block",min:850,max:999,label:"Test data",id:"block"}],
  support:{Mini:[400,300,200,100],"Standard V4":[800,600,400,200],"Performance Gen 3":[1200,900,600,300]},
  mapping:{"50":"block"},fixed:{setup:9200},
  cases:[{code:"S",name:"Internal name",account:"Example company",scope:"",ask:"",build:"",trap:"",quiz:"",answer:"",count:2,mode:"blocks",usage:"yes",hold:false,
    rows:[{k:"50",name:"Data",q:2,r:912,cycle:"month",opt:false},{k:"M",name:"Support",q:2,r:400,cycle:"month",opt:false},{k:"setup",name:"Setup",q:1,r:9200,cycle:"once",opt:false}]}],
});
test("sandbox and live draft are independent of frozen template rows and each other",()=>{
  const original=JSON.stringify(rates);
  const sample=sampleQuote(rates,"S");
  assert.equal(sample.customer.name,"Example company");
  assert.equal(sample.sections.sectionA.perKitRows[0].monthlyRate,9.12);
  assert.ok(Object.isFrozen(rates.cases[0].rows[0]));
  sample.customer.name="Changed";
  sample.sections.sectionA.perKitRows[0].monthlyRate=1;
  const draft=copyToCustomer(store,rates,"S",{name:"Client",contact:"Buyer"},51);
  assert.equal(draft.quote.customer.name,"Client");
  assert.equal(draft.quote.customer.contactName,"Buyer");
  assert.equal(draft.quote.customer.contactEmail,"");
  assert.equal(draft.quote.billTo.companyName,"Client");
  assert.equal(draft.quote.shipTo.companyName,"Client");
  assert.equal(draft.quote.metadata.status,"draft");
  assert.equal(draft.quote.orderProcessing?.overageOptIn,"pending");
  assert.equal(draft.quote.sections.sectionA.perKitRows[0].monthlyRate,9.99);
  assert.equal(draft.quote.sections.sectionA.perKitRows[1].monthlyRate,3);
  assert.equal(draft.quote.sections.sectionC.lineItems[0].quantity,1);
  assert.equal(draft.quote.internal.playbook?.approval,false);
  assert.equal(store.proposals.length,0);
  draft.quote.sections.sectionA.perKitRows[0].quantity=10;
  assert.equal(sampleQuote(rates,"S").sections.sectionA.perKitRows[0].quantity,2);
  assert.equal(JSON.stringify(rates),original);
});
test("saved customers supply their own details and each new copy has a distinct identity",()=>{
  const original=copyToCustomer(store,rates,"S",{name:"Second company",email:"buyer2@example.com"});
  const profile=createCustomerProfileFromQuote(original.quote);
  const copy=copyToCustomer({...store,proposals:[original]},rates,"S",{name:"",profile});
  assert.notEqual(copy.id,original.id);
  assert.notEqual(copy.quote.metadata.proposalNumber,original.quote.metadata.proposalNumber);
  assert.equal(copy.quote.customer.contactEmail,"buyer2@example.com");
  assert.equal(copy.quote.internal.savedCustomerProfileId,profile.id);
  assert.equal(copy.owner.id,owner.id);
  assert.throws(()=>copyToCustomer(store,rates,"S",{name:"  "}));
  assert.throws(()=>copyToCustomer(store,rates,"S",{name:"Buyer"},0));
  assert.throws(()=>copyToCustomer(store,rates,"unknown",{name:"Buyer"}));
});
test("review scopes copy without inventing a customer price and stay blocked for export",()=>{
  const pending:PrivateRates={...rates,cases:[{...rates.cases[0],hold:true,count:0,mode:"pool",rows:[{k:"hold",name:"Pool allowance",q:1,r:null,cycle:"month",opt:false}]}]};
  const copy=copyToCustomer(store,pending,"S",{name:"Needs pricing"});
  assert.equal(copy.quote.sections.sectionA.mode,"pool");
  assert.equal(copy.quote.sections.sectionA.poolRows[0].priceStatus,"tbd");
  assert.equal(getQuotePricingSummary(copy.quote).canExport,false);
});

test("account volume is confirmed per buyer and never inherited from the training account",()=>{
  const expansion={...rates,cases:[{...rates.cases[0],count:150}]};
  assert.equal(sampleQuote(expansion,"S").sections.sectionA.perKitRows[1].unitPrice,2);
  const quote=copyToCustomer(store,expansion,"S",{name:"New account"}).quote;
  assert.equal(quote.internal.playbook?.active,2);
  assert.equal(quote.sections.sectionA.perKitRows[1].unitPrice,4);
  assert.equal(copyToCustomer(store,expansion,"S",{name:"Buyer"},2,100).quote.sections.sectionA.perKitRows[1].unitPrice,2);
  assert.throws(()=>copyToCustomer(store,expansion,"S",{name:"Buyer"},2,1));
});
test("combination groups setup once, recalculates model and rejects duplicates or conflicting plans",async()=>{
  const {combineSamples}=await import("./combine-samples");
  const source=rates.cases[0];
  const data:PrivateRates={...rates,fixed:{mini:700,standard:900,freight:100,freightStandard:200,tac:500,gtac:600,setup:9200,sl:300},cases:[
    {...source,rows:[...source.rows,...["mini","freight","tac","sl"].map(k=>({k,name:k,q:2,r:200,cycle:"month" as const,opt:false}))]},
    {...source,code:"T",rows:[...source.rows,{k:"tac",name:"tac",q:2,r:500,cycle:"month",opt:false}]},
    {...source,code:"U",rows:[{k:"gtac",name:"global",q:2,r:600,cycle:"month",opt:false}]},
  ]};
  const parts=[{code:"S",terminal:"standard" as const},{code:"T"}];
  const combo=combineSamples(data,{parts,active:51});
  assert.equal(combo.lines,4);
  assert.equal(combo.item.rows.find(r=>r.k==="setup")?.q,1);
  assert.equal(combo.item.rows.find(r=>r.k==="standard")?.r,900);
  assert.equal(combo.item.rows.find(r=>r.k==="freightStandard")?.r,200);
  assert.equal(combo.item.rows.find(r=>r.k==="S")?.r,600);
  assert.equal(combo.item.rows.find(r=>r.k==="50")?.r,999);
  assert.throws(()=>combineSamples(data,{parts:[{code:"S"},{code:"S"}]}));
  assert.throws(()=>combineSamples(data,{parts:[{code:"S"},{code:"U"}]}));
  assert.throws(()=>combineSamples(data,{parts,active:3}));
});
