import {createHash,randomBytes} from 'node:crypto'

export const bookingActions=new Set(['availability','book','inbox','thread','message','blockDate','bookingStatus'])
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
export async function handleBooking(db,input,token) {
  const {action,day,id,access}=input
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date())
  if(action==='availability') return {today,busy:await db.busyDates(today)}
  if(action==='book'){
    validateDay(day,today)
    const name=field(input.name,80,true),email=field(input.email,160),phone=field(input.phone,35)
    const details=field(input.details,1000,true)
    requireValue(email||phone,'Informe e-mail ou telefone.')
    requireValue(!email||/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),'Confira o e-mail.')
    requireValue(!phone||(/^[+() .\d-]+$/.test(phone)&&phone.replace(/\D/g,'').length>=8),'Confira o telefone.')
    requireValue(!(await db.busyDates(day,day)).includes(day),'Data ocupada. Escolha outra data.')
    const access=randomBytes(32).toString('hex')
    await db.createBooking({day,name,email,phone,details,access_hash:digest(access)})
    return {access}
  }
  const conversation=action==='thread'||action==='message'
  const client=conversation && Object.hasOwn(input,'access')
  if(client) requireValue(typeof access==='string' && /^[a-f0-9]{64}$/.test(access),'Link privado inválido.')
  else await db.requireOwner(token)
  if(action==='inbox') return {items:await db.inbox()}
  if(action==='blockDate'){
    validateDay(day,today)
    return db.createBooking({day,status:'blocked'})
  }
  if(!client) requireValue(typeof id==='string'&&/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id))
  const item=await db.getBooking(client?{access_hash:digest(access)}:{id})
  requireValue(item,'Pedido indisponível. Confira o link.')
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
    const message=field(input.message,2000,true)
    await db.addMessage({booking_id:item.id,sender:client?'client':'owner',message})
    return {sent:true}
  }
  const messages=await db.messages(item.id)
  return {booking:{day:item.day,status:item.status,details:item.details,...(client?{}:
    {name:item.name,email:item.email,phone:item.phone})},messages}
}
