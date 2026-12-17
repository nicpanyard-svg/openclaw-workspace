import test from "node:test";
import assert from "node:assert/strict";
import {netCents, forCustomerPrint, type Band} from "./inet-playbook";
import {startPlaybook, updateSupport, revisionDelta} from "./playbook-builder";
import {type PracticeCase, type PrivateRates, supportRate} from "./private-rates";
import {createBlankQuoteRecord} from "./quote-template";

const band: Band={id:"demo",label:"Practice",min:671,max:999,key:"test/demo"};
const rates:PrivateRates={version:"test",bands:[band],fixed:{},mapping:{block:band.id},support:{
  Mini:[400,300,200,100],"Standard V4":[800,600,400,200],"Performance Gen 3":[1200,900,600,300],
},cases:[]};
const example:PracticeCase={name:"Sample",code:"T",ask:"",scope:"",build:"",trap:"",answer:"",quiz:"",usage:"yes",mode:"blocks",count:2,hold:false,
  rows:[{k:"block",name:"Data block",q:2,r:700,cycle:"month",opt:false},{k:"M",name:"Support",q:2,r:400,cycle:"month",opt:false}]};
test("new customer lines start at maximum, never inherit a concession or replace existing lines",()=>{
  const blank=createBlankQuoteRecord();
  blank.customer.name="Demo";
  const q=startPlaybook(blank,example,rates);
  assert.equal(q.customer.name,"Demo");
  assert.equal(q.sections.sectionA.perKitRows[0].monthlyRate,9.99);
  assert.equal(q.orderProcessing?.overageOptIn,"pending");
  assert.equal(blank.sections.sectionA.perKitRows.length,0);
  assert.throws(()=>startPlaybook(q,example,rates));
  assert.throws(()=>startPlaybook(blank,{...example,hold:true},rates));
  const changed=updateSupport(structuredClone(q),100,rates);
  assert.equal(changed.sections.sectionA.perKitRows[1].totalMonthlyRate,4);
  assert.match(revisionDelta(changed,q),/-\$4\.00/);
});
test("percentage reductions round the net unit and stay within bounds",()=>{
  assert.equal(netCents(band,"0"),999);
  assert.equal(netCents(band,"3.45"),965);
  assert.equal(netCents(band,"floor"),671);
  for(const v of ["-1","1e1","0.009","100","33","","99.99"])assert.equal(netCents(band,v),null);
});
test("account volume applies the new tier to every model at each threshold",()=>{
  for(const [i,count] of [50,51,100,250].entries()) {
    assert.equal(supportRate("Mini",count,rates),4-i);
    assert.equal(supportRate("Standard V4",count,rates),8-2*i);
  }
  assert.throws(()=>supportRate("Mini",0,rates));
});

test("print handoff preserves the customer price without internal controls or notes",()=>{
  const q=startPlaybook(createBlankQuoteRecord(),example,rates);
  q.internal.internalNotes="private calculation";
  const copy=forCustomerPrint(q);
  assert.doesNotMatch(JSON.stringify(copy), /private calculation|inetRateKey|inetFixedKey/);
  assert.equal(copy.internal.playbook,undefined);
  assert.equal(copy.sections.sectionA.perKitRows[0].totalMonthlyRate,19.98);
  assert.equal(q.internal.playbook?.code,"T");
});
