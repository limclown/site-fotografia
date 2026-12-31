import test from 'node:test'
import assert from 'node:assert/strict'
import {handle} from '../lib/gallery.js'

const album = {
  id:'id', title:'Galeria', category:'Retratos', code:'cliente', published:false,
  delivered:false, photos:[{name:'original.jpg',path:'foto'}], selected:[]
}
function fixture() {
  const item=structuredClone(album)
  return {
    all:()=>[item],
    curated:()=>[],
    requireOwner(token){if (token!=='owner') throw new Error('Acesso negado')},
    update(id,changes){return Object.assign(item,changes)},
    saveSelection(gallery,selected){gallery.selected=selected;return {selected}},
    sign:path=>path
  }
}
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
  const db=fixture()
  const client={code:'cliente',action:'select',photos:['foto','foto']}
  const download={code:'cliente',action:'download',path:'foto'}
  await assert.rejects(handle(db,download))
  await assert.rejects(handle(db,{...client,photos:['outra']}))
  await handle(db,client)
  assert.deepEqual((await handle(db,{code:'cliente',action:'open'})).selected,['foto'])
  await handle(db,{action:'settings',id:'id',delivered:true,published:false},'owner')
  assert.equal(await handle(db,download),'foto')
  await assert.rejects(handle(db,client))
  await handle(db,{action:'rotate',id:'id'},'owner')
  await assert.rejects(handle(db,download))
  await assert.rejects(handle(db,{code:'cliente',action:'open'}))
})
