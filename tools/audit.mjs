import {createRequire} from 'node:module';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import path from 'node:path';
const require=createRequire(import.meta.url), engine=require('../web/engine.js'), makeDemo=require('../web/demo.js');
const args=process.argv.slice(2);let source=null,out='output',staleDays=30;
try {
 for(let i=0;i<args.length;i++){const a=args[i];if(a==='--demo')source='demo';else if(a==='--input'&&args[i+1])source=args[++i];else if(a==='--out'&&args[i+1])out=args[++i];else if(a==='--stale-days'&&args[i+1])staleDays=Number(args[++i]);else if(a==='--help'){console.log('node tools/audit.mjs --demo | --input snapshot.json [--out output] [--stale-days 30]');process.exit(0);}else throw Error('Unknown or missing argument: '+a);}
 if(!source)throw Error('Choose --demo or --input.');
 const snapshot=source==='demo'?makeDemo():JSON.parse(readFileSync(source,'utf8')), report=engine.audit(snapshot,{staleDays}), digests=engine.digest(report);
 mkdirSync(out,{recursive:true});
 for(const [file,data] of Object.entries({'snapshot.json':snapshot,'audit.json':report,'owner-digests.json':digests}))writeFileSync(path.join(out,file),JSON.stringify(data,null,2)+'\n');
 console.log(JSON.stringify({asOf:report.asOf,summary:report.summary,ownerDigests:digests.length,output:out},null,2));
} catch(e){console.error(e.message);process.exitCode=1;}
