import {cropLayout,readCrop} from './photo-framing.js'

const mounted=new WeakMap()
function draw(image) {
  const window=image.parentElement,frame=window?.parentElement
  if(!frame?.classList.contains('photo-crop')) return
  const layout=cropLayout(readCrop(JSON.parse(image.dataset.crop)),frame.clientWidth,frame.clientHeight,
    image.naturalWidth,image.naturalHeight)
  if(!layout) return
  for(const [element,rect] of [[window,layout.window],[image,layout.image]]) {
    for(const key of ['left','top','width','height']) element.style[key]=rect[key]+'px'
  }
}
export function mountPhotoCrop(image) {
  if(!image.dataset.crop || mounted.has(image)) return
  const frame=image.parentElement?.parentElement
  if(!frame?.classList.contains('photo-crop')) return
  const observer=new ResizeObserver(()=>draw(image))
  observer.observe(frame)
  const loaded=()=>draw(image)
  image.addEventListener('load',loaded)
  mounted.set(image,{observer,loaded})
  if(image.complete && image.naturalWidth) draw(image)
}
export function updatePhotoCrop(image,crop) {
  if(!image) return
  image.dataset.crop=JSON.stringify(readCrop(crop))
  mountPhotoCrop(image)
  if(image.naturalWidth) draw(image)
}
export function unmountPhotoCrop(image) {
  const state=mounted.get(image)
  if(!state) return
  state.observer.disconnect()
  image.removeEventListener('load',state.loaded)
  mounted.delete(image)
}
