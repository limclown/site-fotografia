import {createHash,randomBytes,randomUUID} from 'node:crypto'
import {photographer,website,emailContent} from './mail.js'

export const bookingActions=new Set(['availability','book','inbox','thread','message','blockDate','blockDates','bookingStatus'])
function requireValue(ok,message='Confira os dados enviados.') {
  if(!ok) throw Error(message)
}
function field(value,max,required=false) {
  const result=typeof value==='string'?value.trim():''
  requireValue(result.length<=max && (!required||result.length>0))
  return result||null
}
function validateDay(day,today) {
  const date=new Date(day+'T12:00:00Z')
  requireValue(typeof day==='string' && /^\d{4}-\d\d-\d\d$/.test(day) && Number.isFinite(+date) &&
    date.toISOString().slice(0,10)===day && day>=today && day<='9999-12-31','Escolha uma data válida a partir de hoje.')
}
function digest(code) {
  return createHash('sha256').update(code).digest('hex')
}
function validAddress(email) {
  return typeof email==='string' && /^[a-z0-9_+.-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(email) &&
    !email.startsWith('.') && !email.includes('..') && !email.includes('.@')
}
async function deliver(send,mail) {
  if(!send || !validAddress(mail.to)) return false
  try {
    await send(mail)
    return true
  } catch {
    // A conversa já foi salva. Uma falha de envio não deve duplicar o pedido.
    return false
  }
}
export async function handleBooking(db,input,token,sendEmail=db.sendEmail) {
  const {action,day,id,access}=input
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date())
  if(action==='availability') return {today,busy:await db.busyDates(today)}
  if(action==='book'){
    validateDay(day,today)
    const name=field(input.name,80,true),email=field(input.email,160),phone=field(input.phone,35)
    const details=field(input.details,1000,true)
    requireValue(validAddress(email),'Informe um e-mail válido para receber o link privado.')
    requireValue(!phone||(/^[+() .\d-]+$/.test(phone)&&phone.replace(/\D/g,'').length>=8),'Confira o telefone.')
    requireValue(!(await db.busyDates(day,day)).includes(day),'Data ocupada. Escolha outra data.')
    const access=randomBytes(32).toString('hex')
    const id=randomUUID()
    await db.createBooking({id,day,name,email,phone,details,access_hash:digest(access)})
    const date=day.split('-').reverse().join('/')
    const [ownerSent,clientSent]=await Promise.all([
      deliver(sendEmail,{to:photographer,subject:'Novo pedido de agendamento · '+date,
        ...emailContent({label:'Agenda do fotógrafo',title:'Novo pedido de ensaio',date,
          message:'Confira os dados do pedido no painel e responda ao cliente.',
          button:'Ver pedido',href:website+'#pedido/'+id})}),
      deliver(sendEmail,{to:email,subject:'Seu pedido de agendamento · Limclown',
        ...emailContent({label:'Agendamento',title:'Recebi seu pedido',date,
          message:'A data aguarda confirmação. Você pode acompanhar o pedido e falar comigo pelo site.',
          button:'Acompanhar pedido',href:website+'#conversa/'+access,
          note:'Guarde este e-mail. Quem tiver o link poderá ler e responder na conversa. Se você não solicitou o ensaio, ignore esta mensagem.'})})
    ])
    return {access,emailSent:clientSent&&ownerSent,clientSent}
  }
  const conversation=action==='thread'||action==='message'
  const client=conversation && Object.hasOwn(input,'access')
  if(client) requireValue(typeof access==='string' && /^[a-f0-9]{64}$/.test(access),'Link privado inválido.')
  else await db.requireOwner(token)
  if(action==='inbox') return {items:await db.inbox()}
  if(action==='blockDates'){
    const {days}=input
    requireValue(Array.isArray(days) && days.length>0 && days.length<=366 && new Set(days).size===days.length,
      'Escolha de 1 a 366 datas diferentes.')
    for(const date of days) validateDay(date,today)
    await db.createBooking(days.map(day=>({day,status:'blocked'})))
    return {saved:true}
  }
  if(action==='blockDate'){
    validateDay(day,today)
    return db.createBooking({day,status:'blocked'})
  }
  if(!client) requireValue(typeof id==='string'&&/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id))
  const item=await db.getBooking(client?{access_hash:digest(access)}:{id})
  requireValue(item && !(client && item.status==='cancelled'),'Pedido indisponível. Confira o link.')
  if(action==='bookingStatus'){
    if(item.status==='blocked'){
      requireValue(input.status==='released')
      await db.unblock(item.id)
    } else {
      requireValue(['pending','confirmed'].includes(item.status) &&
        (input.status==='cancelled'||(input.status==='confirmed'&&item.status==='pending')),'Pedido já atualizado.')
      if(input.status==='confirmed') validateDay(item.day,today)
      await db.updateBooking(item,input.status)
    }
    return {saved:true}
  }
  requireValue(item.status!=='blocked')
  if(action==='message'){
    requireValue(item.status!=='cancelled','Pedido encerrado.')
    const message=field(input.message,2000,true)
    await db.addMessage({booking_id:item.id,sender:client?'client':'owner',message})
    if(client) return {sent:true}
    const emailSent=await deliver(sendEmail,{to:item.email,subject:'Você tem uma resposta · Limclown',
      ...emailContent({label:'Conversa',title:'Você tem uma resposta',date:item.day.split('-').reverse().join('/'),
        message:'O fotógrafo respondeu ao seu pedido. Use o link privado do primeiro e-mail para ler a mensagem e responder no site.'})})
    return {sent:true,emailSent}
  }
  const messages=await db.messages(item.id)
  return {booking:{day:item.day,status:item.status,details:item.details,...(client?{}:
    {name:item.name,email:item.email,phone:item.phone})},messages}
}
