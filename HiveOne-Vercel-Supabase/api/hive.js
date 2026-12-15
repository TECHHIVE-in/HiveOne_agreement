import app from '../server/core.js'
function storage(url,key){
 async function query(filter,method='GET',body){
  const r=await fetch(url+'/rest/v1/hive_records?'+filter,{method,headers:{apikey:key,...(key.startsWith('sb_secret_')?{}:{Authorization:'Bearer '+key}),'Content-Type':'application/json',Prefer:'return=representation'},body:JSON.stringify(body)})
  if(!r.ok)throw Error('Database unavailable')
  return r.json()
 }
 return {
 async get(k){let [row]=await query('select=payload,etag&path=eq.'+encodeURIComponent(k));return row&&{etag:row.etag,json:()=>JSON.parse(row.payload)}},
 async list({cursor=0}){let rows=await query('select=metadata&path=like.cases%2F*&order=path&limit=100&offset='+cursor);return {objects:rows.map(x=>({customMetadata:x.metadata})),truncated:rows.length===100,cursor:cursor+100}},
 async put(k,v,o={}){let tag=o.onlyIf?.etagMatches;let rows=await query('select=etag'+(tag?'&path=eq.'+encodeURIComponent(k)+'&etag=eq.'+tag:''),tag?'PATCH':'POST',{path:k,payload:v,etag:crypto.randomUUID(),metadata:o.customMetadata});return rows[0]}
 }
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','private,no-store')
 const fail=(status,error)=>res.status(status).json({error})
 let stage='REQUEST'
 const clean=x=>(x||'').trim().replace(/^(['"])(.*)\1$/,'$2').trim()
 const authFetch=async (url,options)=>fetch(url,{...options,signal:AbortSignal.timeout(12000),redirect:'error'})
 try{
 const origin='https://'+req.headers.host
 if(req.method!=='POST'||req.headers.origin!==origin||req.headers['content-type']!=='application/json')return fail(403,'Invalid request')
 const SUPABASE_URL=clean(process.env.SUPABASE_URL), HR_OWNER=clean(process.env.HR_OWNER)
 const SUPABASE_ANON_KEY=clean(process.env.SUPABASE_PUBLISHABLE_KEY)||clean(process.env.SUPABASE_ANON_KEY)
 const SUPABASE_SERVICE_ROLE_KEY=clean(process.env.SUPABASE_SECRET_KEY)||clean(process.env.SUPABASE_SERVICE_ROLE_KEY)
 if(!SUPABASE_URL||!SUPABASE_ANON_KEY||!SUPABASE_SERVICE_ROLE_KEY||!HR_OWNER)return fail(503,'Configure all four Vercel environment variables before signing in.')
 const url=SUPABASE_URL.replace(/\/$/,'')
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url))return fail(503,'CFG-URL: Use the Supabase project URL https://your-project-ref.supabase.co without extra paths.')
 if(!/^[A-Za-z0-9_.-]+$/.test(SUPABASE_ANON_KEY)||SUPABASE_ANON_KEY.startsWith('sb_secret_'))return fail(503,'CFG-KEY: Check SUPABASE_PUBLISHABLE_KEY in Vercel.')
 const cookie=token=>res.setHeader('Set-Cookie','__Host-hive='+token+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+(token?3600:0))
 const b=typeof req.body==='string'?JSON.parse(req.body):req.body
 if(!b?.op)return fail(400,'Invalid request body.')
 if(b.op==='logout'){cookie('');return res.json({ok:true})}
 if(b.op==='login'){
 stage='AUTH-CONNECT'
 const r=await authFetch(url+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:SUPABASE_ANON_KEY,'Content-Type':'application/json'},body:JSON.stringify({email:b.email,password:b.password})})
 stage='AUTH-RESPONSE'
 if(r.status===429)return fail(429,'AUTH-LIMIT: Wait before trying again.')
 if(r.status===401||r.status===403)return fail(401,'AUTH-KEY: Check the publishable key and project pairing in Vercel.')
 if(r.status===400||r.status===422)return fail(401,'AUTH-LOGIN: Check your email, password and account confirmation.')
 if(!r.ok)return fail(502,'AUTH-HTTP: Supabase returned status '+r.status+'. Check project availability and Auth settings.')
 const session=await r.json();if(!session.access_token)return fail(502,'AUTH-RESPONSE: Missing access token.');stage='AUTH-COOKIE';cookie(session.access_token);return res.json({ok:true})
 }
 const token=req.headers.cookie?.match(/(?:^|; *)__Host-hive=([^;]+)/)?.[1]
 if(!token)return fail(401,'Please sign in.')
 stage='AUTH-CONNECT'
 const r=await authFetch(url+'/auth/v1/user',{headers:{apikey:SUPABASE_ANON_KEY,Authorization:'Bearer '+token}})
 if(!r.ok)return fail(401,'Please sign in again.')
 stage='AUTH-USER'
 const user=await r.json()
 if(!user.email_confirmed_at)return fail(403,'Email confirmation required.')
 stage='DATA'
 const response=await app.fetch(new Request(origin+'/api',{method:'POST',headers:{origin,'Content-Type':'application/json','oai-authenticated-user-id':user.id,'oai-authenticated-user-email':user.email},body:JSON.stringify(b)}),{HR_OWNER:HR_OWNER.trim().toLowerCase(),BUCKET:storage(url,SUPABASE_SERVICE_ROLE_KEY)})
 return res.status(response.status).json(await response.json())
 }catch(e){
 const cause=e?.cause?.code
 const reason=['ENOTFOUND','EAI_AGAIN','ECONNRESET','ETIMEDOUT','UND_ERR_CONNECT_TIMEOUT'].includes(cause)?cause:e.name==='TimeoutError'?'TIMEOUT':'ERROR'
 console.error('HiveOne',stage,reason)
 return fail(502,stage+' '+reason+(stage==='AUTH-CONNECT'?': Check the Supabase project URL and project status.':': Contact HR with this error code.'))
 }
}
