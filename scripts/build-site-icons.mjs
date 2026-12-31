// Gera os ícones do Limclown a partir do SVG do próprio site.
import {chromium} from 'playwright'
import {readFile,writeFile} from 'node:fs/promises'

const svg=(await readFile('public/icon.svg')).toString('base64')
const executablePath=process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ||
  (process.platform==='win32'?'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe':undefined)
const browser=await chromium.launch({executablePath,args:['--no-first-run','--disable-background-networking']})
try {
  const page=await browser.newPage()
  const images=[]
  for(const size of [16,32,48,64,180]) {
    const png=await page.evaluate(async({svg,size})=>{
      const image=new Image()
      image.src='data:image/svg+xml;base64,'+svg
      await image.decode()
      const canvas=document.createElement('canvas')
      canvas.width=canvas.height=size
      canvas.getContext('2d').drawImage(image,0,0,size,size)
      return canvas.toDataURL('image/png').split(',')[1]
    },{svg,size})
    images.push({size,bytes:Buffer.from(png,'base64')})
  }
  const icons=images.slice(0,4),header=Buffer.alloc(6+16*icons.length)
  header.writeUInt16LE(1,2);header.writeUInt16LE(icons.length,4)
  let offset=header.length
  for(const [index,{size,bytes}] of icons.entries()) {
    const entry=6+16*index
    header[entry]=size;header[entry+1]=size
    header.writeUInt16LE(1,entry+4);header.writeUInt16LE(32,entry+6)
    header.writeUInt32LE(bytes.length,entry+8);header.writeUInt32LE(offset,entry+12)
    offset+=bytes.length
  }
  await writeFile('public/favicon.ico',Buffer.concat([header,...icons.map(i=>i.bytes)]))
  await writeFile('public/apple-touch-icon.png',images[4].bytes)
} finally {await browser.close()}
