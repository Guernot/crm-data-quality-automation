/* Independent fictional CRM dataset. No real people, companies or employer data. */
function makeDemo(engine=CRMQuality) {
  let state=1729;
  const rand=n=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state%n;};
  const pick=a=>a[rand(a.length)],pad=n=>String(n).padStart(3,'0');
  const regions=['France','Benelux','DACH','Nordics'];
  const asOf='2026-12-21';
  const date=n=>new Date(Date.parse(asOf)+n*86400000).toISOString().slice(0,10);
  const owners=Array.from({length:12},(_,i)=>({id:'U'+pad(i+1),name:'Demo seller '+pad(i+1),region:regions[i%4],active:true}));
  owners.push({id:'U999',name:'Inactive demo seller',region:'France',active:false});
  const accounts=Array.from({length:96},(_,i)=>({id:'A'+pad(i+1),name:'Fictional account '+pad(i+1),domain:'account-'+pad(i+1)+'.example',region:regions[i%4]}));
  for(const i of [17,39,65,81])accounts[i].domain=' '+accounts[i-1].domain.toUpperCase()+' ';
  accounts[72].name='';
  const contacts=Array.from({length:180},(_,i)=>({id:'C'+pad(i+1),name:'Synthetic contact '+pad(i+1),email:'contact-'+pad(i+1)+'@'+accounts[i%96].domain.trim().toLowerCase(),accountId:accounts[i%96].id}));
  for(const i of [12,43,89,155,172])contacts[i].email=' '+contacts[i-1].email.toUpperCase()+' ';
  for(const i of [7,60,120,178])contacts[i].email=i%2?'':'not-an-email';
  for(const i of [25,139])contacts[i].accountId='A999';
  const opportunities=Array.from({length:360},(_,i)=>{
    const a=accounts[rand(accounts.length)], candidates=owners.filter(x=>x.active&&x.region===a.region);
    const stage=pick(engine.stages),open=engine.openStages.includes(stage);
    const base={id:'O'+pad(i+1),name:'Demo opportunity '+pad(i+1),region:a.region,accountId:a.id,ownerId:pick(candidates).id,stage,amountCents:(12000+rand(155000))*100,
      closeDate:date(open?1+rand(100):-(1+rand(150))),lastActivity:date(-rand(28)),nextStep:open?pick(['Client discovery call','Confirm proposal scope','Confirm procurement review','Agree decision criteria']):'',
      probability:engine.probabilities[stage],forecastCategory:engine.categories[stage],lossReason:stage==='Closed Lost'?pick(['Budget deferred','Competitor selected','Scope mismatch']):''};
    // Orthogonal, repeatable injected faults. Several rows intentionally have more than one.
    if(i%31===0)base.ownerId='U999';
    if(i%53===0)base.ownerId=null;
    if(i%47===0)base.amountCents=null;
    if(i%61===0)base.accountId='A999';
    if(i%71===0)base.closeDate='2026-02-31';
    if(open&&i%9===0)base.closeDate=date(-1-rand(50));
    if(open&&i%7===0)base.lastActivity=date(-31-rand(70));
    if(open&&i%8===0)base.nextStep='';
    if(i%11===0)base.probability=42;
    if(i%13===0)base.forecastCategory='Commit'===base.forecastCategory?'Pipeline':'Commit';
    if(stage==='Closed Lost'&&i%5===0)base.lossReason='';
    if(i%113===0)base.stage='Unknown';
    return base;
  });
  return {schemaVersion:1,synthetic:true,asOf,owners,accounts,contacts,opportunities};
}
if(typeof module!=='undefined'&&module.exports)module.exports=()=>makeDemo(require('./engine.js'));
