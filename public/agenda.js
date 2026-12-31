const displayDay=day=>day.split('-').reverse().join('/')
const states={pending:'Aguardando confirmação',confirmed:'Confirmado',cancelled:'Cancelado',blocked:'Bloqueado'}
const formatTime=new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'})
const pad=n=>String(n).padStart(2,'0')

function calendar(root,{today,busy},onPick) {
  const occupied=new Set(busy)
  let month=new Date(today.slice(0,7)+'-01T12:00Z')
  let choice=''
  function draw(){
    const year=month.getUTCFullYear(),number=month.getUTCMonth()
    const prefix=year+'-'+pad(number+1)
    const last=new Date(Date.UTC(year,number+1,0)).getUTCDate()
    const title=month.toLocaleDateString('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'})
    root.innerHTML=`<div class="row month"><button type="button" class="circle" aria-label="Mês anterior" ${prefix<=today.slice(0,7)?'disabled':''}>‹</button>
      <strong aria-live="polite">${title}</strong><button type="button" class="circle" aria-label="Próximo mês" ${year===9999&&number===11?'disabled':''}>›</button></div>
      <div class="days">${['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'].map(d=>'<span>'+d+'</span>').join('')}</div>
      <div class="calendar-key"><span>Disponível</span><span>Ocupado</span></div>`
    const grid=root.querySelector('.days')
    for(let i=0;i<month.getUTCDay();i++) grid.append(document.createElement('span'))
    for(let i=1;i<=last;i++){
      const day=prefix+'-'+pad(i),button=document.createElement('button')
      button.type='button'
      button.textContent=i
      button.dataset.day=day
      button.classList.toggle('busy',occupied.has(day))
      button.disabled=day<today || occupied.has(day)
      button.setAttribute('aria-label',displayDay(day)+(occupied.has(day)?' · Ocupado':day<today?' · Data passada':' · Disponível'))
      button.setAttribute('aria-pressed',String(day===choice))
      button.onclick=()=>{
        grid.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed','false')
        button.setAttribute('aria-pressed','true')
        choice=day
        onPick(day)
      }
      grid.append(button)
    }
    for(const [i,button] of root.querySelectorAll('.month button').entries()) button.onclick=()=>{
      month.setUTCMonth(number+(i?1:-1))
      draw()
    }
  }
  draw()
}

export function agendaUI({app,api,footer,escapeHtml,notify,email,instagram}) {
  const find=selector=>app.querySelector(selector)
  function render(markup){
    app.innerHTML='<section class="agenda">'+markup+'</section>'+footer
  }
  function busy(button,work){
    button.disabled=true
    return work().catch(error=>notify(error.message)).finally(()=>{button.disabled=false})
  }
  let deliveryNotice
  async function contact(){
    render(`<small>Contato</small><h1>Vamos <em>conversar?</em></h1>
      <div class="booking-layout">
        <div>
          <h2>Escolha uma data</h2><div class="calendar" id="calendar"><p role="status">Consultando a agenda…</p></div>
          <p>O pedido fica pendente até a confirmação do fotógrafo. A resposta chega aqui no site. Após enviar, copie o link privado da conversa.</p>
          <a class="text" href="#conversa">Já tenho um link de atendimento ↗</a>
        </div>
        <form id="booking-form">
          <h2>Solicitar agendamento</h2><p id="chosen-day" role="status">Selecione um dia no calendário.</p>
          <label>Nome<input name="name" required maxlength="80" autocomplete="name"></label>
          <label>E-mail para receber o link privado<input type="email" name="email" maxlength="160" required autocomplete="email"></label>
          <label>Telefone ou WhatsApp<input type="tel" name="phone" maxlength="35" autocomplete="tel"></label>
          <p>O telefone é opcional. Você receberá um aviso por e-mail quando o fotógrafo responder.</p>
          <label>Sobre o ensaio<textarea name="details" required maxlength="1000" rows="4" placeholder="Tipo de ensaio, cidade e horário desejado"></textarea></label>
          <button class="action" disabled>Solicitar agendamento</button>
        </form>
      </div><div class="tools contact-links"><a href="mailto:${email}">${email} ↗</a>
      <a href="${instagram}" target="_blank" rel="noopener">@limclown ↗</a></div>`)
    const form=find('#booking-form'),submit=form.querySelector('button'),root=find('#calendar')
    let day
    async function refresh(){
      const data=await api('availability')
      calendar(root,data,value=>{
        day=value
        find('#chosen-day').textContent='Data escolhida · '+displayDay(day)
        submit.disabled=false
      })
    }
    form.onsubmit=async event=>{
      event.preventDefault()
      if(!day || submit.disabled) return
      const fields=Object.fromEntries(new FormData(form))
      submit.disabled=true
      try {
        const {access,clientSent}=await api('book',{...fields,day})
        deliveryNotice={access,clientSent}
        location.hash='conversa/'+access
      } catch(error) {
        notify(error.message)
        submit.disabled=false
        if(error.message.includes('ocupada')) {
          day=null;submit.disabled=true
          find('#chosen-day').textContent='Escolha outra data.'
          await refresh()
        }
      }
    }
    try {await refresh()} catch(error){
      root.innerHTML='<button class="pill">Tentar carregar a agenda novamente</button>'
      root.querySelector('button').onclick=contact
      notify(error.message)
    }
  }

  async function inbox(){
    const {items}=await api('inbox')
    if(location.hash!=='#agenda') return
    render(`<div class="row"><div><small>Painel do fotógrafo</small><h1>Agenda</h1></div>
      <div class="tools"><a class="pill" href="#painel">Voltar às galerias</a><button class="pill" id="reload-inbox">Atualizar</button></div></div>
      <div class="booking-layout"><div><h2>Disponibilidade</h2>
      <form id="block-date"><label>Bloquear dia<input type="date" name="day" required></label><button class="action">Bloquear data</button></form>
      <div id="blocks"></div></div>
      <div><h2>Pedidos e conversas</h2><div id="requests"></div></div></div>`)
    find('#reload-inbox').onclick=inbox
    const block=find('#block-date')
    block.onsubmit=e=>{
      e.preventDefault()
      return busy(block.querySelector('button'),async()=>{
        await api('blockDate',{day:block.elements.day.value})
        await inbox()
      })
    }
    const requests=find('#requests')
    for(const item of items){
      if(item.status==='blocked'){
        const row=document.createElement('div')
        row.className='row blocked-day'
        row.innerHTML='<span>'+displayDay(item.day)+'</span><button class="pill">Liberar dia</button>'
        const button=row.querySelector('button')
        button.onclick=()=>busy(button,async()=>{
          await api('bookingStatus',{id:item.id,status:'released'})
          await inbox()
        })
        find('#blocks').append(row)
        continue
      }
      const link=document.createElement('a')
      link.className='request-link'
      link.href='#pedido/'+item.id
      const last=item.photo_messages?.[0]
      link.innerHTML=`<small>${displayDay(item.day)} · ${states[item.status]}</small>
        <h3>${escapeHtml(item.name)} ↗</h3><p>${escapeHtml(item.details)}</p>
        <span>${last?(last.sender==='client'?'Mensagem do cliente':'Resposta enviada')+' · '+formatTime.format(new Date(last.created_at)):'Novo pedido'}</span>`
      requests.append(link)
    }
    if(!requests.children.length) requests.textContent='Nenhum pedido recebido.'
  }

  async function thread(value,owner){
    if(!value){
      render(`<form id="open-thread"><h1>Acompanhar pedido</h1><label>Link privado<input name="link" required></label>
        <button class="action">Abrir conversa</button></form>`)
      find('form').onsubmit=e=>{
        e.preventDefault()
        const code=e.currentTarget.elements.link.value.trim().split('/').pop()
        if(!/^[a-f0-9]{64}$/.test(code)) return notify('Confira o link privado.')
        location.hash='conversa/'+code
      }
      return
    }
    const key=owner?{id:value}:{access:value}
    const hash=location.hash
    const data=await api('thread',key)
    if(location.hash!==hash) return
    const item=data.booking
    render(`<div class="conversation">
      <a class="text" href="${owner?'#agenda':'#contato'}">← ${owner?'Agenda':'Contato'}</a>
      <h1>${owner?escapeHtml(item.name):'Meu agendamento'}</h1>
      <div class="row"><strong>${displayDay(item.day)}</strong><small id="booking-status"></small></div>
      <p class="details">${escapeHtml(item.details)}</p>
      ${owner?`<p>${[item.phone,item.email].filter(Boolean).map(escapeHtml).join(' · ')}</p><div class="tools" id="booking-controls"></div>`:
        '<div class="private-link"><label>Link privado da conversa<input readonly></label><button class="pill" id="copy-link">Copiar link</button><p>Guarde o link para consultar a resposta aqui. Quem tiver o link poderá ler e responder.</p></div>'}
      <div class="row"><h2>Mensagens</h2><button class="pill" id="update-thread">Atualizar</button></div>
      <div class="messages" role="log"></div>
      <form id="reply"><label>Mensagem<textarea name="message" required maxlength="2000" rows="3"></textarea></label>
        <button class="action">Enviar mensagem</button></form></div>`)
    const panel=find('.conversation'),log=find('.messages'),form=find('#reply')
    if(!owner){
      const link=find('.private-link input')
      link.value=location.href
      if(deliveryNotice?.access===value){
        const notice=document.createElement('p')
        notice.setAttribute('role','status')
        notice.textContent=deliveryNotice.clientSent?'Pedido recebido. Enviamos o link privado por e-mail.':
          'Pedido recebido. O envio por e-mail falhou. Copie e guarde o link abaixo para voltar à conversa.'
        find('.private-link').prepend(notice)
        deliveryNotice=null
      }
      link.onclick=()=>link.select()
      find('#copy-link').onclick=async()=>{
        try {await navigator.clipboard.writeText(link.value);notify('Link copiado.')}
        catch {link.select();notify('Selecione e copie o link privado.')}
      }
    }
    function show({booking,messages}){
      find('#booking-status').textContent=states[booking.status]
      if(owner) {
        const controls=find('#booking-controls')
        controls.replaceChildren()
        for(const [status,title] of [['confirmed','Confirmar data'],['cancelled','Cancelar pedido']]){
          if(booking.status==='cancelled' || booking.status===status) continue
          const button=document.createElement('button')
          button.className=status==='confirmed'?'action':'pill'
          button.textContent=title
          button.onclick=()=>{
            if(status==='cancelled' && !confirm('Cancelar este pedido e liberar a data, caso esteja confirmada?')) return
            busy(button,async()=>{
              await api('bookingStatus',{id:value,status})
              await refresh()
            })
          }
          controls.append(button)
        }
      }
      const pinned=log.scrollHeight-log.clientHeight-log.scrollTop<40
      log.replaceChildren()
      if(!messages.length) log.textContent='A conversa começa aqui.'
      for(const msg of messages){
        const mine=msg.sender===(owner?'owner':'client')
        const bubble=document.createElement('div')
        bubble.className=mine?'mine':''
        const info=document.createElement('small')
        info.textContent=(mine?'Você':owner?'Cliente':'Fotógrafo')+' · '+formatTime.format(new Date(msg.created_at))
        const body=document.createElement('p')
        body.textContent=msg.message
        bubble.append(info,body)
        log.append(bubble)
      }
      if(pinned) log.scrollTop=log.scrollHeight
    }
    show(data)
    let revision=0
    async function refresh(){
      const request=++revision
      const result=await api('thread',key)
      if(panel.isConnected && request===revision) show(result)
    }
    find('#update-thread').onclick=e=>busy(e.currentTarget,refresh)
    const timer=setInterval(async()=>{
      if(!panel.isConnected) return clearInterval(timer)
      if(document.hidden || form.querySelector('button').disabled || find('#booking-controls button:disabled')) return
      try {await refresh()} catch {clearInterval(timer)}
    },30000)
    form.onsubmit=e=>{
      e.preventDefault()
      const message=form.elements.message
      return busy(form.querySelector('button'),async()=>{
        const sent=message.value
        const result=await api('message',{...key,message:sent})
        if(owner) notify(result.emailSent?'Resposta salva e aviso enviado por e-mail.':'Resposta salva. O aviso por e-mail falhou.')
        if(message.value===sent) message.value=''
        await refresh()
        log.scrollTop=log.scrollHeight
      })
    }
  }
  return {contact,inbox,thread}
}
