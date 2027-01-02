import test from 'node:test'
import assert from 'node:assert/strict'
import {handle} from '../lib/gallery.js'

const album = {
  id:'id', title:'Galeria', category:'Retratos', code:'cliente', published:false,
  mode:'delivery',delivered:false, photos:[{name:'original.jpg',path:'foto'}], selected:[],finals:[]
}
function fixture(mode='delivery') {
  const item=structuredClone(album)
  item.mode=mode
  return {
    all:()=>[item],
    curated:()=>[],
    portfolioEdits:()=>[],
    portfolioAssets:()=>[],
    requireOwner(token){if (token!=='owner') throw new Error('Acesso negado')},
    update(id,changes){return Object.assign(item,changes)},
    savePhotoOrder(gallery,photos){gallery.photos=photos},
    saveSelection(gallery,selected){gallery.selected=selected;return {selected}},
    confirmSelection(id,selected){assert.deepEqual(selected,item.selected);item.confirmed_at='agora'},
    attachFinal(id,source,path,name){
      item.finals=item.finals.filter(p=>p.source_path!==source)
      item.finals.push({source_path:source,path,name})
    },
    sign:path=>path
  }
}
test('Só o fotógrafo pode salvar uma permutação completa da galeria atual',async()=>{
  const db=fixture()
  const item=db.all()[0]
  item.photos.push({path:'outra',name:'segunda.jpg'})
  const input={action:'orderGalleryPhotos',id:item.id,previous:['foto','outra'],photos:['outra','foto']}
  await assert.rejects(handle(db,{action:'galleryEditor',id:item.id},'cliente'),/Acesso negado/)
  await assert.rejects(handle(db,input,'cliente'),/Acesso negado/)
  for(const photos of [['foto'],['foto','foto'],['outra','externa'],['foto','outra','externa']]) {
    await assert.rejects(handle(db,{...input,photos},'owner'),/uma única vez/)
  }
  await handle(db,input,'owner')
  assert.deepEqual(item.photos.map(photo=>photo.name),['segunda.jpg','original.jpg'])
  await assert.rejects(handle(db,input,'owner'),/galeria mudou/)
  item.deleting_at='agora'
  await assert.rejects(handle(db,{action:'galleryEditor',id:item.id},'owner'),/indisponível/)
})

test('A ordem salva mantém a seleção, as finais correspondentes e a numeração da entrega',async()=>{
  const db=fixture('selection')
  const item=db.all()[0]
  item.photos.push({path:'b'},{path:'c'})
  item.selected=['foto','c']
  item.finals=[{source_path:'foto',path:'final-a'},{source_path:'c',path:'final-c'}]
  const input={action:'orderGalleryPhotos',id:item.id,previous:['foto','b','c'],photos:['c','b','foto']}
  await handle(db,input,'owner')
  const open=()=>handle(db,{action:'open',code:item.code})
  assert.deepEqual((await open()).photos.map(photo=>photo.path),input.photos)
  assert.deepEqual((await open()).selected,['foto','c'])
  item.confirmed_at='agora'
  item.delivered=true
  assert.deepEqual((await open()).photos.map(photo=>photo.path),['final-c','final-a'])
  await handle(db,{...input,previous:input.photos,photos:input.previous},'owner')
  assert.deepEqual((await open()).photos.map(photo=>photo.path),['final-a','final-c'])
})

test('O portfólio respeita a publicação e omite link e seleção',async()=>{
  const db=fixture()
  assert.deepEqual(await handle(db,{action:'portfolio'}),[])
  const publish={action:'settings',id:'id',published:true,delivered:false}
  await assert.rejects(handle(db,publish))
  await handle(db,publish,'owner')
  const [entry]=await handle(db,{action:'portfolio'})
  assert.deepEqual(entry.photos,[{path:'foto'}])
  assert.equal(entry.code,undefined)
  assert.equal(entry.selected,undefined)
})

test('O acervo público acompanha as galerias publicadas sem expor dados privados',async()=>{
  const db=fixture()
  db.curated=()=>[{title:'Acervo',category:'Música',photos:[{src:'fotos/guitarra.jpg'}]}]
  await handle(db,{action:'settings',id:'id',published:true,delivered:false},'owner')
  const result=await handle(db,{action:'catalog'})
  assert.equal(result.length,2)
  assert.equal(result[0].photos[0].src,'fotos/guitarra.jpg')
  assert.deepEqual(result[1].photos,[{path:'foto'}])
  assert.equal(result[1].code,undefined)
  assert.equal(result[1].selected,undefined)
})
test('A seleção só aceita fotos da galeria e o fotógrafo controla a entrega',async()=>{
  const db=fixture('selection')
  const client={code:'cliente',action:'select',photos:['foto','foto']}
  const download={code:'cliente',action:'download',path:'foto'}
  await assert.rejects(handle(db,download))
  await assert.rejects(handle(db,{...client,photos:['outra']}))
  await handle(db,client)
  assert.deepEqual((await handle(db,{code:'cliente',action:'open'})).selected,['foto'])
  await assert.rejects(handle(db,{action:'settings',id:'id',delivered:true,published:false},'owner'))
  await handle(db,{action:'confirmSelection',id:'id',selected:['foto']},'owner')
  assert.equal((await handle(db,{code:'cliente',action:'open'})).preparing,true)
  await assert.rejects(handle(db,client))
  await handle(db,{action:'useOriginal',id:'id',source:'foto'},'owner')
  await handle(db,{action:'settings',id:'id',delivered:true,published:false},'owner')
  const delivery=await handle(db,{code:'cliente',action:'open'})
  assert.equal(delivery.delivered,true)
  assert.deepEqual(delivery.photos,[{path:'foto',original:true}])
  assert.equal(await handle(db,download),'foto')
  await assert.rejects(handle(db,client))
  await handle(db,{action:'rotate',id:'id'},'owner')
  await assert.rejects(handle(db,download))
  await assert.rejects(handle(db,{code:'cliente',action:'open'}))
})

test('Entrega direta não expõe fotos antes da liberação e não aceita seleção',async()=>{
  const db=fixture('delivery')
  assert.equal((await handle(db,{action:'open',code:'cliente'})).preparing,true)
  await assert.rejects(handle(db,{action:'select',code:'cliente',photos:['foto']}))
  await handle(db,{action:'settings',id:'id',published:false,delivered:true},'owner')
  assert.deepEqual((await handle(db,{action:'open',code:'cliente'})).photos,[{path:'foto',original:true}])
})

test('Somente o fotógrafo pode renomear e apagar uma galeria',async()=>{
  const db=fixture()
  await assert.rejects(handle(db,{action:'rename',id:'id',title:'Novo'}))
  await assert.rejects(handle(db,{action:'rename',id:'id',title:'  '},'owner'))
  assert.deepEqual(await handle(db,{action:'rename',id:'id',title:' Novo '},'owner'),{title:'Novo'})
  await assert.rejects(handle(db,{action:'rename',id:'id',title:'Novo',category:'   '},'owner'))
  assert.deepEqual(await handle(db,{action:'rename',id:'id',title:'Portfólio',category:' Recap 2026 '},'owner'),
    {title:'Portfólio',category:'Recap 2026'})
  assert.equal(db.all()[0].category,'Recap 2026')
  const item=db.all()[0]
  let attempts=0,finished=false
  db.beginDelete=()=>{item.deleting_at='agora';item.published=false;item.code='revogado'}
  db.purgeFiles=()=>{if(!attempts++) throw new Error('Falha no armazenamento')}
  db.finishDelete=()=>{finished=true}
  await assert.rejects(handle(db,{action:'delete',id:'id'}))
  assert.equal(item.deleting_at,undefined)
  await assert.rejects(handle(db,{action:'delete',id:'id'},'owner'),/não terminou/)
  await assert.rejects(handle(db,{action:'open',code:'cliente'}))
  await assert.rejects(handle(db,{action:'rename',id:'id',title:'Outro'},'owner'))
  assert.deepEqual(await handle(db,{action:'delete',id:'id'},'owner'),{deleted:true})
  assert.equal(finished,true)
})
