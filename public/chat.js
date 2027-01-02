const maxSize=3*1024*1024
const extensions={pdf:'PDF',jpg:'JPG',png:'PNG',webp:'WebP'}
const time=new Intl.DateTimeFormat('pt-BR',{hour:'2-digit',minute:'2-digit',timeZone:'America/Sao_Paulo'})
const date=new Intl.DateTimeFormat('pt-BR',{day:'2-digit',month:'long',year:'numeric',timeZone:'America/Sao_Paulo'})
const sizeLabel=bytes=>bytes>=1048576?(bytes/1048576).toFixed(1).replace('.',',')+' MB':Math.max(1,Math.ceil(bytes/1024))+' KB'
const clip='<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M20 11 11 20a6 6 0 0 1-8-9l10-10a4 4 0 0 1 6 6L9 17a2 2 0 0 1-3-3l9-9"/></svg>'

export const chatMarkup='<div class="messages" role="log" aria-label="Histórico de mensagens"></div>'+
  '<form id="reply">'+
  '<label class="chat-field"><span>Mensagem</span><textarea name="message" maxlength="2000" rows="2" placeholder="Escreva sua mensagem…"></textarea></label>'+
  '<input type="file" id="receipt-file" hidden accept=".pdf,.jpeg,.jpg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp">'+
  '<div class="chat-tools"><button class="action" type="submit">Enviar mensagem</button>'+
  '<button type="button" class="attach-receipt" aria-label="Anexar comprovante de pagamento">'+clip+'Comprovante</button></div>'+
  '<div class="chat-file" hidden><span class="file-type"></span><span><strong>Comprovante de pagamento</strong><small></small></span>'+
  '<button class="remove-receipt" type="button" aria-label="Remover comprovante">×</button></div>'+
  '<div class="chat-hint">PDF, JPG, PNG ou WebP · Até 3 MB</div><div class="chat-feedback" role="status"></div></form>'

async function encodeFile(file){
  const bytes=await file.arrayBuffer()
  const parts=[]
  const array=new Uint8Array(bytes)
  for(let i=0;i<array.length;i+=16384)
    parts.push(String.fromCharCode(...array.subarray(i,i+16384)))
  return {data:btoa(parts.join(''))}
}
function node(tag,className,text){
  const element=document.createElement(tag)
  if(className) element.className=className
  if(text) element.textContent=text
  return element
}

export function setupChat({panel,owner,key,api,notify,refresh}) {
  const find=s=>panel.querySelector(s)
  const form=find('#reply'),log=find('.messages'),field=form.elements.message
  const file=find('#receipt-file'),pending=find('.chat-file'),status=find('.chat-feedback')
  const attach=find('.attach-receipt'),send=find('[type=submit]')
  let cursor,lastDay,busy=false
  function setFile(value){
    if(!value) file.value=''
    pending.hidden=!value
    field.maxLength=value?1900:2000
    field.placeholder=value?'Escreva uma mensagem opcional…':'Escreva sua mensagem…'
    send.textContent=value?'Enviar comprovante':'Enviar mensagem'
    attach.hidden=Boolean(value)
    status.textContent=''
    if(value){
      pending.querySelector('.file-type').textContent=value.name.split('.').at(-1).toUpperCase().slice(0,4)
      pending.querySelector('small').textContent=value.name+' · '+sizeLabel(value.size)
    }
  }
  attach.onclick=()=>file.click()
  find('.remove-receipt').onclick=()=>{setFile(null);attach.focus()}
  file.onchange=()=>{
    const selected=file.files[0]
    if(!selected) return setFile(null)
    if(!/\.(pdf|jpe?g|png|webp)$/i.test(selected.name)||!selected.size||selected.size>maxSize){
      setFile(null)
      status.textContent='Escolha um PDF, JPG, PNG ou WebP com até 3 MB.'
      return
    }
    setFile(selected)
  }

  function receiptCard(msg){
    const doc=msg.receipt
    const card=node('div','receipt-card')
    const icon=node('span','file-type',extensions[doc.type])
    const title=node('div','receipt-title')
    title.append(node('strong','','Comprovante de pagamento'),node('small','',sizeLabel(doc.size)+' · Arquivo protegido'))
    const download=node('button','download-receipt','Baixar comprovante')
    download.type='button'
    const feedback=node('span','receipt-result')
    feedback.setAttribute('role','status')
    download.onclick=async()=>{
      download.disabled=true
      feedback.textContent='Verificando arquivo…'
      try {
        const {data}=await api('receipt',{...key,messageId:msg.id})
        const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0))
        if(bytes.length!==doc.size)
          throw Error('O arquivo recebido não corresponde ao comprovante.')
        if(!panel.isConnected) return
        const link=node('a')
        const url=URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'}))
        link.href=url
        link.download='comprovante-'+msg.created_at.slice(0,10)+'.'+doc.type
        link.click()
        setTimeout(()=>URL.revokeObjectURL(url),30000)
        feedback.textContent='Integridade verificada.'
      } catch(error){feedback.textContent=error.message}
      finally{download.disabled=false}
    }
    card.append(icon,title,download,feedback)
    return card
  }
  function append(messages){
    if(!messages.length) return
    const pinned=log.scrollHeight-log.clientHeight-log.scrollTop<44
    const fragment=document.createDocumentFragment()
    for(const msg of messages){
      const created=new Date(msg.created_at)
      const day=date.format(created)
      if(day!==lastDay){
        fragment.append(node('span','chat-day',day))
        lastDay=day
      }
      const mine=msg.sender===(owner?'owner':'client')
      const bubble=node('div',mine?'mine':'')
      const sender=mine?'Você':owner?'Cliente':'Fotógrafo'
      bubble.append(node('small','',sender+' · '+time.format(created)))
      if(msg.message) bubble.append(node('p','',msg.message))
      if(msg.receipt) bubble.append(receiptCard(msg))
      fragment.append(bubble)
      cursor=msg.id
    }
    log.append(fragment)
    if(pinned) log.scrollTop=log.scrollHeight
  }
  field.onkeydown=event=>{
    if((event.ctrlKey||event.metaKey) && event.key==='Enter' && !event.isComposing){
      event.preventDefault()
      form.requestSubmit()
    }
  }
  form.onsubmit=async event=>{
    event.preventDefault()
    if(busy || form.hidden) return
    const message=field.value.trim(),selected=file.files[0]
    if(!message && !selected){
      status.textContent='Escreva uma mensagem ou anexe um comprovante.'
      field.focus()
      return
    }
    if(message.length>field.maxLength){
      status.textContent='Com o comprovante, use até 1.900 caracteres.'
      return
    }
    busy=true
    form.inert=true
    status.textContent=selected?'Protegendo e enviando comprovante…':'Enviando…'
    try {
      const receipt=selected?await encodeFile(selected):undefined
      const result=await api('message',{...key,message,receipt})
      field.value=''
      setFile(null)
      status.textContent=selected?'Comprovante enviado.':'Mensagem enviada.'
      if(owner) notify(result.emailSent?'Resposta salva e aviso enviado por e-mail.':'Resposta salva. O aviso por e-mail falhou.')
      try {
        await refresh()
        log.scrollTop=log.scrollHeight
      } catch {status.textContent='Envio salvo. Atualize a conversa para vê-lo.'}
    } catch(error){status.textContent=error.message}
    finally {
      busy=false
      form.inert=false
    }
  }
  return {append,get cursor(){return cursor},get busy(){return busy}}
}
