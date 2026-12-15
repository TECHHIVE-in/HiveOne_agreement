import app from './server/core.js'
import assert from 'node:assert/strict'
const map=new Map(),env={HR_OWNER:'owner@test.com',BUCKET:{get:k=>map.get(k),put(k,v,o){let entry={json:()=>JSON.parse(v),etag:crypto.randomUUID(),...o};map.set(k,entry);return entry}}}
let id,rev,code
async function test(op,email='person',extra={},ok=true){
let r=await app.fetch(new Request('https://app.test/api',{method:'POST',headers:{Origin:'https://app.test','Content-Type':'application/json','oai-authenticated-user-id':email,'oai-authenticated-user-email':email+'@test.com'},body:JSON.stringify({id,code,rev,op,...extra})}),env)
let x=await r.json();assert.equal(r.ok,ok,op+' '+x.error);if(x.rev)rev=x.rev;return x}
let a=await test('create','owner',{email:'person@test.com',name:'Example',data:[1,2,3,4,5]});id=a.id;code=a.pin
await test('get','other',{},false);await test('get','person',{code:'bad'},false)
await test('save','person',{draft:{name:'Sample'}});assert.equal((await test('get')).draft.name,'Sample');assert.equal((await test('get','owner')).draft,undefined)
await test('message','person',{text:'Test question'});await test('message','owner',{text:'Test reply'})
await test('submit','person',{draft:{choice:'Clarify',reason:'test'}});await test('return','owner',{text:'please resubmit'})
let draft={choice:'Accept',name:'Sample',referee:'name',address:'test',phone:'1',refphone:'1',expiry:'2099-01-01',agree:true,sig:'data:image/png;base64,iVBORw0KGgo'}
await test('submit','person',{draft},false)
for(let slot of ['letter','id'])await test('upload','person',{slot,file:'data:application/pdf;base64,JVBERi0=',name:'test.pdf'})
await test('submit','person',{draft});await test('download','owner',{slot:'id'});await test('review','owner');await test('revoke','owner');await test('get','person',{},false);console.log('passed')
