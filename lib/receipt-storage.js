import {maxReceiptBytes} from './receipts.js'

// API de Storage só no servidor. Nunca criar URL pública ou assinada para o cliente.
export function privateReceipts(url,key) {
  const bucket='booking-receipts'
  const headers={apikey:key}
  if(key?.startsWith('eyJ')) headers.Authorization='Bearer '+key
  const failure='Armazenamento de comprovantes indisponível. Tente novamente.'
  const storage=(path,method='GET',body,type='application/json')=>fetch(url+'/storage/v1/'+path,{
    method,body,headers:{...headers,'Content-Type':type},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)
  }).catch(()=>{throw Error(failure)})
  async function ensurePrivate(create=false){
    const info=()=>storage('bucket/'+bucket)
    let response=await info()
    if(create && [400,404].includes(response.status)){
      const error=await response.json().catch(()=>null)
      if(error?.code!=='NoSuchBucket' && !/bucket not found/i.test(error?.message||'')) throw Error(failure)
      await storage('bucket','POST',JSON.stringify({id:bucket,name:bucket,public:false,
        file_size_limit:maxReceiptBytes+29,allowed_mime_types:['application/octet-stream']}))
      response=await info()
    }
    if(!response.ok || (await response.json()).public!==false) throw Error(failure)
  }
  return {
    async put(path,data){
      await ensurePrivate(true)
      const response=await storage('object/'+bucket+'/'+path,'POST',data,'application/octet-stream')
      if(!response.ok){
        const error=await response.json().catch(()=>null)
        if(response.status===409 || error?.statusCode==='409' || error?.code==='Duplicate')
          throw Error('Este comprovante já foi enviado. Atualize a conversa.')
        throw Error(failure)
      }
    },
    async get(path){
      await ensurePrivate()
      const response=await storage('object/authenticated/'+bucket+'/'+path)
      if(!response.ok || Number(response.headers.get('content-length'))>maxReceiptBytes+29) throw Error(failure)
      return Buffer.from(await response.arrayBuffer())
    },
    async remove(path){
      const response=await storage('object/'+bucket,'DELETE',JSON.stringify({prefixes:[path]}))
      if(!response.ok) throw Error(failure)
    }
  }
}
