// Recria as versões leves do acervo estático. Requer Playwright e Chromium ou Edge.
import {chromium} from 'playwright'
import {readFile,mkdir,writeFile,readdir,rm} from 'node:fs/promises'
import {resolve} from 'node:path'

const root=resolve('public/fotos'),out=resolve(root,'responsivas')
await mkdir(out,{recursive:true})
const executablePath=process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ||
  (process.platform==='win32'?'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe':undefined)
const browser=await chromium.launch({executablePath,args:['--no-first-run','--disable-background-networking']})
try {
  const page=await browser.newPage()
  const manifest={}
  for(const file of await readdir(root)) {
    if(!/^[a-z]+[.](jpg|webp)$/.test(file)) continue
    const original=await readFile(resolve(root,file)),data=original.toString('base64')
    const variants=await page.evaluate(async({data,file})=>{
      const image=await createImageBitmap(await (await fetch('data:image/'+(file.endsWith('.webp')?'webp':'jpeg')+';base64,'+data)).blob())
      const results=[]
      for(const [width,quality] of [[640,0.82],[1280,0.90]]) {
        const canvas=document.createElement('canvas'),scale=Math.min(1,width/Math.max(image.width,image.height))
        canvas.width=Math.round(image.width*scale);canvas.height=Math.round(image.height*scale)
        canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height)
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',quality))
        if(blob?.type!=='image/webp') throw new Error('WebP indisponível')
        const bytes=new Uint8Array(await blob.arrayBuffer())
        let binary=''
        for(let i=0;i<bytes.length;i+=8192) binary+=String.fromCharCode(...bytes.subarray(i,i+8192))
        results.push([width,btoa(binary)])
      }
      image.close();return results
    },{data,file})
    const src='fotos/'+file,entry={full:src}
    for(const [width,encoded] of variants) {
      const name=file.split('.')[0]+'-'+width+'.webp',bytes=Buffer.from(encoded,'base64')
      if(bytes.length<original.length) {
        await writeFile(resolve(out,name),bytes)
        entry[width===640?'small':'medium']='fotos/responsivas/'+name
      } else {
        await rm(resolve(out,name),{force:true})
        entry[width===640?'small':'medium']=src
      }
    }
    manifest[src]=entry
    console.log(file)
  }
  await writeFile(resolve('public/photo-manifest.js'),'// Gerado por scripts/build-photo-variants.mjs\nexport const staticPhotos='+JSON.stringify(manifest,null,2)+'\n')
} finally {await browser.close()}
