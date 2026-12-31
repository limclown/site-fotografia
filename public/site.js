const $ = selector => document.querySelector(selector)
const app = $('#app')
const viewer = $('#viewer')
const email = 'pics@limclown.com.br'
const local = location.hostname === '127.0.0.1'
const arrow = '<svg width="23" height="18" viewBox="0 0 24 18" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M1 9h21m-8-8 8 8-8 8"/></svg>'
const instagram='https://www.instagram.com/limclown/'
const photo=(file,alt,post)=>({src:'fotos/'+file,alt,post})
const collection=[
  {category:'Música',title:'Som ao vivo',photos:[
    photo('guitarra.jpg','Guitarrista de roupa clara com guitarra turquesa sob luzes coloridas'),
    photo('palco.jpg','Cantor de óculos ao microfone sob luz azul','DXh6E-hjhpt'),
    photo('box.webp','Instrumentista sob luz verde no palco','DOKOc9hjlCC')
  ]},
  {category:'Dança',title:'Em movimento',photos:[
    photo('danca.jpg','Dançarina abre a saia estampada no palco','DQpRqtDjtmw')
  ]},
  {category:'Urbana',title:'Blumenau',photos:[
    photo('blumenau.jpg','Escada metálica diante de uma parede azul em Blumenau','DXhv5kADzre')
  ]},
  {category:'Natureza',title:'Jardim noturno',photos:[
    photo('flores.webp','Flores amarelas iluminadas à noite','DLkatP-OmEw')
  ]}
]
let albums = collection
let current = 0
let timeout
let token = sessionStorage.getItem('owner')
let viewIndex, viewed, clientAlbum, chosen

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
    }
  }
  $('.tools button').click()
}
function gallery(a,client=false){
  clientAlbum=client?a:null
  chosen=new Set(a.selected)
  app.innerHTML=`<section><small>${escapeHtml(a.category)}</small><h1>${escapeHtml(a.title)}</h1>
    <div class="row"><div class="tools"><span id="total"></span>
    ${client&&!a.delivered?'<button class="action" id="save">Enviar seleção</button>':''}</div>
    <a class="text" href="${client?'#cliente':'#portfolio'}">${client?'Trocar galeria':'Voltar ao portfólio'}</a></div>
    <div class="grid">${a.photos.map((p,i)=>`<div class="tile"><button class="picture tile" data-open="${i}" aria-label="Ampliar foto ${i+1}">${visual(p,'Foto '+(i+1))}</button>
    ${client&&!a.delivered?`<button class="heart" data-fav="${i}" aria-label="Selecionar foto ${i+1}"></button>`:''}
    <div class="row"><p>${escapeHtml(p.alt||("Foto "+pad(i+1)))}</p>${p.post?`<a class="text" href="${instagram}p/${p.post}/" target="_blank" rel="noopener">Instagram ↗</a>`:""}${client&&a.delivered?`<button class="text" data-down="${i}">Baixar original ↓</button>`:''}</div></div>`).join('')}</div></section>`+footer
  app.querySelectorAll('[data-open]').forEach(btn=>btn.onclick=()=>showPhoto(a,+btn.dataset.open))
  app.querySelectorAll('[data-down]').forEach(btn=>btn.onclick=()=>download(+btn.dataset.down))
  app.querySelectorAll('[data-fav]').forEach(btn=>btn.onclick=()=>toggle(+btn.dataset.fav))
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
  $('#caption').textContent=pad(viewIndex+1)+' / '+pad(a.photos.length)
  if(clientAlbum) {
    const btn=document.createElement('button')
    btn.className='pill'
    btn.textContent=a.delivered?'Baixar original':chosen.has(pic.path)?'♥ Remover':'♡ Selecionar'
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
async function upload(album,files,button){
  for(const [i,file] of [...files].entries()){
    button.textContent='Enviando '+(i+1)+' de '+files.length
    if(file.size>52428800) throw new Error('Arquivo acima de 50 MB.')
    const small=await preview(file)
    const {path,original,thumbnail}=await api('prepare',{id:album.id,type:file.type})
    for(const [ticket,body] of [[original,file],[thumbnail,small]]){
      const result=await fetch(ticket.url,{method:'PUT',body,headers:{'Content-Type':body.type}})
      if(!result.ok) throw new Error('Falha ao enviar '+file.name)
    }
    await api('attach',{id:album.id,path,name:file.name})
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
    el.innerHTML=`<small>${escapeHtml(item.category)} · ${item.photos.length} fotos</small><h3>${escapeHtml(item.title)}</h3>
      <div class="tools"><button class="action add">Adicionar fotos</button><input type="file" multiple hidden accept="image/jpeg,image/webp,image/png">
      <button class="pill copy">Copiar link do cliente</button><button class="text rotate">Revogar link</button></div>
      <div class="tools"><label><input type="checkbox" class="published" ${item.published?'checked':''}> Publicar no portfólio</label>
      <label><input type="checkbox" class="delivered" ${item.delivered?'checked':''}> Encerrar seleção e liberar todos os originais</label></div>
      <p>Seleção do cliente (${item.selected.length})</p><p class="muted"></p><div class="grid"></div>`
    $('#albums').append(el)
    const find=s=>el.querySelector(s)
    find('.muted').textContent=item.photos.filter(p=>item.selected.includes(p.path)).map(p=>p.name).join(', ')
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
        Object.assign(item,{published,delivered})
        albums=await api('portfolio')
        albums=[...collection,...albums]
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
      '<label>Título<input name="title" required maxlength="60"></label><label>Categoria<input name="category" required maxlength="30" placeholder="Ex. Retratos"></label>',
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
  const published=await api('portfolio')
  albums=[...collection,...published]
}catch{ /* O acervo autoral permanece disponível se a API estiver fora do ar. */ }
window.onhashchange=route
route()
