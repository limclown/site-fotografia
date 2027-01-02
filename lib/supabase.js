import {chatLog} from './chat-log.js'
import {receiptStore} from './receipts.js'
import {privateReceipts} from './receipt-storage.js'
import {protectIdentity,openIdentity} from './contractor-identity.js'
import {PublicError} from './public-error.js'
const {SUPABASE_URL:url, SUPABASE_SECRET_KEY:key, OWNER_ID:owner} = process.env
import {displaySuffix} from './gallery.js'
import {sendEmail,verifyEmail,photographer,emailContent} from './mail.js'
const bucket = '/storage/v1/object/'
const table = '/rest/v1/galleries'
export const configured=Boolean(url && key && owner)
async function request(path, method='GET', data, token,prefer='return=representation') {
  const headers = {apikey:key,'Content-Type':'application/json',Prefer:prefer}
  if (token) headers.Authorization = 'Bearer '+token
  else if (key.startsWith('eyJ')) headers.Authorization = 'Bearer '+key
  // Nunca encaminhar a chave do servidor a um destino de redirecionamento.
  const response = await fetch(url+path,{method,headers,body:JSON.stringify(data),cache:'no-store',redirect:'error'})
  if(!response.ok && path.startsWith('/rest/v1/photo_') && (await response.clone().json().catch(()=>null))?.code==='P0001')
    throw Object.assign(new PublicError('Limite de envios atingido. Tente novamente mais tarde.'),{rejected:true})
  if(response.status===409 && path.startsWith('/rest/v1/photo_bookings')) throw new PublicError('Esta data já está ocupada.')
  if (!response.ok) throw Object.assign(new PublicError('Falha na operação. Confira os dados e tente novamente.'),{rejected:response.status>=400 && response.status<500 && response.status!==408})
  const body = await response.text()
  return body ? JSON.parse(body) : {}
}

async function bookingPages(query){
  const items=[]
  for(;;){
    const page=await request('/rest/v1/photo_bookings?'+query+'&limit=500&offset='+items.length)
    items.push(...page)
    if(page.length<500) return items
  }
}

function ownerSession(session){
  if(!owner || session.user?.id!==owner || !session.access_token) throw new PublicError('Acesso negado.')
  return {token:session.access_token}
}

const loginReceived=()=>({requested:true})
const normalizedEmail=email=>typeof email==='string'?email.trim().toLowerCase().replace(/[\u0000-\u001f\u007f]/g,'').slice(0,254):''

async function recordLogin(email,kind,outcome){
  const attempted=normalizedEmail(email)
  const reserve=outcome=>request('/rest/v1/rpc/record_photo_login_event','POST',{
    attempted_email:attempted,kind,outcome
  })
  if(!await reserve(outcome)) return
  try {
    await sendEmail({to:photographer,subject:'Tentativa de acesso ao painel · Limclown',
      ...emailContent({label:'Segurança do painel',title:'Tentativa de acesso sem permissão',
        message:'Uma tentativa de acesso foi recusada. E-mail informado: '+(attempted || 'não informado')+
          '. Método: '+({password:'senha',code_request:'pedido de código',code_verify:'verificação de código'}[kind])+'.',
        note:'Se você não reconhece a tentativa, confira a segurança da sua conta.'})})
  } catch {
    // Uma falha de e-mail fica registrada sem expor detalhes ao visitante.
    await reserve('notification_failed').catch(()=>{})
  }
}

async function failedLogin(email,kind,outcome='denied'){
  await recordLogin(email,kind,outcome)
  return loginReceived()
}

const receiptStorage=privateReceipts(url,key)
const chatKey=process.env.RECEIPT_ENCRYPTION_KEY || key
const history=chatLog(receiptStorage,chatKey)

export const db = {
  receipts:receiptStore(receiptStorage,chatKey),
  sendEmail,
  verifyEmail,
  async busyDates(start,end='9999-12-31') {
    const rows=await bookingPages('select=day&status=in.(confirmed,blocked)&day=gte.'+start+'&day=lte.'+end+'&order=day.asc')
    return rows.map(row=>row.day)
  },
  createBooking:row=>request('/rest/v1/photo_bookings','POST',row,undefined,'return=minimal'),
  inbox:()=>bookingPages('select=id,day,status,name,email,phone,details,created_at,photo_messages(sender,created_at)&order=created_at.desc,id.desc&photo_messages.order=id.desc&photo_messages.limit=1'),
  async getBooking(filter){
    const [key]=Object.keys(filter)
    const rows=await request('/rest/v1/photo_bookings?select=id,day,status,name,email,phone,details,quote,quote_accepted_at,entry_verified_at,rules_accepted_at,rules_version,rules_acceptance_evidence,contractor_identity,contractor_identity_at,contractor_notice_version&'+key+'=eq.'+encodeURIComponent(filter[key]))
    return rows[0]
  },
  async saveIdentity(item,identity,noticeVersion){
    const revision=item.contractor_identity_at?'&contractor_identity_at=eq.'+encodeURIComponent(item.contractor_identity_at):'&contractor_identity=is.null'
    const receivedAt=new Date(Math.max(Date.now(),(Date.parse(item.contractor_identity_at)||0)+1)).toISOString()
    const rows=await request('/rest/v1/photo_bookings?id=eq.'+item.id+'&status=eq.confirmed'+revision,'PATCH',{
      contractor_identity:protectIdentity(identity,chatKey,item.id),contractor_identity_at:receivedAt,
      contractor_notice_version:noticeVersion})
    if(!rows.length) throw Error('Os dados já foram enviados ou o pedido mudou. Atualize a conversa.')
  },
  readIdentity:item=>item.contractor_identity?openIdentity(item.contractor_identity,chatKey,item.id):null,
  async updateContract(item,patch,accepted=false) {
    const revision=item.quote?'&'+encodeURIComponent('quote->>id')+'=eq.'+encodeURIComponent(item.quote.id):'&quote=is.null'
    const rows=await request('/rest/v1/photo_bookings?id=eq.'+item.id+'&status=eq.pending'+revision+
      (accepted?'&rules_accepted_at=not.is.null':'') ,'PATCH',patch)
    if(!rows.length) throw Error('O orçamento ou pedido mudou. Atualize a conversa.')
  },
  async updateBooking(item,status) {
    const rows=await request('/rest/v1/photo_bookings?id=eq.'+item.id+'&status=eq.'+item.status,'PATCH',{status})
    if(!rows.length) throw Error('Pedido alterado. Atualize a agenda.')
  },
  unblock:id=>request('/rest/v1/photo_bookings?id=eq.'+id+'&status=eq.blocked','DELETE'),
  async messages(id,after) {
    const rows=[]
    for(;;) {
      const page=await request('/rest/v1/photo_messages?select=id::text,sender,message,created_at&booking_id=eq.'+
        id+'&order=id.asc&limit=500'+(after?'&id=gt.'+after:''))
      rows.push(...page)
      if(page.length<500) return Promise.all(rows.map(row=>history.read({...row,booking_id:id})))
      after=page.at(-1).id
    }
  },
  async receiptMessage(id,messageId) {
    const [row]=await request('/rest/v1/photo_messages?select=booking_id,sender,message&booking_id=eq.'+id+'&id=eq.'+messageId)
    if(row) return history.read(row)
  },
  addMessage:row=>history.write(row,record=>request('/rest/v1/photo_messages','POST',record,undefined,'return=minimal')),
  async all() {
    const fields='id,title,category,code,delivered,published,created_at,deleting_at,mode,confirmed_at,'+
      'gallery_photos!gallery_photos_gallery_id_fkey(id,path,name,position),'+
      'gallery_selections!gallery_selections_gallery_id_fkey(photo_id),'+
      'gallery_finals!gallery_finals_gallery_id_fkey(source_path,path,name)'
    const rows=await request(table+'?select='+fields+'&order=created_at.desc&gallery_photos.order=position.asc')
    return rows.map(({gallery_photos:photos,gallery_selections:selections,gallery_finals:finals,...item})=>{
      const selected=new Set(selections.map(s=>s.photo_id))
      return {...item,finals,photos:photos.map(({path,name})=>({path,name})),
        selected:photos.filter(p=>selected.has(p.id)).map(p=>p.path)}
    })
  },
  async curated() {
    const fields='slug,title,category,position,portfolio_photos(src,alt,instagram_post,position)'
    const rows=await request('/rest/v1/portfolio_albums?select='+fields+
      '&order=position.asc&portfolio_photos.order=position.asc')
    return rows.map(({slug,title,category,position,portfolio_photos})=>({slug,title,category,position,
      photos:portfolio_photos.map(({src,alt,instagram_post})=>({src,alt,post:instagram_post}))}))
  },
  portfolioEdits:()=>request('/rest/v1/portfolio_page_edits?select=*&order=position.asc'),
  async portfolioAssets() {
    const assets=[]
    for(let offset=0;;offset+=500) {
      const page=await request('/rest/v1/portfolio_assets?select=path&order=created_at.asc,path.asc&limit=500&offset='+offset)
      assets.push(...page)
      if(page.length<500) return assets
    }
  },
  registerPortfolioAsset:path=>request('/rest/v1/portfolio_assets?on_conflict=path','POST',{path},undefined,
    'resolution=ignore-duplicates,return=minimal'),
  savePortfolioEdit:edit=>request('/rest/v1/portfolio_page_edits?on_conflict=page_key','POST',edit,undefined,
    'resolution=merge-duplicates,return=representation'),
  savePortfolioOrder:rows=>request('/rest/v1/portfolio_page_edits?on_conflict=page_key','POST',rows,undefined,
    'resolution=merge-duplicates,return=minimal'),
  removePortfolioEdit:key=>request('/rest/v1/portfolio_page_edits?page_key=eq.'+encodeURIComponent(key),'DELETE'),
  async requireOwner(token) {
    if (!token || (await request('/auth/v1/user','GET',undefined,token)).id!==owner)
      throw new PublicError('Entre novamente no painel.')
  },
  async login(email,password){
    if(normalizedEmail(email)!==photographer || typeof password!=='string' || !password)
      return failedLogin(email,'password')
    let session
    try {
      session=await request('/auth/v1/token?grant_type=password','POST',{email:photographer,password})
    } catch(error) {
      return failedLogin(email,'password',error.rejected?'denied':'auth_unavailable')
    }
    if(session.user?.id!==owner || !session.access_token) return failedLogin(email,'password')
    return ownerSession(session)
  },
  async requestLoginCode(email){
    if(normalizedEmail(email)!==photographer) return failedLogin(email,'code_request')
    if(!process.env.ZOHO_SMTP_PASSWORD) return failedLogin(email,'code_request','delivery_failed')
    let account,link
    try {
      account=await request('/auth/v1/admin/users/'+owner)
    } catch {
      return failedLogin(email,'code_request','auth_unavailable')
    }
    if(account.id!==owner || account.email?.toLowerCase()!==photographer || !account.email_confirmed_at)
      return failedLogin(email,'code_request','account_mismatch')
    if(!await request('/rest/v1/rpc/reserve_photo_login','POST',{}))
      return failedLogin(email,'code_request','rate_limited')
    try {
      link=await request('/auth/v1/admin/generate_link','POST',{type:'magiclink',email:photographer})
    } catch {
      return failedLogin(email,'code_request','auth_unavailable')
    }
    if(link.id!==owner || !/^\d{6,10}$/.test(link.email_otp)) return failedLogin(email,'code_request','auth_unavailable')
    try {
      await sendEmail({to:photographer,subject:'Acesso ao painel · Limclown',
        ...emailContent({label:'Painel do fotógrafo',title:'Código de acesso',code:link.email_otp,
          message:'Digite este código na tela de acesso ao painel. Ele só pode ser usado uma vez.',
          note:'Se você não solicitou o código, ignore este e-mail.'})})
    } catch {
      return failedLogin(email,'code_request','delivery_failed')
    }
    return loginReceived()
  },
  async verifyLoginCode(email,otp){
    if(normalizedEmail(email)!==photographer || typeof otp!=='string' || !/^\d{6,10}$/.test(otp))
      return failedLogin(email,'code_verify')
    let session
    try {
      session=await request('/auth/v1/verify','POST',{type:'email',email:photographer,token:otp})
    } catch(error) {
      return failedLogin(email,'code_verify',error.rejected?'denied':'auth_unavailable')
    }
    if(session.user?.id!==owner || !session.access_token) return failedLogin(email,'code_verify')
    return ownerSession(session)
  },
  create:async data=>(await request(table,'POST',data))[0],
  async update(id,data,conditions='') {
    const [result] = await request(table+'?id=eq.'+id+conditions,'PATCH',data)
    if(!result) throw new Error('Galeria alterada. Atualize a página.')
    return result
  },
  async savePhotoOrder(item,photos) {
    if(item.confirmed_at || item.delivered) {
      // Após a confirmação, o banco bloqueia o JSON original. A entrega e o ZIP
      // consultam a posição das fotos pelo mesmo vínculo usado pelas seleções.
      const rows=photos.map(({path,name},position)=>({gallery_id:item.id,path,name,position}))
      await request('/rest/v1/gallery_photos?on_conflict=gallery_id,path','POST',rows,undefined,
        'resolution=merge-duplicates,return=minimal')
      return
    }
    // O próximo envio acrescenta a foto ao JSON e o gatilho sincroniza as posições.
    // Se houver um novo envio em paralelo, não substitua a lista maior.
    await this.update(item.id,{photos},'&deleting_at=is.null&confirmed_at=is.null&delivered=eq.false&photos->'+photos.length+'=is.null')
  },
  async saveSelection(item,selected){
    await this.update(item.id,{selected},'&code=eq.'+item.code+
      '&mode=eq.selection&confirmed_at=is.null&deleting_at=is.null&delivered=eq.false')
    return {selected}
  },
  confirmSelection:(album,expected)=>request('/rest/v1/rpc/confirm_gallery_selection','POST',{album,expected}),
  attachFinal:(album,source,final_path,final_name)=>request('/rest/v1/rpc/attach_gallery_final','POST',
    {album,source,final_path,final_name}),
  beginDelete:id=>request('/rest/v1/rpc/begin_gallery_deletion','POST',{album:id}),
  async purgeFiles(id) {
    const paths=[]
    async function walk(prefix,depth=0) {
      if(depth>20) throw new Error('Pasta de galeria inválida.')
      for(let offset=0;;offset+=100) {
        const entries=await request(bucket+'list/pics','POST',{prefix,limit:100,offset,sortBy:{column:'name',order:'asc'}})
        for(const entry of entries) {
          if(!entry.name || entry.name==='.' || entry.name==='..' || /[\\/]/.test(entry.name)) throw new Error('Caminho de arquivo inválido.')
          const path=prefix+'/'+entry.name
          if(entry.id) paths.push(path)
          else await walk(path,depth+1)
        }
        if(entries.length<100) break
      }
    }
    await walk(id)
    for(let i=0;i<paths.length;i+=100) await request(bucket+'pics','DELETE',{prefixes:paths.slice(i,i+100)})
  },
  async finishDelete(id) {
    const rows=await request(table+'?id=eq.'+id+'&deleting_at=not.is.null','DELETE')
    if(!rows.length) throw new Error('Não foi possível concluir a exclusão.')
  },
  async findArchive(code) {
    const rows=await request(table+'?code=eq.'+code+'&select=id,title,delivered,deleting_at')
    const item=rows[0]
    if(!item?.delivered || item.deleting_at) return item
    const photos=[]
    for(let offset=0;;offset+=100) {
      const page=await request('/rest/v1/rpc/gallery_delivery_files?order=sort_order.asc&limit=100&offset='+offset,
        'POST',{album:item.id})
      photos.push(...page)
      if(page.length<100) break
    }
    return {...item,gallery_photos:photos}
  },
  async openOriginal(path,signal) {
    const signed=await this.sign(path)
    const response=await fetch(signed,{signal,cache:'no-store',redirect:'error'})
    if(!response.ok || !response.body) throw new Error('Não foi possível ler um dos originais.')
    return response.body
  },
  append:(item,photo)=>request('/rest/v1/rpc/append_photo','POST',{album:item.id,photo}),
  async upload(path){
    const result = await request(bucket+'upload/sign/pics/'+path,'POST',{})
    return {url:url+'/storage/v1'+result.url}
  },
  async sign(path,download=false,name){
    const result = await request(bucket+'sign/pics/'+path,'POST',{expiresIn:3600})
    return url+'/storage/v1'+result.signedURL+(download?'&download='+encodeURIComponent(name||path.split('/').pop()):'')
  },
  async signedPaths(paths,optional=false) {
    const urls=new Map()
    for(let i=0;i<paths.length;i+=100) {
      try {
        const signed=await request(bucket+'sign/pics','POST',{paths:paths.slice(i,i+100),expiresIn:3600})
        for(const entry of signed) if(entry.path && entry.signedURL) urls.set(entry.path,url+'/storage/v1'+entry.signedURL)
      } catch(error){if(!optional) throw error}
    }
    return urls
  },
  async displayAvailable(path) {
    const urls=await this.signedPaths(Object.values(displaySuffix).map(suffix=>path+suffix),true)
    return Object.keys(displaySuffix).filter(key=>urls.has(path+displaySuffix[key]))
  },
  async signPreviews(result,{allowOriginalFallback=false}={}) {
    const albums = Array.isArray(result)? result : [result]
    const photos=[...albums.flatMap(album=>[...(album?.photos || []),...(album?.finals || [])]),
      ...(result?.pages||[]).flatMap(page=>page.photos||[])].filter(photo=>photo.path)
    if(!photos.length) return
    const paths=[...new Set(photos.map(photo=>photo.path))]
    const previews=await this.signedPaths(paths.map(path=>path+'.preview.jpg'),true)
    const variants=await this.signedPaths(paths.flatMap(path=>[path+displaySuffix.small,path+displaySuffix.medium]),true)
    const missing=allowOriginalFallback?paths.filter(path=>!previews.has(path+'.preview.jpg') &&
      !variants.has(path+displaySuffix.small) && !variants.has(path+displaySuffix.medium)):[]
    const originals=missing.length?await this.signedPaths(missing,true):new Map()
    for(const photo of photos) {
      const preview=previews.get(photo.path+'.preview.jpg')
      const small=variants.get(photo.path+displaySuffix.small)
      const medium=variants.get(photo.path+displaySuffix.medium)||preview
      const src=preview||medium||small||originals.get(photo.path)
      if(src) photo.src=src
      if(small || medium) photo.variants={...(small?{small}:{}),...(medium?{medium}:{})}
      delete photo.original
    }
  }
}
