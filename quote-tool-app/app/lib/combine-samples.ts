import {sampleByCode,scopedSample} from "./playbook-templates";
import {kits,supportRate,type PracticeCase,type PracticeRow,type PrivateRates} from "./private-rates";

export const terminals = {
  mini:{key:"M",name:"Mini G1",freight:"freight"},
  standard:{key:"S",name:"Standard V4",freight:"freightStandard"},
  performance:{key:"P",name:"Performance Gen 3",freight:"freightPerformance"},
};
export type Terminal = keyof typeof terminals;
export type Selection = {code:string;quantity?:number;terminal?:Terminal};
export type Review = {parts:Selection[];active?:number;deployments?:number};
const sum=(rows:PracticeRow[],keys:string[])=>rows.reduce((n,r)=>n+(!r.opt && keys.includes(r.k)?r.q:0),0);
export const purchasedModel=(item:PracticeCase)=>Object.keys(terminals).find(k=>item.rows.some(r=>r.k===k)) as Terminal|undefined;

export function changeTerminal(item:PracticeCase,model:Terminal,rates:PrivateRates): PracticeCase {
  const current=purchasedModel(item);
  if (!current || item.hold || !(model in terminals)) throw new Error("Choose a terminal purchase sample.");
  if (current===model) return item;
  const before=terminals[current],after=terminals[model];
  if (!Number.isSafeInteger(rates.fixed[model]) || !Number.isSafeInteger(rates.fixed[after.freight])) throw new Error("Load the updated pricing file for this terminal.");
  const rows=item.rows.map(r=>{
    if (r.k===current) return {...r,k:model,name:"Starlink "+after.name,r:rates.fixed[model]};
    if (r.k===before.freight) return {...r,k:after.freight,name:"Inbound freight • "+after.name,r:rates.fixed[after.freight]};
    if (r.k===before.key) return {...r,k:after.key,name:"Support & Management • "+kits[after.key],r:Math.round(supportRate(kits[after.key],item.count,rates)*100)};
    return r;
  });
  return {...item,rows};
}
export function withModel(rates:PrivateRates,item:PracticeCase,model?:Terminal) {
  if (!model || model===purchasedModel(item)) return rates;
  const updated=changeTerminal(item,model,rates);
  return {...rates,cases:rates.cases.map(c=>c.code===item.code ? updated : c)};
}

function valid(n:number) {
  if (!Number.isSafeInteger(n) || n<1 || n>999999) throw new Error("Enter a whole quantity from 1 to 999,999.");
  return n;
}

// All data samples represent distinct service lines. Add-ons do not increase
// the active count. Merge identical charges only within the same billing bucket.
export function combineSamples(rates:PrivateRates,review:Review) {
  const {parts}=review;
  if (parts.length<2 || new Set(parts.map(p=>p.code)).size!==parts.length) throw new Error("Select at least two different samples.");
  const inputs=parts.map(part=>{
    const source=sampleByCode(rates,part.code);
    if (source.hold || !["blocks","hardware","addon"].includes(source.mode)) throw new Error("Keep transfers out and pricing reviews separate.");
    const item=scopedSample(source,part.quantity);
    return part.terminal ? changeTerminal(item,part.terminal,rates) : item;
  });
  const raw=inputs.flatMap(i=>i.rows);
  const domestic=sum(raw,["tac"]),global=sum(raw,["gtac"]);
  if (domestic && global) throw new Error("Choose either Business or Global Business for this quote. Keep the other plan separate.");
  const lines=domestic+global;

  const count=lines ? valid(review.active ?? lines) : 0;
  if (count<lines) throw new Error("The account total must include every active terminal in this quote.");
  const subscriptions=sum(raw,["sl"]);
  const setups=subscriptions ? valid(review.deployments ?? 1) : 0;
  if (setups>subscriptions) throw new Error("Check the deployment count against the SecureLynk subscriptions.");
  const grouped=new Map<string,PracticeRow>();
  for (const row of raw) {
    if (row.r===null) throw new Error("Choose samples with confirmed pricing.");
    const id=[row.k,row.cycle,row.opt].join("|");
    const band=rates.bands.find(b=>b.id===rates.mapping[row.k]);
    const rate=band?.max ?? (kits[row.k] ? Math.round(supportRate(kits[row.k],count,rates)*100) : rates.fixed[row.k]);
    if (!Number.isSafeInteger(rate)) throw new Error("Check the current rate for "+row.name+".");
    const prior=grouped.get(id);
    const q=row.k==="setup"?setups:valid((prior?.q ?? 0)+row.q);
    grouped.set(id,{...row,q,r:rate});
  }
  const rows=Array.from(grouped.values());
  const devices=sum(rows,["mini","standard","performance"]);
  const activations=sum(rows,["act"]);
  const dataSources=inputs.filter(i=>i.mode==="blocks").length;
  const item:PracticeCase={code:parts.map(i=>i.code).join(" + "),name:"Combined quote",account:"Sample customer",hold:false,
    scope:"Combined scope",ask:"Do the quantities match the site list?",build:"Combined samples start at the current maximum on eligible lines.",
    trap:"Reconcile site IDs, spare equipment, activation status and deployment count before sending.",quiz:"Which charges apply once?",answer:"Apply setup once per deployment and activation once for each new terminal.",
    count,mode:lines?"blocks":subscriptions?"addon":"hardware",usage:"pending",rows};
  return {item,lines,subscriptions,setups,devices,activations,dataSources,originalSetups:sum(raw,["setup"]),expectedCount:lines};
}
