const limit=52428800
function blobFrom(canvas,type,quality) {
  return new Promise(resolve=>canvas.toBlob(blob=>resolve(blob?.type===type && blob.size<=limit?blob:null),type,quality))
}
export async function processPhoto(file,{thumbnail=true}={}) {
  const image=await createImageBitmap(file)
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
  if(!ctx) {image.close();throw new Error('Não foi possível preparar a foto.')}
  const draw=(maxWidth,maxHeight)=>{
    const scale=Math.min(1,maxWidth/image.width,maxHeight/image.height)
    canvas.width=Math.max(1,Math.round(image.width*scale))
    canvas.height=Math.max(1,Math.round(image.height*scale))
    ctx.drawImage(image,0,0,canvas.width,canvas.height)
  }
  const result={}
  try {
    if(thumbnail) {
      draw(1600,1600)
      result.thumbnail=await blobFrom(canvas,'image/jpeg',0.86)
      if(!result.thumbnail) throw new Error('Falha ao criar a prévia.')
    }
    try {
      draw(640,640)
      result.small=await blobFrom(canvas,'image/webp',0.82)
    } catch { /* A prévia existente continua disponível. */ }
    try {
      draw(1280,1280)
      result.medium=await blobFrom(canvas,'image/webp',0.90)
    } catch { /* O JPEG de prévia continua disponível. */ }
    if(file.type==='image/webp' && file.size<=limit) result.full=file
    else if(image.width*image.height<=48000000 && Math.max(image.width,image.height)<=16384) {
      try {
        draw(image.width,image.height)
        result.full=await blobFrom(canvas,'image/webp',0.98)
      } catch { /* O original permanece disponível para entrega. */ }
    }
    return result
  } finally {
    canvas.width=canvas.height=1
    image.close()
  }
}
