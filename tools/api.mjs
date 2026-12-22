/* Local mock CRM REST adapter. No real data, network access or write endpoint. */
import http from 'node:http';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
const require=createRequire(import.meta.url), E=require('../web/engine.js'), makeDemo=require('../web/demo.js');
const maxBody=4*1024*1024;
export function createMockCRM(){
 return http.createServer(async(req,res)=>{
  const send=(code,json)=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(json));};
  try {
   const route=new URL(req.url,'http://localhost').pathname;
   if(req.method==='GET'&&route==='/health')return send(200,{status:'ok',mode:'SYNTHETIC_READ_ONLY'});
   if(req.method==='GET'&&route==='/v1/snapshot')return send(200,makeDemo());
   if(req.method==='GET'&&route==='/v1/audit'){const audit=E.audit(makeDemo());return send(200,{...audit,digests:E.digest(audit)});}
   if(req.method==='POST'&&route==='/v1/audit'){
    if(!(req.headers['content-type']||'').toLowerCase().startsWith('application/json'))return send(415,{error:'Expected application/json.'});
    const parts=[];let size=0;
    for await(const part of req){size+=part.length;if(size>maxBody){send(413,{error:'Payload too large.'});return;}parts.push(part);}
    const payload=JSON.parse(Buffer.concat(parts).toString('utf8'));
    const audit=E.audit(payload.snapshot,{staleDays:payload.staleDays??30});
    return send(200,{...audit,digests:E.digest(audit)});
   }
   return send(404,{error:'Route not available. No writeback endpoint.'});
  }catch(e){if(!res.headersSent)send(400,{error:e.message});}
 });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const port=Number(process.env.PORT??8765);if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Invalid PORT.');
 createMockCRM().listen(port,'127.0.0.1',()=>console.log('Synthetic read-only mock CRM: http://127.0.0.1:'+port+'/v1/snapshot'));
}
