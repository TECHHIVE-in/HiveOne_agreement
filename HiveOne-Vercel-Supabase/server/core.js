const json=(v,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'private, no-store'}})
async function hash(s){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,'0')).join('')}
export default {async fetch(r,env){
const u=new URL(r.url),email=(r.headers.get('oai-authenticated-user-email')||'').toLowerCase(),uid=r.headers.get('oai-authenticated-user-id'),hr=!!email&&email===env.HR_OWNER,db=env.BUCKET
if(!uid||!email)return json({error:'Please sign in with your invited account.'},401)
if(r.method!=='POST'||r.headers.get('Origin')!==u.origin||r.headers.get('Content-Type')!=='application/json')return json({error:'Invalid request'},403)
const bad=(error='Access denied. Check the invitation email, code or expiry date.')=>json({error},400)
try{
if(+r.headers.get('content-length')>9500000)return bad('Upload too large')
const {op,id,code,rev,...b}=await r.json(),now=new Date().toISOString(),uuid=()=>crypto.randomUUID(),expiry=()=>Date.now()+14*86400000
if(op==='who')return json({hr,email})
if(hr&&op==='list'){
let items=[],cursor
do{const x=await db.list({prefix:'cases/',include:['customMetadata'],cursor});items.push(...x.objects.map(o=>o.customMetadata));cursor=x.truncated?x.cursor:undefined}while(cursor)
return json(items.sort((a,b)=>b.time.localeCompare(a.time)))}
const create=hr&&op==='create',key=create?uuid():id
if(typeof key!=='string'||!/^[a-f0-9-]{36}$/.test(key))return bad()
const path='cases/'+key,old=create?null:await db.get(path)
if(!create&&!old)return bad()
let c=old?await old.json():{},pin
if(create){
if(!b.name?.trim()||!/^\S+@\S+\.\S+$/.test(b.email)||b.email.toLowerCase()===email||b.data?.length!==5)return bad('Use a separate candidate email and enter a full name.')
if(b.role==='d2d'&&(!Array.isArray(b.data[2])||b.data[2].length<14||b.data[2].some(r=>!r[1]?.trim()||r[1].includes('['))))return bad('Complete the product schedule before sharing.')
c={role:b.role==='d2d'?'d2d':'admin',notices:[],id:key,name:b.name,email:b.email.toLowerCase(),data:b.data,status:'Invited',messages:[],history:[],expires:expiry(),draft:{},files:{},created:now}
}else if(!hr){
if(c.email!==email||c.expires<Date.now()||!code||c.hash!==await hash(code))return bad()
}
function view(){let {hash,draft,files,...v}=c;if(!hr)Object.assign(v,{draft,files});return v}
if(op==='get')return json(view())
if(op==='download'){
let f=(hr?c.submission?.files:c.files)?.[b.slot]
if(!f||!['letter','id'].includes(b.slot))return bad()
let file=await db.get(f.key);return file?json(await file.json()):bad('Attachment unavailable')}
if(!create&&rev!==c.rev)return bad('A newer update exists. Copy any unsaved text and refresh before retrying.')
let editable=['Invited','In progress','Changes requested'].includes(c.status)
if(create||hr&&op==='reset'){pin=uuid().replaceAll('-','');c.hash=await hash(pin);c.expires=expiry()}
else if(hr&&op==='revoke'){c.expires=0;c.hash=''}
else if(hr&&op==='scheme'&&c.role==='d2d'){
const {version,effective,period,terms}=b
if(!['Weekly','Monthly'].includes(period)||![version,effective,terms].every(v=>typeof v==='string'&&v.trim()&&v.length<=4000)||!/^\d{4}-\d{2}-\d{2}$/.test(effective)||effective<now.slice(0,10)||c.notices.some(n=>n.version.toLowerCase()===version.trim().toLowerCase()))return bad('Use a unique version, today or a future date and complete terms.')
c.notices.push({version:version.trim(),effective,period,terms,time:now})
c.messages.push({from:'Tech Hive HR',text:'Commission schedule '+version+' issued. Review the notice above.',time:now})
}
else if(!hr&&op==='ack'&&c.role==='d2d'){
let n=c.notices.find(n=>n.version===b.version)
if(!n||n.received)return bad('Refresh notices.')
n.received=now
}
else if(op==='message'||hr&&op==='return'){
if(!b.text?.trim()||b.text.length>4000)return bad('Enter a message of up to 4,000 characters.')
if(op==='return'){if(!c.submission)return bad();c.status='Changes requested';c.draft={...c.draft,choice:'',sig:'',agree:false,reopened:true}}
c.messages.push({from:hr?'Tech Hive HR':'Candidate',time:now,text:b.text})}
else if(hr&&op==='review'&&c.status==='Submitted'){c.status='Reviewed'}
else if(!hr&&editable&&op==='upload'){
if(!['id','letter'].includes(b.slot)||typeof b.file!=='string'||b.file.length>2900000||!/^data:(application\/pdf;base64,JVBERi0|image\/png;base64,iVBORw0KGgo|image\/jpeg;base64,\/9j\/)/.test(b.file))return bad('Choose a valid PDF, JPG or PNG up to 2 MB.')
let k='files/'+key+'/'+uuid();await db.put(k,JSON.stringify({file:b.file}));c.files[b.slot]={name:String(b.name).slice(0,150),key:k};if(c.status==='Invited')c.status='In progress'}
else if(!hr&&editable&&['save','submit'].includes(op)){
let d=b.draft;if(!d||JSON.stringify(d).length>180000)return bad('Check draft size')
c.draft=d;if(c.status==='Invited')c.status='In progress'
if(op==='submit'){
if(!['Accept','Clarify','Decline'].includes(d.choice))return bad('Select a response.')
if(d.choice==='Accept'){
if(!d.agree||!/^data:image\/png;base64,iVBORw0KGgo/.test(d.sig)||!['name','address','phone','referee','refphone','expiry'].every(k=>d[k]?.trim())||d.expiry<now.slice(0,10)||!c.files.id||!c.files.letter)return bad('Complete your details, valid ID, referee letter, confirmation and signature.')
}else{if(!d.reason?.trim())return bad('Tell HR what you would like to discuss.');d.sig='';d.agree=false}
if(c.submission)c.history.push(c.submission)
c.submission={...d,files:c.files,time:now};c.status={Accept:'Submitted',Clarify:'Query raised',Decline:'Declined'}[d.choice]
}}
else return bad()
c.rev=uuid();c.time=now
let ok=await db.put(path,JSON.stringify(c),{onlyIf:old?{etagMatches:old.etag}:{etagDoesNotMatch:'*'},customMetadata:{name:c.name,id:key,status:c.status,time:now}})
if(!ok)return bad('Concurrent edit. Refresh before continuing.')
return json({...view(),pin})
}catch{return json({error:'Could not process this request. Check the connection and try again.'},500)}
}}
