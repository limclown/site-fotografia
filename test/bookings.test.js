import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {handle} from '../lib/gallery.js'
import {termsVersion,entryCents} from '../public/contract.js'

function fixture(){
  const items=[],messages=[]
  return {
    requireOwner:token=>assert.equal(token,'owner'),
    busyDates:()=>items.filter(b=>['confirmed','blocked'].includes(b.status)).map(b=>b.day),
    createBooking:row=>items.push({id:randomUUID(),status:'pending',...row}),
    getBooking:where=>items.find(item=>Object.entries(where).every(([key,value])=>item[key]===value)),
    inbox:()=>items,
    updateBooking:(item,status)=>{item.status=status},
    updateContract:(item,patch,accepted=false)=>{
      if(item.status!=='pending' || (accepted&&!item.quote_accepted_at)) throw Error('Pedido alterado.')
      Object.assign(item,patch)
    },
    addMessage:message=>messages.push(message),
    messages:id=>messages.filter(m=>m.booking_id===id)
  }
}
const draft={action:'book',day:'2099-12-12',name:'Ana',details:'Retratos',email:'ana@example.org'}

test('Agenda pública revela somente datas ocupadas e impede pedidos em dias indisponíveis',async()=>{
  const db=fixture()
  await assert.rejects(handle(db,{...draft,day:'2099-02-30'}))
  await assert.rejects(handle(db,{...draft,day:'2001-01-01'}))
  await assert.rejects(handle(db,{...draft,email:''}))
  await assert.rejects(handle(db,{action:'blockDate',day:draft.day}))
  const {access}=await handle(db,draft)
  const [{id}]=await db.inbox()
  assert.deepEqual((await handle(db,{action:'availability'})).busy,[])
  const confirm={action:'bookingStatus',id,status:'confirmed'}
  await assert.rejects(handle(db,confirm))
  await assert.rejects(handle(db,confirm,'owner'))
  await handle(db,{action:'setQuote',id,totalCents:50000,scope:'22h às 01h, entrega em 10 dias úteis'},'owner')
  const quote=db.inbox()[0].quote
  await handle(db,{action:'acceptQuote',access,quoteId:quote.id,termsVersion,accepted:true,nonRefundableAcknowledged:true})
  await handle(db,{...confirm,quoteId:quote.id,paymentVerified:true},'owner')
  const calendar=await handle(db,{action:'availability'})
  assert.deepEqual(calendar.busy,[draft.day])
  assert.deepEqual(Object.keys(calendar).sort(),['busy','today'])
  await assert.rejects(handle(db,draft))
  await handle(db,{...confirm,status:'cancelled'},'owner')
  assert.deepEqual((await handle(db,{action:'availability'})).busy,[])
})

test('Orçamento exige autorização, aceite da versão atual e verificação da entrada',async()=>{
  const db=fixture(),{access}=await handle(db,draft),[{id}]=db.inbox()
  const quote={action:'setQuote',id,totalCents:12345,scope:'Cobertura das 22h à 1h'}
  await assert.rejects(handle(db,quote))
  for(const totalCents of [0,-1,1.5,100000001]) await assert.rejects(handle(db,{...quote,totalCents},'owner'))
  await handle(db,quote,'owner')
  const first=db.inbox()[0].quote.id
  const accept={action:'acceptQuote',access,quoteId:first,termsVersion,accepted:true,nonRefundableAcknowledged:true}
  await assert.rejects(handle(db,{...accept,accepted:false}))
  await assert.rejects(handle(db,{...accept,nonRefundableAcknowledged:false}))
  await handle(db,accept)
  await handle(db,{...quote,totalCents:20000},'owner')
  await assert.rejects(handle(db,accept))
  const second=db.inbox()[0].quote.id
  const confirm={action:'bookingStatus',id,status:'confirmed',quoteId:second,paymentVerified:true}
  await assert.rejects(handle(db,confirm,'owner'))
  await handle(db,{...accept,quoteId:second})
  await assert.rejects(handle(db,{...confirm,paymentVerified:false},'owner'))
  await handle(db,confirm,'owner')
  assert.equal(db.inbox()[0].status,'confirmed')
  assert.equal(entryCents(12345),3704)
})

test('Cada link dá acesso somente à conversa do próprio pedido',async()=>{
  const db=fixture()
  const first=await handle(db,draft)
  const second=await handle(db,{...draft,email:'bia@example.org',phone:'(47) 99999-9999'})
  const [{id,access_hash}]=await db.inbox()
  assert.notEqual(access_hash,first.access)
  await assert.rejects(handle(db,{action:'inbox'}))
  await assert.rejects(handle(db,{action:'thread',id}))
  await assert.rejects(handle(db,{action:'thread',access:'a'.repeat(64)}))
  await assert.rejects(handle(db,{action:'bookingStatus',id,status:'confirmed',...first}))
  await handle(db,{action:'message',...first,sender:'owner',message:'Olá'})
  await handle(db,{action:'message',id,message:'Bom dia'},'owner')
  const result=await handle(db,{action:'thread',...first})
  assert.deepEqual(result.messages.map(m=>m.sender),['client','owner'])
  assert.equal(result.booking.email,undefined)
  assert.equal((await handle(db,{action:'thread',...second})).messages.length,0)
})
