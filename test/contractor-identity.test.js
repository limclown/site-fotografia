import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {handle} from '../lib/gallery.js'
import {issueTermsReceipt} from '../lib/terms-acceptance.js'
import {validCpf,validateIdentity,protectIdentity,openIdentity} from '../lib/contractor-identity.js'
import {termsVersion,identityNoticeVersion,sectionsForVersion} from '../public/contract.js'

const identity={cpf:'529.982.247-25',address:{street:'Rua de Teste',number:'123',complement:'Apto 2',
  district:'Centro',city:'São Paulo',state:'SP',postalCode:'01001-000'}}
const secret=randomBytes(32)

test('CPF e endereço são validados e a cifra é vinculada ao pedido',()=>{
  assert.equal(validCpf(identity.cpf),true)
  for(const cpf of ['11111111111','52998224724','abc52998224725','123','']) assert.equal(validCpf(cpf),false)
  for(const address of [{...identity.address,state:'XX'},{...identity.address,street:''},
    {...identity.address,postalCode:'123'},{...identity.address,city:'A\nB'}])
    assert.throws(()=>validateIdentity({...identity,address}))
  const normalized=validateIdentity(identity)
  assert.equal(normalized.cpf,'52998224725')
  assert.equal(normalized.address.postalCode,'01001000')
  const encrypted=protectIdentity(normalized,secret,'pedido-1')
  assert.ok(!encrypted.includes(normalized.cpf))
  assert.deepEqual(openIdentity(encrypted,secret,'pedido-1'),normalized)
  assert.throws(()=>openIdentity(encrypted,secret,'pedido-2'))
  assert.throws(()=>openIdentity(encrypted,randomBytes(32),'pedido-1'))
  assert.throws(()=>openIdentity(encrypted.slice(0,-5)+'AAAAA',secret,'pedido-1'))
})

test('Identificação só é enviada após confirmação e fica visível apenas ao fotógrafo',async()=>{
  const rows=[],emails=[]
  const db={
    requireOwner:token=>{if(token!=='owner') throw Error('Acesso negado.')},
    busyDates:()=>[],createBooking:row=>rows.push({...row,status:'pending'}),
    getBooking:filter=>rows.find(row=>Object.entries(filter).every(([k,v])=>row[k]===v)),
    messages:()=>[],sendEmail:async mail=>emails.push(mail),
    updateContract:(row,patch)=>Object.assign(row,patch),
    saveIdentity:(row,value,version)=>Object.assign(row,{contractor_identity:protectIdentity(value,secret,row.id),
      contractor_identity_at:row.contractor_identity_at?'2099-01-02T00:00:00.000Z':'2099-01-01T00:00:00.000Z',
      contractor_notice_version:version}),
    readIdentity:row=>openIdentity(row.contractor_identity,secret,row.id)
  }
  const {access}=await handle(db,{action:'book',day:'2099-12-12',name:'Ana',email:'ana@example.org',details:'Evento',
    rulesAccepted:true,nonRefundableAcknowledged:true,termsVersion,acceptanceReceipt:issueTermsReceipt().receipt})
  const [row]=rows
  const submit={action:'contractorIdentity',access,identity,noticeAcknowledged:true,noticeVersion:identityNoticeVersion}
  await assert.rejects(handle(db,submit))
  row.quote={id:'quote'}
  await handle(db,{action:'bookingStatus',id:row.id,status:'confirmed',quoteId:'quote',paymentVerified:true},'owner')
  assert.ok(emails.at(-1).text.includes('CPF'))
  await assert.rejects(handle(db,{...submit,access:'a'.repeat(64)}))
  await assert.rejects(handle(db,{...submit,access:undefined,id:row.id},'owner'))
  await assert.rejects(handle(db,{action:'contractorIdentity',id:row.id,identity,noticeAcknowledged:true,noticeVersion:identityNoticeVersion},'owner'))
  await assert.rejects(handle(db,{...submit,noticeAcknowledged:false}))
  await assert.rejects(handle(db,{...submit,noticeVersion:'antiga'}))
  await handle(db,submit)
  assert.equal(row.contractor_notice_version,identityNoticeVersion)
  assert.ok(!row.contractor_identity.includes('52998224725'))
  const client=await handle(db,{action:'thread',access})
  assert.ok(client.booking.identityReceivedAt)
  assert.equal(client.booking.identity,undefined)
  assert.ok(!JSON.stringify(client).includes('52998224725'))
  assert.ok(!JSON.stringify(client).includes('Rua de Teste'))
  const owner=await handle(db,{action:'thread',id:row.id},'owner')
  assert.deepEqual(owner.booking.identity,validateIdentity(identity))
  await assert.rejects(handle(db,submit))
  await handle(db,{...submit,expectedIdentityAt:client.booking.identityReceivedAt,
    identity:{...identity,address:{...identity.address,number:'456'}}})
  assert.equal((await handle(db,{action:'thread',id:row.id},'owner')).booking.identity.address.number,'456')
  row.status='cancelled'
  await assert.rejects(handle(db,{...submit,expectedIdentityAt:row.contractor_identity_at}))
})

test('Termos anteriores continuam disponíveis com o texto aceito',()=>{
  assert.ok(sectionsForVersion(termsVersion).some(([title])=>title==='Segurança e danos no evento'))
  assert.ok(!sectionsForVersion('limclown-eventos-v2').some(([title])=>title==='Segurança e danos no evento'))
  assert.ok(sectionsForVersion('limclown-eventos-v1'))
  assert.equal(sectionsForVersion('desconhecida'),null)
})
