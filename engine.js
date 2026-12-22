/* Deterministic audit and bounded remediation; shared by browser, CLI and n8n. */
function createQualityEngine() {
  const stages = ['Discovery','Qualification','Proposal','Negotiation','Closed Won','Closed Lost'];
  const openStages = stages.slice(0,4);
  const probabilities = {Discovery:10,Qualification:30,Proposal:60,Negotiation:85,'Closed Won':100,'Closed Lost':0};
  const categories = {Discovery:'Pipeline',Qualification:'Pipeline',Proposal:'Upside',Negotiation:'Commit','Closed Won':'Closed','Closed Lost':'Omitted'};
  const rules = [
    ['DQ01','Invalid stage','Critical','Integrity','opportunities','Assign a verified sales stage.'],
    ['DQ02','Missing or inactive owner','Critical','Ownership','opportunities','Route to RevOps for verified reassignment.'],
    ['DQ03','Missing or invalid amount','Critical','Completeness','opportunities','Confirm amount and currency with deal owner.'],
    ['DQ04','Missing or invalid account','Critical','Integrity','opportunities','Verify account association.'],
    ['DQ05','Overdue open close date','High','Forecast hygiene','opportunities','Confirm a realistic close date; do not roll forward automatically.'],
    ['DQ06','Invalid close date','High','Integrity','opportunities','Confirm a valid calendar date.'],
    ['DQ07','Stale or missing activity','High','Freshness','opportunities','Review last customer activity and next action.'],
    ['DQ08','Missing next step','High','Completeness','opportunities','Ask seller to document the next action.'],
    ['DQ09','Stage probability mismatch','Medium','Consistency','opportunities','Review the stage-based probability policy.'],
    ['DQ10','Forecast category mismatch','Medium','Consistency','opportunities','Review the stage-based forecast category policy.'],
    ['DQ11','Missing loss reason','Medium','Completeness','opportunities','Capture a verified loss reason.'],
    ['DQ12','Duplicate account domain','High','Uniqueness','accounts','Review duplicate candidate group; never merge automatically.'],
    ['DQ13','Duplicate contact email','High','Uniqueness','contacts','Review duplicate candidate group; never merge automatically.'],
    ['DQ14','Invalid or missing contact email','Medium','Completeness','contacts','Verify the email with an authorised source.'],
    ['DQ15','Orphan contact','Critical','Integrity','contacts','Verify parent account.'],
    ['DQ16','Missing account name','Medium','Completeness','accounts','Confirm the account name.']
  ].map(([id,label,severity,dimension,entity,action])=>({id,label,severity,dimension,entity,action}));
  const ruleMap = Object.fromEntries(rules.map(r=>[r.id,r]));
  const level = {Critical:0,High:1,Medium:2};
  const isObject = x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
  const blank = x=>typeof x!=='string'||!x.trim();
  const validDate = s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!isNaN(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
  const dateDays = (a,b)=>(Date.parse(a)-Date.parse(b))/86400000;
  const amountOK = x=>Number.isSafeInteger(x)&&x>0&&x<=1e11;
  const key = (entity,id)=>entity+':'+id;
  const clone = v=>JSON.parse(JSON.stringify(v));
  const compare = (a,b)=>a<b?-1:a>b?1:0;
  function validate(snapshot) {
    if(!isObject(snapshot)||snapshot.schemaVersion!==1||snapshot.synthetic!==true||!validDate(snapshot.asOf))throw Error('Expected schemaVersion 1, synthetic:true and valid asOf (YYYY-MM-DD).');
    const cols={owners:['name','region','active'],accounts:['name','domain','region'],contacts:['name','email','accountId'],opportunities:['name','stage','ownerId','accountId','amountCents','closeDate','lastActivity','nextStep','probability','forecastCategory','lossReason','region']};
    let total=0;
    for (const [table,fields] of Object.entries(cols)) {
      const rows=snapshot[table]; if(!Array.isArray(rows))throw Error('Missing table '+table);
      total+=rows.length; const seen=new Set();
      for(const row of rows){
        if(!isObject(row)||typeof row.id!=='string'||!/^[-A-Za-z0-9_]{1,64}$/.test(row.id)||seen.has(row.id))throw Error('Invalid or repeated ID in '+table);
        seen.add(row.id);
        for(const f of fields) {
          if(!Object.hasOwn(row,f))throw Error('Missing '+table+'.'+f);
          if(row[f]!==null&&!['string','number','boolean'].includes(typeof row[f]))throw Error('Non-scalar '+table+'.'+f);
          if(typeof row[f]==='string'&&row[f].length>500)throw Error('Field exceeds 500 characters.');
        }
        if(table==='owners'&&(typeof row.active!=='boolean'||blank(row.name)||blank(row.region)))throw Error('Invalid owner record.');
        if(table==='opportunities'&&blank(row.region))throw Error('Opportunity region required.');
      }
    }
    if(total>10000)throw Error('Snapshot exceeds 10,000 rows.');
    if(!snapshot.opportunities.length&&!snapshot.accounts.length&&!snapshot.contacts.length)throw Error('No auditable records.');
    return snapshot;
  }
  function audit(snapshot,{staleDays=30}={}) {
    validate(snapshot);
    if(!Number.isInteger(staleDays)||staleDays<1||staleDays>365)throw Error('staleDays must be an integer 1–365.');
    const owners=new Map(snapshot.owners.map(o=>[o.id,o])),accounts=new Map(snapshot.accounts.map(a=>[a.id,a]));
    const findings=[];
    function add(id, row, evidence, patch=null, candidates=[]) {
      const r=ruleMap[id]; const account=accounts.get(row.accountId);
      const owner=r.entity==='opportunities'&&owners.get(row.ownerId)?.active?owners.get(row.ownerId):null;
      const region=r.entity==='contacts'?(account?.region||'Unassigned'):(row.region||'Unassigned');
      const open=r.entity==='opportunities'&&openStages.includes(row.stage);
      findings.push({id:id+':'+row.id,ruleId:id,entity:r.entity,recordId:row.id,name:typeof row.name==='string'&&row.name.trim()?row.name:row.id,rule:r.label,severity:r.severity,dimension:r.dimension,action:r.action,
        ownerId:owner?.id||'REVOPS',owner:owner?.name||'RevOps triage',region,stage:r.entity==='opportunities'?row.stage:null,
        amountCents:open&&amountOK(row.amountCents)?row.amountCents:0,evidence,patch,candidates});
    }
    for(const o of snapshot.opportunities) {
      const known=stages.includes(o.stage),open=openStages.includes(o.stage);
      if(!known)add('DQ01',o,'Stage: '+String(o.stage));
      if(!owners.get(o.ownerId)?.active)add('DQ02',o,'Owner '+String(o.ownerId)+' is missing or inactive.');
      if(!amountOK(o.amountCents))add('DQ03',o,'Amount must be a positive integer in EUR cents.');
      if(!accounts.has(o.accountId))add('DQ04',o,'Unknown account '+String(o.accountId));
      if(!validDate(o.closeDate))add('DQ06',o,'Close date: '+String(o.closeDate));
      else if(open&&o.closeDate<snapshot.asOf)add('DQ05',o,dateDays(snapshot.asOf,o.closeDate)+' days overdue.');
      if(open) {
        if(!validDate(o.lastActivity)||o.lastActivity>snapshot.asOf||dateDays(snapshot.asOf,o.lastActivity)>staleDays)add('DQ07',o,validDate(o.lastActivity)?(o.lastActivity>snapshot.asOf?'Activity is after snapshot date.':dateDays(snapshot.asOf,o.lastActivity)+' days since activity.'):'No valid activity date.');
        if(blank(o.nextStep))add('DQ08',o,'Next step not documented.');
      }
      if(known&&o.probability!==probabilities[o.stage])add('DQ09',o,'Recorded '+String(o.probability)+'%; policy '+probabilities[o.stage]+'%.',{field:'probability',from:o.probability,to:probabilities[o.stage]});
      if(known&&o.forecastCategory!==categories[o.stage])add('DQ10',o,'Recorded '+String(o.forecastCategory)+'; policy '+categories[o.stage]+'.',{field:'forecastCategory',from:o.forecastCategory,to:categories[o.stage]});
      if(o.stage==='Closed Lost'&&blank(o.lossReason))add('DQ11',o,'Loss reason not documented.');
    }
    const normalized=x=>typeof x==='string'?x.trim().toLowerCase():'';
    const emailOK=x=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized(x));
    const domainOK=x=>/^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$/i.test(normalized(x));
    function duplicates(rows,field,rule,valid) {
      const groups=new Map(); for(const r of rows){if(!valid(r[field]))continue;const k=normalized(r[field]);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r);}
      for(const [k,members] of groups)if(members.length>1)for(const r of members)add(rule,r,'Exact normalized match: '+k,null,members.filter(x=>x.id!==r.id).map(x=>x.id).sort(compare));
    }
    duplicates(snapshot.accounts,'domain','DQ12',domainOK);
    duplicates(snapshot.contacts,'email','DQ13',emailOK);
    for(const c of snapshot.contacts) {
      if(!emailOK(c.email))add('DQ14',c,'Email is missing or malformed (syntax only).');
      if(!accounts.has(c.accountId))add('DQ15',c,'Unknown account '+String(c.accountId));
    }
    for(const a of snapshot.accounts)if(blank(a.name))add('DQ16',a,'Account name is empty.');
    findings.sort((a,b)=>level[a.severity]-level[b.severity]||b.amountCents-a.amountCents||compare(a.id,b.id));
    return {asOf:snapshot.asOf,staleDays,findings,summary:summarize(snapshot,findings)};
  }
  function summarize(snapshot,findings,region='All regions') {
    const accounts=new Map(snapshot.accounts.map(a=>[a.id,a]));
    const scoped=(entity,r)=>region==='All regions'||(entity==='contacts'?(accounts.get(r.accountId)?.region||'Unassigned'):(r.region||'Unassigned'))===region;
    const scopedRows=['opportunities','accounts','contacts'].flatMap(entity=>snapshot[entity].filter(r=>scoped(entity,r)).map(r=>({entity,id:r.id})));
    const keys=new Set(scopedRows.map(r=>key(r.entity,r.id)));
    const f=findings.filter(r=>keys.has(key(r.entity,r.recordId)));
    const impacted=new Set(f.map(r=>key(r.entity,r.recordId)));
    const open=snapshot.opportunities.filter(o=>scoped('opportunities',o)&&openStages.includes(o.stage));
    const exposed=open.filter(o=>impacted.has(key('opportunities',o.id))&&amountOK(o.amountCents));
    const sum=rows=>rows.reduce((s,r)=>s+(amountOK(r.amountCents)?r.amountCents:0),0);
    const counts=Object.fromEntries(['Critical','High','Medium'].map(s=>[s,f.filter(r=>r.severity===s).length]));
    return {records:keys.size,clean:keys.size-impacted.size,impacted:impacted.size,qualityPct:keys.size?100*(keys.size-impacted.size)/keys.size:null,
      findings:f.length,counts,openOpportunities:open.length,openPipelineCents:sum(open),atRiskPipelineCents:sum(exposed),atRiskOpportunities:exposed.length,
      byRule:rules.map(r=>({...r,count:f.filter(x=>x.ruleId===r.id).length})),
      byOwner:[...new Set(f.map(x=>x.ownerId))].map(id=>{const subset=f.filter(x=>x.ownerId===id);return {id,owner:subset[0].owner,count:subset.length,critical:subset.filter(x=>x.severity==='Critical').length};}).sort((a,b)=>b.critical-a.critical||b.count-a.count||compare(a.id,b.id))};
  }
  function digest(result) {
    const groups=new Map();
    for(const f of result.findings){if(!groups.has(f.ownerId))groups.set(f.ownerId,[]);groups.get(f.ownerId).push(f);}
    return [...groups.entries()].sort(([a],[b])=>compare(a,b)).map(([id,rows])=>({mode:'DRY_RUN',ownerId:id,owner:rows[0].owner,asOf:result.asOf,
      idempotencyKey:result.asOf+':'+id,critical:rows.filter(x=>x.severity==='Critical').length,high:rows.filter(x=>x.severity==='High').length,medium:rows.filter(x=>x.severity==='Medium').length,
      tasks:rows.map(x=>({taskId:x.id,recordId:x.recordId,entity:x.entity,rule:x.rule,severity:x.severity,action:x.action,reviewOnly:!x.patch})),delivery:'PREVIEW_ONLY'}));
  }
  function applyApproved(snapshot,findingId,expectedPatch,staleDays=30) {
    // Re-audit current values, reject stale approvals; only policy fields can change.
    const f=audit(snapshot,{staleDays}).findings.find(x=>x.id===findingId);
    if(!f?.patch||!isObject(expectedPatch)||f.patch.field!==expectedPatch.field||f.patch.from!==expectedPatch.from||f.patch.to!==expectedPatch.to)throw Error('No current matching, approved policy patch; review required.');
    if(!['probability','forecastCategory'].includes(f.patch.field))throw Error('Unsupported field.');
    const next=clone(snapshot),row=next.opportunities.find(x=>x.id===f.recordId);
    row[f.patch.field]=f.patch.to;
    return {snapshot:next,event:{findingId,recordId:row.id,field:f.patch.field,before:f.patch.from,after:f.patch.to,status:'SIMULATED_APPROVED',asOf:snapshot.asOf}};
  }
  return {stages,openStages,rules,validate,audit,summarize,digest,applyApproved,probabilities,categories};
}
const CRMQuality=createQualityEngine();
if(typeof module!=='undefined'&&module.exports)module.exports=CRMQuality;
