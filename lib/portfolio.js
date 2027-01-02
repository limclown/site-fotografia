import {randomUUID} from 'node:crypto'
import {PublicError} from './public-error.js'
import {validCrop,readCrop,isFullCrop} from '../public/photo-framing.js'

function check(condition,message='Confira os dados da página.') {
  if(!condition) throw new PublicError(message)
}
function photoView(photo,alt=photo.alt) {
  return {...(photo.path?{path:photo.path}:{src:photo.src}),...(alt?{alt}:{}),...(photo.post?{post:photo.post}:{}),
    ...(validCrop(photo.crop) && !isFullCrop(photo.crop)?{crop:readCrop(photo.crop)}:{})}
}
function coverFirst(photos) {
  const index=photos.findIndex(photo=>photo.cover===true)
  if(index<=0) return [...photos]
  return [photos[index],...photos.slice(0,index),...photos.slice(index+1)]
}
export function buildPortfolio(curated,galleries,edits,publicPhotos,assets=[]) {
  const sources=[
    ...curated.map((a,i)=>({key:'curated:'+(a.slug||i),title:a.title,category:a.category,position:a.position??i,
      photos:a.photos.map(p=>({...p,ref:p.src}))})),
    ...galleries.filter(g=>g.published && !g.deleting_at && publicPhotos(g).length).map((g,i)=>({
      key:'gallery:'+g.id,title:g.title,category:g.category,position:Math.min(9999,1000+i),
      photos:publicPhotos(g).map(p=>({path:p.path,ref:p.path}))
    }))
  ]
  const pool=new Map()
  for(const source of sources) for(const [index,photo] of source.photos.entries()) {
    if(photo.ref && !pool.has(photo.ref)) pool.set(photo.ref,{...photo,sourceTitle:source.title,number:index+1})
  }
  for(const [index,asset] of assets.entries()) {
    if(!pool.has(asset.path)) pool.set(asset.path,{path:asset.path,ref:asset.path,sourceTitle:'Envios do portfólio',number:index+1})
  }
  const changes=new Map(edits.map(e=>[e.page_key,e]))
  const pages=[]
  for(const [legacyIndex,source] of sources.entries()) {
    const edit=changes.get(source.key)
    const page=edit && !edit.order_only?fromEdit(edit,pool):{
      ...source,position:edit?.position??source.position,description:'',hidden:false,deletedAt:edit?.deleted_at||null
    }
    pages.push({...page,legacyIndex})
  }
  for(const edit of edits) if(edit.page_key.startsWith('custom:')) pages.push(fromEdit(edit,pool))
  pages.sort((a,b)=>a.position-b.position || a.key.localeCompare(b.key))
  return {pages,pool:[...pool.values()],sourceKeys:new Set(sources.map(s=>s.key))}
}
function fromEdit(edit,pool) {
  return {key:edit.page_key,title:edit.title,category:edit.category,description:edit.description,
    position:edit.position,hidden:edit.hidden,deletedAt:edit.deleted_at||null,photos:coverFirst(edit.photos.flatMap(p=>{
      const original=pool.get(p.ref)
      return original?[{...original,alt:p.alt||'',cover:p.cover===true,
        ...(validCrop(p.crop) && !isFullCrop(p.crop)?{crop:readCrop(p.crop)}:{})}]:[]
    }))}
}
export function publicPortfolio(pages) {
  return pages.filter(p=>!p.hidden && !p.deletedAt && p.photos.length).map(p=>({id:p.key,title:p.title,category:p.category,
    legacyIndex:p.legacyIndex??null,coverIndex:0,
    ...(p.description?{description:p.description}:{}),photos:coverFirst(p.photos).map(photo=>photoView(photo))}))
}
export function preparePortfolioEdit(input,portfolio,edits) {
  const title=typeof input.title==='string'?input.title.trim():'',category=typeof input.category==='string'?input.category.trim():''
  const description=typeof input.description==='string'?input.description.trim():''
  check(title.length>0 && title.length<=60 && category.length>0 && category.length<=30 && description.length<=1000)
  check(Number.isInteger(input.position) && input.position>=0 && input.position<=9999 && typeof input.hidden==='boolean')
  const existing=input.key && (portfolio.sourceKeys.has(input.key) || edits.some(e=>e.page_key===input.key && input.key.startsWith('custom:')))
  check(!input.key || existing,'Página indisponível.')
  check(!edits.some(e=>e.page_key===input.key && e.deleted_at),'Restaure a página antes de editá-la.')
  check(Array.isArray(input.photos) && input.photos.length>0 && input.photos.length<=500)
  const pool=new Set(portfolio.pool.map(p=>p.ref)),seen=new Set()
  check(input.photos.filter(p=>p?.cover===true).length<=1,'Escolha uma única capa.')
  const photos=input.photos.map(p=>{
    check(p && pool.has(p.ref) && !seen.has(p.ref) && typeof p.alt==='string' && p.alt.length<=200,'Foto indisponível ou repetida.')
    check(p.crop===undefined || validCrop(p.crop),'Enquadramento inválido.')
    seen.add(p.ref);return {ref:p.ref,alt:p.alt.trim(),...(p.cover===true?{cover:true}:{}),
      ...(p.crop && !isFullCrop(p.crop)?{crop:readCrop(p.crop)}:{})}
  })
  return {page_key:input.key||'custom:'+randomUUID(),title,category,description,photos:coverFirst(photos),position:input.position,
    hidden:input.hidden,order_only:false,deleted_at:null,updated_at:new Date().toISOString()}
}
export function orderPages(keys,portfolio,edits) {
  const active=new Map(portfolio.pages.filter(p=>!p.deletedAt).map(p=>[p.key,p]))
  check(Array.isArray(keys) && keys.length===active.size && keys.length<=10000 &&
    new Set(keys).size===keys.length && keys.every(key=>active.has(key)),'Atualize o painel para conferir as páginas.')
  const saved=new Map(edits.map(e=>[e.page_key,e]))
  const updated_at=new Date().toISOString()
  return keys.map((key,position)=>{
    const page=active.get(key)
    const previous=saved.get(key)
    return {page_key:key,title:previous?.title??page.title,category:previous?.category??page.category,
      description:previous?.description||'',photos:previous?.photos||[],hidden:page.hidden,
      order_only:previous?.order_only??!previous,deleted_at:null,position,updated_at}
  })
}
export function setPortfolioPageDeleted(key,deleted,portfolio,edits) {
  const page=portfolio.pages.find(p=>p.key===key)
  check(page,'Página indisponível.')
  const previous=edits.find(e=>e.page_key===key)
  const snapshot=previous || {page_key:key,title:page.title,category:page.category,description:page.description||'',
    position:page.position,hidden:page.hidden,photos:page.photos.map(p=>({ref:p.ref,alt:p.alt||''}))}
  const now=new Date().toISOString()
  return {...snapshot,deleted_at:deleted?(snapshot.deleted_at||now):null,updated_at:now}
}
