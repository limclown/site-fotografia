import {handle} from '../lib/gallery.js'

const {SUPABASE_URL:url, SUPABASE_SECRET_KEY:key, OWNER_ID:owner} = process.env
const bucket = '/storage/v1/object/'
const table = '/rest/v1/galleries'
async function request(path, method='GET', data, token) {
  const headers = {apikey:key,'Content-Type':'application/json',Prefer:'return=representation'}
  if (token) headers.Authorization = 'Bearer '+token
  else if (key.startsWith('eyJ')) headers.Authorization = 'Bearer '+key
  const response = await fetch(url+path,{method,headers,body:JSON.stringify(data),cache:'no-store'})
  if (!response.ok) throw new Error('Falha na operação. Confira os dados e tente novamente.')
  const body = await response.text()
  return body ? JSON.parse(body) : {}
}

const db = {
  all:()=>request(table+'?order=created_at.desc'),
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
    await this.update(item.id,{selected},'&code=eq.'+item.code+'&delivered=eq.false')
    return {selected}
  },
  append:(item,photo)=>request('/rest/v1/rpc/append_photo','POST',{album:item.id,photo}),
  async upload(path){
    const result = await request(bucket+'upload/sign/pics/'+path,'POST',{})
    return {url:url+'/storage/v1'+result.url}
  },
  async sign(path,download=false){
    const result = await request(bucket+'sign/pics/'+path,'POST',{expiresIn:3600})
    return url+'/storage/v1'+result.signedURL+(download?'&download='+path.split('/').pop():'')
  }
}

export default async function handler(req,res) {
  res.setHeader('Cache-Control','private, no-store')
  if(req.method!=='POST' || !req.headers['content-type']?.startsWith('application/json')) return res.status(405).end()
  if(!url || !key || !owner) return res.status(503).json({error:'Galerias em configuração.'})
  try {
    const result = await handle(db,req.body,req.headers.authorization?.replace(/^Bearer /,''))
    const albums = Array.isArray(result)? result : [result]
    const photos = albums.flatMap(album=>album.photos || [])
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
    res.json(result)
  } catch(error) {
    res.status(400).json({error:error.message})
  }
}
