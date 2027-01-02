import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,mkdir,readFile,writeFile,copyFile,unlink,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'

const run=promisify(execFile)

test('A publicação verifica a revisão sem receber o mapa local',async()=>{
  const root=await mkdtemp(join(tmpdir(),'limclown-map-test-'))
  try {
    for(const dir of ['api','lib','public','scripts','supabase/migrations','test'])
      await mkdir(join(root,dir),{recursive:true})
    for(const file of ['dev.js','package.json','package-lock.json','vercel.json','README.md','REGRAS.md'])
      await writeFile(join(root,file),'')
    await copyFile(new URL('../scripts/check-site-map.mjs',import.meta.url),join(root,'scripts/check-site-map.mjs'))
    await writeFile(join(root,'public/site.js'),"page==='contato'")
    await writeFile(join(root,'lib/gallery.js'),"action==='catalog'")
    await writeFile(join(root,'lib/bookings.js'),"bookingActions=new Set(['book'])")
    await writeFile(join(root,'MAPA-DO-SITE.md'),
      '<!-- site-source-sha256: '+'0'.repeat(64)+' -->\n`#inicio` `#cliente` `#contato` `catalog` `book`')
    const check=(...args)=>run(process.execPath,[join(root,'scripts/check-site-map.mjs'),...args],{cwd:root})
    await check('--update')
    await check()
    assert.match((await readFile(join(root,'SITE-SOURCE.sha256'),'utf8')).trim(),/^[a-f0-9]{64}$/)
    await unlink(join(root,'MAPA-DO-SITE.md'))
    assert.match((await check()).stdout,/sem acesso ao mapa local/)
    await assert.rejects(check('--update'),/mapa local é necessário/)
    await writeFile(join(root,'lib/gallery.js'),"action==='changed'")
    await assert.rejects(check(),/impressão digital está desatualizada/)
  } finally {
    await rm(root,{recursive:true,force:true})
  }
})
