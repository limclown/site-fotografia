import {staticPhotos} from './photo-manifest.js'

// A resolução escolhida considera o espaço de exibição e a conexão disponível.
export function choosePhotoSource(photo,{width=0,dpr=1,view='grid',quality='auto',connection}={}) {
  const v=photo.variants||{},fallback=photo.src
  const small=v.small||v.medium||fallback,medium=v.medium||fallback||small,full=v.full||medium
  if(quality==='full') return full
  const type=connection?.effectiveType
  const saving=quality==='economy' || connection?.saveData || type==='slow-2g' || type==='2g'
  if(saving) return view==='viewer' && width>900 && type!=='slow-2g' && type!=='2g' && quality!=='economy'
    ? medium : small
  const pixels=Math.max(0,width)*Math.min(2,Math.max(1,dpr||1))
  const fast=type==='4g' && (!connection.downlink || connection.downlink>=5) && (!connection.rtt || connection.rtt<=250)
  if(view==='viewer' || view==='hero') return fast?full:medium
  if(pixels<=640 || view==='thumb') return small
  if(pixels>1600 && fast) return full
  return medium
}

export function canUpgradePhoto({view,quality,connection,elapsed}) {
  if(!['viewer','hero'].includes(view) || quality!=='auto' || connection?.saveData) return false
  if(connection?.effectiveType && connection.effectiveType!=='4g') return false
  return elapsed>0 && elapsed<800 && (!connection?.downlink || connection.downlink>=5) && (!connection?.rtt || connection.rtt<=250)
}

export function staticPhotoVariants(src) {
  return Object.hasOwn(staticPhotos,src)?staticPhotos[src]:undefined
}

export function mountPhotoImage(image,{quality='auto',connection,dpr=1,force=false}={}) {
  if(image.dataset.mounted && !force) return
  image.photoController?.abort()
  const controller=new AbortController()
  image.photoController=controller
  image.dataset.mounted='1'
  const photo=JSON.parse(image.dataset.photo),view=image.dataset.view||'grid'
  const parent=view==='viewer' ? image.closest('#frame') : image.parentElement
  const width=parent?.getBoundingClientRect().width || window.innerWidth
  const source=choosePhotoSource(photo,{width,dpr,view,quality,connection})
  const candidates=[...new Set([photo.variants?.medium,photo.variants?.small,photo.variants?.full,photo.src].filter(Boolean))]
  const tried=new Set([source])
  let started=performance.now(),upgraded=false
  image.addEventListener('load',()=>{
    const elapsed=performance.now()-started,full=photo.variants?.full
    if(!upgraded && full && image.getAttribute('src')!==full && canUpgradePhoto({view,quality,connection,elapsed})) {
      upgraded=true;tried.add(full);started=performance.now();image.src=full
    }
  },{signal:controller.signal})
  image.addEventListener('error',()=>{
    const next=candidates.find(src=>!tried.has(src))
    if(next){tried.add(next);upgraded=true;started=performance.now();image.src=next}
  },{signal:controller.signal})
  if(source) image.src=source
}
