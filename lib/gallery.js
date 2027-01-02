import {randomUUID} from 'node:crypto'
import {photographer,website,emailContent} from './mail.js'
import {orderPages} from './portfolio.js'
import {bookingActions,handleBooking} from './bookings.js'
import {publicPhotoName} from './photo-names.js'
import {buildPortfolio,publicPortfolio,preparePortfolioEdit,setPortfolioPageDeleted} from './portfolio.js'
import {PublicError} from './public-error.js'

function check(value,message='Confira os dados enviados.') {
  if(!value) throw new PublicError(message)
}
function deliveryPhotos(item) {
  if(item.mode!=='selection') return item.photos
  const finals=new Map((item.finals||[]).map(p=>[p.source_path,p]))
  return item.photos.filter(p=>item.selected.includes(p.path))
    .map(p=>finals.get(p.path)).filter(Boolean)
}
function publicPhotos(item) {
  return item.mode==='selection' ? (item.delivered ? deliveryPhotos(item) : []) : item.photos
}
const pathPattern=/^[a-f0-9-]{36}[.](jpeg|webp|png)$/
function validPath(id,path) {
  return typeof path==='string' && path.startsWith(id+'/') && pathPattern.test(path.slice(37))
}
const portfolioPath=/^portfolio\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](jpeg|png|webp)$/
async function prepareFiles(db,path,variants) {
  const keys=Array.isArray(variants)?[...new Set(variants)]:[]
  check(keys.every(key=>Object.hasOwn(displaySuffix,key)),'Versão de foto inválida.')
  const [original,thumbnail,...tickets]=await Promise.all([db.upload(path),db.upload(path+'.preview.jpg'),
    ...keys.map(key=>db.upload(path+displaySuffix[key]))])
  return {path,original,thumbnail,variants:Object.fromEntries(keys.map((key,i)=>[key,tickets[i]]))}
}

async function sendGalleryCode(db,gallery){
  try {
    await db.sendEmail({
      to:photographer,subject:'Código de galeria · Limclown',
      ...emailContent({label:'Área do fotógrafo',title:'Acesso à galeria',message:gallery.title,
        code:gallery.code,button:'Abrir galeria',href:website+'#galeria/'+gallery.code,
        note:'Use o código mais recente desta galeria. Compartilhe o link apenas com o cliente.'})
    })
    return {emailSent:true}
  } catch {
    return {emailSent:false}
  }
}

export async function handle(db,input,token,requestContext={}) {
  const {action,id,code,photos}=input
  if(bookingActions.has(action)) return handleBooking(db,input,token,db.sendEmail,requestContext)
  if(action==='login') return db.login(input.email,input.password)
  if(action==='requestLoginCode') return db.requestLoginCode(input.email)
  if(action==='verifyLoginCode') return db.verifyLoginCode(input.email,input.otp)
  if(action==='verifyEmail'){
    await db.requireOwner(token)
    return db.verifyEmail()
  }
  if(action==='catalog') {
    const [curated,list,edits,assets]=await Promise.all([db.curated(),db.all(),db.portfolioEdits(),db.portfolioAssets()])
    return publicPortfolio(buildPortfolio(curated,list,edits,publicPhotos,assets).pages)
  }
  if(action==='preparePortfolioUpload' || action==='attachPortfolioUpload') {
    await db.requireOwner(token)
    if(action==='preparePortfolioUpload') {
      check(['image/jpeg','image/png','image/webp'].includes(input.type) && Number.isInteger(input.size) &&
        input.size>0 && input.size<=52428800,'Formato inválido ou arquivo acima de 50 MB.')
      return prepareFiles(db,'portfolio/'+randomUUID()+'.'+input.type.split('/')[1],input.variants)
    }
    check(typeof input.path==='string' && portfolioPath.test(input.path),'Foto inválida.')
    const files=await db.signedPaths([input.path,input.path+'.preview.jpg'],true)
    check(files.has(input.path) && files.has(input.path+'.preview.jpg'),'Envio incompleto. Tente novamente.')
    await db.registerPortfolioAsset(input.path)
    return {photos:[{path:input.path,ref:input.path,sourceTitle:'Envios do portfólio'}]}
  }
  const list=await db.all()
  const gallery=list.find(g=>g.id===id)
  const share=list.find(g=>g.code===code && code && !g.deleting_at)
  const visible=g=>({id:g.id,title:g.title,category:g.category,photos:publicPhotos(g).map(({path})=>({path}))})
  // Compatível com páginas abertas na versão anterior.
  if(action==='portfolio') return list.filter(g=>!g.deleting_at && g.published && publicPhotos(g).length).map(visible)
  if(action==='open') {
    check(share,'Código inválido ou revogado.')
    if(share.delivered) return {...visible(share),photos:deliveryPhotos(share).map(({path})=>({path,original:true})),selected:[],delivered:true,mode:share.mode}
    if(share.mode==='delivery' || share.confirmed_at)
      return {id:share.id,title:share.title,category:share.category,photos:[],selected:[],delivered:false,preparing:true,mode:share.mode}
    return {id:share.id,title:share.title,category:share.category,photos:share.photos.map(({path})=>({path})),
      selected:share.selected,delivered:false,mode:share.mode}
  }
  if(action==='select') {
    check(share && share.mode==='selection' && !share.delivered && !share.confirmed_at,'Seleção encerrada ou link revogado.')
    check(Array.isArray(photos) && photos.every(p=>share.photos.some(pic=>pic.path===p)))
    return db.saveSelection(share,[...new Set(photos)])
  }
  if(action==='download') {
    const photos=share?.delivered ? deliveryPhotos(share) : []
    const index=photos.findIndex(p=>p.path===input.path)
    check(index>=0,'Entrega indisponível.')
    return db.sign(input.path,true,publicPhotoName(input.path,index))
  }
  await db.requireOwner(token)
  if(action==='list') return list
  if(action==='galleryEditor') {
    check(gallery && !gallery.deleting_at,'Galeria indisponível.')
    return {id:gallery.id,title:gallery.title,category:gallery.category,photos:gallery.photos,selected:gallery.selected}
  }
  if(['portfolioEditor','orderPages','previewPortfolioPhoto','savePortfolioPage','removePortfolioPage','deletePortfolioPage','restorePortfolioPage'].includes(action)) {
    const [curated,edits,assets]=await Promise.all([db.curated(),db.portfolioEdits(),db.portfolioAssets()])
    const portfolio=buildPortfolio(curated,list,edits,publicPhotos,assets)
    if(action==='portfolioEditor') return {pages:portfolio.pages,pool:portfolio.pool}
    if(action==='orderPages') {
      const changes=orderPages(input.keys,portfolio,edits)
      if(changes.length) await db.savePortfolioOrder(changes)
      return {saved:true}
    }
    if(action==='previewPortfolioPhoto') {
      const photo=portfolio.pool.find(p=>p.ref===input.ref)
      check(photo,'Foto indisponível.')
      return {photos:[photo]}
    }
    if(action==='savePortfolioPage') {
      const edit=preparePortfolioEdit(input,portfolio,edits)
      await db.savePortfolioEdit(edit)
      return {key:edit.page_key}
    }
    if(action==='deletePortfolioPage' || action==='restorePortfolioPage') {
      const edit=setPortfolioPageDeleted(input.key,action==='deletePortfolioPage',portfolio,edits)
      await db.savePortfolioEdit(edit)
      return {key:edit.page_key}
    }
    check(portfolio.sourceKeys.has(input.key) || edits.some(e=>e.page_key===input.key && e.page_key.startsWith('custom:')),'Página indisponível.')
    await db.removePortfolioEdit(input.key)
    return {removed:true}
  }
  if(action==='create') {
    const title=String(input.title || '').trim(),category=String(input.category || '').trim()
    const mode=input.mode || 'selection'
    check(title && category && title.length<=60 && category.length<=30 && ['selection','delivery'].includes(mode))
    const created=await db.create({id:randomUUID(),code:randomUUID(),title,category,mode,photos:[],selected:[],published:false,delivered:false})
    return {...created,...await sendGalleryCode(db,created)}
  }
  check(gallery,'Galeria indisponível.')
  if(action==='delete') {
    await db.beginDelete(id)
    try {await db.purgeFiles(id);await db.finishDelete(id)}
    catch {throw new Error('A galeria foi desativada, mas a exclusão não terminou. Tente novamente no painel.')}
    return {deleted:true}
  }
  check(!gallery.deleting_at,'Esta galeria está em processo de exclusão.')
  if(action==='orderGalleryPhotos') {
    const paths=gallery.photos.map(photo=>photo.path)
    check(Array.isArray(input.previous) && input.previous.length===paths.length &&
      paths.every((path,index)=>path===input.previous[index]),'A galeria mudou. Recarregue antes de ordenar.')
    const byPath=new Map(gallery.photos.map(photo=>[photo.path,photo]))
    check(Array.isArray(photos) && photos.length===paths.length && new Set(photos).size===paths.length &&
      photos.every(path=>byPath.has(path)),'Envie todas as fotos da galeria uma única vez.')
    await db.savePhotoOrder(gallery,photos.map(path=>byPath.get(path)))
    return {saved:true}
  }
  if(action==='rename') {
    const title=String(input.title || '').trim()
    check(title && title.length<=60,'Informe um nome de até 60 caracteres.')
    const changes={title}
    if(Object.hasOwn(input,'category')){
      const category=typeof input.category==='string'?input.category.trim():''
      check(category && category.length<=30,'Informe uma categoria de até 30 caracteres.')
      changes.category=category
    }
    await db.update(id,changes)
    return changes
  }
  if(action==='rotate'){
    const updated=await db.update(id,{code:randomUUID()})
    return {...updated,...await sendGalleryCode(db,updated)}
  }
  if(action==='resendGalleryCode') return sendGalleryCode(db,gallery)
  if(action==='settings') {
    check(typeof input.published==='boolean' && typeof input.delivered==='boolean')
    check(gallery.photos.length || !(input.delivered || input.published),'Adicione fotos primeiro.')
    if(gallery.mode==='selection' && (input.delivered || input.published)) {
      const selected=gallery.selected.length
      check(gallery.confirmed_at && selected && deliveryPhotos(gallery).length===selected,
        'Confirme a seleção e prepare todas as fotos finais.')
      if(input.published) check(input.delivered,'Libere a entrega antes de publicar.')
    }
    return db.update(id,{published:input.published,delivered:input.delivered})
  }
  if(action==='confirmSelection') {
    check(gallery.mode==='selection' && !gallery.confirmed_at && !gallery.delivered &&
      Array.isArray(input.selected) && input.selected.length,'Não há seleção disponível para confirmar.')
    await db.confirmSelection(id,input.selected)
    return {confirmed:true}
  }
  if(action==='useOriginal') {
    const photo=gallery.photos.find(p=>p.path===input.source)
    check(gallery.mode==='selection' && gallery.confirmed_at && !gallery.delivered &&
      photo && gallery.selected.includes(photo.path),'Foto selecionada indisponível.')
    await db.attachFinal(id,photo.path,photo.path,photo.name)
    return {attached:true}
  }
  if(action==='prepareDisplay') {
    const path=input.path
    check(validPath(id,path) && [...gallery.photos,...(gallery.finals||[])].some(p=>p.path===path),'Foto indisponível.')
    const available=await db.displayAvailable(path)
    const missing=Object.keys(displaySuffix).filter(key=>!available.includes(key))
    if(!missing.length) return {tickets:{}}
    const tickets=Object.fromEntries(await Promise.all(missing.map(async key=>[key,await db.upload(path+displaySuffix[key])])))
    return {url:await db.sign(path),tickets}
  }
  if(action==='prepare' || action==='prepareFinal') {
    if(action==='prepareFinal') check(gallery.mode==='selection' && gallery.confirmed_at &&
      !gallery.delivered && gallery.selected.includes(input.source),'Foto selecionada indisponível.')
    else check(!gallery.confirmed_at && !gallery.delivered,'A galeria já foi encerrada.')
    check(['image/jpeg','image/png','image/webp'].includes(input.type),'Formato inválido.')
    const path=id+'/'+randomUUID()+'.'+input.type.split('/')[1]
    return prepareFiles(db,path,input.variants)
  }
  if(action==='attach' || action==='attachFinal') {
    check(validPath(id,input.path))
    check(typeof input.name==='string' && input.name.length<=255)
    if(action==='attachFinal') {
      check(gallery.mode==='selection' && gallery.confirmed_at && !gallery.delivered &&
        gallery.selected.includes(input.source),'Foto selecionada indisponível.')
      await db.attachFinal(id,input.source,input.path,input.name)
      return {attached:true}
    }
    check(!gallery.confirmed_at && !gallery.delivered,'A galeria já foi encerrada.')
    if(gallery.photos.some(p=>p.path===input.path)) return {attached:true}
    return db.append(gallery,{name:input.name,path:input.path})
  }
  throw new PublicError('Operação inválida.')
}

export const displaySuffix={small:'.small.webp',medium:'.medium.webp',full:'.display.webp'}
