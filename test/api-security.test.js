import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile,readdir} from 'node:fs/promises'
import {createGalleryHandler} from '../lib/gallery-api.js'
import {PublicError} from '../lib/public-error.js'

function response() {
  return {headers:{},statusCode:200,body:undefined,
    setHeader(name,value){this.headers[name]=value},
    status(value){this.statusCode=value;return this},
    json(value){this.body=value;return this},end(){return this}}
}
function request(body,contentType='application/json; charset=utf-8') {
  return {method:'POST',headers:{'content-type':contentType},body}
}
function handler(handle,db={signPreviews:async()=>{}}) {
  return createGalleryHandler({handle,db,configured:true,acceptanceRequestContext:()=>({})})
}

test('A API esconde erros internos e preserva apenas mensagens públicas explícitas',async()=>{
  const internal=await handler(async()=>{throw Error('segredo-do-backend tabela privada')})(request({action:'catalog'}),response())
  assert.equal(internal.statusCode,500)
  assert.equal(internal.headers['Cache-Control'],'private, no-store')
  assert.doesNotMatch(JSON.stringify(internal.body),/segredo|tabela privada/)
  const validation=await handler(async()=>{throw new PublicError('Confira os dados enviados.')})(request({action:'book'}),response())
  assert.equal(validation.statusCode,400)
  assert.deepEqual(validation.body,{error:'Confira os dados enviados.'})
})

test('Falhas na assinatura de fotos e no login não expõem detalhes internos',async()=>{
  const api=handler(async()=>({photos:[]}),{signPreviews:async()=>{throw Error('chave interna')}})
  const failed=await api(request({action:'catalog'}),response())
  assert.equal(failed.statusCode,500)
  assert.doesNotMatch(JSON.stringify(failed.body),/chave interna/)
  const login=await handler(async()=>{throw Error('chave interna')})(request({action:'login'}),response())
  assert.deepEqual(login.body,{requested:true})
})

test('A API rejeita corpos e tipos de conteúdo inválidos antes de chamar o backend',async()=>{
  let calls=0
  const api=handler(async()=>{calls++})
  assert.equal((await api(request(null),response())).statusCode,400)
  assert.equal((await api(request([]),response())).statusCode,400)
  assert.equal((await api(request({},'application/jsonp'),response())).statusCode,405)
  assert.equal(calls,0)
})

test('Requisições ao armazenamento não seguem redirecionamentos com credenciais',async t=>{
  const keys=['SUPABASE_URL','SUPABASE_SECRET_KEY','OWNER_ID']
  const previous=Object.fromEntries(keys.map(key=>[key,process.env[key]]))
  Object.assign(process.env,{SUPABASE_URL:'https://storage.invalid',SUPABASE_SECRET_KEY:'test-key',OWNER_ID:'test-owner'})
  t.after(()=>{for(const key of keys) if(previous[key]===undefined) delete process.env[key]; else process.env[key]=previous[key]})
  const calls=[]
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    calls.push({url,options})
    if(url.includes('token=test')) return new Response('foto')
    if(url.includes('/object/sign/pics/')) return Response.json({signedURL:'/object/sign/pics/test?token=test'})
    return Response.json([])
  })
  const {db}=await import('../lib/supabase.js?security-test')
  await db.busyDates('2027-01-01')
  const photo=await db.openOriginal('test/photo.jpeg')
  assert.equal(await new Response(photo).text(),'foto')
  assert.equal(calls.length,3)
  assert.ok(calls.every(({url,options})=>url.startsWith('https://storage.invalid/') && options.redirect==='error'))
  assert.equal(calls[0].options.headers.apikey,'test-key')
})

test('A publicação contém apenas a pasta pública e exclui relatórios locais',async()=>{
  const config=JSON.parse(await readFile(new URL('../vercel.json',import.meta.url),'utf8'))
  const ignore=await readFile(new URL('../.vercelignore',import.meta.url),'utf8')
  const assets=await readdir(new URL('../public/',import.meta.url))
  assert.equal(config.outputDirectory,'public')
  assert.match(ignore,/^\/plans\/$/m)
  assert.ok(!assets.includes('MAPA-DO-SITE.md') && !assets.includes('plans'))
})
