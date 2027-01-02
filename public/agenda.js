import {chatMarkup,setupChat} from './chat.js'
import {contractSections,termsVersion,entryCents,money} from './contract.js'
const termsMarkup=(open=false)=>`<details class="booking-terms" ${open?'open':''}><summary>Regras de contratação · eventos e baladas</summary>
  <div>${contractSections.map(([title,text])=>`<h3>${title}</h3><p>${text}</p>`).join('')}</div></details>`
const displayDay=day=>day.split('-').reverse().join('/')
const states={pending:'Aguardando confirmação',confirmed:'Confirmado',cancelled:'Cancelado',blocked:'Bloqueado'}
const formatTime=new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'})
const pad=n=>String(n).padStart(2,'0')

function calendar(root,{today,busy},onPick,multiple=false) {
  const occupied=new Set(busy)
  let month=new Date(today.slice(0,7)+'-01T12:00Z')
  const choices=new Set()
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
      button.setAttribute('aria-pressed',String(choices.has(day)))
      button.onclick=()=>{
        if(!multiple){
          choices.clear()
          grid.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed','false')
        }
        if(choices.has(day)) choices.delete(day)
        else choices.add(day)
        button.setAttribute('aria-pressed',String(choices.has(day)))
        onPick(multiple?[...choices].sort():day)
      }
      grid.append(button)
    }
    for(const [i,button] of root.querySelectorAll('.month button').entries()) button.onclick=()=>{
      month.setUTCMonth(number+(i?1:-1))
      draw()
    }
  }
  draw()
  return ()=>{choices.clear();draw()}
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
  let deliveryNotice,inboxTab='active'
  async function contact(){
    render(`<small>Agenda de fotografia</small><h1>Eventos e <em>baladas</em></h1>
      <div class="booking-layout">
        <div>
          <h2>Escolha uma data</h2><div class="calendar" id="calendar"><p role="status">Consultando a agenda…</p></div>
          <p>O fotógrafo informará o valor na confirmação. A reserva exige aceite das regras e entrada de 30%, com verificação do pagamento pelo fotógrafo.</p>
          <p><strong>Em caso de cancelamento pelo contratante, a entrada confirmada não é reembolsável, ressalvados os direitos legais de restituição e a proporcionalidade.</strong></p>
          <a class="text" href="#conversa">Já tenho um link de atendimento ↗</a>
        </div>
        <form id="booking-form">
          <h2>Solicitar agendamento</h2><p id="chosen-day" role="status">Selecione um dia no calendário.</p>
          <label>Nome<input name="name" required maxlength="80" autocomplete="name"></label>
          <label>E-mail para receber o link privado<input type="email" name="email" maxlength="160" required autocomplete="email"></label>
          <label>Telefone ou WhatsApp<input type="tel" name="phone" maxlength="35" autocomplete="tel"></label>
          <p>O telefone é opcional. Você receberá um aviso por e-mail quando o fotógrafo responder.</p>
          <label>Sobre o evento<textarea name="details" required maxlength="1000" rows="4" placeholder="Nome do evento, endereço, horários, atrações e necessidades"></textarea></label>
          ${termsMarkup(true)}
          <label class="accept-check"><input name="rulesAccepted" type="checkbox" required> <span>Li e aceito todas as regras de contratação, incluindo a condição de entrada de 30% não reembolsável em caso de cancelamento pelo contratante, ressalvados os direitos legais.</span></label>
          <p>O fotógrafo informará o valor após a solicitação. O pagamento da entrada confirma a concordância com o valor informado.</p>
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
        const {access,clientSent}=await api('book',{...fields,day,rulesAccepted:fields.rulesAccepted==='on',
          nonRefundableAcknowledged:fields.rulesAccepted==='on',termsVersion})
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
    const [{items},availability]=await Promise.all([api('inbox'),api('availability')])
    if(location.hash!=='#agenda') return
    render(`<div class="row"><div><small>Painel do fotógrafo</small><h1>Agenda</h1></div>
      <div class="tools"><a class="pill" href="#painel">Voltar às galerias</a><button class="pill" id="check-email">Verificar e-mail</button><button class="pill" id="reload-inbox">Atualizar</button></div></div>
      <p id="email-result" role="status" hidden></p>
      <div class="booking-layout"><div><h2>Disponibilidade</h2>
      <form id="block-date"><p>Selecione um ou mais dias para bloquear. Toque de novo para desmarcar.</p>
        <div class="calendar" id="block-calendar"></div>
        <div class="row"><p role="status" id="selection"></p><button type="button" class="text" id="clear-days">Limpar seleção</button></div>
        <button type="submit" class="action">Bloquear datas</button></form>
      <div id="blocks"></div></div>
      <div><h2>Pedidos e conversas</h2>
        <div class="request-tabs" role="tablist" aria-label="Situação dos pedidos">
          <button type="button" role="tab" id="tab-active" aria-controls="active-requests">Ativos</button>
          <button type="button" role="tab" id="tab-cancelled" aria-controls="cancelled-requests">Cancelados</button>
        </div>
        <div id="active-requests" role="tabpanel" aria-labelledby="tab-active"></div>
        <div id="cancelled-requests" role="tabpanel" aria-labelledby="tab-cancelled" hidden></div>
      </div></div>`)
    find('#reload-inbox').onclick=inbox
    function checkService(button,action,notice) {
      button.onclick=e=>busy(e.currentTarget,async()=>{
        const result=find('#email-result')
        result.hidden=false
        result.textContent=notice
        try {result.textContent=(await api(action)).notice}
        catch(error){result.textContent=error.message}
      })
    }
    checkService(find('#check-email'),'verifyEmail','Verificando conexão com a Zoho…')
    const block=find('#block-date')
    const submit=block.querySelector('[type=submit]'),clear=find('#clear-days')
    let days=[]
    function selectDays(values){
      days=values
      submit.disabled=!days.length || days.length>366
      clear.disabled=!days.length
      find('#selection').textContent=days.length>366?'Selecione até 366 dias.':
        days.length===1?'1 data selecionada':days.length+' datas selecionadas'
      submit.textContent=days.length===1?'Bloquear data':'Bloquear datas'
    }
    const reset=calendar(find('#block-calendar'),availability,selectDays,true)
    selectDays([])
    clear.onclick=()=>{reset();selectDays([])}
    block.onsubmit=async e=>{
      e.preventDefault()
      if(submit.disabled) return
      block.inert=true
      try {
        await api('blockDates',{days})
        await inbox()
      } catch(error){notify(error.message)}
      finally {block.inert=false}
    }
    const tabs=['active','cancelled']
    const counts={active:items.filter(item=>['pending','confirmed'].includes(item.status)).length,
      cancelled:items.filter(item=>item.status==='cancelled').length}
    function selectTab(tab,focus=false){
      inboxTab=tab
      for(const key of tabs){
        const button=find('#tab-'+key),selected=key===tab
        button.setAttribute('aria-selected',String(selected))
        button.tabIndex=selected?0:-1
        find('#'+key+'-requests').hidden=!selected
        if(selected && focus) button.focus()
      }
    }
    for(const key of tabs){
      const button=find('#tab-'+key)
      button.textContent=(key==='active'?'Ativos':'Cancelados')+' ('+counts[key]+')'
      button.onclick=()=>selectTab(key)
      button.onkeydown=e=>{
        if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) return
        e.preventDefault()
        selectTab(e.key==='Home'?'active':e.key==='End'?'cancelled':key==='active'?'cancelled':'active',true)
      }
    }
    selectTab(inboxTab)
    const blocks=items.filter(item=>item.status==='blocked' && item.day>=availability.today)
      .sort((a,b)=>a.day.localeCompare(b.day))
    for(const item of [...blocks,...items.filter(item=>item.status!=='blocked')]){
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
      link.className=item.status==='cancelled'?'request-link cancelled':'request-link'
      link.href='#pedido/'+item.id
      const last=item.photo_messages?.[0]
      link.innerHTML=`<small>${displayDay(item.day)} · ${states[item.status]}</small>
        <h3>${escapeHtml(item.name)} ↗</h3><p>${escapeHtml(item.details)}</p>
        ${item.status==='cancelled'?'<p>Ver histórico · Somente leitura</p>':''}
        <span>${last?(last.sender==='client'?'Mensagem do cliente':'Resposta enviada')+' · '+formatTime.format(new Date(last.created_at)):'Novo pedido'}</span>`
      find(item.status==='cancelled'?'#cancelled-requests':'#active-requests').append(link)
    }
    if(!counts.active) find('#active-requests').textContent='Nenhum pedido ativo.'
    if(!counts.cancelled) find('#cancelled-requests').textContent='Nenhum pedido cancelado.'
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
      <details class="booking-summary"><summary>Sobre o evento</summary><p class="details">${escapeHtml(item.details)}</p></details>
      ${owner?`<p>${[item.phone,item.email].filter(Boolean).map(escapeHtml).join(' · ')}</p><div class="tools" id="booking-controls"></div>`:
        '<details class="private-link"><summary>Guardar link da conversa</summary><label>Link privado da conversa<input readonly></label><button class="pill" id="copy-link">Copiar link</button><p>Quem tiver este link poderá ler as mensagens e baixar os comprovantes. Guarde-o em segurança.</p></details><div id="client-cancel"></div>'}
      <div class="quote-panel" id="quote-panel"></div>${termsMarkup()}
      <div class="row"><h2>Mensagens</h2><button class="pill" id="update-thread">Atualizar</button></div>
      ${chatMarkup}</div>`)
    const panel=find('.conversation'),form=find('#reply')
    if(!owner){
      const link=find('.private-link input')
      link.value=location.href
      if(deliveryNotice?.access===value){
        const notice=document.createElement('p')
        notice.setAttribute('role','status')
        notice.textContent=deliveryNotice.clientSent?'Pedido recebido. Enviamos o link privado por e-mail.':
          'Pedido recebido. O envio por e-mail falhou. Copie e guarde o link abaixo para voltar à conversa.'
        find('.private-link').before(notice)
        find('.private-link').open=!deliveryNotice.clientSent
        deliveryNotice=null
      }
      link.onclick=()=>link.select()
      find('#copy-link').onclick=async()=>{
        try {await navigator.clipboard.writeText(link.value);notify('Link copiado.')}
        catch {link.select();notify('Selecione e copie o link privado.')}
      }
    }
    const chat=setupChat({panel,owner,key,api,notify,refresh})
    let previousState
    function show({booking,messages}){
      chat.append(messages)
      const state=JSON.stringify([booking.status,booking.quote,booking.rulesAcceptedAt,booking.rulesVersion,booking.entryVerifiedAt])
      if(previousState===state) return
      previousState=state
      find('#booking-status').textContent=states[booking.status]
      form.hidden=booking.status==='cancelled'
      if(!owner){
        const area=find('#client-cancel')
        area.replaceChildren()
        if(['pending','confirmed'].includes(booking.status)){
          const cancel=document.createElement('button')
          cancel.type='button';cancel.className='pill';cancel.textContent='Cancelar pedido'
          cancel.onclick=()=>{
            if(!confirm('Deseja cancelar este pedido? A reserva será retirada da agenda e o link da conversa será encerrado. Se houve pagamento, a devolução seguirá as regras contratadas e os direitos legais aplicáveis.')) return
            busy(cancel,async()=>{
              const result=await api('cancelBooking',{...key,confirmCancellation:true})
              render(`<div class="conversation"><h1>Pedido cancelado</h1><p role="status">O acesso à conversa foi encerrado. ${result.emailSent?'O fotógrafo foi avisado.':'O cancelamento está registrado no painel do fotógrafo.'}</p><a class="pill" href="#contato">Voltar à agenda</a></div>`)
            })
          }
          area.append(cancel)
        }
      }
      const quote=booking.quote,quotePanel=find('#quote-panel')
      quotePanel.innerHTML='<h2>Orçamento da cobertura</h2>'
      const summary=document.createElement('div')
      if(quote){
        summary.className='quote-summary'
        summary.innerHTML=`<p class="details">${escapeHtml(quote.scope)}</p>
          <dl><div><dt>Valor total</dt><dd>${money(quote.totalCents)}</dd></div>
          <div><dt>Entrada de 30%</dt><dd>${money(entryCents(quote.totalCents))}</dd></div>
          <div><dt>Saldo restante</dt><dd>${money(quote.totalCents-entryCents(quote.totalCents))}</dd></div></dl>
          <p>${booking.rulesAcceptedAt?'Regras aceitas em '+formatTime.format(new Date(booking.rulesAcceptedAt)):'Aguardando aceite das regras.'}</p>
          ${booking.entryVerifiedAt?'<p>Entrada verificada pelo fotógrafo.</p>':''}`
      } else summary.textContent=booking.status==='pending'?'Aguardando orçamento do fotógrafo.':'Sem orçamento registrado neste pedido.'
      quotePanel.append(summary)
      if(owner && booking.status==='pending'){
        const open=document.createElement('button')
        open.type='button';open.className='pill';open.textContent=quote?'Alterar valor':'Confirmar data · informar valor'
        const edit=document.createElement('form')
        edit.hidden=true
        edit.innerHTML=`<label>Valor total em reais<input name="total" type="number" min="0.01" max="1000000" step="0.01" required></label>
          <p>A entrada de 30% e o saldo serão calculados automaticamente.</p><button class="action">Enviar valor ao cliente</button>`
        open.onclick=()=>{edit.hidden=!edit.hidden;if(!edit.hidden) edit.elements.total.focus()}
        edit.elements.total.value=quote?(quote.totalCents/100).toFixed(2):''
        edit.onsubmit=e=>{
          e.preventDefault()
          const button=edit.querySelector('button')
          busy(button,async()=>{
            await api('setQuote',{id:value,totalCents:Math.round(Number(edit.elements.total.value)*100)})
            await refresh()
          })
        }
        quotePanel.append(open,edit)
      }
      if(!owner && booking.status==='pending' && (!booking.rulesAcceptedAt || booking.rulesVersion!==termsVersion)){
        const accept=document.createElement('form')
        accept.innerHTML=termsMarkup(true)+'<label class="accept-check"><input type="checkbox" required> <span>Li e aceito todas as regras, incluindo a condição de entrada de 30% não reembolsável em caso de cancelamento pelo contratante, ressalvados os direitos legais.</span></label><button class="action">Aceitar regras</button>'
        accept.onsubmit=e=>{
          e.preventDefault()
          busy(accept.querySelector('button'),async()=>{
            await api('acceptRules',{...key,termsVersion,rulesAccepted:true,nonRefundableAcknowledged:true})
            await refresh()
          })
        }
        quotePanel.append(accept)
      }
      if(!owner && booking.status==='pending' && quote && booking.rulesAcceptedAt){
        const notice=document.createElement('p')
        notice.textContent='Combine o pagamento com o fotógrafo e envie o comprovante na conversa abaixo. A reserva aguarda verificação.'
        quotePanel.append(notice)
      }
      if(owner) {
        const controls=find('#booking-controls')
        controls.replaceChildren()
        if(booking.status==='cancelled') controls.textContent='Histórico somente para leitura. O link do cliente foi encerrado.'
        for(const [status,title] of [['confirmed','Confirmar data'],['cancelled','Cancelar pedido']]){
          if(booking.status==='cancelled' || booking.status===status) continue
          if(status==='confirmed' && (!quote || !booking.rulesAcceptedAt || booking.rulesVersion!==termsVersion)) continue
          const button=document.createElement('button')
          button.className=status==='confirmed'?'action':'pill'
          button.textContent=title
          let verified
          if(status==='confirmed'){
            const label=document.createElement('label')
            label.className='accept-check'
            label.innerHTML='<input type="checkbox"> <span>Verifiquei o recebimento da entrada de 30%.</span>'
            verified=label.querySelector('input')
            button.disabled=true
            verified.onchange=()=>{button.disabled=!verified.checked}
            controls.append(label)
          }
          button.onclick=()=>{
            if(status==='cancelled' && !confirm('Cancelar o pedido e encerrar o acesso do cliente? A reserva será retirada da disponibilidade.')) return
            busy(button,async()=>{
              await api('bookingStatus',{id:value,status,quoteId:quote?.id,paymentVerified:verified?.checked===true})
              await refresh()
            })
          }
          controls.append(button)
        }
      }
    }
    show(data)
    let revision=0
    async function refresh(){
      const request=++revision
      try {
        const result=await api('thread',{...key,after:chat.cursor})
        if(panel.isConnected && request===revision) show(result)
      } catch(error){
        if(!owner && panel.isConnected && request===revision && error.message.includes('Pedido indisponível'))
          render('<h1>Pedido indisponível</h1><a class="pill" href="#contato">Voltar ao contato</a>')
        else throw error
      }
    }
    find('#update-thread').onclick=e=>busy(e.currentTarget,refresh)
    const timer=setInterval(async()=>{
      if(!panel.isConnected) return clearInterval(timer)
      if(document.hidden || chat.busy || find('#update-thread').disabled || find('#booking-controls button:disabled')) return
      try {await refresh()} catch { /* Uma oscilação de rede não encerra as próximas consultas. */ }
    },15000)
  }
  return {contact,inbox,thread}
}
