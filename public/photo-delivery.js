import {staticPhotos} from './photo-manifest.js'

// Escolhe uma prévia adequada sem baixar o original para exibição.
export function choosePhotoSource(photo,{width=0,dpr=1,view='grid',connection}={}) {
  const variants=photo.variants||{}
  const small=variants.small||variants.medium||photo.src
  const medium=variants.medium||variants.small||photo.src
  const type=connection?.effectiveType
  const saving=connection?.saveData || ['slow-2g','2g','3g'].includes(type) ||
    (typeof connection?.downlink==='number' && connection.downlink<1.5) ||
    (typeof connection?.rtt==='number' && connection.rtt>500)
  if(view==='thumb' || saving) return small
  const pixels=Math.max(0,width)*Math.min(2,Math.max(1,dpr||1))
  return pixels>0 && pixels<=640 ? small : medium
}

export function staticPhotoVariants(src) {
  return Object.hasOwn(staticPhotos,src)?staticPhotos[src]:undefined
}

export function mountPhotoImage(image,{connection,dpr=1,force=false}={}) {
  if(image.dataset.mounted && !force) return
  // Uma imagem já recebida pode continuar sendo exibida sem nova transferência.
  if(image.complete && image.naturalWidth>0) return
  image.photoController?.abort()
  const controller=new AbortController()
  image.photoController=controller
  image.dataset.mounted='1'
  const photo=JSON.parse(image.dataset.photo),view=image.dataset.view||'grid'
  const parent=view==='viewer' ? image.closest('#frame') : image.parentElement
  const width=parent?.getBoundingClientRect().width || window.innerWidth
  const source=choosePhotoSource(photo,{width,dpr,view,connection})
  const variants=photo.variants||{}
  const candidates=[...new Set([source,variants.small,variants.medium,photo.src].filter(Boolean))]
  const tried=new Set([source])
  image.addEventListener('load',()=>image.classList.add('loaded'),{once:true,signal:controller.signal})
  image.addEventListener('error',()=>{
    const next=candidates.find(src=>!tried.has(src))
    if(next){tried.add(next);image.src=next}
    else image.classList.add('failed')
  },{signal:controller.signal})
  if(source && image.getAttribute('src')!==source) {
    if(new URL(source,location.href).origin!==location.origin) image.crossOrigin='anonymous'
    else image.removeAttribute('crossorigin')
    image.src=source
  }
}
