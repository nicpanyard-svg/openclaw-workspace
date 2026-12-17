"use client";
import Link from "next/link";
import {useRouter, useSearchParams} from "next/navigation";
import {useEffect, useRef, useState} from "react";
import {ArrowLeft, ArrowRight, BookOpen, Copy, FileText, LockKeyhole, RotateCcw, Search, X} from "lucide-react";
import {ProposalDocument} from "./proposal-document";
import {InetDiscount} from "./inet-discount";
import {bandFor, setNetRate} from "../lib/inet-playbook";
import {playbookIndex} from "../lib/playbook-index";
import {loadRates, installRates, type PracticeCase, type PrivateRates} from "../lib/private-rates";
import {copyToCustomer, sampleQuote, uniformCount} from "../lib/playbook-templates";
import {CUSTOMER_PROFILE_STORE_FALLBACK_KEY, CUSTOMER_PROFILE_STORE_KEY, deserializeCustomerProfiles, createCustomerProfileFromQuote} from "../lib/customer-profiles";
import {readWorkspaceStore, saveProposalToWorkspace, withWorkspaceSaveLock} from "../lib/proposal-saving";
import type {ProposalStoreData} from "../lib/proposal-store";
import {getCustomerFacingOneTimeTotal, getRecurringMonthlyTotal} from "../lib/proposal-commercial-summary";
import {combineSamples,purchasedModel,terminals,withModel,type Terminal,type Selection} from "../lib/combine-samples";
import "./template-library.css";

const library="/workspace/playbook";
const sampleLink=(code:string)=>library+"?sample="+encodeURIComponent(code);
const money=(n:number)=>n.toLocaleString("en-US",{style:"currency",currency:"USD"});
const tabs=["All","Start here","Data plans","SecureLynk","Equipment","Changes","Needs pricing"];
const sets=[[],[1,3,4,5,6],[1,4,5,6,7,8,10,11,12,13,14,15,16,17,22,23,24,25,26,29],[3,6,16,18,21,23],[1,6,13,16,19,21,23,26,28,29,30],[3,4,5,10,13,14,17,18,20,21,22],[]];

function accountChoices(store:ProposalStoreData) {
  const saved=deserializeCustomerProfiles(localStorage.getItem(CUSTOMER_PROFILE_STORE_KEY) ?? localStorage.getItem(CUSTOMER_PROFILE_STORE_FALLBACK_KEY)).filter(p=>p.id!=="customer_nick_training_demo" && !p.id.startsWith("quote_playbook_"));
  const names=new Set(saved.map(p=>p.companyName.toLowerCase().trim()));
  const choices=saved.map(profile=>({profile,saved:true}));
  const recent=[...store.proposals].sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
  for (const p of recent) {
    const name=p.quote.customer.name.toLowerCase().trim();
    if (p.id.startsWith("proposal_nick_training_") || p.id==="quote_cz_usa_rct001" || !name || names.has(name) || /^(demo |training |sample )/.test(name) || p.id.startsWith("quote_playbook_")) continue;
    const profile=createCustomerProfileFromQuote(p.quote,"recent-"+p.id);
    // A past quote is a source of contact details only. Never copy its deal.
    profile.serviceAgreementDefaults=undefined;
    choices.push({profile,saved:false});
    names.add(name);
  }
  return choices.sort((a,b)=>a.profile.companyName.localeCompare(b.profile.companyName));
}

type TemplateProps={store:ProposalStoreData; item:PracticeCase; rates:PrivateRates; sourceRates?:PrivateRates};
function CopyDialog({item,store,rates,sourceRates,quantity,initialModel,close}:TemplateProps & {initialModel?:Terminal;quantity?:number;close:()=>void}) {
  const router=useRouter();
  const dialog=useRef<HTMLDialogElement>(null);
  const pending=useRef(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [choices]=useState(()=>accountChoices(store));
  const [existing,setExisting]=useState("");
  const [name,setName]=useState("");
  const [contact,setContact]=useState("");
  const [email,setEmail]=useState("");
  const [phone,setPhone]=useState("");
  const selected=choices.find(c=>c.profile.id===existing);
  const [model,setModel]=useState(initialModel ?? purchasedModel(item));
  const [units,setUnits]=useState(String(quantity ?? uniformCount(item) ?? ""));
  const adjustable=!sourceRates && uniformCount(item)!==undefined;
  const count=adjustable ? Number(units) : quantity;
  const badCount=adjustable && (!Number.isSafeInteger(count) || Number(count)<1 || Number(count)>999999);
  const effective=sourceRates ? rates : withModel(rates,item,model);
  const [accountUnits,setAccountUnits]=useState("");
  const base=copyToCustomer(store,effective,item.code,{name:"Draft"},badCount?quantity:count).quote;
  const minimum=base.internal.playbook?.active ?? 0;
  const volume=sourceRates ? item.count : accountUnits==="" ? minimum : Number(accountUnits);
  const invalidVolume=!Number.isSafeInteger(volume) || volume<minimum || volume>999999;
  const preview=invalidVolume || minimum===volume ? base : copyToCustomer(store,effective,item.code,{name:"Draft"},badCount?quantity:count,volume).quote;
  useEffect(()=>{
    const el=dialog.current;
    const prior=document.activeElement;
    el?.showModal();
    return ()=>{el?.close();if(prior instanceof HTMLElement && prior.isConnected)prior.focus();};
  },[]);
  const submit=async()=>{
    if (invalidVolume || badCount || pending.current || (!selected && !name.trim()))return;
    pending.current=true;setBusy(true);setError("");
    try {
      const id=await withWorkspaceSaveLock(()=>{
        const current=loadRates();
        if(!current || current!==(sourceRates ?? rates))throw new Error("The rate file changed. Reopen this sample to review the new prices.");
        const latest=readWorkspaceStore(window.localStorage) ?? store;
        const destination={...latest,currentUser:store.currentUser};
        const recipient=selected && !selected.saved ? {name:selected.profile.companyName,contact:selected.profile.mainContactName,email:selected.profile.mainContactEmail,phone:selected.profile.mainContactPhone} : {name,contact,email,phone,profile:selected?.profile};
        const copy=copyToCustomer(destination,effective,item.code,recipient,count,volume);
        saveProposalToWorkspace(window.localStorage,destination,copy,{expectedRevision:null});
        return copy.id;
      });
      router.push("/new?proposalId="+encodeURIComponent(id));
    } catch (e) {
      pending.current=false;setBusy(false);
      setError(e instanceof Error ? e.message : "Unable to create a draft. Check browser storage.");
    }
  };
  return <dialog ref={dialog} aria-labelledby="tpl-copy-title" className="tpl-dialog" onCancel={e=>{e.preventDefault();if(!busy)close();}}>
    <form onSubmit={e=>{e.preventDefault();void submit();}}>
      <div className="tpl-flex"><h2 id="tpl-copy-title">Copy to customer</h2><button className="tpl-icon" type="button" aria-label="Close" onClick={close} disabled={busy}><X size={20}/></button></div>
      <p>{item.code} · {item.name}</p>
      <fieldset disabled={busy}>
        {choices.length>0 && <label>Saved customer<select autoFocus value={existing} onChange={e=>setExisting(e.target.value)}>
          <option value="">New customer</option>
          {choices.map(({profile:p})=><option key={p.id} value={p.id}>{p.companyName}{p.mainContactName?" · "+p.mainContactName:""}</option>)}
        </select></label>}
        {selected ? <div className="tpl-info">{[selected.profile.companyName,selected.profile.mainContactName,selected.profile.mainContactEmail,selected.profile.mainContactPhone].filter(Boolean).join(" · ")}</div> :
          <><label>Company name<input autoFocus={!choices.length} required maxLength={180} placeholder="Enter the new customer" value={name} onChange={e=>setName(e.target.value)}/></label>
          <details><summary>Add a contact now (optional)</summary>
            <label>Contact name<input value={contact} onChange={e=>setContact(e.target.value)}/></label>
            <label>Email<input type="email" value={email} onChange={e=>setEmail(e.target.value)}/></label>
            <label>Phone<input type="tel" value={phone} onChange={e=>setPhone(e.target.value)}/></label>
          </details></>}
        {!sourceRates && model && !item.hold && <ModelField model={model} rates={rates} change={setModel}/>}
        {selected && !selected.saved && <p>Only the contact details above will carry over. Enter the service and delivery addresses in the new draft.</p>}
        {adjustable && <label>Quantity<input type="number" min="1" step="1" max="999999" value={units} onFocus={e=>e.target.select()} onChange={e=>setUnits(e.target.value)}/></label>}
        {!sourceRates && minimum>0 && <label>Total active terminals after this order<input type="number" min={minimum} max="999999" step="1" placeholder={String(minimum)} value={accountUnits} onChange={e=>setAccountUnits(e.target.value)}/><small>Include existing service. Leave blank for the {minimum} quoted here.</small></label>}
      </fieldset>
      <div className="tpl-info">
        {invalidVolume ? <strong>Check the account count against the number of active lines.</strong> : badCount ? <strong>Enter a whole quantity from 1 to 999,999.</strong> : item.hold ? <strong>Pricing review only. This draft cannot be issued to a customer.</strong> :
        <><strong>{money(getRecurringMonthlyTotal(preview))} monthly · {money(getCustomerFacingOneTimeTotal(preview))} once</strong>
        <p>Eligible prices start at maximum. Practice discounts and overage consent stay behind. Check quantities and account volume in the new draft.</p></>}
      </div>
      {error && <p role="alert">{error}</p>}
      <footer><button className="tpl-btn" type="button" onClick={close} disabled={busy}>Cancel</button><button className="tpl-btn tpl-primary" disabled={busy || invalidVolume || badCount || (!selected && !name.trim())}>{busy?"Creating draft…":"Create customer draft"}</button></footer>
    </form>
  </dialog>;
}

function OpenSample({store,item,rates,initialCopy}:TemplateProps & {initialCopy:boolean}) {
  const [copy,setCopy]=useState(initialCopy);
  const [practice,setPractice]=useState(false);
  const [notes,setNotes]=useState(false);
  const [version,setVersion]=useState(0);
  const initial=uniformCount(item);
  const [units,setUnits]=useState(String(initial ?? ""));
  const quantity=initial===undefined ? undefined : Number(units);
  const invalid=quantity!==undefined && (!Number.isSafeInteger(quantity) || quantity<1 || quantity>999999);
  const [changes,setChanges]=useState<Record<number,string>>({});
  const [model,setModel]=useState(purchasedModel(item));
  const effective=withModel(rates,item,model);
  const [source]=useState(()=>sampleQuote(rates,item.code));
  const draft=effective!==rates || (quantity!==undefined && quantity!==initial && !invalid) ? sampleQuote(effective,item.code,invalid?undefined:quantity) : structuredClone(source);
  const a=draft.sections.sectionA;
  const rows=a.mode==="pool" ? a.poolRows : a.perKitRows;
  rows.forEach((r,i)=>{if(changes[i]!==undefined)setNetRate(r,changes[i]);});
  a.computed.monthlyRecurringTotal=getRecurringMonthlyTotal(draft);
  const reset=()=>{setModel(purchasedModel(item));setChanges({});setUnits(String(initial ?? ""));setVersion(v=>v+1);};
  const modified=effective!==rates || quantity!==initial || Object.keys(changes).length>0;
  const hasBands=rows.some(r=>bandFor(r));
  return <div className="tpl-sample">
    <div className="tpl-top">
      <Link href={library} className="tpl-return"><ArrowLeft size={16}/> All sample quotes</Link>
      <div className="tpl-flex">
        <div><div className="tpl-eyebrow"><LockKeyhole size={13}/> {modified?"Temporary copy":"Read-only sample"} · {item.code}</div>
        <h1>{item.name}</h1></div>
        <div className="tpl-actions">
          <button className="tpl-btn" aria-expanded={notes} onClick={()=>setNotes(!notes)}><BookOpen size={16}/> Coaching notes</button>
          {!item.hold && <button className="tpl-btn" aria-expanded={practice} onClick={()=>setPractice(!practice)}>Try changes</button>}
          <button className="tpl-btn tpl-primary" disabled={invalid} onClick={()=>setCopy(true)}><Copy size={16}/> Copy to customer</button>
        </div>
      </div>
      {item.hold && <p className="tpl-warning">Needs pricing. You can copy the scope for internal review. Totals and customer export are unavailable.</p>}
      {notes && <aside className="tpl-note"><p><b>Ask</b> · {item.ask}</p><p><b>Build</b> · {item.build}</p><p><b>Check</b> · {item.trap}</p><details><summary>{item.quiz}</summary><p>{item.answer}</p></details></aside>}
      {practice && <aside className="tpl-practice" key={version}>
        <div className="tpl-flex"><strong>Practice changes stay here</strong>
          <button className="tpl-btn" onClick={reset}><RotateCcw size={15}/> Reset sample</button></div>
        {model && <ModelField model={model} change={setModel} rates={rates}/>}
        {initial!==undefined && <label>Quantity<input type="number" min="1" step="1" max="999999" onFocus={e=>e.target.select()} value={units} onChange={e=>setUnits(e.target.value)}/></label>}
        {invalid && <p role="alert">Enter a whole quantity from 1 to 999,999 to preview the change.</p>}
        {hasBands && <div className="tpl-prices">{rows.map((r,i)=>{
          const b=bandFor(r);
          return b && <div key={i}><b>{r.description}</b><span>Discount %</span>
            <InetDiscount band={b} net={r.monthlyRate ?? 0} label={r.description} change={v=>setChanges(prev=>({...prev,[i]:v}))}/></div>;
        })}</div>}
        <p>Setup and spare quantities stay fixed. {initial===undefined && "Adjust mixed quantities in a customer draft."} The original example stays unchanged.</p>
      </aside>}
      {!practice && modified && <button className="tpl-btn" onClick={reset}>Reset sample</button>}
    </div>
    <div className="tpl-paper"><ProposalDocument quote={draft}/></div>
    {copy && <CopyDialog item={item} rates={rates} store={store} quantity={quantity} initialModel={model} close={()=>setCopy(false)}/>}
  </div>;
}

export function TemplateLibrary({store}:{store:ProposalStoreData}) {
  const params=useSearchParams();
  const [rates,setRates]=useState(loadRates);
  const [error,setError]=useState("");
  const [term,setTerm]=useState("");
  const [tab,setTab]=useState(0);
  const [chosen,setChosen]=useState<string[]>([]);
  const [combining,setCombining]=useState(false);
  const code=params.get("sample");
  const selected=rates?.cases.find(item=>item.code===code);
  const copy=params.get("copy")==="1";
  const byCode=new Map(rates?.cases.map(item=>[item.code,item]));
  const results=playbookIndex.map(([id,title,question])=>({id,title,question,item:byCode.get(id),number:Number(id.slice(3))}))
    .filter(({id,title,question,item,number})=>(tab===0 || (tab===6 ? number>=23 : sets[tab].includes(number))) &&
    [id,title,question,item?.name,item?.account,item?.scope,...(item?.rows.map(r=>r.name) ?? [])].join(" ").toLowerCase().includes(term.toLowerCase().trim()));
  if (rates && selected) return <OpenSample key={selected.code} store={store} item={selected} rates={rates} initialCopy={copy}/>;
  if (rates && combining && chosen.length>1) return <CombineView store={store} rates={rates} codes={chosen} back={()=>setCombining(false)}/>;
  return <main className="tpl-library">
    <Link href="/workspace" className="tpl-return"><ArrowLeft size={16}/> Quotes</Link>
    <div className="tpl-flex"><div><div className="tpl-eyebrow"><BookOpen size={15}/> Sales Playbook</div><h1>Sample quotes</h1></div>
      {rates && <span className="tpl-status"><LockKeyhole size={14}/> Read-only originals</span>}</div>
    {code && rates && !selected && <p className="tpl-warning">This sample is unavailable. Choose another quote below.</p>}
    <p>All prices are in USD. Open a sample to practice or copy it to a new customer draft. Only the draft goes into Quotes.</p>
    {(!rates || !rates.fixed.standard) && <div className="tpl-setup">
      <strong>{rates?"Update pricing to enable all three terminal choices":"Set up pricing once in this browser"}</strong>
      <p>Choose <b>02 - Private pricing.json</b> from the extracted playbook folder to open and copy priced examples. Your saved quotes stay separate.</p>
      <label className="tpl-btn tpl-primary">Choose pricing file<input type="file" accept=".json" onChange={async e=>{
        const file=e.target.files?.[0];e.target.value="";
        if(!file)return;
        try {setRates(await installRates(file));setError("");} catch(e){setError(e instanceof Error?e.message:"Cannot load the selected file.");}
      }}/></label>
      {error && <p role="alert">{error}</p>}
    </div>}
    <div className="tpl-search"><Search size={18}/><input type="search" aria-label="Find a sample quote" placeholder="Search for Mini, SecureLynk, a pool or a quote number" value={term} onChange={e=>setTerm(e.target.value)}/></div>
    <div className="tpl-tabs">{tabs.map((t,i)=><button key={t} aria-pressed={i===tab} onClick={()=>setTab(i)}>{t}</button>)}</div>
    <div className="tpl-meta"><b>{results.length} {results.length===1?"sample":"samples"}</b>{rates && <span>Draft rates · {rates.version} · USD</span>}</div>
    {!results.length && <div className="tpl-setup"><p>No sample matches your search.</p><button className="tpl-btn" onClick={()=>{setTerm("");setTab(0);}}>Show all quotes</button></div>}
    {rates && <div className="tpl-combine-bar"><span>{chosen.length ? chosen.length+" selected" : "Select two or more compatible samples to combine."}</span>{chosen.length>0 && <button className="tpl-btn" onClick={()=>setChosen([])}>Clear selection</button>}<button className="tpl-btn tpl-primary" disabled={chosen.length<2} onClick={()=>{setCombining(true);window.scrollTo(0,0);}}>Combine samples</button></div>}
    <div className="tpl-grid">{results.map(({id,title,question,item,number})=>{
      const estimate=(cycle:string)=>money((item?.rows.reduce((n,r)=>n+(r.opt || r.cycle!==cycle ? 0 : r.q*(r.r ?? 0)),0) ?? 0)/100);
      return <article key={id} className="tpl-card" data-chosen={chosen.includes(id)}>
        <div className="tpl-flex"><label className="tpl-eyebrow">{item && !item.hold && item.mode!=="change" ? <input type="checkbox" aria-label={"Select "+id+" to combine"} checked={chosen.includes(id)} onChange={()=>setChosen(list=>list.includes(id)?list.filter(k=>k!==id):[...list,id])}/> : <FileText size={15}/>}{id}</label>
        {number<=6 ? <span className="tpl-start">Start here</span> : number>=23 ? <span className="tpl-hold">Needs pricing</span> : null}</div>
        <h2>{item ? <Link href={sampleLink(id)}>{item.name}</Link> : title}</h2>
        <p>{item?.scope ?? question}</p>
        {item && <>{item.hold ? <div className="tpl-review">Internal review only · totals withheld</div> :
          <div className="tpl-amounts"><span>Monthly<b>{estimate("month")}</b></span><span>One time<b>{estimate("once")}</b></span></div>}
        <footer><Link href={sampleLink(id)} aria-label={"Open quote "+id}>Open quote <ArrowRight size={15}/></Link>
          <Link className="tpl-btn" aria-label={"Copy "+id+" to customer"} href={sampleLink(id)+"&copy=1"}><Copy size={15}/> Copy to customer</Link>
        </footer></>}
      </article>;
    })}</div>
  </main>;
}

function ModelField({model,rates,change}:{model:Terminal;rates:PrivateRates;change:(model:Terminal)=>void}) {
  return <label>Terminal<select value={model} onChange={e=>change(e.target.value as Terminal)}>
    {(Object.keys(terminals) as Terminal[]).filter(k=>rates.fixed[k]!=null).map(k=>
      <option key={k} value={k}>{terminals[k].name} · {money(rates.fixed[k]/100)}</option>)}
  </select></label>;
}

function CombineView({store,rates,codes,back}:{store:ProposalStoreData;rates:PrivateRates;codes:string[];back:()=>void}) {
  const [parts,setParts]=useState<Selection[]>(()=>codes.map(code=>({code})));
  const [volume,setVolume]=useState("");
  const [deployments,setDeployments]=useState("1");
  const [confirmed,setConfirmed]=useState(false);
  const [copy,setCopy]=useState(false);
  const sources=parts.map(part=>rates.cases.find(c=>c.code===part.code)!);
  const includesSecurity=sources.some(c=>c.rows.some(r=>r.k==="sl"));
  const includesService=sources.some(c=>c.mode==="blocks");
  const change=(index:number,update:Partial<Selection>)=>{
    setParts(previous=>previous.map((p,i)=>i===index ? {...p,...update} : p));
    setConfirmed(false);
  };
  const review={parts,active:volume===""?undefined:Number(volume),deployments:Number(deployments)};
  let combined:ReturnType<typeof combineSamples>|undefined;
  let error="";
  try {combined=combineSamples(rates,review);} catch(e) {
    error=e instanceof Error?e.message:"Check the selected samples.";
  }
  const joined=combined && {...rates,cases:[combined.item]};
  const draft=joined && sampleQuote(joined,joined.cases[0].code);
  if(draft)draft.metadata.proposalNumber=draft.documentation.proposalNumberLabel="SAMPLE";
  return <div className="tpl-sample">
    <div className="tpl-top">
      <button className="tpl-return" onClick={back}><ArrowLeft size={16}/> Change selection</button>
      <div className="tpl-eyebrow"><LockKeyhole size={14}/> Temporary copy · {parts.length} samples</div>
      <h1>Combine sample quotes</h1>
      <p>Set the quantities you need. The preview uses maximum eligible prices. Original samples stay unchanged.</p>
      <div className="tpl-combine">
        {sources.map((item,i)=>{
          const initial=uniformCount(item);
          const model=parts[i].terminal ?? purchasedModel(item);
          return <div key={item.code} className="tpl-part">
            <strong>{item.code} · {item.name}</strong>
            {model && <ModelField model={model} rates={rates} change={terminal=>change(i,{terminal})}/>}
            {initial!==undefined ? <label>Quantity<input aria-label={item.code+" quantity"} type="number" min="1" max="999999" step="1" value={parts[i].quantity ?? initial} onFocus={e=>e.target.select()} onChange={e=>change(i,{quantity:Number(e.target.value)})}/></label> : <span>Mixed quantities · check each line below</span>}
          </div>;
        })}
        <div className="tpl-actions">
          {includesService && <label>Active terminals across the account<input type="number" min={combined?.lines || 1} value={volume} placeholder={String(combined?.expectedCount ?? "Use quoted count")} onChange={e=>{setVolume(e.target.value);setConfirmed(false);}}/></label>}
          {includesSecurity && <label>SecureLynk deployments<input type="number" min="1" step="1" value={deployments} onFocus={e=>e.target.select()} onChange={e=>{setDeployments(e.target.value);setConfirmed(false);}}/></label>}
        </div>
        {error && <p role="alert">{error}</p>}
        {combined && <>
          <p className="tpl-info"><b>{combined.lines}</b> active lines in this quote · <b>{combined.devices}</b> purchased terminals · <b>{combined.activations}</b> activations · <b>{combined.subscriptions}</b> SecureLynk subscriptions · <b>{combined.setups}</b> {combined.setups===1?"setup":"setups"}
            {combined.lines>0 && <><br/>Support tier based on {combined.item.count} active terminals across the account.</>}
          </p>
          {combined.dataSources>1 && <p className="tpl-warning">Each service sample adds separate active lines. If they cover the same terminals, remove one service sample before copying.</p>}
          {combined.lines>0 && combined.subscriptions>0 && combined.subscriptions!==combined.lines && <p className="tpl-warning">SecureLynk subscriptions differ from active lines. Verify which sites already have internet or security service.</p>}
          {combined.originalSetups>1 && <p className="tpl-warning">The samples had {combined.originalSetups} setup charges. The combined quote uses {combined.setups} based on the deployment count above.</p>}
          {combined.devices>combined.activations && combined.activations>0 && <p className="tpl-warning">Equipment exceeds activations. Verify spare inventory and check for duplicate kits.</p>}
          <label className="tpl-confirm"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>I checked the sites, equipment, activations and setups for duplicates.</label>
          <button className="tpl-btn tpl-primary" disabled={!confirmed} onClick={()=>setCopy(true)}><Copy size={16}/> Copy to customer</button>
        </>}
      </div>
    </div>
    {draft && <div className="tpl-paper"><ProposalDocument quote={draft}/></div>}
    {copy && joined && confirmed && <CopyDialog item={joined.cases[0]} store={store} sourceRates={rates} rates={joined} close={()=>setCopy(false)}/>}
  </div>;
}
