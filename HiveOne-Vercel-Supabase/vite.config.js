import {defineConfig} from 'vite'
import app from './server/core.js'
import {memory} from './server/memory.js'
function demo(server){
 const db=memory()
 server.middlewares.use(async(req,res,next)=>{
 if(req.url==='/editor')req.url='/editor.html'
 if(req.url!=='/api/hive')return next()
 try{
 if(!/^127\.0\.0\.1:\d+$/.test(req.headers.host)||req.headers.origin!=='http://'+req.headers.host)throw Error()
 let s='';req.setEncoding('utf8');for await(const chunk of req){s+=chunk;if(s.length>4800000)throw Error()}
 let email=req.headers['x-demo']==='candidate'?'candidate@example.test':'hr@example.test'
 let r=await app.fetch(new Request(req.headers.origin+'/api/hive',{method:'POST',headers:{origin:req.headers.origin,'Content-Type':'application/json','oai-authenticated-user-id':email,'oai-authenticated-user-email':email},body:s}),db)
 let data=await r.json();if(JSON.parse(s).op==='who')data.demo=true
 res.writeHead(r.status,{'Content-Type':'application/json'});res.end(JSON.stringify(data))
 }catch{res.writeHead(400);res.end('Bad request')}
 })
}
export default defineConfig({server:{host:'127.0.0.1'},preview:{host:'127.0.0.1'},plugins:[{name:'local-only',configureServer:demo,configurePreviewServer:demo}],build:{rollupOptions:{input:['index.html','editor.html','d2d.html']}}})
