import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash,randomUUID} from 'node:crypto'
import {handleBooking} from '../lib/bookings.js'
import {termsVersion} from '../public/contract.js'
import {issueTermsReceipt} from '../lib/terms-acceptance.js'

const draft={action:'book',day:'2099-12-12',name:'Ana',email:'ana@example.org',details:'Evento',
  rulesAccepted:true,nonRefundableAcknowledged:true,termsVersion,acceptanceReceipt:issueTermsReceipt().receipt}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

function fixture(){
  const bookings=[],messages=[],events=[]
  return {
    bookings,storedMessages:messages,events,
    requireOwner:token=>{if(token!=='owner') throw Error('Acesso negado.')},
    busyDates:()=>bookings.filter(b=>['confirmed','blocked'].includes(b.status)).map(b=>b.day),
    createBooking:row=>{
      const booking={status:'pending',...row}
      bookings.push(booking)
      events.push('booking')
      return booking
    },
    getBooking:where=>bookings.find(b=>Object.entries(where).every(([key,value])=>b[key]===value)),
    addMessage:row=>{messages.push(row);events.push('message');return row},
    messages:id=>messages.filter(m=>m.booking_id===id)
  }
}

function transport(db,fail=()=>false){
  const emails=[]
  const send=async email=>{
    db.events.push('email')
    emails.push(email)
    if(fail(email)) throw Error('SMTP indisponível')
  }
  return {emails,send}
}

test('O pedido é salvo antes de avisar o fotógrafo e enviar o link privado ao cliente',async()=>{
  const db=fixture(),{emails,send}=transport(db)
  const suppliedId=randomUUID()
  const result=await handleBooking(db,{...draft,id:suppliedId},undefined,send)
  assert.equal(result.emailSent,true)
  assert.match(result.access,/^[0-9a-f]{64}$/)
  assert.equal(db.bookings.length,1)
  const [booking]=db.bookings
  assert.match(booking.id,uuid)
  assert.equal(booking.status,'pending')
  assert.notEqual(booking.id,suppliedId)
  assert.equal(booking.access_hash,createHash('sha256').update(result.access).digest('hex'))
  assert.equal(db.events[0],'booking')
  assert.equal(emails.length,2)
  const owner=emails.find(e=>e.to==='pics@limclown.com.br')
  const client=emails.find(e=>e.to===draft.email)
  assert.ok(owner && client)
  assert.match(owner.subject,/./)
  assert.match(client.subject,/./)
  assert.ok(owner.text.includes('#pedido/'+booking.id))
  assert.ok(client.text.includes('#conversa/'+result.access))
  assert.ok(owner.html.includes('#pedido/'+booking.id))
  assert.ok(client.html.includes('#conversa/'+result.access))
  assert.ok(client.html.includes('12/12/2099'))
  assert.ok(client.html.includes('Acompanhar pedido'))
  assert.ok(!owner.html.includes(result.access))
  assert.ok(!client.html.includes('#pedido/'+booking.id))
  assert.ok(!owner.text.includes(result.access))
  assert.ok(!client.text.includes('#pedido/'+booking.id))
})

test('O pedido exige e-mail válido mesmo quando há telefone',async()=>{
  const db=fixture(),{emails,send}=transport(db)
  for(const email of ['',null,'endereco-invalido']){
    await assert.rejects(handleBooking(db,{...draft,email,phone:'(47) 99999-9999'},undefined,send))
  }
  assert.equal(db.bookings.length,0)
  assert.equal(emails.length,0)
})

test('Falha no envio não apaga o pedido nem impede a tentativa para o outro destinatário',async()=>{
  const db=fixture(),{emails,send}=transport(db,e=>e.to==='pics@limclown.com.br')
  const result=await handleBooking(db,draft,undefined,send)
  assert.equal(result.emailSent,false)
  assert.equal(db.bookings.length,1)
  assert.deepEqual(emails.map(e=>e.to).sort(),['ana@example.org','pics@limclown.com.br'])
})

test('Somente a resposta do fotógrafo avisa o cliente, sem incluir o texto da conversa',async()=>{
  const db=fixture(),{send}=transport(db)
  const {access}=await handleBooking(db,draft,undefined,send)
  const [{id}]=db.bookings
  const {emails,send:notify}=transport(db)
  await assert.rejects(handleBooking(db,{action:'message',id,message:'Sem acesso'},undefined,notify))
  const client=await handleBooking(db,{action:'message',access,sender:'owner',message:'Pergunta privada'},undefined,notify)
  assert.equal(client.sent,true)
  assert.equal(emails.length,0)
  const owner=await handleBooking(db,{action:'message',id,message:'Resposta confidencial'},'owner',notify)
  assert.equal(owner.sent,true)
  assert.equal(owner.emailSent,true)
  assert.equal(emails.length,1)
  assert.equal(emails[0].to,draft.email)
  assert.ok(!emails[0].text.includes('Resposta confidencial'))
  assert.ok(!emails[0].html.includes('Resposta confidencial'))
  assert.ok(!emails[0].html.includes('#conversa/'))
  assert.deepEqual(db.storedMessages.map(m=>m.sender),['client','owner'])
  assert.equal(db.events.at(-2),'message')
  assert.equal(db.events.at(-1),'email')
})

test('A resposta fica salva quando a notificação por e-mail falha',async()=>{
  const db=fixture(),{send}=transport(db)
  await handleBooking(db,draft,undefined,send)
  const [{id}]=db.bookings
  const {send:fail}=transport(db,()=>true)
  const result=await handleBooking(db,{action:'message',id,message:'Resposta privada'},'owner',fail)
  assert.equal(result.sent,true)
  assert.equal(result.emailSent,false)
  assert.equal(db.storedMessages.length,1)
  assert.equal(db.storedMessages[0].message,'Resposta privada')
})

test('Uma falha ao gravar impede o envio de notificações',async()=>{
  const db=fixture(),{emails,send}=transport(db)
  const createBooking=db.createBooking
  db.createBooking=async()=>{throw Error('Banco indisponível')}
  await assert.rejects(handleBooking(db,draft,undefined,send))
  assert.equal(emails.length,0)
  db.createBooking=createBooking
  await handleBooking(db,draft,undefined,send)
  const [{id}]=db.bookings
  emails.length=0
  db.addMessage=async()=>{throw Error('Banco indisponível')}
  await assert.rejects(handleBooking(db,{action:'message',id,message:'Resposta'},'owner',send))
  assert.equal(emails.length,0)
})
