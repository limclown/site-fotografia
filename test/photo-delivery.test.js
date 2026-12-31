import test from 'node:test'
import assert from 'node:assert/strict'
import {stat} from 'node:fs/promises'
import {choosePhotoSource,staticPhotoVariants} from '../public/photo-delivery.js'
import {staticPhotos} from '../public/photo-manifest.js'
import {handle} from '../lib/gallery.js'
import {publicPhotoName} from '../lib/photo-names.js'
import {db} from '../lib/supabase.js'

const photo={src:'preview',variants:{small:'small',medium:'medium',full:'original'}}
test('A exibição adapta a qualidade à conexão e ao tamanho',()=>{
  assert.equal(choosePhotoSource(photo,{view:'viewer',width:2400,dpr:2,connection:{effectiveType:'4g',downlink:10,rtt:50}}),'medium')
  assert.equal(choosePhotoSource(photo,{view:'hero',width:1800,connection:{effectiveType:'4g'}}),'medium')
  assert.equal(choosePhotoSource(photo,{view:'viewer',connection:{effectiveType:'2g'}}),'small')
  assert.equal(choosePhotoSource(photo,{view:'viewer',width:1200,connection:{effectiveType:'3g'}}),'small')
  assert.equal(choosePhotoSource(photo,{view:'hero',connection:{saveData:true}}),'small')
  assert.equal(choosePhotoSource(photo,{view:'viewer',width:1200,quality:'economy'}),'small')
  assert.equal(choosePhotoSource(photo,{view:'viewer',width:1200,connection:{downlink:0.5}}),'small')
  assert.equal(choosePhotoSource(photo,{view:'viewer',width:1200,connection:{rtt:700}}),'small')
  assert.equal(choosePhotoSource(photo,{view:'grid',width:250,dpr:2}),'small')
  assert.equal(choosePhotoSource(photo,{view:'grid',width:500,dpr:2}),'medium')
  assert.equal(choosePhotoSource(photo,{view:'viewer'}),'medium')
  assert.equal(choosePhotoSource(photo,{view:'thumb',width:1000}),'small')
  assert.equal(choosePhotoSource({src:'antiga'},{view:'viewer'}),'antiga')
  assert.equal(choosePhotoSource({src:'preview',variants:{small:'small',full:'original'}},{view:'viewer',width:1800}),'small')
})
test('As variantes públicas existem e não excedem o tamanho da origem',async()=>{
  for(const [src,variants] of Object.entries(staticPhotos)) {
    assert.deepEqual(staticPhotoVariants(src),variants)
    const original=await stat('public/'+src)
    for(const path of Object.values(variants)) assert.ok((await stat('public/'+path)).size<=original.size)
  }
  assert.equal(staticPhotoVariants('https://example.com/foto.jpg'),undefined)
})
test('As prévias não assinam originais nem versões de resolução completa',async()=>{
  const calls=[],photo={path:'galeria/foto.jpeg',original:true}
  const signer={async signedPaths(paths){calls.push(...paths);return new Map(paths.map(p=>[p,'url:'+p]))}}
  await db.signPreviews.call(signer,[{photos:[photo]}])
  assert.deepEqual(calls,['galeria/foto.jpeg.preview.jpg','galeria/foto.jpeg.small.webp','galeria/foto.jpeg.medium.webp'])
  assert.equal(photo.variants.full,undefined)
  assert.equal(photo.original,undefined)
})
test('Variantes de upload exigem acesso do fotógrafo e nomes permitidos',async()=>{
  const item={id:'00000000-0000-0000-0000-000000000001',photos:[],selected:[]}
  const db={all:()=>[item],requireOwner:token=>{if(token!=='owner') throw Error('Acesso negado')},upload:path=>({url:path})}
  const input={action:'prepare',id:item.id,type:'image/jpeg',variants:['small','medium','full']}
  await assert.rejects(handle(db,input))
  await assert.rejects(handle(db,{...input,variants:['../../original']},'owner'))
  const result=await handle(db,input,'owner')
  assert.equal(result.variants.small.url,result.path+'.small.webp')
  assert.equal(result.variants.medium.url,result.path+'.medium.webp')
  assert.equal(result.variants.full.url,result.path+'.display.webp')
})
test('A entrega usa nomes numerados e preserva o formato',()=>{
  assert.equal(publicPhotoName('pasta/arquivo.jpeg',0),'foto-001.jpg')
  assert.equal(publicPhotoName('pasta/arquivo.PNG',11),'foto-012.png')
  assert.equal(publicPhotoName('pasta/arquivo.webp',999),'foto-1000.webp')
})
