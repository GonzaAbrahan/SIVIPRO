import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import {mutationAllowed,safeDownloadName} from '../lib/request-policy.mjs';
function load(path,imports){const code=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;const module={exports:{}};new Function('require','module','exports',code)(name=>{if(!(name in imports))throw Error(`Unmocked import: ${name}`);return imports[name]},module,module.exports);return module.exports;}
const schema={usuarios:{proveedorId:'user-column'},productores:{id:'producer-column'}};
function authorization({userId='identity',account={rol:'socio',activo:true,productorId:'p1'},producer={estado:'activo'},quota=true}={}){
 let queries=0;
 const db={select:()=>({from:table=>({where:()=>({limit:async()=>{queries++;return table===schema.usuarios?(account?[account]:[]):producer?[producer]:[]}})})})};
 const code=load('lib/authz.ts',{'server-only':{},'@clerk/nextjs/server':{auth:async()=>({userId})},'drizzle-orm':{eq:()=>true},'./db':{getDb:()=>db},'./schema':schema,'./rate-limit':{withinLimit:async()=>quota}});
 return {...code,queries:()=>queries};
}
test('unauthenticated requests never reach the database',async()=>{const a=authorization({userId:null});assert.equal((await a.requireRoles(['administrador'])).status,401);assert.equal(a.queries(),0)});
test('disabled, unknown and unauthorized-role accounts are denied',async()=>{for(const account of [null,{rol:'administrador',activo:false},{rol:'socio',activo:true}]){assert.equal((await authorization({account}).requireRoles(['administrador'])).status,403)}});
test('all employee roles are checked against endpoint allowlist',async()=>{for(const rol of ['administrador','bascula','tecnico','tesoreria','consejo']){const a=authorization({account:{rol,activo:true,productorId:null}});assert.equal((await a.requireRoles([rol])).ok,true);assert.equal((await a.requireRoles(['socio'])).status,403)}});
test('inactive producer and exhausted quota deny access',async()=>{assert.equal((await authorization({producer:{estado:'inactivo'}}).requireRoles(['socio'])).status,403);assert.equal((await authorization({quota:false}).requireRoles(['socio'])).status,429)});
const {api}=load('lib/api.ts',{'server-only':{},'./request-policy.mjs':{mutationAllowed}});
function documents({access={ok:true,usuario:{rol:'socio',productorId:'p1'}},owner='p1',doc={id:'doc',recepcionId:'receipt',nombre:'recibo.pdf',url:'private/doc',tipoMime:'application/pdf'}}={}){
 let blobReads=0;const tables={documentos:{id:'id'},recepciones:{id:'id',productorId:'productorId'}};
 const db={select:()=>({from:table=>({where:()=>({limit:async()=>table===tables.documentos?(doc?[doc]:[]):[{productorId:owner}]})})})};
 const code=load('app/api/documentos/[id]/route.ts',{'@/lib/request-policy.mjs':{safeDownloadName},'@/lib/api':{api},'@vercel/blob':{get:async()=>{blobReads++;return {statusCode:200,stream:'test content',blob:{contentType:'application/pdf'}}}},'drizzle-orm':{eq:()=>true},'@/lib/db':{getDb:()=>db},'@/lib/authz':{requireRoles:async()=>access},'@/lib/schema':tables});
 return {get:()=>code.GET(new Request('https://sivipro.test/api/documentos/doc'),{params:Promise.resolve({id:'doc'})}),reads:()=>blobReads};
}
test('producer cannot download another producer document',async()=>{const d=documents({owner:'other'});assert.equal((await d.get()).status,403);assert.equal(d.reads(),0)});
test('unlinked producer and unknown document cannot reach Blob',async()=>{const d=documents({access:{ok:true,usuario:{rol:'socio',productorId:null}}});assert.equal((await d.get()).status,403);assert.equal(d.reads(),0);assert.equal((await documents({doc:null}).get()).status,404)});
test('own document is a private noncached attachment',async()=>{const d=documents();const response=await d.get();assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'private, no-store');assert.match(response.headers.get('content-disposition'),/^attachment;/);assert.equal(d.reads(),1)});
test('rejected authentication never accesses document storage',async()=>{const d=documents({access:{ok:false,status:401,error:'No autorizado'}});assert.equal((await d.get()).status,401);assert.equal(d.reads(),0)});
test('cross-origin requests never execute their route handler',async()=>{let calls=0;const handler=api(async()=>{calls++;return new Response('ok')});assert.equal((await handler(new Request('https://sivipro.test/api/usuarios',{method:'PATCH',headers:{origin:'https://other.test'}}))).status,403);assert.equal(calls,0)});
