import {chatLog} from './lib/chat-log.js'
import {receiptStore} from './lib/receipts.js'
import {protectIdentity,openIdentity} from './lib/contractor-identity.js'
// Simulador local. O painel só é servido na interface de loopback.
import http from 'node:http'
import {execFile} from 'node:child_process'
import {readFile,writeFile,rename,mkdir,rm,access} from 'node:fs/promises'
import {createReadStream} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {handle,displaySuffix} from './lib/gallery.js'
import {acceptanceRequestContext} from './lib/terms-acceptance.js'
import {collection} from './public/acervo.js'
import {serveArchive} from './lib/archive.js'
import {apiErrorResponse} from './lib/public-error.js'

const port = Number(process.env.PICS_PORT || 4173)
const dir = process.env.PICS_DEMO === 'test' ? '.local/test-'+randomUUID() : '.local'
await mkdir(dir,{recursive:true})
const file = dir+'/gallery.json'
const albums = JSON.parse(await readFile(file,'utf8').catch(e=>{
  if(e.code==='ENOENT') return '[]'
  throw e
}))
const editsFile=dir+'/portfolio.json'
const edits=JSON.parse(await readFile(editsFile,'utf8').catch(e=>{
  if(e.code==='ENOENT') return '[]'
  throw e
}))
const assetsFile=dir+'/portfolio-assets.json'
const assets=JSON.parse(await readFile(assetsFile,'utf8').catch(e=>{
  if(e.code==='ENOENT') return '[]'
  throw e
}))
for(const album of albums) {
  album.mode ||= album.delivered?'delivery':'selection'
  album.finals ||= []
}
const token = randomUUID()
const temporary = new Map()
let pendingWrite=Promise.resolve()
let pendingEdits=Promise.resolve()
async function saveEdits() {
  const snapshot=JSON.stringify(edits)
  pendingEdits=pendingEdits.catch(()=>{}).then(async()=>{
    await writeFile(editsFile+'.tmp',snapshot)
    await rename(editsFile+'.tmp',editsFile)
  })
  await pendingEdits
}
async function save(data) {
  const snapshot=JSON.stringify(albums)
  pendingWrite=pendingWrite.catch(()=>{}).then(async()=>{
    await writeFile(file+'.tmp',snapshot)
    await rename(file+'.tmp',file)
  })
  await pendingWrite
  return data
}
const bookings=[],messages=[]
// O simulador mantém agendamentos e respectivos arquivos somente durante a sessão.
const receiptFiles=new Map()
const memoryStorage={
  async put(path,data){
    if(receiptFiles.has(path)) throw Error('Este comprovante já foi enviado.')
    receiptFiles.set(path,data)
  },
  async get(path){return receiptFiles.get(path)},
  async remove(path){receiptFiles.delete(path)}
}
const chatKey=randomUUID()
const receipts=receiptStore(memoryStorage,chatKey)
const history=chatLog(memoryStorage,chatKey)
const db = {
  busyDates:(start,end='9999-12-31')=>bookings.filter(b=>b.day>=start && b.day<=end && ['confirmed','blocked'].includes(b.status)).map(b=>b.day),
  createBooking(data){
    const rows=Array.isArray(data)?data:[data]
    if(rows.some(row=>this.busyDates(row.day,row.day).length)) throw Error('Data ocupada.')
    for(const row of rows) bookings.unshift({id:randomUUID(),status:'pending',created_at:new Date().toISOString(),...row})
    return {}
  },
  inbox:()=>bookings.map(({access_hash,...item})=>({...item,photo_messages:messages.filter(m=>m.booking_id===item.id).slice(-1)})),
  getBooking:filter=>bookings.find(b=>Object.entries(filter).every(([key,value])=>b[key]===value)),
  saveIdentity(item,identity,noticeVersion){
    if(item.status!=='confirmed') throw Error('O pedido mudou.')
    Object.assign(item,{contractor_identity:protectIdentity(identity,chatKey,item.id),
      contractor_identity_at:new Date(Math.max(Date.now(),(Date.parse(item.contractor_identity_at)||0)+1)).toISOString(),contractor_notice_version:noticeVersion})
  },
  readIdentity:item=>item.contractor_identity?openIdentity(item.contractor_identity,chatKey,item.id):null,
  updateContract(item,patch,accepted=false){
    const current=bookings.find(b=>b.id===item.id)
    if(!current || current.status!=='pending' || current.quote?.id!==item.quote?.id || (accepted&&!current.rules_accepted_at))
      throw Error('O orçamento ou pedido mudou. Atualize a conversa.')
    if(patch.status==='confirmed' && this.busyDates(item.day,item.day).length) throw Error('Data ocupada.')
    Object.assign(current,patch)
  },
  updateBooking(item,status){
    if(status==='confirmed' && this.busyDates(item.day,item.day).length) throw Error('Data ocupada.')
    item.status=status
  },
  unblock:id=>{const i=bookings.findIndex(b=>b.id===id && b.status==='blocked');if(i>=0) bookings.splice(i,1)},
  receipts,
  messages:(id,after)=>Promise.all(messages.filter(m=>m.booking_id===id && (!after || BigInt(m.id)>BigInt(after))).map(m=>history.read(m))),
  receiptMessage(id,messageId){
    const row=messages.find(m=>m.booking_id===id && m.id===messageId)
    if(row) return history.read(row)
  },
  addMessage:row=>history.write(row,msg=>{
    const booking=bookings.find(b=>b.id===msg.booking_id)
    if(!booking || !['pending','confirmed'].includes(booking.status))
      throw Object.assign(Error('Pedido encerrado.'),{rejected:true})
    messages.push({...msg,id:String(messages.length+1),created_at:new Date().toISOString()})
  }),
  all:()=>albums,
  curated:()=>collection,
  portfolioEdits:()=>edits,
  async savePortfolioOrder(rows) {
    const keys=new Set(rows.map(row=>row.page_key))
    edits.splice(0,edits.length,...edits.filter(e=>!keys.has(e.page_key)),...rows)
    await saveEdits()
  },
  portfolioAssets:()=>assets,
  async registerPortfolioAsset(path) {
    if(!assets.some(a=>a.path===path)) assets.push({path})
    await writeFile(assetsFile,JSON.stringify(assets))
  },
  async savePortfolioEdit(edit){
    const index=edits.findIndex(e=>e.page_key===edit.page_key)
    if(index<0) edits.push(edit)
    else edits[index]=edit
    await saveEdits()
  },
  async removePortfolioEdit(key){
    const index=edits.findIndex(e=>e.page_key===key)
    if(index>=0) edits.splice(index,1)
    await saveEdits()
  },
  login:()=>({token}),
  requestLoginCode:()=>{throw Error('Use a demonstração local.')},
  verifyLoginCode:()=>{throw Error('Use a demonstração local.')},
  sendEmail:()=>{throw Error('E-mail indisponível na demonstração.')},
  verifyEmail:()=>({connected:false,notice:'A conexão com a Zoho está disponível em produção.'}),
  requireOwner(value){if (value!==token) throw new Error('Entre novamente no painel.')},
  create(data){albums.unshift(data);return save(data)},
  savePhotoOrder(item,photos){
    if(item.deleting_at || item.photos.length!==photos.length) throw Error('Galeria alterada. Atualize a página.')
    item.photos=photos
    return save({})
  },
  update(id,data){
    const item=albums.find(a=>a.id===id)
    if(!item || item.deleting_at) throw new Error('Galeria indisponível.')
    return save(Object.assign(item,data))
  },
  beginDelete(id){
    const item=albums.find(a=>a.id===id)
    if(!item) throw new Error('Galeria indisponível.')
    if(!item.deleting_at) Object.assign(item,{deleting_at:new Date().toISOString(),published:false,code:randomUUID()})
    return save({})
  },
  async purgeFiles(id){
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) throw new Error('Galeria inválida.')
    await rm(dir+'/'+id,{recursive:true,force:true})
  },
  finishDelete(id){
    const index=albums.findIndex(a=>a.id===id && a.deleting_at)
    if(index<0) throw new Error('Galeria indisponível.')
    albums.splice(index,1)
    return save({})
  },
  findArchive:code=>{
    const item=albums.find(a=>a.code===code)
    if(!item) return
    const finals=new Map((item.finals||[]).map(p=>[p.source_path,p]))
    const files=item.mode==='selection' ? item.photos.filter(p=>item.selected.includes(p.path)).map(p=>finals.get(p.path)).filter(Boolean) : item.photos
    return {...item,gallery_photos:files}
  },
  openOriginal:path=>{
    if(!/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpeg|png|webp)$/i.test(path)) throw new Error('Arquivo inválido.')
    return createReadStream(dir+'/'+path)
  },
  append(item,photo){
    if(item.confirmed_at || item.delivered || item.deleting_at) throw new Error('Galeria encerrada.')
    item.photos.push(photo);return save(item)
  },
  saveSelection(item,selected){
    if(item.confirmed_at || item.delivered || item.deleting_at || item.mode!=='selection') throw new Error('Seleção encerrada.')
    item.selected=selected;return save({selected})
  },
  confirmSelection(id,expected){
    const item=albums.find(a=>a.id===id)
    if(!item || item.confirmed_at || item.deleting_at || item.mode!=='selection' ||
      JSON.stringify([...item.selected].sort())!==JSON.stringify([...expected].sort())) throw new Error('Seleção alterada.')
    item.confirmed_at=new Date().toISOString();return save({})
  },
  attachFinal(id,source,path,name){
    const item=albums.find(a=>a.id===id)
    if(!item?.confirmed_at || item.delivered || item.deleting_at || !item.selected.includes(source)) throw new Error('Foto indisponível.')
    item.finals ||= []
    item.finals=item.finals.filter(p=>p.source_path!==source)
    item.finals.push({source_path:source,path,name});return save({})
  },
  upload(path){temporary.set(path,true);return {url:'/file/'+path,method:'PUT'}},
  async signedPaths(paths) {
    const found=new Map()
    for(const path of paths) {
      try {await access(dir+'/'+path);found.set(path,'/file/'+path)} catch {}
    }
    return found
  },
  async displayAvailable(path) {
    const found=[]
    for(const [key,suffix] of Object.entries(displaySuffix)) {
      try {await access(dir+'/'+path+suffix);found.push(key)} catch {}
    }
    return found
  },
  sign:path=>'/file/'+path
}
const mime={html:'text/html',css:'text/css',js:'text/javascript',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',svg:'image/svg+xml',ico:'image/x-icon'}
http.createServer(async(req,res)=>{
  const pathname=new URL(req.url,'http://127.0.0.1:'+port).pathname
  const path=pathname==='/'?'index.html':pathname.slice(1)
  try {
    if(req.headers.host!=='127.0.0.1:'+port) return res.writeHead(403).end()
    if(path==='api/archive') return await serveArchive(req,res,db)
    if(path==='api/gallery' && req.method==='POST' && req.headers['content-type']==='application/json'){
      let body=''
      for await(const chunk of req) body+=chunk
      res.setHeader('Cache-Control','private, no-store')
      const input=JSON.parse(body)
      const result=await handle(db,input,req.headers.authorization?.slice(7),acceptanceRequestContext(req))
      const payload=structuredClone(result)
      const photos=[...(Array.isArray(payload)?payload:[payload]).flatMap(album=>[...(album?.photos||[]),...(album?.finals||[])]),
        ...(payload?.pages||[]).flatMap(page=>page.photos||[])]
      for(const photo of photos) if(photo.path) {
        const available=await db.displayAvailable(photo.path)
        let preview
        try {await access(dir+'/'+photo.path+'.preview.jpg');preview=db.sign(photo.path+'.preview.jpg')} catch {}
        const editorPreview=['portfolioEditor','previewPortfolioPhoto','attachPortfolioUpload'].includes(input.action)
        const src=preview || (available.includes('medium')?db.sign(photo.path+displaySuffix.medium):null) ||
          (available.includes('small')?db.sign(photo.path+displaySuffix.small):null) || (editorPreview?db.sign(photo.path):null)
        if(src) photo.src=src
        if(available.includes('small') || available.includes('medium')) {
          photo.variants=preview?{medium:preview}:{}
          for(const key of available.filter(key=>key!=='full')) photo.variants[key]=db.sign(photo.path+displaySuffix[key])
        }
        delete photo.original
      }
      res.setHeader('Content-Type','application/json')
      return res.end(JSON.stringify(payload))
    }
    if(/^file\/(?:[a-f0-9-]{36}|portfolio)\/[a-f0-9-]{36}\.(jpeg|png|webp)(\.(preview\.jpg|small\.webp|medium\.webp|display\.webp))?$/.test(path)){
      const name=path.slice(5)
      if(req.method==='PUT' && temporary.delete(name)){
        await mkdir(dir+'/'+name.split('/')[0],{recursive:true})
        await writeFile(dir+'/'+name,req)
        return res.end('{}')
      }
      res.setHeader('Content-Type',mime[path.split('.').pop()])
      return res.end(await readFile(dir+'/'+name))
    }
    if(!/^(?:[a-z-]+\.(html|css|js|svg|ico|png)|fotos\/[a-z]+\.(jpg|webp)|fotos\/responsivas\/[a-z]+-(640|1280)\.webp)$/.test(path)) return res.writeHead(404).end()
    res.setHeader('Content-Type',mime[path.split('.').pop()])
    res.end(await readFile('public/'+path))
  }catch(error){
    if(error.code==='ENOENT') return res.writeHead(404).end()
    const response=apiErrorResponse(error)
    res.writeHead(response.status,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(response.body))
  }
}).listen(port,'127.0.0.1',()=>{
  const url='http://127.0.0.1:'+port
  console.log(url)
  if(process.argv.includes('--open')) execFile('explorer.exe',[url])
})
export {dir}
