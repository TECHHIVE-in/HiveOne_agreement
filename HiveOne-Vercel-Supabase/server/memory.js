export function memory(){
const store=new Map(),origin='http://127.0.0.1:8787'
return {HR_OWNER:'hr@example.test',BUCKET:{
 get:k=>store.get(k),
 list:({prefix})=>({objects:[...store.values()].filter(o=>o.key.startsWith(prefix))}),
 put(key,v,o={}){if(o.onlyIf?.etagMatches&&store.get(key)?.etag!==o.onlyIf.etagMatches)return null
 const entry={key,etag:crypto.randomUUID(),json:()=>JSON.parse(v),...o};store.set(key,entry);return entry}
}}
}