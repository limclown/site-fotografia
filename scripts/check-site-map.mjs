import {createHash} from 'node:crypto'
import {readFile,readdir,writeFile} from 'node:fs/promises'
import {extname,join,relative,sep} from 'node:path'
import {fileURLToPath} from 'node:url'

const root=fileURLToPath(new URL('../',import.meta.url))
const directories=['api','lib','public','scripts','supabase/migrations','test']
const files=['dev.js','package.json','package-lock.json','vercel.json','README.md','REGRAS.md']
const textExtensions=new Set(['.js','.mjs','.json','.sql','.md','.html','.css','.svg','.cmd','.yml','.yaml'])
const mapPath=join(root,'MAPA-DO-SITE.md')
const marker=/<!-- site-source-sha256: [a-f0-9]{64} -->/

async function walk(directory) {
  const entries=await readdir(join(root,directory),{withFileTypes:true})
  for(const entry of entries) {
    const path=join(directory,entry.name)
    if(entry.isDirectory()) await walk(path)
    else if(entry.isFile()) files.push(path)
    else throw Error('Entrada não suportada no projeto: '+path)
  }
}

for(const directory of directories) await walk(directory)
const hash=createHash('sha256')
const normalized=path=>path.split(/[\\/]/).join('/')
for(const path of files.sort((a,b)=>normalized(a)<normalized(b)?-1:1)) {
  const data=await readFile(join(root,path))
  const content=textExtensions.has(extname(path))?Buffer.from(data.toString('utf8').replace(/\r\n/g,'\n')):data
  const name=relative(root,join(root,path)).split(sep).join('/')
  hash.update(name+'\0'+content.length+'\0').update(content)
}
const expected='<!-- site-source-sha256: '+hash.digest('hex')+' -->'
let map=await readFile(mapPath,'utf8')
const site=await readFile(join(root,'public/site.js'),'utf8')
const gallery=await readFile(join(root,'lib/gallery.js'),'utf8')
const bookings=await readFile(join(root,'lib/bookings.js'),'utf8')
const routes=new Set(['inicio','cliente',...[...site.matchAll(/page==='([^']+)'/g)].map(match=>match[1])])
const actions=new Set([...gallery.matchAll(/action==='([^']+)'/g)].map(match=>match[1]))
const bookingSet=bookings.match(/bookingActions=new Set\(\[([^\]]+)\]/)
if(!bookingSet) throw Error('Lista de ações da agenda indisponível.')
for(const match of bookingSet[1].matchAll(/'([^']+)'/g)) actions.add(match[1])
const missing=[...[...routes].filter(route=>!map.includes('`#'+route)),...[...actions].filter(action=>!map.includes('`'+action+'`'))]
if(missing.length) throw Error('Rotas ou ações sem registro no mapa: '+missing.join(', '))
if(!marker.test(map)) throw Error('Marcador de revisão ausente em MAPA-DO-SITE.md.')
if(process.argv.includes('--update')) {
  map=map.replace(marker,expected)
  await writeFile(mapPath,map)
  console.log('Revisão do mapa registrada. Confira os fluxogramas antes de publicar.')
} else if(!map.includes(expected)) {
  throw Error('O site mudou. Revise MAPA-DO-SITE.md e execute npm run mapa:atualizar.')
} else console.log('Mapa do site atualizado e cobertura de rotas e ações verificada.')
