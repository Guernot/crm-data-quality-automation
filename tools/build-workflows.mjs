import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const engine=readFileSync(path.join(root,'web/engine.js'),'utf8').split("if(typeof module!=='undefined'")[0];
const demo=readFileSync(path.join(root,'web/demo.js'),'utf8').split("if(typeof module!=='undefined'")[0];
const base=(id,name,type,typeVersion,position,parameters)=>({parameters,id,name,type:'n8n-nodes-base.'+type,typeVersion,position});
const code=(id,name,position,jsCode)=>base(id,name,'code',2,position,{mode:'runOnceForAllItems',jsCode});
const manual=base('manual','Manual trigger','manualTrigger',1,[0,0],{});
const auditCode=engine+'\nconst items=$input.all(); if(items.length!==1)throw Error("Expected one full snapshot");\nconst snapshot=items[0].json; const report=CRMQuality.audit(snapshot); return [{json:report}];';
const digestCode=engine+'\nconst items=$input.all(); if(items.length!==1)throw Error("Expected one audit report");\nconst report=items[0].json; const owners=CRMQuality.digest(report); return owners.length?owners.map(json=>({json})):[{json:{mode:"DRY_RUN",asOf:report.asOf,delivery:"PREVIEW_ONLY",tasks:[],message:"No findings"}}];';
const audit=code('audit','Audit quality rules',[500,0],auditCode),digest=code('digest','Prepare owner digests',[760,0],digestCode);
const generate=code('seed','Generate synthetic CRM',[250,0],engine+'\n'+demo+'\nreturn [{json:makeDemo()}];');
const schedule=base('schedule','Weekday schedule','scheduleTrigger',1.2,[0,200],{rule:{interval:[{field:'cronExpression',expression:'0 8 * * 1-5'}]}});
const fetch=base('fetch','Read local mock CRM API','httpRequest',4.2,[250,0],{method:'GET',url:'http://127.0.0.1:8765/v1/snapshot',options:{timeout:10000}});
function make(name,nodes,edges){const connections={};for(const [from,to] of edges)connections[from]={main:[[{node:to,type:'main',index:0}]]};return {name,nodes,connections,active:false,settings:{executionOrder:'v1',timezone:'Europe/Paris'},pinData:{}};}
const workflows={
 'manual-demo.json':make('CRM Quality — Manual synthetic audit (dry run)',[manual,generate,audit,digest],[[manual.name,generate.name],[generate.name,audit.name],[audit.name,digest.name]]),
 'api-daily-audit.json':make('CRM Quality — Local API weekday audit (dry run)',[manual,schedule,fetch,audit,digest],[[manual.name,fetch.name],[schedule.name,fetch.name],[fetch.name,audit.name],[audit.name,digest.name]])
};
if(process.argv.includes('--check')){
 for(const [f,data] of Object.entries(workflows)){const expected=JSON.stringify(data,null,2)+'\n';if(readFileSync(path.join(root,'web/workflows',f),'utf8')!==expected)throw Error('Stale workflow: '+f);}
}else{mkdirSync(path.join(root,'web/workflows'),{recursive:true});for(const [f,data] of Object.entries(workflows))writeFileSync(path.join(root,'web/workflows',f),JSON.stringify(data,null,2)+'\n');}
console.log('Verified workflow generation: '+Object.keys(workflows).join(', '));
