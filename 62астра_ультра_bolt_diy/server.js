import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createWorld} from './world.js';
const base=path.dirname(fileURLToPath(import.meta.url));
const folder=process.env.DATA_DIR||path.join(base,'data');
fs.mkdirSync(folder,{recursive:true});
const file=path.join(folder,'campaign.json');
const db=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{people:{},lands:Array.from({length:3},()=>({owner:null,tier:1}))};
function save(){fs.writeFileSync(file+'.tmp',JSON.stringify(db));fs.renameSync(file+'.tmp',file)}
const world=createWorld(db,save);
const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml'};
const web=path.join(base,'public');
const server=http.createServer(async(req,res)=>{
  const pathname=new URL(req.url,'http://game.local').pathname;
  const send=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data))};
  try{
    if(pathname.startsWith('/api/')){
      const token=req.headers.authorization?.slice(7);
      if(pathname==='/api/new'&&req.method==='POST'){const key=world.character();world.join(key);return send(201,{token:key,...world.snapshot(key)})}
      if(typeof token!=='string'||!Object.hasOwn(db.people,token))return send(401,{error:'Unknown character.'});
      if(pathname==='/api/state'&&req.method==='GET')return send(200,world.snapshot(token));
      if(pathname==='/api/action'&&req.method==='POST'){
        let body='';for await(const chunk of req){body+=chunk;if(body.length>2048)return send(413,{error:'Input too long.'})}
        return send(200,world.action(token,JSON.parse(body||'{}')));
      }
      return send(404,{error:'Unknown route.'});
    }
    const name=pathname==='/'?'index.html':pathname.slice(1);
    if(!['index.html','style.css','client.js','art.js','mark.svg'].includes(name)){res.writeHead(404);return res.end()}
    res.writeHead(200,{'Content-Type':types[path.extname(name)]+'; charset=utf-8'});res.end(fs.readFileSync(path.join(web,name)));
  }catch(e){if(!res.headersSent)send(400,{error:e.message});else res.end()}
});
setInterval(()=>world.tick(.05),50).unref();
server.listen(Number(process.env.PORT??3000),'0.0.0.0',()=>console.log('Mournvale listening on '+server.address().port));
