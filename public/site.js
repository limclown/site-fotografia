import {collection} from './acervo.js'

const $ = selector => document.querySelector(selector)
const app = $('#app')
const viewer = $('#viewer')
const email = 'pics@limclown.com.br'
const local = location.hostname === '127.0.0.1'
const arrow = '<svg width="23" height="18" viewBox="0 0 24 18" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M1 9h21m-8-8 8 8-8 8"/></svg>'
const instagram='https://www.instagram.com/limclown/'
let albums = collection
let current = 0
let timeout
let token = sessionStorage.getItem('owner')
let viewIndex, viewed, clientAlbum, chosen
const tones=new Map(), toneRequests=new WeakMap()

function resetTone(target) {
  toneRequests.set(target,Symbol())
  target.style.removeProperty('--paper')
}
function applyTone(image,target=document.body) {
  const request=Symbol()
  toneRequests.set(target,request)
  if(!image) return resetTone(target)
  const src=image.currentSrc || image.src
  if(!tones.has(src)) tones.set(src,new Promise(resolve=>{
    const sample=new Image()
    if(new URL(src,location.href).origin!==location.origin) sample.crossOrigin='anonymous'
    sample.onload=()=>{
      try {
        const canvas=document.createElement('canvas')
        canvas.width=canvas.height=40
        const ctx=canvas.getContext('2d',{willReadFrequently:true})
        ctx.drawImage(sample,0,0,40,40)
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
        if(!best) return resolve(null)
        const color=[best.r,best.g,best.b].map((v,i)=>Math.round([16,17,22][i]*0.68+v/best.weight*0.32))
        resolve('rgb('+color.join(',')+')')
      }catch{resolve(null)}
    }
    sample.onerror=()=>resolve(null)
    sample.src=src
  }))
  tones.get(src).then(color=>{
    if(toneRequests.get(target)!==request) return
    if(color) target.style.setProperty('--paper',color)
    else target.style.removeProperty('--paper')
  })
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
async function api(action,data={}) {
  const result=await fetch('/api/gallery',{method:'POST',headers:{
    'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})
  },body:JSON.stringify({action,...data})})
  const response=await result.json().catch(()=>null)
  if(!result.ok) throw new Error(response?.error || 'Serviço indisponível.')
  return response
}
function visual(photo,alt='') {
  if(!photo.src) return '<span class="unavailable">Prévia indisponível</span>'
  return `<img class="visual" alt="${escapeHtml(photo.alt||alt)}" src="${escapeHtml(photo.src)}">`
}
function heading(title){
  const words=escapeHtml(title).split(' ')
  const last=words.pop()
  return words.join(' ')+' <em>'+last+'</em>'
}
const footer=`<footer><a class="brand" href="#inicio">limclown<span>.</span></a><a href="${instagram}" target="_blank" rel="noopener">@limclown ↗</a><a href="mailto:${email}">${email}</a><a href="#painel">Painel do fotógrafo</a></footer>`
const pad = n=>String(n).padStart(2,'0')
function home(){
  current=(current+albums.length)%albums.length
  const item=albums[current]
  app.innerHTML=`<div class="hero">
    <a class="print" href="#ensaio/${current}" aria-label="Abrir ensaio">${visual(item.photos[0],item.title)}</a>
    <div class="story"><div class="label">${escapeHtml(item.category)}</div>
    <h1>${heading(item.title)}</h1>
    <a class="action" href="#ensaio/${current}">Ver fotos ${arrow}</a></div>
    <div class="bar">
      <div class="strip">${albums.map((a,i)=>`<button class="thumb ${i===current?'active':''}" data-slide="${i}" aria-label="${escapeHtml(a.title)}">${visual(a.photos[0])}</button>`).join('')}</div>
      <div class="controls"><span>${pad(current+1)}</span><div class="track"><div style="width:${(current+1)*100/albums.length}%"></div></div><span>${pad(albums.length)}</span>
      <button class="prev circle" aria-label="Ensaio anterior">${arrow}</button><button class="next circle" aria-label="Próximo ensaio">${arrow}</button></div>
    </div></div>`+footer
  app.querySelectorAll('[data-slide]').forEach(btn=>btn.onclick=()=>slide(+btn.dataset.slide))
  applyTone($('.print img'))
  $('.hero .prev').onclick=()=>slide(current-1)
  $('.hero .next').onclick=()=>slide(current+1)
  const strip=$('.strip')
  const active=$('.thumb.active')
  strip.scrollLeft=active.offsetLeft-strip.offsetLeft
  if(albums.length===1) $('.bar').hidden=true
}
function slide(i){current=i;home()}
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
        `<a class="tile" href="#ensaio/${i}"><span class="picture">${visual(a.photos[0],a.title)}</span><h3>${escapeHtml(a.title)}</h3><small>${escapeHtml(a.category)}</small></a>`:'').join('')
      applyTone($('.grid .picture img'))
    }
  }
  $('.tools button').click()
}
function gallery(a,client=false){
  clientAlbum=client?a:null
  chosen=new Set(a.selected)
  app.innerHTML=`<section><small>${escapeHtml(a.category)}</small><h1>${escapeHtml(a.title)}</h1>
    <div class="row"><div class="tools"><span id="total"></span>
    ${client&&!a.delivered&&!a.preparing?'<button class="action" id="save">Enviar seleção</button>':''}
    ${client?'<button class="pill" id="refresh">Atualizar situação</button>':''}
    ${client&&a.delivered&&a.photos.length?`<form class="archive-form" method="post" action="/api/archive"><input type="hidden" name="code" value="${escapeHtml(a.code)}"><button class="action" type="submit">Baixar todas as fotos (.zip)</button></form>`:''}</div>
    <a class="text" href="${client?'#cliente':'#portfolio'}">${client?'Trocar galeria':'Voltar ao portfólio'}</a></div>
    ${a.preparing?'<p>As fotos estão sendo preparadas pelo fotógrafo. Atualize esta página para acompanhar a entrega.</p>':''}
    <div class="grid">${a.photos.map((p,i)=>`<div class="tile"><button class="picture tile" data-open="${i}" aria-label="Ampliar foto ${i+1}">${visual(p,'Foto '+(i+1))}</button>
    ${client&&!a.delivered&&!a.preparing?`<button class="heart" data-fav="${i}" aria-label="Selecionar foto ${i+1}"></button>`:''}
    <div class="row"><p>${escapeHtml(p.alt||("Foto "+pad(i+1)))}</p>${p.post?`<a class="text" href="${instagram}p/${p.post}/" target="_blank" rel="noopener">Instagram ↗</a>`:""}${client&&a.delivered?`<button class="text" data-down="${i}">Baixar foto ↓</button>`:''}</div></div>`).join('')}</div></section>`+footer
  app.querySelectorAll('[data-open]').forEach(btn=>btn.onclick=()=>showPhoto(a,+btn.dataset.open))
  app.querySelectorAll('[data-down]').forEach(btn=>btn.onclick=()=>download(+btn.dataset.down))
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
  $('#frame').innerHTML=visual(pic,'Foto '+(viewIndex+1))
  applyTone($('#frame img'),viewer)
  $('#caption').textContent=pad(viewIndex+1)+' / '+pad(a.photos.length)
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
  else if($('.hero')) slide(current+dir)
}

function form(title,description,fields,submit,onSubmit) {
  app.innerHTML=`<section><form><h1>${title}</h1><p>${description}</p>${fields}<button class="action">${submit} ${arrow}</button></form></section>`+footer
  $('form').onsubmit=async e=>{
    e.preventDefault()
    const button=e.currentTarget.querySelector('button')
    button.disabled=true
    try {await onSubmit(Object.fromEntries(new FormData(e.currentTarget)))}
    catch(error){notify(error.message)}
    finally{button.disabled=false}
  }
}
async function preview(file) {
  const image=await createImageBitmap(file)
  const scale=Math.min(1,1600/Math.max(image.width,image.height))
  const canvas=document.createElement('canvas')
  canvas.width=Math.max(1,Math.round(image.width*scale))
  canvas.height=Math.max(1,Math.round(image.height*scale))
  canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height)
  image.close()
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>{
    if(blob) resolve(blob)
    else reject(new Error('Falha ao criar a prévia.'))
  },'image/jpeg',0.82))
}
async function upload(album,files,button,source){
  for(const [i,file] of [...files].entries()){
    button.textContent='Enviando '+(i+1)+' de '+files.length
    if(file.size>52428800) throw new Error('Arquivo acima de 50 MB.')
    const small=await preview(file)
    const {path,original,thumbnail}=await api(source?'prepareFinal':'prepare',{id:album.id,type:file.type,source})
    for(const [ticket,body] of [[original,file],[thumbnail,small]]){
      const result=await fetch(ticket.url,{method:'PUT',body,headers:{'Content-Type':body.type}})
      if(!result.ok) throw new Error('Falha ao enviar '+file.name)
    }
    await api(source?'attachFinal':'attach',{id:album.id,path,name:file.name,source})
  }
}
async function admin(){
  if(!token) return form('Painel',local?'Demonstração local com acesso direto.':email,
    local?'':'<label>Senha<input name="password" type="password" autocomplete="current-password" required></label>',
    'Entrar',async data=>{
      token=(await api('login',data)).token
      sessionStorage.setItem('owner',token)
      await admin()
    })
  let items
  try{items=await api('list')}catch(error){logout();throw error}
  app.innerHTML=`<section><div class="row"><h1>Galerias</h1><div class="tools"><a class="action" href="#novo">Nova galeria +</a><button id="out">Sair</button></div></div>
    ${items.length?'':'Crie a primeira galeria para adicionar suas fotos.'}<div id="albums"></div></section>`+footer
  $('#out').onclick=logout
  for(const item of items){
    const el=document.createElement('article')
    if(item.deleting_at) {
      el.innerHTML=`<small>Exclusão pendente</small><h3>${escapeHtml(item.title)}</h3>
        <p>O link foi desativado. Conclua a remoção dos arquivos.</p>
        <button class="pill danger remove">Tentar apagar novamente</button>`
    } else {
    el.innerHTML=`<small>${escapeHtml(item.category)} · ${item.photos.length} fotos · ${item.mode==='selection'?'Com seleção':'Entrega direta'}</small><h3>${escapeHtml(item.title)}</h3>
      <div class="tools"><button class="action add">Adicionar fotos</button><input type="file" multiple hidden accept="image/jpeg,image/webp,image/png">
      <button class="pill copy">Copiar link do cliente</button><button class="text rotate">Revogar link</button>
      <button class="pill edit">Editar nome</button><button class="pill danger remove">Apagar galeria</button></div>
      <form class="rename-form" hidden><label>Nome da galeria<input name="title" required maxlength="60"></label>
      <div class="tools"><button class="action" type="submit">Salvar nome</button><button class="pill cancel" type="button">Cancelar</button></div></form>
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
    title.value=item.title
    find('.edit').onclick=()=>{rename.hidden=false;title.focus()}
    find('.cancel').onclick=()=>{rename.hidden=true;title.value=item.title}
    rename.onsubmit=async e=>{
      e.preventDefault()
      const submit=rename.querySelector('[type=submit]')
      submit.disabled=true
      try{await api('rename',{id:item.id,title:title.value});await admin();notify('Nome atualizado.')}
      catch(error){notify(error.message);submit.disabled=false}
    }
    find('.add').disabled=Boolean(item.confirmed_at || item.delivered)
    const ready=item.mode==='delivery' ? item.photos.length>0 : Boolean(item.confirmed_at && item.selected.length &&
      item.selected.every(path=>(item.finals||[]).some(final=>final.source_path===path)))
    find('.delivered').disabled=!item.delivered && !ready
    find('.published').disabled=item.mode==='selection' && !item.delivered
    const status=find('.selection-status')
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
          label.textContent=photo.name+(final?' · Final pronta':' · Aguardando final')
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
    find('.rotate').onclick=async()=>{
      if(!confirm('Desativar o link atual e gerar outro para esta galeria?')) return
      await api('rotate',{id:item.id})
      await admin()
      notify('Link renovado.')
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
      btn.innerHTML='<span class="picture">'+visual(photo)+'</span>'
      btn.append((item.selected.includes(photo.path)?'♥ ':'')+photo.name)
      btn.onclick=()=>showPhoto(item,i)
      find('.grid').append(btn)
    })
  }
}
function logout(){
  token=null
  sessionStorage.removeItem('owner')
  admin()
}
async function route(){
  if(viewer.open) viewer.close()
  resetTone(document.body)
  resetTone(viewer)
  clientAlbum=null
  const [page,arg]=location.hash.slice(1).split('/')
  document.body.className=!page||page==='inicio'?'home':''
  window.scrollTo({top:0,behavior:'instant'})
  app.innerHTML=''
  try {
    if(!page||page==='inicio') return home()
    if(page==='portfolio') return portfolio()
    if(page==='ensaio'&&albums[Number(arg)]) return gallery(albums[Number(arg)])
    if(page==='contato'){
      app.innerHTML=`<section><small>Contato</small><h1>Vamos conversar?</h1><a class="pill" href="mailto:${email}">${email} ↗</a> <a class="pill" href="${instagram}" target="_blank" rel="noopener">@limclown ↗</a></section>`+footer
      return
    }
    if(page==='painel') return await admin()
    if(page==='novo') return form('Nova galeria','Sua galeria começa privada.',
      '<label>Nome da galeria<input name="title" required maxlength="60"></label><label>Categoria<input name="category" required maxlength="30" placeholder="Ex. Retratos"></label><label>Modo da galeria<select name="mode"><option value="selection">Com seleção do cliente</option><option value="delivery">Entrega direta de fotos prontas</option></select></label>',
      'Criar',async data=>{await api('create',data);location.hash='painel'})
    if(page==='galeria'){
      app.innerHTML='<section>Abrindo galeria…</section>'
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
    notify(error.message)
    if(page==='galeria') location.hash='cliente'
  }
}
window.addEventListener('unhandledrejection',e=>notify(e.reason.message))
try{
  const catalog=await api('catalog')
  if(catalog.length) albums=catalog
}catch{ /* O acervo autoral permanece disponível se a API estiver fora do ar. */ }
window.onhashchange=route
route()
