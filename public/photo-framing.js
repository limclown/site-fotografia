// O recorte usa percentuais da imagem original e nunca altera o arquivo.
export const fullCrop=Object.freeze({x:0,y:0,width:100,height:100})
const clamp=(n,min,max)=>Math.max(min,Math.min(max,Math.round(n)))

export function validCrop(crop) {
  return !!crop && typeof crop==='object' &&
    ['x','y','width','height'].every(key=>Number.isInteger(crop[key])) &&
    crop.x>=0 && crop.y>=0 && crop.width>=20 && crop.height>=20 &&
    crop.x+crop.width<=100 && crop.y+crop.height<=100
}
export function readCrop(crop) {
  return validCrop(crop)?{x:crop.x,y:crop.y,width:crop.width,height:crop.height}:{...fullCrop}
}
export function isFullCrop(crop) {
  const c=readCrop(crop)
  return c.x===0 && c.y===0 && c.width===100 && c.height===100
}
export function changeCrop(crop,field,value) {
  const c=readCrop(crop)
  if(!Number.isFinite(value)) return c
  if(field==='x') c.x=clamp(value,0,100-c.width)
  if(field==='y') c.y=clamp(value,0,100-c.height)
  if(field==='width') c.width=clamp(value,20,100-c.x)
  if(field==='height') c.height=clamp(value,20,100-c.y)
  return c
}
export function dragCrop(crop,dx,dy,resize=false) {
  const c=readCrop(crop)
  if(!Number.isFinite(dx) || !Number.isFinite(dy)) return c
  if(resize) {
    c.width=clamp(c.width+dx,20,100-c.x)
    c.height=clamp(c.height+dy,20,100-c.y)
  } else {
    c.x=clamp(c.x+dx,0,100-c.width)
    c.y=clamp(c.y+dy,0,100-c.height)
  }
  return c
}
export function cropLayout(crop,boxWidth,boxHeight,imageWidth,imageHeight) {
  if(![boxWidth,boxHeight,imageWidth,imageHeight].every(Number.isFinite) ||
    Math.min(boxWidth,boxHeight,imageWidth,imageHeight)<=0) return null
  const c=readCrop(crop),width=imageWidth*c.width/100,height=imageHeight*c.height/100
  const scale=Math.min(boxWidth/width,boxHeight/height)
  return {window:{left:(boxWidth-width*scale)/2,top:(boxHeight-height*scale)/2,width:width*scale,height:height*scale},
    image:{left:-imageWidth*c.x/100*scale,top:-imageHeight*c.y/100*scale,width:imageWidth*scale,height:imageHeight*scale}}
}
