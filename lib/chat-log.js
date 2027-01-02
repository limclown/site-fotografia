import {createCipheriv,createDecipheriv,hkdfSync,randomBytes} from 'node:crypto'
import {deflateRawSync,inflateRawSync} from 'node:zlib'

const inline='~msg1:',external='~long1:'
const unavailable='Não foi possível verificar o histórico privado.'
const maxTextBytes=8200

function deriveKey(secret,id,context){
  if(!secret || secret.length<32) throw Error('Proteção da conversa em configuração.')
  return hkdfSync('sha256',secret,id,context,32)
}

// O byte inicial identifica a compactação. O IV aleatório e a etiqueta GCM
// acrescentam 28 bytes. O contexto distingue documentos de linhas da conversa.
export function seal(bytes,secret,id,context,binding) {
  const packed=deflateRawSync(bytes,{level:3})
  const compressed=packed.length<bytes.length
  const iv=randomBytes(12)
  const cipher=createCipheriv('aes-256-gcm',deriveKey(secret,id,context),iv)
  cipher.setAAD(Buffer.from((compressed?'1':'0')+binding))
  const content=cipher.update(compressed?packed:bytes)
  return Buffer.concat([Buffer.from([compressed?1:0]),iv,content,cipher.final(),cipher.getAuthTag()])
}
export function unseal(sealed,secret,id,context,binding,max) {
  if(sealed.length<30 || sealed.length>max+29 || sealed[0]>1) throw Error(unavailable)
  const cipher=createDecipheriv('aes-256-gcm',deriveKey(secret,id,context),sealed.subarray(1,13))
  cipher.setAAD(Buffer.from(sealed[0]+binding))
  cipher.setAuthTag(sealed.subarray(-16))
  const content=Buffer.concat([cipher.update(sealed.subarray(13,-16)),cipher.final()])
  return sealed[0]===1?inflateRawSync(content,{maxOutputLength:max}):content
}

export async function storeAndInsert(storage,path,bytes,insert){
  await storage.put(path,bytes)
  try {
    await insert()
  } catch(error) {
    // Em falha de rede a resposta pode ter se perdido após o commit.
    if(error.rejected) await storage.remove(path).catch(()=>{})
    throw error
  }
}

// Preserva o limite de 2.000 caracteres da coluna, inclusive em mensagens
// antigas. Só o texto cifrado que ultrapassa esse limite precisa de um objeto.
export function chatLog(storage,secret) {
  const context='booking-message:v1'
  const bind=row=>row.booking_id+'\n'+row.sender
  return {
    async write(row,insert){
      const sealed=seal(Buffer.from(row.message),secret,row.booking_id,context,bind(row))
      const message=inline+sealed.toString('base64url')
      if(message.length<=2000) return insert({...row,message})
      const ref=randomBytes(16).toString('hex')
      return storeAndInsert(storage,row.booking_id+'/text-'+ref+'.bin',sealed,
        ()=>insert({...row,message:external+ref}))
    },
    async read(row){
      const message=row.message
      const large=message.startsWith(external)
      if(!large && !message.startsWith(inline)) return row
      try {
        const ref=message.slice(large?external.length:inline.length)
        if(large && !/^[a-f0-9]{32}$/.test(ref)) throw Error()
        const bytes=large?await storage.get(row.booking_id+'/text-'+ref+'.bin'):Buffer.from(ref,'base64url')
        const plain=unseal(bytes,secret,row.booking_id,context,bind(row),maxTextBytes)
        return {...row,message:plain.toString('utf8')}
      } catch {throw Error(unavailable)}
    }
  }
}
