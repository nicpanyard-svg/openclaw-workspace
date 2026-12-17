"use client";

import {useState} from "react";
import { loadRates } from "../lib/private-rates";
import { emptyQuote, handoff, startPlaybook, updateSupport } from "../lib/playbook-builder";
import { getRecurringMonthlyTotal } from "../lib/proposal-commercial-summary";
import type { QuoteRecord } from "../lib/quote-record";
import type { SavedProposalRecord } from "../lib/proposal-store";
import "./sales-playbook.css";

const money = (n: number) => n.toLocaleString("en-US",{style:"currency",currency:"USD"});
export function ReviewQueue({proposals}:{proposals:SavedProposalRecord[]}) {
  const [report,setReport]=useState(false);
  const review=report ? proposals.filter(p=>["draft","in_review"].includes(p.status) && !p.quote.internal.quoteId.startsWith("quote_playbook_"))
    .map(p=>({p,issues:handoff(p.quote)})).filter(r=>r.issues.length) : [];
  return <div className="rq-lab rq-internal-pricing">
    <details onToggle={e=>setReport(e.currentTarget.open)}><summary>Review queue · saved drafts in this browser</summary>
      {report && (!review.length ? <p>No open checks found in the visible drafts.</p> : review.map(({p,issues})=>
       <p key={p.id}><strong>{p.quote.metadata.proposalNumber} · {p.owner.name}</strong> — {issues.join(" · ")}</p>))}
    </details>
  </div>;
}

type BuilderProps={quote:QuoteRecord;update:(fn:(q:QuoteRecord)=>QuoteRecord)=>void};
export function PlaybookBuilder({quote,update}:BuilderProps) {
  const [index,setIndex]=useState(0);
  const rates=loadRates(), plan=quote.internal.playbook;
  const a=quote.sections.sectionA;
  const issues=handoff(quote);
  const templates=rates?.cases.filter(c=>!c.hold) ?? [];
  const compare=(["per_kit","pool"] as const).map(mode=>{
    const rows=mode==="pool"? a.poolRows : a.perKitRows;
    const allowance=rows.filter(r=>!r.optional && r.rowType==="service" && /pool|block|\d\s*GB/i.test(r.description));
    if (!allowance.length || rows.some(r=>!r.optional && r.priceStatus==="tbd"))return "Needs pricing";
    return money(getRecurringMonthlyTotal({...quote,sections:{...quote.sections,sectionA:{...a,mode}}}))+" / month";
  });
  return <details className="rq-lab rq-internal-pricing"><summary>Use playbook · plan comparison and order checks</summary>
    {!rates ? <p>Open Sales Playbook to set up pricing for this browser. Reopen this draft after setup.</p> : <>
      <p>Draft rates effective {rates.version}. {rates.validThrough ? "Valid through "+rates.validThrough+"." : "No rate expiration supplied. Verify current terms before release."}</p>
      {plan && <p>Playbook prices cover the listed items only. Save separate quotes for unpriced additions. Confirm all quantities before release.</p>}
      {emptyQuote(quote) && <><select aria-label="Quote template" value={index} onChange={e=>setIndex(Number(e.target.value))}>
        {templates.map((c,i)=><option key={c.code} value={i}>{c.code} · {c.name}</option>)}
      </select><p>{templates[index]?.scope}</p>
      <button type="button" onClick={()=>update(q=>emptyQuote(q) ? startPlaybook(q,templates[index],rates) : q)}>Add lines at maximum</button>
      <p>Check the sample quantities and active account total. Practice concessions, contacts and consent are excluded.</p></>}
      {plan && <>
        <p>Based on {plan.code}. Verify the actual service, quantities, overage rate and consent.</p>
        {plan.active>0 && <label>Active account terminals across all plans
          <input type="number" min="1" step="1" defaultValue={plan.active} key={plan.active}
            onBlur={e=>{const count=Number(e.target.value); if(count>0 && Number.isSafeInteger(count))update(q=>updateSupport(q,count,rates));else e.target.value=String(plan.active);}}/>
          Support recalculates when you leave this field.</label>}
        {plan.deployments>0 && <label>Confirmed deployment count
          <input type="number" min="1" step="1" defaultValue={plan.deployments} key={"d"+plan.deployments} onBlur={e=>{
            const count=Number(e.target.value);
            if (!Number.isSafeInteger(count) || count<1) {e.target.value=String(plan.deployments);return;}
            if (count!==plan.deployments) update(q=>{
              if(q.internal.playbook){q.internal.playbook.deployments=count;q.internal.playbook.approval=false;}
              return q;
            });
          }}/>Match this count on the setup line.</label>}
        {plan.deployments>0 && <label><input type="checkbox" checked={plan.approval} onChange={e=>{
          const checked=e.target.checked;update(q=>{if(q.internal.playbook)q.internal.playbook.approval=checked;return q;});
        }}/> Deployment approval documented</label>}
      </>}
    </>}
    {a.enabled && <p><strong>Data blocks</strong> · {compare[0]} · extra 50 GB blocks<br/><strong>Shared pool</strong> · {compare[1]} · extra GB</p>}
    <h3>Order handoff</h3>{issues.length ? <ul>{issues.map(issue=><li key={issue}>{issue}</li>)}</ul> : <p>Check the final PDF, approval and delivery schedule.</p>}
  </details>;
}
