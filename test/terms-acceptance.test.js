import test from 'node:test'
import assert from 'node:assert/strict'
import {acceptanceRequestContext,issueTermsReceipt,readTermsReceipt} from '../lib/terms-acceptance.js'
import {handle} from '../lib/gallery.js'
import {termsVersion} from '../public/contract.js'

test('O registro usa os dados observados no servidor e protege o recibo',()=>{
  const now=Date.now(),request={ip:'203.0.113.8',ipSource:'socket',
    userAgent:'Mozilla/5.0 (Windows NT 10.0) Chrome/123.0.0.0 Safari/537.36',
    acceptLanguage:'pt-BR,pt;q=0.9'}
  const {receipt,acceptedAt}=issueTermsReceipt(request,{language:'pt-BR',timeZone:'America/Sao_Paulo',
    platform:'Win32',ip:'198.51.100.1',acceptedAt:'2000-01-01'},'booking',now)
  const evidence=readTermsReceipt(receipt,'booking',now+1000)
  assert.equal(evidence.acceptedAt,acceptedAt)
  assert.equal(evidence.recordedAt,new Date(now+1000).toISOString())
  assert.equal(evidence.ip,request.ip)
  assert.equal(evidence.browser,'Chrome 123.0.0.0')
  assert.equal(evidence.os,'Windows NT 10.0')
  assert.equal(evidence.timeZone,'America/Sao_Paulo')
  assert.equal(evidence.version,termsVersion)
  assert.ok(!receipt.includes(request.ip))
  assert.throws(()=>readTermsReceipt(receipt,'existing:other',now))
  assert.throws(()=>readTermsReceipt(receipt.slice(0,-2)+'AA','booking',now))
  assert.throws(()=>readTermsReceipt(receipt,'booking',now+86400001))
})

test('Encaminhamento de IP é considerado apenas na Vercel',t=>{
  const previous=process.env.VERCEL
  t.after(()=>{if(previous===undefined) delete process.env.VERCEL;else process.env.VERCEL=previous})
  const req={headers:{'x-vercel-forwarded-for':'203.0.113.9','user-agent':'Teste'},socket:{remoteAddress:'127.0.0.1'}}
  delete process.env.VERCEL
  assert.equal(acceptanceRequestContext(req).ip,'127.0.0.1')
  process.env.VERCEL='1'
  assert.equal(acceptanceRequestContext(req).ip,'203.0.113.9')
})

test('O pedido vincula o aceite e mostra dados técnicos apenas ao fotógrafo',async()=>{
  let row
  const db={
    busyDates:()=>[],
    createBooking:value=>{row={status:'pending',...value}},
    getBooking:where=>Object.entries(where).every(([k,v])=>row?.[k]===v)?row:null,
    requireOwner:token=>{if(token!=='owner') throw Error('Acesso negado.')},
    messages:()=>[]
  }
  const request={ip:'203.0.113.2',ipSource:'socket',userAgent:'Firefox/120.0'}
  const {receipt,acceptedAt}=await handle(db,{action:'termsReceipt',termsVersion,
    nonRefundableAcknowledged:true,environment:{language:'pt-BR'}},undefined,request)
  const draft={action:'book',day:'2099-12-12',name:'Ana',email:'ana@example.org',details:'Evento',
    termsVersion,rulesAccepted:true,nonRefundableAcknowledged:true,acceptanceReceipt:receipt}
  const {access}=await handle(db,draft)
  assert.equal(row.rules_accepted_at,acceptedAt)
  assert.equal(row.rules_acceptance_evidence.ip,request.ip)
  const owner=await handle(db,{action:'thread',id:row.id},'owner')
  assert.equal(owner.booking.rulesAcceptanceEvidence.browser,'Firefox 120.0')
  const client=await handle(db,{action:'thread',access})
  assert.equal(client.booking.rulesAcceptanceEvidence,undefined)
  await assert.rejects(handle(db,{...draft,acceptanceReceipt:undefined}))
})
