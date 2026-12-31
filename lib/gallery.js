import { randomUUID } from 'node:crypto'

function check(value, message = 'Confira os dados enviados.') {
  if (!value) throw new Error(message)
}

export async function handle(db, input, token) {
  const {action, id, code, photos} = input
  if (action === 'catalog') {
    const [curated, list] = await Promise.all([db.curated(), db.all()])
    return [...curated, ...list.filter(item => item.published && item.photos.length).map(item => ({
      id:item.id,title:item.title,category:item.category,photos:item.photos.map(({path}) => ({path}))
    }))]
  }
  const list = await db.all()
  const gallery = list.find(item => item.id === id)
  const share = list.find(item => item.code === code && code)
  const visible = item => item && ({id:item.id,title:item.title,category:item.category,
    photos:item.photos.map(({path}) => ({path}))})

  // Compatível com páginas que ainda estejam abertas na versão anterior.
  if (action === 'portfolio') return list.filter(item => item.published && item.photos.length).map(visible)
  if (action === 'open') {
    check(share,'Código inválido ou revogado.')
    return {...visible(share), selected:share.selected, delivered:share.delivered}
  }
  if (action === 'select') {
    check(share && !share.delivered,'Seleção encerrada ou link revogado.')
    check(Array.isArray(photos) && photos.every(p => share.photos.some(pic => pic.path === p)))
    return db.saveSelection(share,[...new Set(photos)])
  }
  if (action === 'download') {
    check(share?.delivered && share.photos.some(p=>p.path === input.path),'Entrega indisponível.')
    return db.sign(input.path, true)
  }
  if (action === 'login') return db.login(input.password)
  await db.requireOwner(token)
  if (action === 'list') return list
  if (action === 'create') {
    const title = String(input.title || '').trim()
    const category = String(input.category || '').trim()
    check(title && category && title.length <= 60 && category.length <= 30)
    return db.create({id:randomUUID(),code:randomUUID(),title,category,photos:[],selected:[],published:false,delivered:false})
  }
  check(gallery,'Galeria indisponível.')
  if (action === 'rotate') return db.update(id,{code:randomUUID()})
  if (action === 'settings') {
    check(typeof input.published==='boolean' && typeof input.delivered==='boolean')
    check(gallery.photos.length || !(input.delivered || input.published),'Adicione fotos primeiro.')
    return db.update(id,{published:input.published, delivered:input.delivered})
  }
  if (action === 'prepare') {
    check(['image/jpeg','image/png','image/webp'].includes(input.type),'Formato inválido.')
    const path = id + '/' + randomUUID() + '.' + input.type.split('/')[1]
    const [original,thumbnail] = await Promise.all([db.upload(path),db.upload(path+'.preview.jpg')])
    return {path,original,thumbnail}
  }
  if (action === 'attach') {
    check(typeof input.path==='string' && input.path.startsWith(id+'/') && /^[a-f0-9-]{36}\.(jpeg|webp|png)$/.test(input.path.slice(37)))
    check(typeof input.name==='string' && input.name.length<=255)
    if (gallery.photos.some(p=>p.path===input.path)) return gallery
    return db.append(gallery,{name:input.name,path:input.path})
  }
  throw new Error('Operação inválida.')
}
