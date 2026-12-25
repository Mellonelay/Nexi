import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {createServer,request} from 'node:http';
import {once} from 'node:events';
const root=fileURLToPath(new URL('../../../',import.meta.url));
const backend=createRequire(join(root,'backend/package.json'));
backend('ts-node').register({project:join(root,'backend/tsconfig.json'),transpileOnly:true});
const {NestFactory,APP_FILTER}=backend('@nestjs/core');
const {Controller,Get,Module,ConflictException,BadRequestException}=backend('@nestjs/common');
const {SentryGlobalFilter}=backend('@sentry/nestjs/setup');
const {EnoentExceptionFilter}=backend(join(root,'backend/src/common/filters/enoent-exception.filter.ts'));
const code='BINARY_CONFIGURATION_STALE';
const conflictMessage='Binary configuration changed; review current terms before submitting';
const selfMessage='Internal transfer accounts must differ';
class DiagnosticController{
  conflict(){throw new ConflictException({code,message:conflictMessage});}
  reject(){throw new BadRequestException(selfMessage);}
  missing(){const error=new Error('private fixture missing file');error.code='ENOENT';throw error;}
}
Controller()(DiagnosticController);
for(const name of ['conflict','reject','missing'])Get(name)(DiagnosticController.prototype,name,Object.getOwnPropertyDescriptor(DiagnosticController.prototype,name));
const issues=['conflict','reject','missing'];
const raw={};
async function capture(url){
  const r=await fetch(url,{headers:{Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(5000)});
  const payload=await r.text();
  let obj;try{obj=JSON.parse(payload);}catch{}
  return {status:r.status,contentType:r.headers.get('content-type')?.split(';')[0]??null,validJson:!!obj,
    typedConflict:obj?.code===code,htmlBody:/<!DOCTYPE html>|<html\b/i.test(payload),
    reasonPreserved:payload.includes(conflictMessage)||payload.includes(selfMessage),body:payload};
}
async function harness(name,filters,proxyEnabled){
  class DiagnosticModule{}
  Module({controllers:[DiagnosticController],providers:filters.map(useClass=>({provide:APP_FILTER,useClass}))})(DiagnosticModule);
  const app=await NestFactory.create(DiagnosticModule,{logger:false});
  let edge;
  try {
    await app.listen(0,'127.0.0.1');
    const port=app.getHttpServer().address().port;
    raw[name]={};
    for(const key of issues) raw[name][key]=await capture('http://127.0.0.1:'+port+'/'+key);
    if(proxyEnabled){
      const prefix='/nexi-test-api';
      edge=createServer((req,res)=>{
        const route=req.url?.slice(prefix.length);
        if(req.method!=='GET'||!req.url?.startsWith(prefix+'/')||!issues.includes(route.slice(1))) return res.writeHead(404).end();
        const forward=request({hostname:'127.0.0.1',port,path:route,method:req.method,headers:req.headers},incoming=>{
          // Match the actual QA error path: forward upstream status, headers and body unchanged.
          res.writeHead(incoming.statusCode,{...incoming.headers});incoming.pipe(res);
        });
        forward.on('error',()=>res.writeHead(502).end());
        req.pipe(forward);
      }).listen(0,'127.0.0.1');
      await once(edge,'listening');
      raw.edgePassThrough={};
      for(const key of issues) raw.edgePassThrough[key]=await capture('http://127.0.0.1:'+edge.address().port+prefix+'/'+key);
    }
  }finally{
    if(edge) await new Promise(resolve=>edge.close(resolve));
    await app.close();
  }
}
await harness('actualFilterOrder',[SentryGlobalFilter,EnoentExceptionFilter],true);
await harness('sentryOnly',[SentryGlobalFilter],false);
assert.deepEqual(raw.edgePassThrough,raw.actualFilterOrder);
for (const key of ['conflict','reject']) {
  assert.equal(raw.actualFilterOrder[key].status,raw.sentryOnly[key].status);
  assert.equal(raw.actualFilterOrder[key].contentType,'text/html');
  assert.equal(raw.actualFilterOrder[key].validJson,false);
  assert.equal(raw.sentryOnly[key].contentType,'application/json');
}
assert.equal(raw.sentryOnly.conflict.typedConflict,true);
assert.equal(raw.actualFilterOrder.conflict.typedConflict,false);
assert.equal(raw.actualFilterOrder.missing.status,404);
assert.equal(raw.actualFilterOrder.missing.validJson,true);
const safe=Object.fromEntries(Object.entries(raw).map(([name,rows])=>[name,Object.fromEntries(Object.entries(rows).map(([route,{body,...p}])=>[route,p]))]));
console.log(JSON.stringify({status:'LOCAL_SYNTHETIC_NEST_FILTER_SERIALIZATION_REPRODUCED',evidence:safe,upstreamAndPrivatePassThroughByteIdentical:true,noProductionNoEconomicCalls:true}));
