// Simulador local. O painel só é servido na interface de loopback.
import http from 'node:http'
import {execFile} from 'node:child_process'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
import {handle} from './lib/gallery.js'
import {collection} from './public/acervo.js'

const port = Number(process.env.PICS_PORT || 4173)
const dir = process.env.PICS_DEMO === 'test' ? '.local/test-'+randomUUID() : '.local'
await mkdir(dir,{recursive:true})
const file = dir+'/gallery.json'
const albums = JSON.parse(await readFile(file,'utf8').catch(e=>{
  if(e.code==='ENOENT') return '[]'
  throw e
}))
const token = randomUUID()
const temporary = new Map()
async function save(data) {
  await writeFile(file,JSON.stringify(albums))
  return data
}
const db = {
  all:()=>albums,
  curated:()=>collection,
  login:()=>({token}),
  requireOwner(value){if (value!==token) throw new Error('Entre novamente no painel.')},
  create(data){albums.unshift(data);return save(data)},
  update(id,data){return save(Object.assign(albums.find(a=>a.id===id),data))},
  append(item,photo){item.photos.push(photo);return save(item)},
  saveSelection(item,selected){item.selected=selected;return save({selected})},
  upload(path){temporary.set(path,true);return {url:'/file/'+path,method:'PUT'}},
  sign:path=>'/file/'+path
}
const mime={html:'text/html',css:'text/css',js:'text/javascript',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp'}
http.createServer(async(req,res)=>{
  const path = req.url==='/'?'index.html':req.url.slice(1)
  try {
    if(req.headers.host!=='127.0.0.1:'+port) return res.writeHead(403).end()
    if(path==='api/gallery' && req.method==='POST' && req.headers['content-type']==='application/json'){
      let body=''
      for await(const chunk of req) body+=chunk
      const result=await handle(db,JSON.parse(body),req.headers.authorization?.slice(7))
      const payload=structuredClone(result)
      for(const album of Array.isArray(payload)?payload:[payload]){
        for(const photo of album.photos||[]) if(photo.path) photo.src=db.sign(photo.path+'.preview.jpg')
      }
      res.setHeader('Content-Type','application/json')
      return res.end(JSON.stringify(payload))
    }
    if(/^file\/[a-f0-9-]{36}\/[a-f0-9-]{36}\.(jpeg|png|webp)(\.preview\.jpg)?$/.test(path)){
      const name=path.slice(5)
      if(req.method==='PUT' && temporary.delete(name)){
        await mkdir(dir+'/'+name.split('/')[0],{recursive:true})
        await writeFile(dir+'/'+name,req)
        return res.end('{}')
      }
      res.setHeader('Content-Type',mime[path.split('.').pop()])
      return res.end(await readFile(dir+'/'+name))
    }
    if(!/^(?:[a-z]+\.(html|css|js)|fotos\/[a-z]+\.(jpg|webp))$/.test(path)) return res.writeHead(404).end()
    res.setHeader('Content-Type',mime[path.split('.').pop()])
    res.end(await readFile('public/'+path))
  }catch(error){res.writeHead(400).end(JSON.stringify({error:error.message}))}
}).listen(port,'127.0.0.1',()=>{
  const url='http://127.0.0.1:'+port
  console.log(url)
  if(process.argv.includes('--open')) execFile('explorer.exe',[url])
})
export {dir}
