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
 try{
 const origin='https://'+req.headers.host
 if(req.method!=='POST'||req.headers.origin!==origin||req.headers['content-type']!=='application/json')return fail(403,'Invalid request')
 const {SUPABASE_URL,HR_OWNER}=process.env
 const SUPABASE_ANON_KEY=process.env.SUPABASE_PUBLISHABLE_KEY||process.env.SUPABASE_ANON_KEY
 const SUPABASE_SERVICE_ROLE_KEY=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY
 if(!SUPABASE_URL||!SUPABASE_ANON_KEY||!SUPABASE_SERVICE_ROLE_KEY||!HR_OWNER)return fail(503,'Configure all four Vercel environment variables before signing in.')
 const url=SUPABASE_URL.replace(/\/$/,'')
 const cookie=token=>res.setHeader('Set-Cookie','__Host-hive='+token+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+(token?3600:0))
 const b=req.body
 if(b.op==='logout'){cookie('');return res.json({ok:true})}
 if(b.op==='login'){
 const r=await fetch(url+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:SUPABASE_ANON_KEY,'Content-Type':'application/json'},body:JSON.stringify({email:b.email,password:b.password})})
 if(!r.ok)return fail(401,'Check your sign-in details or contact HR.')
 const session=await r.json();cookie(session.access_token);return res.json({ok:true})
 }
 const token=req.headers.cookie?.match(/(?:^|; *)__Host-hive=([^;]+)/)?.[1]
 if(!token)return fail(401,'Please sign in.')
 const r=await fetch(url+'/auth/v1/user',{headers:{apikey:SUPABASE_ANON_KEY,Authorization:'Bearer '+token}})
 if(!r.ok)return fail(401,'Please sign in again.')
 const user=await r.json()
 if(!user.email_confirmed_at)return fail(403,'Email confirmation required.')
 const response=await app.fetch(new Request(origin+'/api',{method:'POST',headers:{origin,'Content-Type':'application/json','oai-authenticated-user-id':user.id,'oai-authenticated-user-email':user.email},body:JSON.stringify(b)}),{HR_OWNER:HR_OWNER.trim().toLowerCase(),BUCKET:storage(url,SUPABASE_SERVICE_ROLE_KEY)})
 return res.status(response.status).json(await response.json())
 }catch{return fail(500,'Service unavailable. Check project configuration.')}
}
