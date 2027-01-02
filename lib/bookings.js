import {readEntry,validChatText} from './receipts.js'
import {createHash,randomBytes,randomUUID} from 'node:crypto'
import {photographer,website,emailContent} from './mail.js'
import {termsVersion,identityNoticeVersion} from '../public/contract.js'
import {issueTermsReceipt,readTermsReceipt} from './terms-acceptance.js'
import {validateIdentity} from './contractor-identity.js'
import {PublicError} from './public-error.js'

export const bookingActions=new Set(['availability','termsReceipt','book','inbox','thread','message','receipt','blockDate','blockDates','bookingStatus','setQuote','acceptRules','cancelBooking','contractorIdentity'])
function requireValue(ok,message='Confira os dados enviados.') {
  if(!ok) throw new PublicError(message)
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
export async function handleBooking(db,input,token,sendEmail=db.sendEmail,requestContext={}) {
  const {action,day,id,access}=input
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date())
  if(action==='availability') return {today,busy:await db.busyDates(today)}
  if(action==='termsReceipt'){
    requireValue(input.termsVersion===termsVersion && input.nonRefundableAcknowledged===true,
      'Confira os termos e a condição da entrada.')
    let scope='booking'
    if(Object.hasOwn(input,'access')){
      requireValue(typeof access==='string' && /^[a-f0-9]{64}$/.test(access),'Link privado inválido.')
      const item=await db.getBooking({access_hash:digest(access)})
      requireValue(item?.status==='pending','Pedido indisponível.')
      scope='existing:'+digest(access)
    }
    return issueTermsReceipt(requestContext,input.environment,scope)
  }
  if(action==='book'){
    validateDay(day,today)
    const name=field(input.name,80,true),email=field(input.email,160),phone=field(input.phone,35)
    const details=field(input.details,1000,true)
    requireValue(validAddress(email),'Informe um e-mail válido para receber o link privado.')
    requireValue(input.rulesAccepted===true && input.nonRefundableAcknowledged===true && input.termsVersion===termsVersion,
      'Leia e aceite as regras de contratação e a condição da entrada antes de solicitar a data.')
    const acceptance=readTermsReceipt(input.acceptanceReceipt)
    requireValue(!phone||(/^[+() .\d-]+$/.test(phone)&&phone.replace(/\D/g,'').length>=8),'Confira o telefone.')
    requireValue(!(await db.busyDates(day,day)).includes(day),'Data ocupada. Escolha outra data.')
    const access=randomBytes(32).toString('hex')
    const id=randomUUID()
    await db.createBooking({id,day,name,email,phone,details,access_hash:digest(access),
      rules_accepted_at:acceptance.acceptedAt,rules_version:termsVersion,rules_acceptance_evidence:acceptance})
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
  const conversation=['thread','message','receipt','acceptRules','cancelBooking','contractorIdentity'].includes(action)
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
  if(action==='contractorIdentity'){
    requireValue(client && item.status==='confirmed' && (item.contractor_identity_at||null)===(input.expectedIdentityAt||null),
      'O pedido ou os dados mudaram. Atualize a conversa.')
    requireValue(input.noticeAcknowledged===true && input.noticeVersion===identityNoticeVersion,
      'Leia o aviso de uso dos dados antes de enviar.')
    const identity=validateIdentity(input.identity)
    await db.saveIdentity(item,identity,identityNoticeVersion)
    return {saved:true}
  }
  if(action==='cancelBooking'){
    requireValue(client && input.confirmCancellation===true && ['pending','confirmed'].includes(item.status),
      'Confirme o cancelamento pelo link privado do pedido.')
    await db.updateBooking(item,'cancelled')
    const emailSent=await deliver(sendEmail,{to:photographer,subject:'Pedido cancelado pelo cliente · Limclown',
      ...emailContent({label:'Agenda do fotógrafo',title:'Pedido cancelado pelo cliente',date:item.day.split('-').reverse().join('/'),
        message:'O cliente cancelou pelo link privado. A reserva deixou de ocupar a data. Confira o histórico e eventuais devoluções conforme as regras.',
        button:'Ver pedido',href:website+'#pedido/'+item.id})})
    return {cancelled:true,emailSent}
  }
  if(action==='setQuote'){
    requireValue(item.status==='pending','Somente pedidos pendentes podem receber orçamento.')
    const total=input.totalCents
    requireValue(Number.isSafeInteger(total) && total>=1 && total<=100000000,'Informe um valor válido para a cobertura.')
    const scope=item.quote?.scope||null
    const quote={id:randomUUID(),totalCents:total,scope,termsVersion}
    await db.updateContract(item,{quote,quote_accepted_at:null,entry_verified_at:null})
    const emailSent=await deliver(sendEmail,{to:item.email,subject:'Orçamento disponível · Limclown',
      ...emailContent({label:'Agendamento',title:'Seu orçamento está disponível',date:item.day.split('-').reverse().join('/'),
        message:'Abra o link privado do primeiro e-mail para consultar o valor e combinar o pagamento da entrada.'})})
    return {saved:true,emailSent}
  }
  if(action==='acceptRules'){
    requireValue(client && item.status==='pending' && input.rulesAccepted===true &&
      input.nonRefundableAcknowledged===true && input.termsVersion===termsVersion,
      'Confira e aceite expressamente as regras e a condição da entrada.')
    if(!item.rules_accepted_at || item.rules_version!==termsVersion){
      const acceptance=readTermsReceipt(input.acceptanceReceipt,'existing:'+digest(access))
      await db.updateContract(item,{rules_accepted_at:acceptance.acceptedAt,rules_version:termsVersion,rules_acceptance_evidence:acceptance})
    }
    return {saved:true}
  }
  if(action==='bookingStatus'){
    if(item.status==='blocked'){
      requireValue(input.status==='released')
      await db.unblock(item.id)
    } else {
      requireValue(['pending','confirmed'].includes(item.status) &&
        (input.status==='cancelled'||(input.status==='confirmed'&&item.status==='pending')),'Pedido já atualizado.')
      if(input.status==='confirmed') {
        validateDay(item.day,today)
        requireValue(item.quote && item.rules_accepted_at && item.rules_version===termsVersion && input.quoteId===item.quote.id && input.paymentVerified===true,
          'Informe o valor, confirme o aceite das regras e verifique a entrada antes de confirmar.')
        await db.updateContract(item,{status:'confirmed',entry_verified_at:new Date().toISOString()},true)
        const emailSent=await deliver(sendEmail,{to:item.email,subject:'Reserva confirmada · Limclown',
          ...emailContent({label:'Agendamento',title:'Sua reserva foi confirmada',date:item.day.split('-').reverse().join('/'),
            message:'Abra o link privado enviado no primeiro e-mail para informar seu CPF e endereço residencial com segurança.'})})
        return {saved:true,emailSent}
      } else await db.updateBooking(item,input.status)
    }
    return {saved:true}
  }
  requireValue(item.status!=='blocked')
  if(action==='message'){
    requireValue(item.status!=='cancelled','Pedido encerrado.')
    const attached=input.receipt!==undefined
    const message=field(input.message,attached?1900:2000,!attached)
    requireValue(validChatText(message),'Texto reservado para comprovantes.')
    const row={booking_id:item.id,sender:client?'client':'owner',message}
    if(attached) {
      await db.receipts.save(row,input.receipt,record=>db.addMessage(record))
    } else await db.addMessage(row)
    if(client) return {sent:true}
    const emailSent=await deliver(sendEmail,{to:item.email,subject:'Você tem uma resposta · Limclown',
      ...emailContent({label:'Conversa',title:'Você tem uma resposta',date:item.day.split('-').reverse().join('/'),
        message:'O fotógrafo respondeu ao seu pedido. Use o link privado do primeiro e-mail para ler a mensagem e responder no site.'})})
    return {sent:true,emailSent}
  }
  const validNumber=value=>typeof value==='string' && /^[1-9]\d{0,18}$/.test(value) && BigInt(value)<=9223372036854775807n
  if(action==='receipt'){
    requireValue(validNumber(input.messageId),'Comprovante indisponível.')
    const row=await db.receiptMessage(item.id,input.messageId)
    requireValue(row && row.booking_id===item.id,'Comprovante indisponível.')
    return db.receipts.load(row)
  }
  const after=input.after
  requireValue(after===undefined || validNumber(after),'Posição de mensagem inválida.')
  const messages=(await db.messages(item.id,after)).map(readEntry)
  return {booking:{day:item.day,status:item.status,details:item.details,quote:item.quote||null,
    rulesAcceptedAt:item.rules_accepted_at||null,rulesVersion:item.rules_version||null,
    quoteAcceptedAt:item.quote_accepted_at||null,entryVerifiedAt:item.entry_verified_at||null,
    identityReceivedAt:item.contractor_identity_at||null,...(client?{}:
    {name:item.name,email:item.email,phone:item.phone,rulesAcceptanceEvidence:item.rules_acceptance_evidence||null,
      identity:item.contractor_identity?await db.readIdentity(item):null})},messages}
}
