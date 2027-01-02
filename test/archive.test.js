import test from 'node:test'
import assert from 'node:assert/strict'
import {Readable} from 'node:stream'
import {inflateRawSync} from 'node:zlib'
import {zipFiles,serveArchive} from '../lib/archive.js'
import http from 'node:http'

test('ZIP transmite originais comprimidos, com nomes únicos e seguros',async()=>{
  const files=[{name:'../ação.jpg',data:Buffer.from('123456789')},{name:'ação.jpg',data:Buffer.from('segunda foto')}]
  const chunks=[]
  for await(const chunk of zipFiles(files,file=>Readable.from([file.data]))) chunks.push(chunk)
  const zip=Buffer.concat(chunks)
  const end=zip.length-22
  assert.equal(zip.readUInt32LE(end),0x06054b50)
  assert.equal(zip.readUInt16LE(end+10),2)
  let central=zip.readUInt32LE(end+16)
  for(let i=0;i<files.length;i++){
    assert.equal(zip.readUInt32LE(central),0x02014b50)
    const compressed=zip.readUInt32LE(central+20),nameLength=zip.readUInt16LE(central+28)
    const name=zip.subarray(central+46,central+46+nameLength).toString()
    assert.equal(name,i?'ação (2).jpg':'ação.jpg')
    const local=zip.readUInt32LE(central+42)
    const start=local+30+zip.readUInt16LE(local+26)+zip.readUInt16LE(local+28)
    assert.deepEqual(inflateRawSync(zip.subarray(start,start+compressed)),files[i].data)
    if(!i) assert.equal(zip.readUInt32LE(central+16),0xcbf43926)
    central+=46+nameLength+zip.readUInt16LE(central+30)+zip.readUInt16LE(central+32)
  }
})

test('Download ZIP exige link válido e entrega liberada',async()=>{
  const code='00000000-0000-4000-8000-000000000001'
  let delivered=false
  const opened=[]
  const server=http.createServer((req,res)=>serveArchive(req,res,{
    findArchive:()=>({title:'Teste',delivered,gallery_photos:[{path:'b.jpg'},{path:'a.jpg'}]}),
    openOriginal:path=>{
      opened.push(path)
      return Readable.from([Buffer.from('original')])
    }
  }))
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  try{
    const url='http://127.0.0.1:'+server.address().port
    const send=code=>fetch(url,{method:'POST',body:new URLSearchParams({code})})
    assert.equal((await send('inválido')).status,400)
    assert.equal((await send(code)).status,403)
    delivered=true
    const response=await send(code)
    assert.equal(response.status,200)
    assert.match(response.headers.get('content-type'),/application\/zip/)
    const zip=Buffer.from(await response.arrayBuffer())
    assert.deepEqual(opened,['b.jpg','a.jpg'])
    assert.equal(zip.readUInt16LE(zip.length-12),2)
    assert.equal(zip.readUInt32LE(0),0x04034b50)
    const nameLength=zip.readUInt16LE(26)
    assert.equal(zip.subarray(30,30+nameLength).toString(),'foto-001.jpg')
  }finally{await new Promise(resolve=>server.close(resolve))}
})
