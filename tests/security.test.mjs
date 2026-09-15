import test from 'node:test';
import assert from 'node:assert/strict';
import {registrationPolicy} from '../lib/identity-policy.mjs';
import {mutationAllowed,fileSignatureMatches,safeDownloadName} from '../lib/request-policy.mjs';
const identity={id:'user_approved',primaryEmailAddress:{emailAddress:'OWNER@example.com',verification:{status:'verified'}}};
test('an arbitrary first user never becomes administrator',()=>{assert.deepEqual(registrationPolicy(identity),{email:'owner@example.com',rol:'socio',activo:false});});
test('only the exact configured identity can bootstrap',()=>{assert.equal(registrationPolicy(identity,'user_other').activo,false);assert.equal(registrationPolicy(identity,'user_approved').rol,'administrador');});
test('unverified and missing primary email fail closed',()=>{assert.equal(registrationPolicy({...identity,primaryEmailAddress:{emailAddress:'x@y.test',verification:{status:'unverified'}}},identity.id),null);assert.equal(registrationPolicy({id:'x'}),null);});
test('cross-origin and missing-origin mutations are denied',()=>{for(const origin of [undefined,'https://attacker.example','null']){const headers=origin?{origin}:{};assert.equal(mutationAllowed(new Request('https://sivipro.example/api/usuarios',{method:'PATCH',headers})),false);}assert.equal(mutationAllowed(new Request('https://sivipro.example/api/usuarios',{method:'PATCH',headers:{origin:'https://sivipro.example'}})),true);});
test('forged upload MIME is rejected',()=>{const html=new TextEncoder().encode('<script>alert(1)</script>');for(const mime of ['image/jpeg','image/png','image/webp','application/pdf'])assert.equal(fileSignatureMatches(html,mime),false);assert.equal(fileSignatureMatches(new Uint8Array([37,80,68,70,45]),'application/pdf'),true);});
test('download names cannot inject headers',()=>{assert.match(safeDownloadName('a"\r\nX-Evil: yes.pdf'),/^[a-zA-Z0-9._-]+$/);});

import {parseCsv} from '../lib/csv.mjs';
test('CSV handles quoted separators, escaped quotes and newlines',()=>{assert.deepEqual(parseCsv('nombre,cuit\n"A, B",123\n'),[{nombre:'A, B',cuit:'123'}]);assert.deepEqual(parseCsv('nombre;nota\n"A";"una\nnota"'),[{nombre:'A',nota:'una\nnota'}]);});
test('CSV rejects malformed and duplicate headers',()=>{assert.throws(()=>parseCsv('x,x\na,b'));assert.throws(()=>parseCsv('x,y\n"bad'));assert.throws(()=>parseCsv('x,y\na'));});
