import {Readable} from 'node:stream'
import {pipeline} from 'node:stream/promises'
import {createDeflateRaw} from 'node:zlib'
import {publicPhotoName} from './photo-names.js'

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const limit=0xffffffff
const crcTable=Uint32Array.from({length:256},(_,i)=>{
  let n=i
  for(let j=0;j<8;j++) n=n&1 ? 0xedb88320^(n>>>1) : n>>>1
  return n>>>0
})
function crcUpdate(crc,chunk) {
  for(const byte of chunk) crc=crcTable[(crc^byte)&255]^(crc>>>8)
  return crc>>>0
}
function safeName(name) {
  return String(name||'foto').split(/[\\/]/).pop().replace(/[\x00-\x1f<>:"|?*]/g,'_').replace(/[. ]+$/,'') || 'foto'
}
function uniqueName(name,used) {
  const clean=safeName(name)
  const dot=clean.lastIndexOf('.')
  const stem=dot>0?clean.slice(0,dot):clean
  const ext=dot>0?clean.slice(dot):''
  let result=clean
  for(let n=2;used.has(result.toLowerCase());n++) result=stem+' ('+n+')'+ext
  used.add(result.toLowerCase())
  return Buffer.from(result,'utf8')
}
function localHeader(name,time,date) {
  const b=Buffer.alloc(30+name.length)
  b.writeUInt32LE(0x04034b50,0);b.writeUInt16LE(20,4);b.writeUInt16LE(0x808,6)
  b.writeUInt16LE(8,8);b.writeUInt16LE(time,10);b.writeUInt16LE(date,12)
  b.writeUInt16LE(name.length,26);name.copy(b,30)
  return b
}
function centralHeader(entry) {
  const large=entry.offset>=limit
  const extra=Buffer.alloc(large?12:0)
  if(large){extra.writeUInt16LE(1,0);extra.writeUInt16LE(8,2);extra.writeBigUInt64LE(BigInt(entry.offset),4)}
  const b=Buffer.alloc(46+entry.name.length+extra.length)
  b.writeUInt32LE(0x02014b50,0);b.writeUInt16LE(45,4);b.writeUInt16LE(large?45:20,6)
  b.writeUInt16LE(0x808,8);b.writeUInt16LE(8,10);b.writeUInt16LE(entry.time,12);b.writeUInt16LE(entry.date,14)
  b.writeUInt32LE(entry.crc,16);b.writeUInt32LE(entry.compressed,20);b.writeUInt32LE(entry.size,24)
  b.writeUInt16LE(entry.name.length,28);b.writeUInt16LE(extra.length,30)
  b.writeUInt32LE(large?limit:entry.offset,42);entry.name.copy(b,46);extra.copy(b,46+entry.name.length)
  return b
}
function endRecords(count,size,offset) {
  const records=[]
  if(count>=65535 || size>=limit || offset>=limit) {
    const z=Buffer.alloc(56)
    z.writeUInt32LE(0x06064b50,0);z.writeBigUInt64LE(44n,4);z.writeUInt16LE(45,12);z.writeUInt16LE(45,14)
    z.writeBigUInt64LE(BigInt(count),24);z.writeBigUInt64LE(BigInt(count),32)
    z.writeBigUInt64LE(BigInt(size),40);z.writeBigUInt64LE(BigInt(offset),48)
    const locator=Buffer.alloc(20)
    locator.writeUInt32LE(0x07064b50,0);locator.writeBigUInt64LE(BigInt(offset+size),8);locator.writeUInt32LE(1,16)
    records.push(z,locator)
  }
  const end=Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(Math.min(count,65535),8);end.writeUInt16LE(Math.min(count,65535),10)
  end.writeUInt32LE(Math.min(size,limit),12);end.writeUInt32LE(Math.min(offset,limit),16)
  return [...records,end]
}

// Produz ZIP com deflate e descritores de dados, sem guardar os originais em memória.
export async function* zipFiles(files,open) {
  const entries=[],used=new Set()
  let offset=0
  const now=new Date(),year=Math.max(1980,Math.min(2107,now.getUTCFullYear()))
  const time=(now.getUTCHours()<<11)|(now.getUTCMinutes()<<5)|(now.getUTCSeconds()>>1)
  const date=((year-1980)<<9)|((now.getUTCMonth()+1)<<5)|now.getUTCDate()
  for(const file of files) {
    const input=await open(file)
    const entry={name:uniqueName(file.name,used),offset,time,date,size:0,compressed:0}
    if(entry.name.length>65535) throw new Error('Nome de arquivo muito longo.')
    const header=localHeader(entry.name,time,date)
    offset+=header.length;yield header
    let crc=0xffffffff
    const source=Readable.from((async function*(){
      for await(const part of input) {
        const chunk=Buffer.from(part)
        entry.size+=chunk.length
        if(entry.size>=limit) throw new Error('Arquivo individual muito grande para o ZIP.')
        crc=crcUpdate(crc,chunk)
        yield chunk
      }
    })())
    const deflater=createDeflateRaw({level:3})
    const pump=pipeline(source,deflater)
    pump.catch(()=>{})
    try {
      for await(const chunk of deflater) {
        entry.compressed+=chunk.length
        if(entry.compressed>=limit) throw new Error('Arquivo individual muito grande para o ZIP.')
        offset+=chunk.length;yield chunk
      }
      await pump
    } finally {
      source.destroy();deflater.destroy()
      await pump.catch(()=>{})
    }
    entry.crc=(crc^0xffffffff)>>>0
    const descriptor=Buffer.alloc(16)
    descriptor.writeUInt32LE(0x08074b50,0);descriptor.writeUInt32LE(entry.crc,4)
    descriptor.writeUInt32LE(entry.compressed,8);descriptor.writeUInt32LE(entry.size,12)
    offset+=descriptor.length;yield descriptor
    entries.push(entry)
  }
  const centralOffset=offset
  for(const entry of entries) {
    const header=centralHeader(entry)
    offset+=header.length;yield header
  }
  for(const record of endRecords(entries.length,offset-centralOffset,centralOffset)) yield record
}

async function readCode(req) {
  if(req.body && typeof req.body==='object') return req.body.code
  if(typeof req.body==='string') return new URLSearchParams(req.body).get('code')
  let body=''
  for await(const chunk of req) {
    body+=chunk
    if(body.length>1024) throw new Error('Pedido inválido.')
  }
  return new URLSearchParams(body).get('code')
}
export async function serveArchive(req,res,{findArchive,openOriginal}) {
  res.setHeader('Cache-Control','private, no-store')
  if(req.method!=='POST') {res.writeHead(405).end();return}
  const abort=new AbortController()
  res.on('close',()=>abort.abort())
  try {
    const code=await readCode(req)
    if(typeof code!=='string' || !uuid.test(code)) {res.writeHead(400).end('Código inválido.');return}
    const gallery=await findArchive(code)
    if(!gallery?.delivered || gallery.deleting_at || !gallery.gallery_photos?.length) {
      res.writeHead(403).end('Download indisponível.');return
    }
    const files=gallery.gallery_photos.map(({path},index)=>({path,name:publicPhotoName(path,index)}))
    const first=await openOriginal(files[0].path,abort.signal)
    const filename=safeName(gallery.title).slice(0,100)+'.zip'
    res.setHeader('Content-Type','application/zip')
    const encoded=encodeURIComponent(filename).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase())
    res.setHeader('Content-Disposition',"attachment; filename=galeria.zip; filename*=UTF-8''"+encoded)
    let initial=true
    await pipeline(Readable.from(zipFiles(files,async ({path})=>{
      if(initial){initial=false;return first}
      return openOriginal(path,abort.signal)
    })),res)
  } catch {
    if(!res.headersSent && !res.destroyed) res.writeHead(500).end('Não foi possível preparar o ZIP.')
    else res.destroy()
  } finally {abort.abort()}
}
