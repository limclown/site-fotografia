import {mountPhotoImage,staticPhotoVariants} from './photo-delivery.js'
import {processPhoto} from './photo-processing.js'
import {agendaUI} from './agenda.js'
import {validCrop,isFullCrop,readCrop} from './photo-framing.js'
import {mountPhotoCrop,unmountPhotoCrop} from './photo-crop.js'
import {openFramingEditor} from './framing-editor.js'

const $ = selector => document.querySelector(selector)
document.addEventListener('contextmenu',event=>event.preventDefault(),{capture:true})
const app = $('#app')
const viewer = $('#viewer')
const email = 'pics@limclown.com.br'
const local = location.hostname === '127.0.0.1'
const arrow = '<svg width="23" height="18" viewBox="0 0 24 18" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M1 9h21m-8-8 8 8-8 8"/></svg>'
const instagram='https://www.instagram.com/limclown/'
let albums = []
let catalogUnavailable = false
let current = 0
let timeout
let token = sessionStorage.getItem('owner')
let viewIndex, viewed, clientAlbum, chosen
const tones=new Map(), toneRequests=new WeakMap()
const connection=navigator.connection||navigator.mozConnection||navigator.webkitConnection
const imageSettings=()=>({connection,dpr:window.devicePixelRatio||1})
function mountImages(root=document,force=false) {
  root.querySelectorAll('img[data-photo]').forEach(img=>mountImage(img,force))
}
function mountImage(img,force=false) {
  mountPhotoImage(img,{...imageSettings(),force})
  mountPhotoCrop(img)
}
new MutationObserver(records=>{
  for(const record of records) {
    for(const node of record.removedNodes) if(node.nodeType===1 && !node.isConnected) {
      if(node.matches('img[data-crop]')) unmountPhotoCrop(node)
      node.querySelectorAll('img[data-crop]').forEach(unmountPhotoCrop)
    }
    for(const node of record.addedNodes) {
      if(node.nodeType!==1) continue
      if(node.matches('img[data-photo]')) mountImage(node)
      mountImages(node)
    }
  }
}).observe(document.body,{childList:true,subtree:true})
connection?.addEventListener?.('change',()=>mountImages(document,true))
let resizeTimer
window.addEventListener('resize',()=>{
  clearTimeout(resizeTimer)
  resizeTimer=setTimeout(()=>mountImages(document,true),250)
})

function resetTone(target) {
  toneRequests.set(target,Symbol())
  target.style.removeProperty('--paper')
}
function applyTone(image,target=document.body) {
  const request=Symbol()
  toneRequests.set(target,request)
  if(!image) return resetTone(target)
  if(!image.complete || !image.naturalWidth) {
    image.addEventListener('load',()=>{if(toneRequests.get(target)===request) applyTone(image,target)},{once:true})
    return
  }
  const src=image.currentSrc || image.src
  if(!tones.has(src)) {
    let tone=null
    try {
      const canvas=document.createElement('canvas')
      canvas.width=canvas.height=40
      const ctx=canvas.getContext('2d',{willReadFrequently:true})
      ctx.drawImage(image,0,0,40,40)
      const pixels=ctx.getImageData(0,0,40,40).data, bins=new Map()
      for(let i=0;i<pixels.length;i+=4) {
        if(pixels[i+3]<128) continue
        const [r,g,b]=[pixels[i],pixels[i+1],pixels[i+2]]
        const key=(r>>4)+','+(g>>4)+','+(b>>4)
        const bin=bins.get(key)||{r:0,g:0,b:0,weight:0}
        const weight=1+(Math.max(r,g,b)-Math.min(r,g,b))/255
        bin.r+=r*weight;bin.g+=g*weight;bin.b+=b*weight;bin.weight+=weight
        bins.set(key,bin)
      }
      const best=[...bins.values()].sort((a,b)=>b.weight-a.weight)[0]
      if(best) {
        const color=[best.r,best.g,best.b].map((v,i)=>Math.round([16,17,22][i]*0.68+v/best.weight*0.32))
        tone='rgb('+color.join(',')+')'
      }
    }catch{ /* A imagem pode não permitir leitura de pixels. */ }
    tones.set(src,tone)
  }
  if(toneRequests.get(target)!==request) return
  const tone=tones.get(src)
  if(tone) target.style.setProperty('--paper',tone)
  else target.style.removeProperty('--paper')
}

function escapeHtml(value) {
  const span=document.createElement('span')
  span.textContent=value
  return span.innerHTML.replaceAll('"','&quot;')
}
function notify(message) {
  const notice=$('#notice')
  notice.textContent=message
  notice.hidden=false
  clearTimeout(timeout)
  timeout=setTimeout(()=>notice.hidden=true,4500)
}
let pendingRequests=0
async function api(action,data={}) {
  if(action==='thread' && data.after) return requestGallery(action,data)
  if(++pendingRequests===1) app.setAttribute('aria-busy','true')
  try {
    return await requestGallery(action,data)
  } finally {
    if(--pendingRequests===0) app.removeAttribute('aria-busy')
  }
}
async function requestGallery(action,data) {
  const result=await fetch('/api/gallery',{method:'POST',cache:'no-store',headers:{
    'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})
  },body:JSON.stringify({action,...data})})
  const response=await result.json().catch(()=>null)
  if(!result.ok) throw new Error(response?.error || 'Serviço indisponível.')
  return response
}
function visual(photo,alt='',view='grid') {
  const src=photo.src||photo.variants?.medium||photo.variants?.small
  if(!src) return '<span class="unavailable">Prévia indisponível</span>'
  const sources={src,variants:photo.variants||staticPhotoVariants(src)}
  const cropped=view==='framing-preview' || (view==='hero' && validCrop(photo.crop) && !isFullCrop(photo.crop))
  const crop=cropped?` data-crop="${escapeHtml(JSON.stringify(readCrop(photo.crop)))}"`:''
  const image=`<img class="visual" alt="${escapeHtml(photo.alt||alt)}" data-view="${view}" data-photo="${escapeHtml(JSON.stringify(sources))}"${crop} loading="${view==='grid'||view==='thumb'||view==='portfolio'?'lazy':'eager'}">`
  return cropped?`<span class="photo-crop"><span class="photo-crop-window">${image}</span></span>`:image
}
function heading(title){
  const words=escapeHtml(title).split(' ')
  const last=words.pop()
  return (words.length?words.join(' ')+' ':'')+'<em>'+last+'</em>'
}
const footer=`<footer><a class="brand" href="#inicio">limclown<span>.</span></a><a href="${instagram}" target="_blank" rel="noopener">@limclown ↗</a><a href="mailto:${email}">${email}</a><a href="#painel">Painel do fotógrafo</a></footer>`
const pad = n=>String(n).padStart(2,'0')
const essayLink=(item,index)=>'#ensaio/'+(item.id?encodeURIComponent(item.id):index)
const albumCover=album=>album.photos[album.coverIndex]||album.photos[0]
function home(){
  if(!albums.length) {
    app.innerHTML=`<section><small>Fotografia</small><h1>Portfólio</h1><p>${catalogUnavailable?'Portfólio indisponível no momento.':'Nenhum ensaio publicado no momento.'}</p></section>`+footer
    return
  }
  const single=albums.length===1
  const slides=single?albums[0].photos:albums
  const unit=single?'Foto':'Ensaio'
  app.innerHTML=`<div class="hero">
    <a class="print" aria-label="Abrir ensaio"></a>
    <div class="story" aria-live="polite"></div>
    <div class="bar" ${slides.length<=1?'hidden':''}>
      <div class="strip"></div>
      <div class="controls"><span class="current"></span><div class="track"><div></div></div><span>${pad(slides.length)}</span>
      <button class="prev circle" aria-label="${unit} anterior">${arrow}</button><button class="next circle" aria-label="${single?'Próxima foto':'Próximo ensaio'}">${arrow}</button></div>
    </div></div>`+footer
  const strip=$('.strip')
  function slide(index){
    const next=(index+slides.length)%slides.length
    if(next===current && $('.print img')) return
    current=next
    const item=albums[single?0:current]
    const cover=single?slides[current]:albumCover(item)
    const href=essayLink(item,single?0:current)
    $('.print').href=href
    $('.print').innerHTML=visual(cover,item.title,'hero')
    applyTone($('.print img'))
    if(!single || !$('.story h1')) {
      $('.story').innerHTML=`<div class="label">${escapeHtml(item.category)}</div>
        <h1>${heading(item.title)}</h1>
        <a class="action" href="${href}">Ver fotos ${arrow}</a>`
    }
    $('.current').textContent=pad(current+1)
    $('.track div').style.width=(current+1)*100/slides.length+'%'
    if(!strip.children.length || !strip.querySelector('[data-slide="'+current+'"]')) {
      const start=Math.floor(current/6)*6
      strip.innerHTML=slides.slice(start,start+6).map((entry,i)=>
        `<button class="thumb" data-slide="${start+i}" aria-label="${single?'Foto '+(start+i+1):escapeHtml(entry.title)}">${visual(single?entry:albumCover(entry),'','thumb')}</button>`).join('')
      for(const btn of strip.children) btn.onclick=()=>slide(Number(btn.dataset.slide))
    }
    for(const btn of strip.children) {
      const active=Number(btn.dataset.slide)===current
      btn.classList.toggle('active',active)
      btn.setAttribute('aria-pressed',String(active))
      if(active) {
        const left=btn.offsetLeft-5
        const right=btn.offsetLeft+btn.offsetWidth+5
        if(left<strip.scrollLeft) strip.scrollLeft=left
        else if(right>strip.scrollLeft+strip.clientWidth) strip.scrollLeft=right-strip.clientWidth
      }
    }
  }
  $('.hero .prev').onclick=()=>slide(current-1)
  $('.hero .next').onclick=()=>slide(current+1)
  if(slides.length>1) enableSwipe($('.print'),step=>slide(current+step))
  slide(single?albums[0].coverIndex||0:current)
}
function portfolio(){
  app.innerHTML=`<section><small>Fotografia</small><h1>Portfólio</h1><div class="tools"></div><div class="grid"></div></section>`+footer
  for (const category of ['Todos',...new Set(albums.map(a=>a.category))]) {
    const button=document.createElement('button')
    button.textContent=category
    button.className='pill'
    $('.tools').append(button)
    button.onclick=()=>{
      $('.tools .action')?.classList.remove('action')
      button.classList.add('action')
      $('.grid').innerHTML=albums.map((a,i)=>category==='Todos'||category===a.category?
        `<a class="tile" href="${essayLink(a,i)}"><span class="picture">${visual(albumCover(a),a.title,'portfolio')}</span><h3>${escapeHtml(a.title)}</h3><small>${escapeHtml(a.category)}</small></a>`:'').join('') || '<p>Nenhum ensaio publicado nesta categoria.</p>'
      applyTone($('.grid .picture img'))
    }
  }
  $('.tools button').click()
}
function gallery(a,client=false){
  clientAlbum=client?a:null
  chosen=new Set(a.selected)
  app.innerHTML=`<section><small>${escapeHtml(a.category)}</small><h1>${escapeHtml(a.title)}</h1>
    ${a.description?`<p class="essay-description">${escapeHtml(a.description)}</p>`:''}
    <div class="row gallery-actions"><div class="tools"><span id="total"></span>
    ${client&&!a.delivered&&!a.preparing?'<button class="action" id="save">Enviar seleção</button>':''}
    ${client?'<button class="pill" id="refresh">Atualizar situação</button>':''}
    ${client&&a.delivered&&a.photos.length?`<form class="archive-form" method="post" action="/api/archive"><input type="hidden" name="code" value="${escapeHtml(a.code)}"><button class="action" type="submit">Baixar todas as fotos (.zip)</button></form>`:''}</div>
    <a class="text" href="${client?'#cliente':'#portfolio'}">${client?'Trocar galeria':'Voltar ao portfólio'}</a></div>
    ${a.preparing?'<p>As fotos estão sendo preparadas pelo fotógrafo. Atualize esta página para acompanhar a entrega.</p>':''}
    <div class="grid gallery-photos">${a.photos.map((p,i)=>`<div class="tile"><button class="picture tile" data-open="${i}" aria-label="Ampliar foto ${i+1}">${visual(p,'Foto '+(i+1))}</button>
    ${client&&!a.delivered&&!a.preparing?`<button class="heart" data-fav="${i}" aria-label="Selecionar foto ${i+1}"></button>`:''}</div>`).join('')}</div></section>`+footer
  app.querySelectorAll('[data-open]').forEach(btn=>btn.onclick=()=>showPhoto(a,+btn.dataset.open))
  app.querySelectorAll('[data-fav]').forEach(btn=>btn.onclick=()=>toggle(+btn.dataset.fav))
  applyTone($('.grid .picture img'))
  if($('#refresh')) $('#refresh').onclick=route
  if($('#save')) $('#save').onclick=async()=>{
    const save=$('#save')
    save.disabled=true
    try {
      const {selected}=await api('select',{code:a.code,photos:[...chosen]})
      a.selected=selected
      notify('Seleção enviada ao fotógrafo.')
    }catch(error){notify(error.message)}
    finally{save.disabled=false}
  }
  count()
}
function count(){
  if(clientAlbum?.preparing) {$('#total').textContent='Entrega em preparação';return}
  if(!clientAlbum || clientAlbum.delivered){
    $('#total').textContent=viewCount()
    return
  }
  $('#total').textContent=chosen.size+' de '+clientAlbum.photos.length+' selecionadas'
  app.querySelectorAll('[data-fav]').forEach(btn=>{
    const marked=chosen.has(clientAlbum.photos[btn.dataset.fav].path)
    btn.textContent=marked?'♥':'♡'
    btn.classList.toggle('chosen',marked)
    btn.setAttribute('aria-pressed',marked)
  })
}
function viewCount(){
  const n=app.querySelectorAll('[data-open]').length
  return n===0?'As fotos ainda não foram adicionadas.':n===1?'1 foto':n+' fotos'
}
function toggle(i){
  const path=clientAlbum.photos[i].path
  if(chosen.has(path)) chosen.delete(path)
  else chosen.add(path)
  count()
  if(viewer.open) showPhoto(viewed,i)
}
async function download(i){
  try {
    const url=await api('download',{code:clientAlbum.code,path:clientAlbum.photos[i].path})
    const link=document.createElement('a')
    link.href=url
    link.download='foto-'+pad(i+1)
    link.click()
  }catch(error){alert(error.message)}
}
function showPhoto(a,i) {
  viewed=a
  viewIndex=(i+a.photos.length)%a.photos.length
  const pic=a.photos[viewIndex]
  $('#frame').innerHTML=visual(pic,'Foto '+(viewIndex+1),'viewer')
  applyTone($('#frame img'),viewer)
  $('#caption').textContent=pad(viewIndex+1)+' / '+pad(a.photos.length)
  if(pic.post) {
    const link=document.createElement('a')
    link.className='text';link.href=instagram+'p/'+encodeURIComponent(pic.post)+'/';link.target='_blank';link.rel='noopener'
    link.textContent='Instagram ↗';$('#caption').append(link)
  }
  if(clientAlbum) {
    const btn=document.createElement('button')
    btn.className='pill'
    btn.textContent=a.delivered?'Baixar foto':chosen.has(pic.path)?'♥ Remover':'♡ Selecionar'
    btn.onclick=()=>a.delivered?download(viewIndex):toggle(viewIndex)
    $('#caption').append(btn)
  }
  viewer.querySelectorAll('.circle').forEach(btn=>btn.hidden=a.photos.length<2)
  if(!viewer.open) viewer.showModal()
}
function enableSwipe(surface,move) {
  let start
  surface.addEventListener('touchstart',event=>{
    start=event.touches.length===1?event.touches[0]:null
  },{passive:true})
  surface.addEventListener('touchcancel',()=>{start=null})
  surface.addEventListener('touchend',event=>{
    if(!start) return
    const end=event.changedTouches[0]
    const dx=end.clientX-start.clientX,dy=end.clientY-start.clientY
    start=null
    if(Math.abs(dx)>55 && Math.abs(dx)>Math.abs(dy)*1.5) move(dx<0?1:-1)
  },{passive:true})
}
enableSwipe($('#frame'),step=>showPhoto(viewed,viewIndex+step))
viewer.querySelector('.close').onclick=()=>viewer.close()
for(const [name,step] of [['prev',-1],['next',1]]){
  const btn=viewer.querySelector('.'+name)
  btn.innerHTML=arrow
  btn.onclick=()=>showPhoto(viewed,viewIndex+step)
}
document.onkeydown=e=>{
  const dir={ArrowRight:1,ArrowLeft:-1}[e.key]
  if(!dir) return
  if(viewer.open) showPhoto(viewed,viewIndex+dir)
  else if($('.hero .bar:not([hidden])')) $(dir===1?'.hero .next':'.hero .prev').click()
}

function form(title,description,fields,submit,onSubmit,links=footer) {
  app.innerHTML=`<section><form><h1>${title}</h1><p>${description}</p>${fields}<button class="action">${submit} ${arrow}</button></form></section>`+links
  $('form').onsubmit=async e=>{
    e.preventDefault()
    const button=e.currentTarget.querySelector('button')
    button.disabled=true
    try {await onSubmit(Object.fromEntries(new FormData(e.currentTarget)))}
    catch(error){notify(error.message)}
    finally{button.disabled=false}
  }
}
async function sendFile(ticket,body) {
  const result=await fetch(ticket.url,{method:'PUT',body,headers:{'Content-Type':body.type}})
  if(!result.ok) throw new Error('Falha ao enviar a foto.')
}
async function upload(album,files,button,source){
  for(const [i,file] of [...files].entries()){
    button.textContent='Enviando '+(i+1)+' de '+files.length
    if(file.size>52428800) throw new Error('Arquivo acima de 50 MB.')
    const processed=await processPhoto(file)
    const variants=['small','medium','full'].filter(key=>processed[key])
    const {path,original,thumbnail,variants:tickets}=await api(source?'prepareFinal':'prepare',{id:album.id,type:file.type,source,variants})
    await sendFile(original,file)
    await sendFile(thumbnail,processed.thumbnail)
    for(const key of variants) await sendFile(tickets[key],processed[key])
    await api(source?'attachFinal':'attach',{id:album.id,path,name:file.name,source})
  }
}
async function optimizeGallery(item,button) {
  const photos=[...new Map([...item.photos,...(item.finals||[])].map(photo=>[photo.path,photo])).values()]
  let skipped=0,failed=0,consecutive=0
  for(const [index,photo] of photos.entries()) {
    button.textContent='Otimizando '+(index+1)+' de '+photos.length
    let done=false
    for(let attempt=0;attempt<3 && !done;attempt++) {
      try {
        const {url,tickets}=await api('prepareDisplay',{id:item.id,path:photo.path})
        const keys=Object.keys(tickets)
        if(keys.length) {
          const response=await fetch(url)
          if(!response.ok) throw new Error('Não foi possível abrir o original.')
          const blob=await response.blob(),processed=await processPhoto(blob,{thumbnail:false})
          for(const key of keys) {
            if(processed[key]) await sendFile(tickets[key],processed[key])
            else skipped++
          }
        }
        done=true;consecutive=0
      } catch {
        if(attempt<2) await new Promise(resolve=>setTimeout(resolve,1000*(attempt+1)))
      }
    }
    if(!done) {failed++;consecutive++}
    if(consecutive>=3) return {skipped,failed:failed+photos.length-index-1}
  }
  return {skipped,failed}
}
function ownerLogin(){
  const emailField='<label>E-mail<input name="email" type="email" autocomplete="username" required></label>'
  const finish=async session=>{
    if(!session?.token) return notify('Solicitação recebida com sucesso.')
    token=session.token
    sessionStorage.setItem('owner',token)
    if(location.hash.startsWith('#pedido/')) return route()
    await admin()
  }
  form('Painel',local?'Demonstração local com acesso direto.':'Acesso do fotógrafo',
    local?'':emailField+'<label>Senha<input name="password" type="password" autocomplete="current-password" required></label>',
    'Entrar',async data=>{
      const result=await api('login',data).catch(()=>({requested:true}))
      await finish(result)
    },'')
  if(local) return
  const loginForm=$('form')
  loginForm.noValidate=true
  const send=document.createElement('button')
  send.type='button'
  send.className='text login-option'
  send.textContent='Receber código por e-mail'
  loginForm.append(send)
  send.onclick=async()=>{
    const email=loginForm.elements.email.value.trim()
    loginForm.inert=true
    send.textContent='Solicitando código…'
    try {
      await api('requestLoginCode',{email}).catch(()=>({requested:true}))
      if(!loginForm.isConnected) return
      notify('Solicitação recebida com sucesso.')
      form('Código de acesso','Se o endereço for o do fotógrafo, você receberá um código de uso único.',
        '<label>Código<input name="otp" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6,10}" maxlength="10" required></label>',
        'Verificar código',async({otp})=>{
          const result=await api('verifyLoginCode',{email,otp}).catch(()=>({requested:true}))
          await finish(result)
        },'')
      $('form').noValidate=true
      const back=document.createElement('button')
      back.type='button'
      back.className='text login-option'
      back.textContent='Voltar ao login'
      back.onclick=()=>{
        ownerLogin()
        $('input[name=email]').value=email
        $('input[name=password]').focus()
      }
      $('form').append(back)
      $('input[name=otp]').focus()
    } catch(error){notify(error.message)}
    finally {loginForm.inert=false;send.textContent='Receber código por e-mail'}
  }
}
async function admin(){
  if(!token) return ownerLogin()
  let items
  try{items=await api('list')}catch(error){logout();throw error}
  app.innerHTML=`<section class="editing"><div class="row"><h1>Galerias</h1><div class="tools"><a class="pill" href="#agenda">Agenda e mensagens</a><a class="pill" href="#portfolio-editor">Editar páginas do portfólio</a><a class="action" href="#novo">Nova galeria +</a><button id="out">Sair</button></div></div>
    ${items.length?'':'Crie a primeira galeria para adicionar suas fotos.'}<div id="albums"></div></section>`+footer
  $('#out').onclick=logout
  for(const item of items){
    const el=document.createElement('article')
    if(item.deleting_at) {
      el.innerHTML=`<small>Exclusão pendente</small><h3>${escapeHtml(item.title)}</h3>
        <p>O link foi desativado. Conclua a remoção dos arquivos.</p>
        <button class="pill danger remove">Tentar apagar novamente</button>`
    } else {
    el.innerHTML=`<small><button class="edit-category" title="Editar categoria">${escapeHtml(item.category)}</button> · ${item.photos.length} fotos · ${item.mode==='selection'?'Com seleção':'Entrega direta'}</small><h3>${escapeHtml(item.title)}</h3>
      <div class="tools"><button class="action add">Adicionar fotos</button><input type="file" multiple hidden accept="image/jpeg,image/webp,image/png">
      <button class="pill copy">Copiar link do cliente</button><button class="pill resend-code">Reenviar código para mim</button><button class="text rotate">Revogar link</button>
      <a class="pill edit-gallery" href="#editar-galeria/${item.id}">Editar galeria</a>
      <button class="pill edit">Editar nome e categoria</button><button class="pill danger remove">Apagar galeria</button></div>
      <form class="rename-form" hidden><label>Nome da galeria<input name="title" required maxlength="60"></label>
      <label>Categoria exibida acima do título<input name="category" required maxlength="30" placeholder="Ex. Recap 2025"></label>
      <div class="tools"><button class="action" type="submit">Salvar nome e categoria</button><button class="pill cancel" type="button">Cancelar</button></div></form>
      <div class="tools"><label><input type="checkbox" class="published" ${item.published?'checked':''}> Publicar no portfólio</label>
      <label><input type="checkbox" class="delivered" ${item.delivered?'checked':''}> Liberar entrega ao cliente</label></div>
      <div class="selection-status"></div><div class="finals"></div><div class="grid"></div>`
    }
    $('#albums').append(el)
    const find=s=>el.querySelector(s)
    find('.remove').onclick=async()=>{
      if(!confirm('Apagar permanentemente a galeria “'+item.title+'”, seus originais e prévias? O link do cliente deixará de funcionar.')) return
      find('.remove').disabled=true
      try{await api('delete',{id:item.id});await admin();notify('Galeria apagada.')}
      catch(error){await admin();notify(error.message)}
    }
    if(item.deleting_at) continue
    const rename=find('.rename-form'),title=rename.querySelector('[name=title]')
    const category=rename.elements.category
    title.value=item.title
    category.value=item.category
    find('.edit').onclick=()=>{rename.hidden=false;title.focus()}
    find('.edit-category').onclick=()=>{rename.hidden=false;category.focus();category.select()}
    find('.cancel').onclick=()=>{rename.hidden=true;title.value=item.title;category.value=item.category}
    rename.onsubmit=async e=>{
      e.preventDefault()
      const submit=rename.querySelector('[type=submit]')
      submit.disabled=true
      try{await api('rename',{id:item.id,title:title.value,category:category.value});await refreshPortfolio();await admin();notify('Galeria atualizada.')}
      catch(error){notify(error.message);submit.disabled=false}
    }
    find('.add').disabled=Boolean(item.confirmed_at || item.delivered)
    const ready=item.mode==='delivery' ? item.photos.length>0 : Boolean(item.confirmed_at && item.selected.length &&
      item.selected.every(path=>(item.finals||[]).some(final=>final.source_path===path)))
    find('.delivered').disabled=!item.delivered && !ready
    find('.published').disabled=item.mode==='selection' && !item.delivered
    const status=find('.selection-status')
    if(item.photos.length) {
      const optimize=document.createElement('button')
      optimize.className='pill';optimize.textContent='Otimizar exibição de fotos antigas'
      optimize.onclick=async()=>{
        optimize.disabled=true
        try {
          const {skipped,failed}=await optimizeGallery(item,optimize)
          await admin();notify(failed?'Otimização parcial. Tente novamente para continuar.':skipped?'Algumas versões não puderam ser geradas.':'Exibição otimizada.')
        } catch(error){notify(error.message);optimize.disabled=false;optimize.textContent='Tentar otimizar novamente'}
      }
      status.append(optimize)
    }
    if(item.mode==='selection') {
      const text=document.createElement('p')
      text.textContent=item.confirmed_at ? 'Seleção confirmada · '+item.selected.length+' fotos' :
        'Seleção do cliente ('+item.selected.length+')'
      status.append(text)
      if(!item.confirmed_at && item.selected.length) {
        const confirmButton=document.createElement('button')
        confirmButton.className='action'
        confirmButton.textContent='Confirmar selecionadas'
        confirmButton.onclick=async()=>{
          if(!confirm('Confirmar estas fotos? O cliente não poderá alterar a seleção.')) return
          confirmButton.disabled=true
          try{await api('confirmSelection',{id:item.id,selected:item.selected});await admin();notify('Seleção confirmada.')}
          catch(error){notify(error.message);confirmButton.disabled=false}
        }
        status.append(confirmButton)
      }
      if(item.confirmed_at && !item.delivered) {
        const help=document.createElement('p')
        help.textContent='Envie a versão final de cada foto selecionada ou use o original.'
        status.append(help)
        const finals=find('.finals')
        const batch=document.createElement('button'),batchFile=document.createElement('input')
        batch.className='pill';batch.textContent='Enviar finais em lote'
        batchFile.type='file';batchFile.multiple=true;batchFile.hidden=true;batchFile.accept='image/jpeg,image/webp,image/png'
        batch.onclick=()=>batchFile.click()
        batchFile.onchange=async()=>{
          const stem=name=>name.normalize('NFC').toLowerCase().replace(/[.][^.]+$/,'')
          const selected=item.photos.filter(p=>item.selected.includes(p.path))
          const matches=[...batchFile.files].map(file=>({file,photos:selected.filter(p=>stem(p.name)===stem(file.name))}))
          if(matches.some(m=>m.photos.length!==1) || new Set(matches.map(m=>m.photos[0]?.path)).size!==matches.length) {
            notify('Os nomes devem corresponder às fotos selecionadas. Use Enviar final para nomes diferentes.')
            batchFile.value='';return
          }
          batch.disabled=true
          try {
            for(const [i,{file,photos}] of matches.entries()) {
              await upload(item,[file],batch,photos[0].path)
              batch.textContent='Enviando final '+(i+1)+' de '+matches.length
            }
            await admin();notify('Fotos finais enviadas.')
          } catch(error){await admin();notify(error.message)}
        }
        status.append(batch,batchFile)
        for(const photo of item.photos.filter(p=>item.selected.includes(p.path))) {
          const final=(item.finals||[]).find(p=>p.source_path===photo.path)
          const row=document.createElement('div')
          row.className='final-row'
          const label=document.createElement('span')
          label.textContent='Foto '+pad(item.photos.indexOf(photo)+1)+(final?' · Final pronta':' · Aguardando final')
          const uploadButton=document.createElement('button')
          uploadButton.className='pill'
          uploadButton.textContent=final?'Substituir final':'Enviar final'
          const file=document.createElement('input')
          file.type='file';file.hidden=true;file.accept='image/jpeg,image/webp,image/png'
          uploadButton.onclick=()=>file.click()
          file.onchange=async()=>{
            if(!file.files.length) return
            uploadButton.disabled=true
            try{await upload(item,file.files,uploadButton,photo.path);await admin();notify('Foto final enviada.')}
            catch(error){notify(error.message);uploadButton.disabled=false}
          }
          const original=document.createElement('button')
          original.className='text';original.textContent='Usar original'
          original.onclick=async()=>{
            try{await api('useOriginal',{id:item.id,source:photo.path});await admin();notify('Original definido como final.')}
            catch(error){notify(error.message)}
          }
          row.append(label,uploadButton,file,original);finals.append(row)
        }
      }
    }
    const file=find('input[type=file]')
    find('.add').onclick=()=>file.click()
    file.onchange=async()=>{
      find('.add').disabled=true
      try{await upload(item,file.files,find('.add'));notify('Envio concluído.')}
      catch(error){notify(error.message)}
      await admin()
    }
    find('.copy').onclick=async()=>{
      const link=location.origin+'/#galeria/'+item.code
      try{await navigator.clipboard.writeText(link);notify('Link copiado. Compartilhe apenas com o cliente.')}
      catch{prompt('Copie o link privado',link)}
    }
    for(const action of ['rotate','resendGalleryCode']){
      const button=find(action==='rotate'?'.rotate':'.resend-code')
      button.onclick=async()=>{
        if(action==='rotate' && !confirm('Desativar o link atual e gerar outro para esta galeria?')) return
        button.disabled=true
        try {
          const {emailSent}=await api(action,{id:item.id})
          if(action==='rotate') await admin()
          notify((action==='rotate'?'Link renovado. ':'')+(emailSent?'Código enviado por e-mail.':'Falha no e-mail. Use “Copiar link do cliente”.'))
        } catch(error){notify(error.message)}
        finally {button.disabled=false}
      }
    }
    el.querySelectorAll('input[type=checkbox]').forEach(box=>box.onchange=async()=>{
      const published=find('.published').checked
      const delivered=find('.delivered').checked
      if(published && !item.published && !confirm('Tornar todas as imagens desta galeria públicas?')){
        box.checked=false
        return
      }
      try {
        await api('settings',{id:item.id,published,delivered})
        albums=await api('catalog')
        await admin()
        notify('Configuração salva.')
      }catch(error){box.checked=!box.checked;notify(error.message)}
    })
    item.photos.forEach((photo,i)=>{
      const btn=document.createElement('button')
      btn.className='tile'
      btn.setAttribute('aria-label','Ampliar foto '+(i+1)+(item.selected.includes(photo.path)?', selecionada':''))
      btn.innerHTML='<span class="picture">'+visual(photo)+'</span>'
      if(item.selected.includes(photo.path)) {
        const mark=document.createElement('span')
        mark.className='heart selection-mark';mark.textContent='♥';mark.setAttribute('aria-hidden','true');btn.append(mark)
      }
      btn.onclick=()=>showPhoto(item,i)
      find('.grid').append(btn)
    })
  }
}
function photoOrderCard(photo,index,portfolio=false) {
  const row=document.createElement('div')
  row.className='portfolio-photo-row'
  row.innerHTML=`<div class="photo-grip"><button class="drag-photo" type="button" tabindex="-1" draggable="false"><span class="picture">${visual(photo,'Foto '+pad(index+1),'thumb')}</span>
    <strong>Foto ${pad(index+1)}</strong><span class="grip-label">⠿ Arrastar</span></button></div>
    ${portfolio?`<div><label>Descrição acessível opcional<input maxlength="200" value="${escapeHtml(photo.alt||'')}"></label></div>`:''}
    <div class="tools">${portfolio?'<button type="button" class="pill set-cover">Definir capa</button><button type="button" class="pill frame-photo" aria-haspopup="dialog">Enquadrar</button>':'<button type="button" class="pill enlarge">Ampliar</button>'}
    <button type="button" class="pill up" aria-label="Mover foto para antes" title="Mover para antes"></button>
    <button type="button" class="pill down" aria-label="Mover foto para depois" title="Mover para depois"></button>
    ${portfolio?'<button type="button" class="text remove-photo">Remover</button>':''}</div>`
  return row
}
async function galleryEditor(id) {
  if(!token) {location.hash='painel';return}
  const album=await api('galleryEditor',{id})
  if(location.hash!=='#editar-galeria/'+id) return
  app.innerHTML=`<section class="editing gallery-editor">
    <div class="row"><div><small>${escapeHtml(album.category)} · ${album.photos.length} fotos</small>
    <h1>${escapeHtml(album.title)}</h1></div><a class="pill" href="#painel">Voltar às galerias</a></div>
    <div class="row order-bar"><p>Arraste as fotos ou use as setas para mudar a ordem. O coração indica as fotos selecionadas pelo cliente.</p>
      <button class="action" id="save-order" disabled>Salvar ordem</button></div>
    <div id="photo-order-status" role="status"></div>
    <div id="edit-photos"></div></section>`+footer
  const list=$('#edit-photos'),save=$('#save-order')
  const selected=new Set(album.selected)
  const paths=()=>album.photos.map(photo=>photo.path)
  let previous=paths()
  for(const [i,photo] of album.photos.entries()) {
    const row=photoOrderCard(photo,i)
    if(selected.has(photo.path)) {
      const heart=document.createElement('span')
      heart.className='heart selection-mark'
      heart.textContent='♥'
      heart.setAttribute('aria-label','Selecionada pelo cliente')
      row.querySelector('.drag-photo').append(heart)
    }
    row.querySelector('.enlarge').onclick=()=>showPhoto(album,album.photos.indexOf(photo))
    list.append(row)
  }
  if(album.photos.length<2) {
    save.closest('.order-bar').remove()
    const message=document.createElement('p')
    message.textContent='Adicione pelo menos duas fotos pelo painel para ordenar a galeria.'
    list.before(message)
    return
  }
  enablePhotoSorting(list,album.photos,(_,to)=>{
    if(to===undefined) return
    save.disabled=album.photos.every((photo,index)=>photo.path===previous[index])
    save.textContent='Salvar ordem'
  })
  save.onclick=async()=>{
    save.disabled=true
    list.inert=true
    const photos=paths()
    try {
      await api('orderGalleryPhotos',{id,previous,photos})
      previous=photos
      save.textContent='Ordem salva ✓'
      notify('Ordem salva.')
      await refreshPortfolio()
    } catch(error) {notify(error.message);save.disabled=false}
    finally {list.inert=false}
  }
}
function logout(){
  token=null
  sessionStorage.removeItem('owner')
  admin()
}
async function portfolioEditor() {
  if(!token) {location.hash='painel';return}
  const {pages,pool}=await api('portfolioEditor')
  app.innerHTML=`<section><div class="row"><div><small>Painel do fotógrafo</small><h1>Páginas do portfólio</h1></div>
    <div class="tools"><a class="pill" href="#painel">Voltar às galerias</a><button class="action" id="new-page">Nova página +</button></div></div>
    <div class="row order-bar"><p>Arraste as capas ou use as setas para ordenar as páginas.</p>
      <button class="action" id="save-order" disabled>Salvar ordem</button></div>
    <div id="page-order-status" role="status"></div>
    <div id="portfolio-pages" class="grid"></div>
    <div id="portfolio-trash"></div></section>`+footer
  $('#new-page').onclick=()=>editPortfolioPage(null,pages,pool)
  const active=pages.filter(p=>!p.deletedAt)
  const list=$('#portfolio-pages'),save=$('#save-order')
  for(const page of active) {
    const card=document.createElement('article')
    card.className='portfolio-card'
    const cover=page.photos.find(photo=>photo.cover)||page.photos[0]
    card.innerHTML=`<div class="page-grip"><div class="picture drag-page">${cover?visual(cover,page.title):''}
        <span class="grip-label">⠿ Arrastar</span></div></div>
      <div class="row order-controls"><strong></strong><div class="tools">
        <button class="pill up" aria-label="Mover página para antes">←</button>
        <button class="pill down" aria-label="Mover página para depois">→</button></div></div>
      <small>${page.hidden?'Oculta':'Visível'} · ${page.photos.length} fotos</small><h3>${escapeHtml(page.title)}</h3>
      <p>${escapeHtml(page.category)}</p><div class="tools"><button class="pill edit-page">Editar página</button><button class="text danger delete-page">Excluir página</button>
      ${!page.hidden && page.photos.length?`<a class="text" href="${essayLink({id:page.key})}">Ver página</a>`:''}</div>`
    card.querySelector('.edit-page').onclick=()=>editPortfolioPage(page,pages,pool)
    card.querySelector('.delete-page').onclick=()=>deletePortfolioPage(page)
    list.append(card)
  }
  enableSorting(list,active,'.drag-page', (cards,to)=>{
    cards.forEach((card,index)=>{card.querySelector('strong').textContent=pad(index+1)})
    if(to!==undefined) {
      save.disabled=false
      save.textContent='Salvar ordem'
      $('#page-order-status').textContent='Página movida para a posição '+(to+1)+'.'
    }
  })
  save.onclick=async()=>{
    save.disabled=true
    list.inert=true
    try {
      await api('orderPages',{keys:active.map(p=>p.key)})
      active.forEach((page,index)=>{page.position=index})
      pages.sort((a,b)=>a.position-b.position)
      current=0
      await refreshPortfolio()
      save.textContent='Ordem salva ✓'
      notify('Ordem salva.')
    } catch(error){notify(error.message);save.disabled=false}
    finally{list.inert=false}
  }
  const deleted=pages.filter(p=>p.deletedAt)
  if(deleted.length) {
    const trash=$('#portfolio-trash')
    trash.innerHTML='<h2>Lixeira</h2><p>Estas páginas estão fora do portfólio público.</p>'
    for(const page of deleted) {
      const row=document.createElement('div')
      row.className='row trash-row'
      const title=document.createElement('span');title.textContent=page.title
      const restore=document.createElement('button');restore.className='pill';restore.textContent='Restaurar página'
      restore.onclick=async()=>{
        restore.disabled=true
        try{await api('restorePortfolioPage',{key:page.key});await refreshPortfolio();await portfolioEditor();notify('Página restaurada.')}
        catch(error){notify(error.message);restore.disabled=false}
      }
      row.append(title,restore);trash.append(row)
    }
  }
}
async function deletePortfolioPage(page) {
  if(!confirm('Excluir a página “'+page.title+'” do portfólio? As fotos e galerias de origem serão preservadas.')) return
  try{await api('deletePortfolioPage',{key:page.key});await refreshPortfolio();await portfolioEditor();notify('Página movida para a lixeira.')}
  catch(error){notify(error.message)}
}
function enablePhotoSorting(list,photos,render,normalizeTarget) {
  const status=$('#photo-order-status')
  return enableSorting(list,photos,'.drag-photo',(rows,to)=>{
    rows.forEach((row,index)=>{
      row.querySelector('strong').textContent='Foto '+pad(index+1)
      row.querySelector('.drag-photo').setAttribute('aria-label','Arrastar foto '+(index+1))
      row.querySelector('.enlarge')?.setAttribute('aria-label','Ampliar foto '+(index+1))
    })
    if(to!==undefined) status.textContent='Foto movida para a posição '+(to+1)+'.'
    render(rows,to)
  },normalizeTarget)
}
function enablePortfolioPhotoSorting(list,photos) {
  const status=$('#photo-order-status')
  const normalizeTarget=(from,to)=>{
    const cover=photos.findIndex(photo=>photo.cover)
    return cover<0?to:from===cover?0:Math.max(1,to)
  }
  const {rows,move}=enablePhotoSorting(list,photos,updateCover,normalizeTarget)
  for(const row of rows) {
    row.querySelector('.set-cover').onclick=()=>{
      const index=rows.indexOf(row)
      for(const [i,photo] of photos.entries()) photo.cover=i===index
      move(row,0)
      updateCover(rows)
      status.textContent='Capa definida como foto 01.'
    }
  }
  function updateCover(rows) {
    const cover=photos.findIndex(photo=>photo.cover)
    rows.forEach((row,index)=>{
      const selected=index===Math.max(0,cover)
      const button=row.querySelector('.set-cover')
      button.textContent=selected?'★ Capa':'Definir capa'
      button.setAttribute('aria-pressed',String(selected))
      row.classList.toggle('is-cover',selected)
      if(cover===0) {
        row.querySelector('.up').disabled=index<=1
        row.querySelector('.down').disabled=index===0 || index===rows.length-1
      }
    })
  }
}
function enableSorting(list,items,handleSelector,renderOrder,normalizeTarget=(_,to)=>to) {
  const rows=Array.from(list.children)
  function updateRows(to) {
    rows.forEach((row,index)=>{
      row.querySelector('.up').disabled=index===0
      row.querySelector('.down').disabled=index===rows.length-1
    })
    renderOrder(rows,to)
  }
  function move(row,to) {
    const from=rows.indexOf(row)
    to=normalizeTarget(from,to)
    if(from===to || to<0 || to>=rows.length || list.inert) return
    list.insertBefore(row,from<to?rows[to].nextSibling:rows[to])
    rows.splice(from,1)
    rows.splice(to,0,row)
    items.splice(to,0,items.splice(from,1)[0])
    updateRows(to)
  }
  for(const row of rows) {
    const handle=row.querySelector(handleSelector)
    for(const [selector,step] of [['.up',-1],['.down',1]]) {
      row.querySelector(selector).onclick=()=>{
        move(row,rows.indexOf(row)+step)
        const button=row.querySelector(selector)
        const focus=button.disabled?row.querySelector(step===1?'.up':'.down'):button
        focus.focus({preventScroll:true})
        row.scrollIntoView({block:'nearest'})
      }
    }
    enableDrag(list,rows,row,handle,move)
  }
  updateRows()
  return {rows,move}
}
function enableDrag(list,rows,row,handle,move) {
    handle.ondragstart=event=>event.preventDefault()
    handle.onpointerdown=event=>{
      if(!event.isPrimary || event.button!==0 || handle.disabled || rows.length<2 || list.inert) return
      handle.setPointerCapture(event.pointerId)
      const origin=handle.getBoundingClientRect()
      let x=event.clientX,y=event.clientY,target=row,frame
      function position() {
        if(!list.isConnected) return
        const speed=y<56 ? -12 : y>innerHeight-56 ? 12 : 0
        if(speed) window.scrollBy({top:speed,behavior:'instant'})
        const bounds=list.getBoundingClientRect()
        const hit=document.elementFromPoint(Math.max(bounds.left,Math.min(x,bounds.right-1)),Math.max(1,Math.min(y,innerHeight-1)))
        let over=hit?.closest('.portfolio-photo-row,.portfolio-card')
        if(hit===list && list.id==='edit-photos') {
          // No espaço entre duas fotos, use a borda mais próxima.
          let closest=Infinity
          for(const photo of rows) {
            const rect=photo.getBoundingClientRect()
            const distance=Math.hypot(Math.max(rect.left-x,0,x-rect.right),Math.max(rect.top-y,0,y-rect.bottom))
            if(distance<closest) {closest=distance;over=photo}
          }
        }
        const next=y<bounds.top?rows[0]:y>bounds.bottom?rows.at(-1):over
        if(next && next.parentElement===list && next!==target) {
          target.classList.remove('drop-before','drop-after')
          target=next
          if(target!==row) target.classList.add(rows.indexOf(target)<rows.indexOf(row)?'drop-before':'drop-after')
        }
        const anchor=handle.parentElement.getBoundingClientRect()
        const dx=x-event.clientX+origin.left-anchor.left
        const dy=y-event.clientY+origin.top-anchor.top
        handle.style.translate=dx+'px '+dy+'px'
        if(speed) frame=requestAnimationFrame(position)
      }
      handle.onpointermove=e=>{
        if(e.pointerId!==event.pointerId) return
        x=e.clientX
        y=e.clientY
        row.classList.add('sorting')
        cancelAnimationFrame(frame)
        position()
      }
      function end(e) {
        if(e.pointerId!==event.pointerId) return
        cancelAnimationFrame(frame)
        handle.onpointermove=handle.onpointerup=handle.onpointercancel=handle.onlostpointercapture=null
        row.classList.remove('sorting')
        handle.style.removeProperty('translate')
        target.classList.remove('drop-before','drop-after')
        if(e.type==='pointerup') {
          move(row,rows.indexOf(target))
          if(row!==target) row.scrollIntoView({block:'nearest',behavior:'instant'})
        }
      }
      handle.onpointerup=handle.onpointercancel=handle.onlostpointercapture=end
    }
}
function editPortfolioPage(page,pages,pool) {
  const draft=page?{...page,photos:page.photos.map(p=>({ref:p.ref,alt:p.alt||'',cover:!!p.cover,...(p.crop?{crop:p.crop}:{})}))}:
    {title:'',category:'',description:'',position:Math.min(9999,Math.max(-1,...pages.map(p=>p.position))+1),hidden:false,photos:[]}
  const byRef=new Map(pool.map(p=>[p.ref,p]))
  for(const item of pages) for(const photo of item.photos) {
    const entry=byRef.get(photo.ref)
    if(entry && (photo.src || photo.variants)) Object.assign(entry,photo)
    else if(!entry && photo.ref) byRef.set(photo.ref,photo)
  }
  let previewObserver
  const previewTargets=new WeakMap()
  async function loadPreview(picture) {
    const {photo,label}=previewTargets.get(picture)
    try {
      const result=await api('previewPortfolioPhoto',{ref:photo.ref})
      const preview=result.photos?.[0]
      if(!preview || !(preview.src || preview.variants?.medium || preview.variants?.small)) throw Error('Prévia indisponível')
      Object.assign(photo,preview)
      if(picture.isConnected) picture.innerHTML=visual(photo,label,'thumb')
    } catch {
      if(picture.isConnected) picture.innerHTML='<span class="unavailable">Prévia indisponível</span>'
    }
  }
  function sync() {
    const fields=$('#portfolio-form').elements
    draft.title=fields.namedItem('title').value
    draft.category=fields.namedItem('category').value
    draft.description=fields.namedItem('description').value
    draft.position=Number(fields.namedItem('position').value)
    draft.hidden=fields.namedItem('hidden').checked
  }
  function render() {
    previewObserver?.disconnect()
    previewObserver=new IntersectionObserver(entries=>{
      for(const entry of entries) if(entry.isIntersecting) {
        previewObserver.unobserve(entry.target);loadPreview(entry.target)
      }
    },{rootMargin:'200px'})
    app.innerHTML=`<section class="editing"><small>Painel do fotógrafo</small><h1>${page?'Editar página':'Nova página'}</h1>
      <form id="portfolio-form" class="portfolio-editor">
      <div class="page-details">
      <label>Título<input name="title" required maxlength="60" value="${escapeHtml(draft.title)}"></label>
      <label>Categoria exibida acima do título<input name="category" required maxlength="30" placeholder="Ex. Recap 2025" value="${escapeHtml(draft.category)}"></label>
      <label>Descrição<textarea name="description" maxlength="1000" rows="4">${escapeHtml(draft.description)}</textarea></label>
      <label>Ordem no portfólio<input name="position" type="number" min="0" max="9999" required value="${draft.position}"></label>
      <label class="inline-check"><input name="hidden" type="checkbox" ${draft.hidden?'checked':''}> Ocultar página do público</label>
      </div>
      <h2>Fotos da página</h2><p>Arraste uma foto até a posição desejada ou use as setas. Use Enquadrar para escolher a área da capa na página inicial. As outras páginas mostram a foto inteira.</p>
      <label>Enviar fotos do computador<input id="portfolio-upload" type="file" accept="image/jpeg,image/png,image/webp" multiple></label>
      <p>JPEG, PNG ou WebP de até 50 MB por foto. Salve a página para publicar as alterações.</p>
      <div id="photo-order-status" role="status"></div>
      <div id="edit-photos"></div><div class="tools"><label>Adicionar foto existente<select id="pool-select"></select></label>
      <button type="button" class="pill" id="add-pool">Adicionar foto</button></div>
      <div class="tools"><button class="action" type="submit">Salvar página</button><button class="pill" type="button" id="cancel-page">Cancelar</button>
      ${page?`<button class="text danger" type="button" id="delete-page">Excluir página</button>
      ${!page.key.startsWith('custom:')?'<button class="text" type="button" id="reset-page">Restaurar página original</button>':''}`:''}</div></form></section>`+footer
    const list=$('#edit-photos'),select=$('#pool-select')
    for(const [index,entry] of draft.photos.entries()) {
      const photo=byRef.get(entry.ref)
      if(!photo) continue
      const row=photoOrderCard({...photo,alt:entry.alt},index,true)
      row.querySelector('input').oninput=e=>{entry.alt=e.target.value}
      const frameButton=row.querySelector('.frame-photo')
      if(entry.crop && !isFullCrop(entry.crop)) frameButton.textContent='Editar enquadramento'
      frameButton.onclick=async()=>{
        frameButton.disabled=true
        try {
          if(photo.path && !photo.src && !photo.variants?.medium && !photo.variants?.small) {
            const result=await api('previewPortfolioPhoto',{ref:photo.ref})
            Object.assign(photo,result.photos[0])
          }
          if(!(photo.src || photo.variants?.medium || photo.variants?.small)) throw Error('Prévia indisponível.')
          if(!frameButton.isConnected) return
          openFramingEditor({photo,crop:entry.crop,visual,trigger:frameButton,onApply:crop=>{
            if(isFullCrop(crop)) delete entry.crop
            else entry.crop=crop
            frameButton.textContent=entry.crop?'Editar enquadramento':'Enquadrar'
            $('#photo-order-status').textContent='Enquadramento aplicado. Salve a página para publicar.'
          }})
        } catch(error){notify(error.message)}
        finally{frameButton.disabled=false}
      }
      row.querySelector('.remove-photo').onclick=()=>{sync();draft.photos.splice(draft.photos.indexOf(entry),1);render()}
      list.append(row)
      if(photo.path && !photo.src && !photo.variants?.medium && !photo.variants?.small) {
        const picture=row.querySelector('.picture')
        picture.innerHTML='<span class="unavailable">Carregando prévia…</span>'
        previewTargets.set(picture,{photo,label:'Foto '+pad(index+1)})
        previewObserver.observe(picture)
      }
    }
    enablePortfolioPhotoSorting(list,draft.photos)
    const used=new Set(draft.photos.map(p=>p.ref))
    select.append(new Option('Selecione uma foto',''))
    for(const [index,photo] of pool.entries()) if(!used.has(photo.ref)) select.append(new Option(photo.sourceTitle+' · Foto '+pad(photo.number),String(index)))
    $('#portfolio-upload').onchange=async event=>{
      const files=[...event.target.files]
      if(!files.length) return
      if(files.length+draft.photos.length>500) {event.target.value='';return notify('A página aceita até 500 fotos.')}
      if(files.some(f=>!['image/jpeg','image/png','image/webp'].includes(f.type) || !f.size || f.size>52428800)) {
        event.target.value='';return notify('Use JPEG, PNG ou WebP de até 50 MB por foto.')
      }
      sync()
      const form=$('#portfolio-form'),status=document.createElement('div')
      status.className='upload-status'
      status.setAttribute('role','status')
      status.innerHTML='<span></span><progress aria-label="Envio das fotos"></progress>'
      const progress=status.querySelector('progress')
      progress.max=files.length
      progress.value=0
      event.target.parentElement.after(status)
      form.querySelectorAll('input,textarea,select,button').forEach(el=>{el.disabled=true})
      let failed=0
      for(const [index,file] of files.entries()) {
        status.querySelector('span').textContent='Enviando foto '+(index+1)+' de '+files.length
        try {
          const processed=await processPhoto(file),variants=['small','medium','full'].filter(key=>processed[key])
          const {path,original,thumbnail,variants:tickets}=await api('preparePortfolioUpload',{type:file.type,size:file.size,variants})
          await sendFile(original,file);await sendFile(thumbnail,processed.thumbnail)
          for(const key of variants) await sendFile(tickets[key],processed[key])
          const {photos:[photo]}=await api('attachPortfolioUpload',{path})
          photo.number=pool.length+1;pool.push(photo);byRef.set(photo.ref,photo)
          draft.photos.push({ref:photo.ref,alt:''})
        } catch {failed++}
        progress.value=index+1
      }
      render()
      notify(failed?`${files.length-failed} foto(s) adicionada(s). ${failed} falharam.`:'Fotos adicionadas. Salve a página para publicar.')
    }
    $('#add-pool').onclick=async()=>{
      if(select.value==='') return notify('Selecione uma foto para adicionar.')
      if(draft.photos.length>=500) return notify('A página aceita até 500 fotos.')
      const photo=pool[Number(select.value)],button=$('#add-pool');button.disabled=true
      try {
        if(photo.path && !photo.src) Object.assign(photo,(await api('previewPortfolioPhoto',{ref:photo.ref})).photos[0])
        sync();draft.photos.push({ref:photo.ref,alt:photo.alt||''});render()
      } catch(error){notify(error.message);button.disabled=false}
    }
    $('#cancel-page').onclick=portfolioEditor
    if($('#delete-page')) $('#delete-page').onclick=()=>deletePortfolioPage(page)
    if($('#reset-page')) $('#reset-page').onclick=async()=>{
      if(!confirm('Restaurar a versão original desta página?')) return
      try{await api('removePortfolioPage',{key:page.key});await refreshPortfolio();await portfolioEditor();notify('Página atualizada.')}
      catch(error){notify(error.message)}
    }
    $('#portfolio-form').onsubmit=async e=>{
      e.preventDefault();sync()
      if(!draft.photos.length) return notify('Adicione pelo menos uma foto.')
      const button=e.currentTarget.querySelector('[type=submit]');button.disabled=true
      try {
        await api('savePortfolioPage',{...(page?{key:page.key}:{}),title:draft.title,category:draft.category,
          description:draft.description,position:draft.position,hidden:draft.hidden,photos:draft.photos})
        await refreshPortfolio();await portfolioEditor();notify('Página salva.')
      } catch(error){notify(error.message);button.disabled=false}
    }
  }
  render()
}
async function refreshPortfolio() {
  try{albums=await api('catalog');catalogUnavailable=false}catch{albums=[];catalogUnavailable=true;notify('Atualize a página para recarregar o portfólio.')}
}
const agenda=agendaUI({app,api,footer,escapeHtml,notify,email,instagram})
async function route(){
  if(viewer.open) viewer.close()
  resetTone(document.body)
  resetTone(viewer)
  clientAlbum=null
  const [page,arg]=location.hash.slice(1).split('/')
  document.body.dataset.page=page||'inicio'
  const activePage=page==='ensaio'?'portfolio':page==='galeria'?'cliente':page==='termos-de-contratacao'?'contato':page||'inicio'
  for(const link of document.querySelectorAll('header a')) {
    if(link.hash==='#'+activePage) link.setAttribute('aria-current','page')
    else link.removeAttribute('aria-current')
  }
  document.body.className=!page||page==='inicio'?'home':''
  window.scrollTo({top:0,behavior:'instant'})
  app.innerHTML=''
  try {
    if(!page||page==='inicio') return home()
    if(page==='portfolio') return portfolio()
    if(page==='ensaio') {
      const key=decodeURIComponent(arg||'')
      const legacy=/^\d+$/.test(key) ? (albums.some(a=>Object.hasOwn(a,'legacyIndex'))?
        albums.find(a=>a.legacyIndex===Number(key)):albums[Number(key)]) : undefined
      const item=albums.find(a=>a.id===key)||legacy
      if(item) return gallery(item)
      app.innerHTML='<section><h1>Ensaio indisponível</h1><a class="pill" href="#portfolio">Voltar ao portfólio</a></section>'+footer
      return
    }
    if(page==='contato') return await agenda.contact()
    if(page==='termos-de-contratacao') return agenda.terms()
    if(page==='agenda' || page==='pedido' || page==='conversa'){
      if(page==='pedido' && !token) return await admin()
      if(page!=='conversa' && !token){location.hash='painel';return}
      app.innerHTML='<div role="status" class="loading">Abrindo agenda…</div>'
      if(page==='agenda') return await agenda.inbox()
      return await agenda.thread(arg,page==='pedido')
    }
    if(page==='painel') return await admin()
    if(page==='editar-galeria') return await galleryEditor(arg)
    if(page==='portfolio-editor') return await portfolioEditor()
    if(page==='novo') return form('Nova galeria','Sua galeria começa privada.',
      '<label>Nome da galeria<input name="title" required maxlength="60"></label><label>Categoria<input name="category" required maxlength="30" placeholder="Ex. Retratos"></label><label>Modo da galeria<select name="mode"><option value="selection">Com seleção do cliente</option><option value="delivery">Entrega direta de fotos prontas</option></select></label>',
      'Criar',async data=>{
        const {emailSent}=await api('create',data)
        location.hash='painel'
        notify(emailSent?'Galeria criada. Código enviado por e-mail.':'Galeria criada. Falha no e-mail. Use “Reenviar código para mim”.')
      })
    if(page==='galeria'){
      app.innerHTML='<div class="loading" role="status">Abrindo galeria…</div>'
      const album=await api('open',{code:arg})
      if(location.hash==='#galeria/'+arg) gallery({...album,code:arg},true)
      return
    }
    form('Área do cliente','Cole o link ou o código enviado pelo fotógrafo.',
      '<label>Código da galeria<input name="code" required></label>','Abrir galeria',({code})=>{
        const value=code.trim().split('/').pop()
        if(!/^[0-9a-f-]{36}$/i.test(value)) throw new Error('Confira o código recebido.')
        location.hash='galeria/'+value
      })
  }catch(error){
    if(['agenda','pedido','conversa'].includes(page) && !app.querySelector('section')) {
      app.innerHTML='<section><h1>Atendimento indisponível</h1><a class="pill" href="'+(page==='conversa'?'#contato':'#painel')+'">Voltar</a></section>'+footer
    }
    notify(error.message)
    if(page==='galeria') location.hash='cliente'
  }
}
window.addEventListener('unhandledrejection',e=>notify(e.reason.message))
try{
  const catalog=await api('catalog')
  if(Array.isArray(catalog)) albums=catalog
}catch{catalogUnavailable=true}
window.onhashchange=route
route()
