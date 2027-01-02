import test from 'node:test'
import assert from 'node:assert/strict'
import {buildPortfolio,publicPortfolio,preparePortfolioEdit,orderPages} from '../lib/portfolio.js'
import {handle} from '../lib/gallery.js'

const curated=[{slug:'musica',title:'Música',category:'Show',position:0,photos:[{src:'fotos/guitarra.jpg',alt:'Palco'}]}]
const galleries=[{id:'publicada',title:'Retratos',category:'Retrato',published:true,photos:[{path:'pasta/foto.jpeg',name:'secreto.jpg'}]},
  {id:'privada',title:'Privada',category:'Teste',published:false,photos:[{path:'privada/segredo.jpeg'}]}]
const photos=g=>g.photos
const draft={title:'Nova página',category:'Show',description:'Descrição',position:2,hidden:false,
  photos:[{ref:'pasta/foto.jpeg',alt:'Retrato'}]}

test('A ordem das pastas preserva edições e acompanha novas fotos na galeria de origem',()=>{
  const initial=buildPortfolio(curated,galleries,[],photos)
  const custom=preparePortfolioEdit(draft,initial,[])
  const all=buildPortfolio(curated,galleries,[custom],photos)
  const keys=all.pages.map(p=>p.key).reverse()
  assert.throws(()=>orderPages([keys[0],keys[0],keys[2]],all,[custom]))
  assert.throws(()=>orderPages(keys.slice(1),all,[custom]))
  const edits=orderPages(keys,all,[custom])
  const changed=structuredClone(galleries)
  changed[0].photos.push({path:'pasta/retrato.jpeg'})
  const result=publicPortfolio(buildPortfolio(curated,changed,edits,photos).pages)
  assert.deepEqual(result.map(p=>p.id),keys)
  assert.equal(result.find(p=>p.id===custom.page_key).description,draft.description)
  assert.equal(result.find(p=>p.id==='gallery:publicada').photos.length,2)
})
test('Editor ordena, oculta e reutiliza somente fotos publicadas',()=>{
  const initial=buildPortfolio(curated,galleries,[],photos)
  assert.deepEqual(initial.pool.map(p=>p.ref),['fotos/guitarra.jpg','pasta/foto.jpeg'])
  const custom=preparePortfolioEdit(draft,initial,[])
  const hidden=preparePortfolioEdit({...draft,key:'curated:musica',hidden:true,position:0},initial,[])
  const changed=buildPortfolio(curated,galleries,[custom,hidden],photos)
  const visible=publicPortfolio(changed.pages)
  assert.equal(visible.some(p=>p.id==='curated:musica'),false)
  assert.deepEqual(visible.find(p=>p.id===custom.page_key).photos,[{path:'pasta/foto.jpeg',alt:'Retrato'}])
  assert.equal(JSON.stringify(visible).includes('secreto.jpg'),false)
  const unpublished=buildPortfolio(curated,galleries.map(g=>({...g,published:false})),[custom],photos)
  assert.equal(publicPortfolio(unpublished.pages).some(p=>p.id===custom.page_key),false)
  assert.throws(()=>preparePortfolioEdit({...draft,photos:[{ref:'privada/segredo.jpeg',alt:''}]},initial,[]))
  assert.throws(()=>preparePortfolioEdit({...draft,photos:[...draft.photos,...draft.photos]},initial,[]))
})
test('A capa escolhida aparece primeiro e as demais mantêm a sequência',()=>{
  const initial=buildPortfolio(curated,galleries,[],photos)
  const first={ref:curated[0].photos[0].src,alt:'Palco'}
  const cover={...draft.photos[0],cover:true}
  function publish(entries) {
    const edit=preparePortfolioEdit({...draft,photos:entries},initial,[])
    const updated=buildPortfolio(curated,galleries,[edit],photos)
    return publicPortfolio(updated.pages).find(p=>p.id===edit.page_key)
  }
  const album=publish([first,cover])
  assert.equal(album.coverIndex,0)
  assert.equal(album.photos[0].path,cover.ref)
  assert.equal(album.photos[1].src,first.ref)
  assert.equal(publish([cover,first]).coverIndex,0)
  assert.equal(publish([first]).coverIndex,0)
  assert.throws(()=>publish([{...first,cover:true},cover]))
})

test('Uma capa antiga no meio vira foto 1 sem duplicar ou alterar as demais',()=>{
  const curated=[{slug:'ensaio',title:'Ensaio',category:'Retratos',photos:
    Array.from({length:10},(_,i)=>({src:'fotos/'+i+'.jpg'}))}]
  const refs=curated[0].photos.map(p=>p.src)
  const edit={page_key:'curated:ensaio',title:'Ensaio',category:'Retratos',position:0,hidden:false,
    photos:refs.map((ref,i)=>({ref,alt:'',...(i===8?{cover:true}:{})}))}
  const portfolio=buildPortfolio(curated,[],[edit],g=>g.photos)
  const album=publicPortfolio(portfolio.pages)[0]
  const expected=[refs[8],...refs.slice(0,8),refs[9]]
  assert.equal(album.coverIndex,0)
  assert.deepEqual(album.photos.map(p=>p.src),expected)
  assert.deepEqual(portfolio.pages[0].photos.map(p=>p.ref),expected)
  assert.equal(edit.photos[8].ref,refs[8])
})

test('O recorte é salvo por página e foto e chega ao catálogo sem alterar outras fotos',()=>{
  const initial=buildPortfolio(curated,galleries,[],photos)
  const crop={x:15,y:10,width:70,height:75}
  const edit=preparePortfolioEdit({...draft,photos:[{...draft.photos[0],crop}]},initial,[])
  const other=preparePortfolioEdit(draft,initial,[])
  const pages=buildPortfolio(curated,galleries,[edit,other],photos).pages
  const publicPages=publicPortfolio(pages)
  assert.deepEqual(publicPages.find(p=>p.id===edit.page_key).photos[0].crop,crop)
  assert.equal(publicPages.find(p=>p.id===other.page_key).photos[0].crop,undefined)
  assert.equal(initial.pool.find(p=>p.ref===draft.photos[0].ref).crop,undefined)
  assert.throws(()=>preparePortfolioEdit({...draft,photos:[{...draft.photos[0],crop:{...crop,x:80}}]},initial,[]))
  const full=preparePortfolioEdit({...draft,photos:[{...draft.photos[0],crop:{x:0,y:0,width:100,height:100}}]},initial,[])
  assert.equal(full.photos[0].crop,undefined)
})
test('Somente o fotógrafo edita as páginas e as alterações chegam ao catálogo',async()=>{
  const edits=[]
  const db={curated:()=>curated,all:()=>galleries,portfolioEdits:()=>edits,portfolioAssets:()=>[],
    requireOwner(token){if(token!=='owner') throw Error('Acesso negado')},
    savePortfolioEdit(edit){const i=edits.findIndex(e=>e.page_key===edit.page_key);if(i<0) edits.push(edit);else edits[i]=edit},
    removePortfolioEdit(key){const i=edits.findIndex(e=>e.page_key===key);if(i>=0) edits.splice(i,1)}}
  await assert.rejects(handle(db,{action:'portfolioEditor'}))
  await assert.rejects(handle(db,{action:'savePortfolioPage',...draft}))
  const {key}=await handle(db,{action:'savePortfolioPage',...draft},'owner')
  assert.equal((await handle(db,{action:'catalog'})).some(p=>p.id===key),true)
  await handle(db,{action:'removePortfolioPage',key},'owner')
  assert.equal((await handle(db,{action:'catalog'})).some(p=>p.id===key),false)
})
test('A lixeira remove páginas públicas e restaura a edição sem apagar origens',async()=>{
  const edits=[]
  const db={curated:()=>curated,all:()=>galleries,portfolioEdits:()=>edits,portfolioAssets:()=>[],
    requireOwner(token){if(token!=='owner') throw Error('Acesso negado')},
    savePortfolioEdit(edit){const i=edits.findIndex(e=>e.page_key===edit.page_key);if(i<0) edits.push(edit);else edits[i]=edit}}
  await handle(db,{action:'savePortfolioPage',...draft,key:'curated:musica',photos:[{ref:'fotos/guitarra.jpg',alt:'Capa'}]},'owner')
  const {key}=await handle(db,{action:'savePortfolioPage',...draft},'owner')
  for(const page of ['curated:musica','gallery:publicada',key]) {
    await assert.rejects(handle(db,{action:'deletePortfolioPage',key:page}))
    await handle(db,{action:'deletePortfolioPage',key:page},'owner')
    assert.equal((await handle(db,{action:'catalog'})).some(p=>p.id===page),false)
    assert.ok((await handle(db,{action:'portfolioEditor'},'owner')).pages.find(p=>p.key===page).deletedAt)
  }
  assert.equal(galleries[0].published,true)
  await assert.rejects(handle(db,{action:'savePortfolioPage',...draft,key},'owner'))
  for(const page of ['curated:musica','gallery:publicada',key]) await handle(db,{action:'restorePortfolioPage',key:page},'owner')
  const visible=await handle(db,{action:'catalog'})
  assert.equal(visible.find(p=>p.id==='curated:musica').title,'Nova página')
  assert.ok(visible.some(p=>p.id==='gallery:publicada') && visible.some(p=>p.id===key))
})
test('Fotos enviadas diretamente ficam privadas até a página ser salva',async()=>{
  const assets=[],edits=[],files=new Map()
  const db={curated:()=>curated,all:()=>galleries,portfolioEdits:()=>edits,portfolioAssets:()=>assets,
    requireOwner(token){if(token!=='owner') throw Error('Acesso negado')},
    upload:path=>({url:path}),signedPaths:paths=>new Map(paths.filter(p=>files.has(p)).map(p=>[p,p])),
    registerPortfolioAsset(path){if(!assets.some(a=>a.path===path)) assets.push({path})},
    savePortfolioEdit(edit){const i=edits.findIndex(e=>e.page_key===edit.page_key);if(i<0) edits.push(edit);else edits[i]=edit}}
  const prepare={action:'preparePortfolioUpload',type:'image/jpeg',size:100,variants:['small','medium','full']}
  await assert.rejects(handle(db,prepare))
  await assert.rejects(handle(db,{...prepare,size:52428801},'owner'))
  await assert.rejects(handle(db,{...prepare,variants:['bad']},'owner'))
  const upload=await handle(db,prepare,'owner')
  assert.match(upload.path,/^portfolio\/[0-9a-f-]{36}\.jpeg$/)
  await assert.rejects(handle(db,{action:'attachPortfolioUpload',path:upload.path},'owner'))
  files.set(upload.path,true);files.set(upload.path+'.preview.jpg',true)
  await assert.rejects(handle(db,{action:'attachPortfolioUpload',path:'../../secret'},'owner'))
  await handle(db,{action:'attachPortfolioUpload',path:upload.path},'owner')
  await handle(db,{action:'attachPortfolioUpload',path:upload.path},'owner')
  assert.equal(assets.length,1)
  assert.equal(JSON.stringify(await handle(db,{action:'catalog'})).includes(upload.path),false)
  await assert.rejects(handle(db,{action:'previewPortfolioPhoto',ref:upload.path}))
  assert.equal((await handle(db,{action:'previewPortfolioPhoto',ref:upload.path},'owner')).photos[0].path,upload.path)
  await handle(db,{action:'savePortfolioPage',...draft,key:'curated:musica',photos:[{ref:upload.path,alt:''}]},'owner')
  const page=(await handle(db,{action:'catalog'})).find(p=>p.id==='curated:musica')
  assert.equal(page.photos[0].path,upload.path)
})
