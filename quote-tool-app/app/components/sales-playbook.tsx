"use client";

import {useState} from "react";
import { playbookIndex } from "../lib/playbook-index";
import { installRates, loadRates, removeRates, type PrivateRates, type PracticeCase } from "../lib/private-rates";
import { emptyQuote, handoff, startPlaybook, updateSupport } from "../lib/playbook-builder";
import { netCents } from "../lib/inet-playbook";
import { getRecurringMonthlyTotal } from "../lib/proposal-commercial-summary";
import type { QuoteRecord } from "../lib/quote-record";
import type { SavedProposalRecord } from "../lib/proposal-store";
import { InetDiscount } from "./inet-discount";
import "./sales-playbook.css";

const money = (n: number) => n.toLocaleString("en-US",{style:"currency",currency:"USD"});
function Practice({item,rates}:{item:PracticeCase;rates:PrivateRates}) {
  const [edits,setEdits] = useState<Record<number,number>>({});
  const totals=item.rows.map((r,i)=>{
    const band=rates.bands.find(b=>b.id===rates.mapping[r.k]);
    const amount=(edits[i] ?? band?.max ?? r.r ?? 0)*r.q;
    return r.opt ? 0 : amount;
  });
  const sum=(cycle:string)=>totals.reduce((sum,n,i)=>sum+(item.rows[i].cycle===cycle ? n : 0),0);
  const monthly=sum("month"),once=sum("once");
  const body=item.rows.map((r,i)=>{
    const band=rates.bands.find(b=>b.id===rates.mapping[r.k]);
    const net=edits[i] ?? band?.max ?? r.r;
    return <tr key={i}><td>{r.name}{r.opt && " · optional"}<br/>{r.cycle}</td><td>{r.q}</td>
      <td>{band ? <InetDiscount label={r.name} band={band} net={(net ?? 0)/100} change={v=>{
        const cents=netCents(band,v);
        if(cents!=null)setEdits(old=>({...old,[i]:cents}));
      }}/> : net==null ? "Pending" : "Fixed"}</td>
      <td>{net==null ? "Pending" : money(net/100)}</td><td>{net==null ? "Pending" : money(net*r.q/100)}</td></tr>;
  });
  return <div>
    <p>{item.scope}</p><p><strong>Build</strong> · {item.build}</p>
    <div className="rq-lab-table"><table><thead><tr>{["Line","Qty","Discount %","Net unit","Extended"].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{body}</tbody></table></div>
    <p aria-live="polite"><strong>{item.hold ? "Needs pricing · totals withheld" : money(monthly/100)+" monthly · "+money(once/100)+" once"}</strong></p>
    <p>Excludes unselected options, usage, taxes and outbound freight. Practice starts at the maximum. Changes here stay in this panel.</p>
    <p><strong>Check</strong> · {item.trap}</p>
    <details><summary>{item.quiz}</summary><p>{item.answer}</p></details>
  </div>;
}

export function SalesPlaybook({proposals}:{proposals:SavedProposalRecord[]}) {
  const [rates,setRates]=useState(loadRates);
  const [error,setError]=useState("");
  const [index,setIndex]=useState(0);
  const selected=playbookIndex[index];
  const [report,setReport]=useState(false);
  const review=report ? proposals.filter(p=>["draft","in_review"].includes(p.status) && !p.quote.internal.quoteId.startsWith("quote_playbook_"))
    .map(p=>({p,issues:handoff(p.quote)})).filter(r=>r.issues.length) : [];
  return <div className="rq-lab rq-internal-pricing">
    <details><summary>Sales Playbook · 30 practice cases</summary>
      <p>Practice separately from saved quotes. Use the first six cases to get started.</p>
      {rates ? <p>Private rates · {rates.version} · draft · stored in this browser
        <button type="button" onClick={()=>{try {removeRates();setRates(null);}catch{setError("Unable to remove rates.");}}}>Remove rates</button></p> :
        <label>Load the private pricing JSON from your extracted playbook ZIP to practice with prices in this browser.
          <input type="file" accept=".json" onChange={async e=>{
            const file=e.target.files?.[0];e.target.value="";
            if(!file)return;
            try{setRates(await installRates(file));setError("");}catch(e){setError(e instanceof Error ? e.message : "Check your browser storage.");}
          }}/></label>}
      {error && <p role="alert">{error}</p>}
      <select aria-label="Practice case" value={index} onChange={e=>setIndex(Number(e.target.value))}>
        {playbookIndex.map(([id,name],i)=><option value={i} key={id}>{id} · {name}</option>)}
      </select>
      <h3>{rates?.cases[index]?.name ?? selected[1]}</h3><p><strong>Ask</strong> · {selected[2]}</p>
      {rates && <Practice key={selected[0]} item={rates.cases[index]} rates={rates}/>}
    </details>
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
    {!rates ? <p>Open Sales Playbook in Quotes to load the private pricing file. Reopen this draft after loading.</p> : <>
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
