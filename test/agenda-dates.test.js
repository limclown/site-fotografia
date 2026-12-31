import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash,randomUUID} from 'node:crypto'
import {bookingActions,handleBooking} from '../lib/bookings.js'
import {handle} from '../lib/gallery.js'

test('Só o fotógrafo pode verificar a conexão do e-mail',async()=>{
  const db=fixture()
  let calls=0
  db.verifyEmail=()=>{calls++;return {connected:true}}
  await assert.rejects(handle(db,{action:'verifyEmail'}))
  assert.equal(calls,0)
  assert.deepEqual(await handle(db,{action:'verifyEmail'},'owner'),{connected:true})
  assert.equal(calls,1)
})

test('O login encaminha e-mail e senha informados ao provedor de autenticação',async()=>{
  const db={login:(email,password)=>({email,password})}
  const credentials={email:'usuario@example.org',password:'teste-local'}
  assert.deepEqual(await handle(db,{action:'login',...credentials}),credentials)
})

function fixture(rows=[]){
  const bookings=[...rows],writes=[],reads=[],emails=[],messages=[]
  const db={
    bookings,writes,reads,emails,storedMessages:messages,
    requireOwner:token=>{if(token!=='owner') throw Error('Acesso negado.')},
    async createBooking(batch){
      writes.push(batch)
      assert.ok(Array.isArray(batch))
      if(batch.some(row=>bookings.some(b=>b.day===row.day && ['confirmed','blocked'].includes(b.status))))
        throw Error('Esta data já está ocupada.')
      bookings.push(...batch)
    },
    getBooking:where=>bookings.find(b=>Object.entries(where).every(([key,value])=>b[key]===value)),
    messages:id=>{reads.push(id);return messages.filter(m=>m.booking_id===id)},
    addMessage:row=>messages.push(row),
    sendEmail:async mail=>{emails.push(mail)}
  }
  return db
}

test('O fotógrafo bloqueia várias datas em uma única gravação',async()=>{
  const db=fixture(),days=['2099-01-01','2099-01-02','2099-01-03']
  assert.ok(bookingActions.has('blockDates'))
  await assert.rejects(handleBooking(db,{action:'blockDates',days}))
  assert.equal(db.writes.length,0)
  await handleBooking(db,{action:'blockDates',days},'owner')
  assert.deepEqual(db.writes,[days.map(day=>({day,status:'blocked'}))])
  assert.equal(db.emails.length,0)
})

test('O lote aceita 366 datas e rejeita entradas inválidas antes de gravar',async()=>{
  const dates=Array.from({length:367},(_,i)=>new Date(Date.UTC(2096,0,1+i)).toISOString().slice(0,10))
  const invalid=[undefined,null,[],[''],['2099-01-01','2099-01-01'],['2001-01-01'],
    ['2099-02-30'],['2099-01-01',''],[null],['2099-1-1'],dates]
  const db=fixture()
  for(const days of invalid){
    await assert.rejects(handleBooking(db,{action:'blockDates',days},'owner'))
  }
  assert.equal(db.writes.length,0)
  await handleBooking(db,{action:'blockDates',days:dates.slice(0,366)},'owner')
  assert.equal(db.writes.length,1)
  assert.equal(db.bookings.length,366)
})

test('Conflito informado pelo banco impede o bloqueio do lote',async()=>{
  const db=fixture([{day:'2099-01-02',status:'confirmed'}])
  await assert.rejects(handleBooking(db,{action:'blockDates',days:['2099-01-01','2099-01-02']},'owner'))
  assert.equal(db.writes.length,1)
  assert.deepEqual(db.bookings,[{day:'2099-01-02',status:'confirmed'}])
})

test('Pedido cancelado não permite acesso do cliente nem novas mensagens',async()=>{
  const access='a'.repeat(64),id=randomUUID()
  const booking={id,day:'2099-01-01',status:'cancelled',name:'Ana',email:'ana@example.org',
    access_hash:createHash('sha256').update(access).digest('hex')}
  const db=fixture([booking])
  db.storedMessages.push({booking_id:id,sender:'owner',message:'Histórico privado'})
  await assert.rejects(handleBooking(db,{action:'thread',access}))
  await assert.rejects(handleBooking(db,{action:'message',access,message:'Olá'}))
  assert.deepEqual(db.reads,[])
  assert.equal(db.storedMessages.length,1)
  assert.equal(db.emails.length,0)
  await assert.rejects(handleBooking(db,{action:'thread',id}))
  const result=await handleBooking(db,{action:'thread',id},'owner')
  assert.equal(result.booking.status,'cancelled')
  assert.equal(result.messages[0].message,'Histórico privado')
  assert.deepEqual(db.reads,[id])
  await assert.rejects(handleBooking(db,{action:'message',id,message:'Olá'},'owner'))
  assert.equal(db.storedMessages.length,1)
  assert.equal(db.emails.length,0)
})
