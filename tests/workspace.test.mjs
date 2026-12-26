import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign,webcrypto} from 'node:crypto';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../functions/api/workspace.js',import.meta.url),'utf8');
const {onRequest}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
const issuer='https://mailflow-test.cloudflareaccess.com',aud='test-audience',kid='key1';
const b64=data=>Buffer.from(typeof data==='string'?data:JSON.stringify(data)).toString('base64url');
function jwt(){const h=b64({alg:'RS256',kid}),p=b64({iss:issuer,aud,sub:'user1',exp:Math.floor(Date.now()/1000)+3600});return h+'.'+p+'.'+sign('RSA-SHA256',Buffer.from(h+'.'+p),privateKey).toString('base64url')}
const certs={keys:[{...publicKey.export({format:'jwk'}),kid}]};
const fetchOriginal=globalThis.fetch;
globalThis.fetch=async url=>url===issuer+'/cdn-cgi/access/certs'?Response.json(certs):new Response('not found',{status:404});
const queries=[];
function database({role='editor',records=[]}={}){return {prepare(sql){const entry={sql,args:[]};queries.push(entry);return {bind(...args){entry.args=args;return this},async all(){if(sql.includes('SELECT w.id'))return {results:role?[{id:'ws1',name:'Test',role}]:[]};if(sql.includes('SELECT r.id'))return {results:records.filter(r=>r.id>entry.args[3]).slice(0,entry.args[4])};throw Error('Unexpected query')},async first(){if(sql.includes('SELECT 1 AS allowed'))return role==='viewer'||!role?null:{allowed:1};throw Error('Unexpected query')},async run(){return {meta:{changes:role==='viewer'?0:1}}}}}}}
const env=(opts={})=>({CLOUD_SYNC_ENABLED:'true',CLOUD_WRITE_ENABLED:'true',ACCESS_ISSUER:issuer,ACCESS_AUD:aud,DB:database(opts)});
async function call({method='GET',path='?workspace=ws1',body,token=jwt(),environment=env(),origin='https://mailflow.lknzmzd.com'}={}){const headers={'Cf-Access-Jwt-Assertion':token};if(body!==undefined){headers.Origin=origin;headers['Content-Type']='application/json'}const request=new Request('https://mailflow.lknzmzd.com/api/workspace'+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});return onRequest({request,env:environment})}
const record={type:'Email',title:'Test',contact:'',category:'',notes:'',due:'',priority:'Normal',status:'Open'};
test('cloud is disabled by default',async()=>assert.equal((await call({environment:{}})).status,503));
test('rejects invalid JWT',async()=>assert.equal((await call({token:'invalid'})).status,401));
test('rejects unsigned JWT',async()=>assert.equal((await call({token:b64({alg:'none'})+'.'+b64({sub:'user1'})+'.'})).status,401));
test('lists only authorized workspaces',async()=>{const r=await call({path:''});assert.equal(r.status,200);assert.equal((await r.json()).workspaces[0].id,'ws1')});
test('rejects nonmember workspace',async()=>assert.equal((await call({environment:env({role:null})})).status,404));
test('rejects malformed cursor',async()=>assert.equal((await call({path:'?workspace=ws1&cursor=%24bad'})).status,400));
test('keyset pagination returns 100 records and cursor',async()=>{const rows=Array.from({length:102},(_,i)=>({id:String(i).padStart(3,'0')}));const r=await call({environment:env({records:rows})});const d=await r.json();assert.equal(d.records.length,100);assert.equal(d.nextCursor,'099')});
test('viewer cannot create records',async()=>assert.equal((await call({method:'POST',body:{action:'save',workspace:'ws1',id:'r1',revision:0,record},environment:env({role:'viewer'})})).status,403));
test('rejects cross-origin writes',async()=>assert.equal((await call({method:'POST',body:{action:'save',workspace:'ws1',id:'r1',revision:0,record},origin:'https://evil.example'})).status,403));
test('rejects invalid record fields',async()=>assert.equal((await call({method:'POST',body:{action:'save',workspace:'ws1',id:'r1',revision:0,record:{...record,type:'Unknown'}}})).status,400));
test('rejects stale record revisions',async()=>{const d=env();d.DB.prepare=(sql=>({bind(){return this},async first(){return {allowed:1}},async run(){return {meta:{changes:0}}}}));assert.equal((await call({method:'POST',body:{action:'delete',workspace:'ws1',id:'r1',revision:1},environment:d})).status,409)});
test('rejects invalid mutation IDs',async()=>assert.equal((await call({method:'POST',body:{action:'delete',workspace:'../ws1',id:'r1',revision:1}})).status,400));
test.after(()=>{globalThis.fetch=fetchOriginal});
