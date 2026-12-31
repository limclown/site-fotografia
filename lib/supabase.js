const {SUPABASE_URL:url, SUPABASE_SECRET_KEY:key, OWNER_ID:owner} = process.env
const bucket = '/storage/v1/object/'
const table = '/rest/v1/galleries'
export const configured=Boolean(url && key && owner)
async function request(path, method='GET', data, token) {
  const headers = {apikey:key,'Content-Type':'application/json',Prefer:'return=representation'}
  if (token) headers.Authorization = 'Bearer '+token
  else if (key.startsWith('eyJ')) headers.Authorization = 'Bearer '+key
  const response = await fetch(url+path,{method,headers,body:JSON.stringify(data),cache:'no-store'})
  if (!response.ok) throw new Error('Falha na operação. Confira os dados e tente novamente.')
  const body = await response.text()
  return body ? JSON.parse(body) : {}
}

export const db = {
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
    const fields='title,category,position,portfolio_photos(src,alt,instagram_post,position)'
    const rows=await request('/rest/v1/portfolio_albums?select='+fields+
      '&order=position.asc&portfolio_photos.order=position.asc')
    return rows.map(({title,category,portfolio_photos})=>({title,category,
      photos:portfolio_photos.map(({src,alt,instagram_post})=>({src,alt,post:instagram_post}))}))
  },
  async requireOwner(token) {
    if (!token || (await request('/auth/v1/user','GET',undefined,token)).id!==owner)
      throw new Error('Entre novamente no painel.')
  },
  async login(password){
    const session = await request('/auth/v1/token?grant_type=password','POST',{email:'pics@limclown.com.br',password})
    if(session.user.id!==owner) throw new Error('Acesso negado.')
    return {token:session.access_token}
  },
  create:async data=>(await request(table,'POST',data))[0],
  async update(id,data,conditions='') {
    const [result] = await request(table+'?id=eq.'+id+conditions,'PATCH',data)
    if(!result) throw new Error('Galeria alterada. Atualize a página.')
    return result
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
    const response=await fetch(signed,{signal,cache:'no-store'})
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
  async signPreviews(result) {
    const albums = Array.isArray(result)? result : [result]
    const photos = albums.flatMap(album=>album?.photos || []).filter(photo=>photo.path)
    for(let i=0;i<photos.length;i+=100){
      const group=photos.slice(i,i+100)
      const paths=group.map(photo=>photo.path+'.preview.jpg')
      const signed=await request(bucket+'sign/pics','POST',{paths,expiresIn:3600})
      const urls=new Map(signed.map(entry=>[entry.path,entry.signedURL]))
      group.forEach((photo,index)=>{
        const link=urls.get(paths[index])
        if(link) photo.src=url+'/storage/v1'+link
      })
    }
  }
}
