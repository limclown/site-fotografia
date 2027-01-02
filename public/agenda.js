import {chatMarkup,setupChat} from './chat.js'
import {sectionsForVersion,termsVersion,entryCents,money,identityNotice,identityNoticeVersion} from './contract.js'
import {brazilianStates} from './contractor.js'
const termsContent=version=>sectionsForVersion(version)?.map(([title,text])=>`<div><h2>${title}</h2><p>${text}</p></div>`).join('')
const displayDay=day=>day.split('-').reverse().join('/')
const states={pending:'Aguardando confirmação',confirmed:'Confirmado',cancelled:'Cancelado',blocked:'Bloqueado'}
const formatTime=new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'})
const auditTime=new Intl.DateTimeFormat('pt-BR',{dateStyle:'medium',timeStyle:'medium',timeZone:'America/Sao_Paulo'})
const pad=n=>String(n).padStart(2,'0')
function acceptanceEnvironment(){
  let timeZone=null
  try {timeZone=Intl.DateTimeFormat().resolvedOptions().timeZone} catch {}
  return {language:navigator.language,platform:navigator.platform,timeZone}
}

function calendar(root,{today,busy},onPick,multiple=false,selected=[]) {
  const occupied=new Set(busy)
  let month=new Date((selected[0]||today).slice(0,7)+'-01T12:00Z')
  const choices=new Set(selected)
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
  function render(markup,className=''){
    app.innerHTML='<section class="agenda'+(className?' '+className:'')+'">'+markup+'</section>'+footer
  }
  function busy(button,work){
    button.disabled=true
    return work().catch(error=>notify(error.message)).finally(()=>{button.disabled=false})
  }
  let deliveryNotice,inboxTab='active',termsContext,returnToForm=false
  const newDraft=()=>({day:null,fields:{},receipt:null,acceptedAt:null,accepting:false})
  let draft=newDraft()
  let consentRevision=0,refreshConsent=()=>{}
  const bookingFields=['name','email','phone','details']
  async function contact(){
    render(`<div class="booking-header"><small>Agenda de fotografia</small></div>
      <div class="booking-flow">
        <div class="booking-date" aria-labelledby="booking-date-title">
          <h1 id="booking-date-title">Escolha uma data</h1>
          <p>Selecione um dia disponível para continuar a solicitação.</p>
          <div class="calendar" id="calendar"><p role="status">Consultando a agenda…</p></div>
        </div>
        <form id="booking-form">
          <div class="booking-form-heading">
            <h2>Solicitar agendamento</h2><p id="chosen-day" role="status">Selecione um dia no calendário.</p>
          </div>
          <fieldset class="booking-fields"><legend>Seus dados</legend>
            <div class="booking-inputs">
              <label>Nome<input name="name" required maxlength="80" autocomplete="name"></label>
              <label>E-mail<input type="email" name="email" maxlength="160" required autocomplete="email" aria-describedby="booking-email-help"></label>
              <label>Telefone ou WhatsApp <span class="optional">· opcional</span><input type="tel" name="phone" maxlength="35" autocomplete="tel"></label>
            </div>
            <p id="booking-email-help">O link privado da conversa e os avisos de resposta serão enviados por e-mail.</p>
          </fieldset>
          <fieldset class="booking-fields"><legend>Informações do evento</legend>
            <label>Sobre o evento<textarea name="details" required maxlength="1000" rows="4" placeholder="Nome do evento, endereço, horários, atrações e necessidades"></textarea></label>
          </fieldset>
          <div class="booking-payment-note"><strong>Como funciona a reserva</strong>
            <p>O fotógrafo informará o valor após a solicitação. A reserva exige entrada de 30% e verificação do pagamento pelo fotógrafo.</p>
          </div>
          <div class="booking-terms-control">
            <a class="text" id="booking-terms-link" href="#termos-de-contratacao">Ler termos de contratação ↗</a>
            <label class="accept-check"><input type="checkbox" id="booking-accept" required>
              <span>Li e aceito os termos de contratação, incluindo a condição de que a entrada confirmada de 30% não é reembolsável em caso de cancelamento pelo contratante, ressalvados os direitos legais e a proporcionalidade.</span>
            </label>
            <p id="terms-status" role="status"></p>
          </div>
          <button type="submit" class="action" disabled>Solicitar agendamento</button>
        </form>
        <div class="booking-contact"><a class="text" href="#conversa">Já tenho um link de atendimento ↗</a></div>
      </div><div class="tools contact-links"><a href="mailto:${email}">${email} ↗</a>
      <a href="${instagram}" target="_blank" rel="noopener">@limclown ↗</a></div>`,'booking-page')
    const form=find('#booking-form'),submit=form.querySelector('button'),root=find('#calendar')
    const check=find('#booking-accept')
    let availabilityReady=false,submitting=false
    termsContext={type:'booking',returnHash:'#contato'}
    for(const field of bookingFields) form.elements[field].value=draft.fields[field]||''
    const saveFields=()=>{
      for(const field of bookingFields) draft.fields[field]=form.elements[field].value
    }
    form.addEventListener('input',saveFields)
    find('#booking-terms-link').onclick=()=>{saveFields();termsContext={type:'booking',returnHash:'#contato'}}
    function updateStatus(){
      if(!form.isConnected) return
      find('#chosen-day').textContent=draft.day?'Data escolhida · '+displayDay(draft.day):'Selecione um dia no calendário.'
      check.checked=Boolean(draft.receipt || draft.accepting)
      find('#terms-status').textContent=draft.accepting?'Registrando aceite…':draft.receipt?
        'Aceite marcado em '+formatTime.format(new Date(draft.acceptedAt))+' (horário de Brasília).':
        'Marque a caixa para enviar a solicitação.'
      submit.disabled=submitting || !availabilityReady || !draft.day || !draft.receipt
    }
    refreshConsent=updateStatus
    check.onchange=async()=>{
      const revision=++consentRevision
      draft.receipt=null;draft.acceptedAt=null;draft.accepting=false
      if(!check.checked) return refreshConsent()
      draft.accepting=true
      refreshConsent()
      try {
        const result=await api('termsReceipt',{termsVersion,nonRefundableAcknowledged:true,environment:acceptanceEnvironment()})
        if(revision!==consentRevision) return
        draft.receipt=result.receipt;draft.acceptedAt=result.acceptedAt
      } catch(error){if(revision===consentRevision) notify(error.message)}
      finally {
        if(revision===consentRevision){draft.accepting=false;refreshConsent()}
      }
    }
    updateStatus()
    async function refresh(){
      availabilityReady=false
      updateStatus()
      const data=await api('availability')
      if(!root.isConnected) return
      if(draft.day && (draft.day<data.today || data.busy.includes(draft.day))) draft.day=null
      availabilityReady=true
      updateStatus()
      calendar(root,data,value=>{
        draft.day=value
        updateStatus()
      },false,draft.day?[draft.day]:[])
    }
    async function loadCalendar(){
      try {await refresh()} catch(error){
        if(!root.isConnected) return
        root.innerHTML='<button type="button" class="pill">Tentar carregar a agenda novamente</button>'
        root.querySelector('button').onclick=loadCalendar
        notify(error.message)
      }
    }
    form.onsubmit=async event=>{
      event.preventDefault()
      if(!draft.day || !draft.receipt || submit.disabled) return
      const fields=Object.fromEntries(new FormData(form))
      submitting=true
      updateStatus()
      try {
        const {access,clientSent}=await api('book',{...fields,day:draft.day,rulesAccepted:true,
          nonRefundableAcknowledged:true,termsVersion,acceptanceReceipt:draft.receipt})
        draft=newDraft()
        deliveryNotice={access,clientSent}
        location.hash='conversa/'+access
      } catch(error) {
        notify(error.message)
        if(error.message.includes('aceite expirou')) {draft.receipt=null;draft.acceptedAt=null}
        if(error.message.includes('ocupada')) {
          draft.day=null
          updateStatus()
          await loadCalendar()
        }
      } finally {submitting=false;updateStatus()}
    }
    await loadCalendar()
    if(returnToForm && form.isConnected){
      returnToForm=false
      requestAnimationFrame(()=>{if(form.isConnected) form.scrollIntoView({block:'start'})})
    }
  }

  function terms(){
    const context=termsContext||{type:'read',returnHash:'#contato'}
    if(context.type==='booking') returnToForm=true
    const accepting=context.type==='existing'
    render(`<div class="booking-terms-page">
      <a class="text" href="${escapeHtml(context.returnHash)}">← ${context.type==='existing'||context.type==='read'&&context.returnHash!=='#contato'?'Voltar ao pedido':'Voltar ao agendamento'}</a>
      <small>Eventos e baladas</small><h1>Termos de <em>contratação</em></h1>
      <p>Leia as condições da cobertura antes de confirmar seu aceite.</p>
      <div class="terms-sections">${termsContent(context.version||termsVersion)||'<p>Esta versão dos termos não está disponível. Entre em contato com o fotógrafo.</p>'}</div>
      ${accepting?`<form id="terms-accept">
        <label class="accept-check"><input type="checkbox" name="accepted" required>
          <span>Li e aceito os termos de contratação, incluindo a condição de que a entrada confirmada de 30% não é reembolsável em caso de cancelamento pelo contratante, ressalvados os direitos legais e a proporcionalidade.</span>
        </label>
        <p id="existing-terms-status" role="status"></p>
        <button class="action" type="submit" disabled>Aceitar termos e voltar</button>
      </form>`:''}
    </div>`,'terms-page')
    if(!accepting) return
    const form=find('#terms-accept'),check=form.elements.accepted,submit=form.querySelector('[type=submit]')
    const status=find('#existing-terms-status')
    let receipt,revision=0
    check.onchange=async()=>{
      const current=++revision
      receipt=null;submit.disabled=true;status.textContent=''
      if(!check.checked) return
      status.textContent='Registrando aceite…'
      try {
        const result=await api('termsReceipt',{...context.key,termsVersion,nonRefundableAcknowledged:true,
          environment:acceptanceEnvironment()})
        if(current!==revision) return
        receipt=result.receipt
        status.textContent='Aceite marcado em '+formatTime.format(new Date(result.acceptedAt))+' (horário de Brasília).'
        submit.disabled=false
      } catch(error){if(current===revision){status.textContent='';notify(error.message)}}
    }
    form.onsubmit=async event=>{
      event.preventDefault()
      if(!check.checked || !receipt) return
      submit.disabled=true
      try {
        await api('acceptRules',{...context.key,termsVersion,rulesAccepted:true,nonRefundableAcknowledged:true,acceptanceReceipt:receipt})
        location.hash=context.returnHash
      } catch(error){notify(error.message);submit.disabled=false}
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
      <div class="quote-panel" id="quote-panel"></div>
      <div id="contractor-panel" hidden></div>
      <a class="pill" id="thread-terms" href="#termos-de-contratacao">Termos de contratação</a>
      ${owner?'<details class="booking-summary" id="acceptance-audit"><summary>Registro do aceite</summary><div></div></details>':''}
      <div class="row"><h2>Mensagens</h2><button class="pill" id="update-thread">Atualizar</button></div>
      ${chatMarkup}</div>`)
    const panel=find('.conversation'),form=find('#reply')
    let lastBooking=item
    let termsNeedAcceptance=!owner && item.status==='pending' && (!item.rulesAcceptedAt || item.rulesVersion!==termsVersion)
    find('#thread-terms').onclick=()=>{
      termsContext={type:termsNeedAcceptance?'existing':'read',returnHash:hash,key,
        version:termsNeedAcceptance?termsVersion:lastBooking.rulesVersion||termsVersion}
    }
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
      lastBooking=booking
      chat.append(messages)
      termsNeedAcceptance=!owner && booking.status==='pending' && (!booking.rulesAcceptedAt || booking.rulesVersion!==termsVersion)
      const state=JSON.stringify([booking.status,booking.quote,booking.rulesAcceptedAt,booking.rulesVersion,booking.entryVerifiedAt,booking.identityReceivedAt])
      if(previousState===state) return
      previousState=state
      find('#booking-status').textContent=states[booking.status]
      form.hidden=booking.status==='cancelled'
      showContractor(booking)
      if(owner){
        const audit=find('#acceptance-audit>div'),evidence=booking.rulesAcceptanceEvidence
        if(!evidence) audit.textContent=booking.rulesAcceptedAt?'Aceite anterior sem dados técnicos registrados.':'Nenhum aceite registrado.'
        else {
          const time=value=>value?auditTime.format(new Date(value))+' (Brasília)':'Não informado'
          const items=[['Identificador',evidence.id],['Aceito em',time(evidence.acceptedAt)],
            ['Vinculado ao pedido em',time(evidence.recordedAt)],['Versão dos termos',evidence.version],
            ['Condição da entrada',evidence.nonRefundableAcknowledged?'Aceita':'Não registrada'],
            ['Endereço IP',evidence.ip],['Origem do IP',evidence.ipSource],['Navegador',evidence.browser],
            ['Sistema operacional',evidence.os],['Dispositivo',evidence.device],['Plataforma informada',evidence.platform],
            ['Idioma informado',evidence.language],['Idiomas da conexão',evidence.acceptLanguage],
            ['Fuso informado',evidence.timeZone],['Origem',evidence.source],['Agente do navegador',evidence.userAgent]]
          audit.innerHTML='<dl class="acceptance-audit-list">'+items.map(([label,value])=>
            '<div><dt>'+escapeHtml(label)+'</dt><dd>'+escapeHtml(value||'Não informado')+'</dd></div>').join('')+'</dl>'
        }
      }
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
      if(termsNeedAcceptance){
        const notice=document.createElement('p')
        notice.textContent='Leia e aceite os termos de contratação para continuar com este pedido.'
        quotePanel.append(notice)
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
              const result=await api('bookingStatus',{id:value,status,quoteId:quote?.id,paymentVerified:verified?.checked===true})
              if(status==='confirmed' && result.emailSent===false) notify('Reserva confirmada. O aviso por e-mail não foi enviado. Avise o cliente pelo link da conversa.')
              await refresh()
            })
          }
          controls.append(button)
        }
      }
    }
    function showContractor(booking,editing=false){
      const area=find('#contractor-panel')
      area.hidden=booking.status!=='confirmed' && !(owner && booking.identityReceivedAt)
      area.replaceChildren()
      if(area.hidden) return
      if(owner){
        const identity=booking.identity
        area.innerHTML=identity?`<details class="booking-summary"><summary>Dados do contratante</summary>
          <dl class="acceptance-audit-list">${[
            ['CPF',identity.cpf],['Logradouro',identity.address.street],['Número',identity.address.number],
            ['Complemento',identity.address.complement],['Bairro',identity.address.district],
            ['Cidade',identity.address.city],['Estado',identity.address.state],['CEP',identity.address.postalCode]
          ].filter(([,value])=>value).map(([label,value])=>`<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`).join('')}</dl>
          <p>Recebidos em ${escapeHtml(formatTime.format(new Date(booking.identityReceivedAt)))} (Brasília).</p></details>`:
          '<p>O contratante ainda não enviou o CPF e o endereço residencial.</p>'
        return
      }
      if(booking.identityReceivedAt && !editing){
        area.innerHTML='<p role="status">CPF e endereço residencial recebidos com segurança.</p><button type="button" class="pill">Corrigir dados</button>'
        area.querySelector('button').onclick=()=>showContractor(booking,true)
        return
      }
      area.innerHTML=`<form id="contractor-identity" autocomplete="off">
        <h2>Dados do contratante</h2><p>Reserva confirmada. Informe seu CPF e endereço residencial para identificar o contratante.</p>
        <label>CPF<input name="cpf" inputmode="numeric" maxlength="14" required></label>
        <div class="contractor-fields">
          <label>Logradouro<input name="street" maxlength="160" required></label>
          <label>Número<input name="number" maxlength="24" required></label>
          <label>Complemento · opcional<input name="complement" maxlength="80"></label>
          <label>Bairro<input name="district" maxlength="100" required></label>
          <label>Cidade<input name="city" maxlength="100" required></label>
          <label>Estado<select name="state" required><option value="">Selecione</option>${brazilianStates.map(state=>`<option>${state}</option>`).join('')}</select></label>
          <label>CEP · opcional<input name="postalCode" inputmode="numeric" maxlength="9"></label>
        </div><p>${identityNotice}</p>
        <label class="accept-check"><input name="notice" type="checkbox" required><span>Li o aviso sobre o uso dos meus dados.</span></label>
        <button class="action" type="submit">Enviar dados</button>${editing?'<button class="pill" type="button" id="cancel-identity-edit">Voltar</button>':''}</form>`
      const identityForm=area.querySelector('form')
      if(editing) area.querySelector('#cancel-identity-edit').onclick=()=>showContractor(booking)
      identityForm.onsubmit=event=>{
        event.preventDefault()
        const fields=Object.fromEntries(new FormData(identityForm))
        const {cpf,street,number,complement,district,city,state,postalCode}=fields
        busy(identityForm.querySelector('button'),async()=>{
          await api('contractorIdentity',{...key,expectedIdentityAt:booking.identityReceivedAt||null,
            noticeAcknowledged:identityForm.elements.notice.checked,noticeVersion:identityNoticeVersion,
            identity:{cpf,address:{street,number,complement,district,city,state,postalCode}}})
          identityForm.reset()
          await refresh()
        })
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
  return {contact,terms,inbox,thread}
}
