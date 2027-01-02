import {seal,unseal,storeAndInsert} from './chat-log.js'
import {createHash,randomUUID} from 'node:crypto'

export const maxReceiptBytes=3*1024*1024
const formats={p:'pdf',j:'jpg',n:'png',w:'webp'}
const prefix='~rec1:'
const invalid='Envie um comprovante em PDF, JPG, PNG ou WebP de até 3 MB.'
const unavailable='Não foi possível verificar o comprovante. Tente novamente.'
const hash=bytes=>createHash('sha256').update(bytes).digest('base64url')

function identify(bytes) {
  if(bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')) &&
    bytes.toString('ascii',12,16)==='IHDR' && bytes.subarray(-12).equals(Buffer.from('0000000049454e44ae426082','hex'))) return 'n'
  if(bytes[0]===255 && bytes[1]===216 && bytes[2]===255 && bytes.at(-2)===255 && bytes.at(-1)===217) return 'j'
  if(bytes.toString('latin1',0,4)==='RIFF' && bytes.toString('latin1',8,12)==='WEBP' &&
    bytes.readUInt32LE(4)+8===bytes.length && ['VP8 ','VP8L','VP8X'].includes(bytes.toString('latin1',12,16))) return 'w'
  if(/^%PDF-(1\.[0-7]|2\.0)[\r\n]/.test(bytes.toString('latin1',0,12)) &&
    /%%EOF\s*$/.test(bytes.toString('latin1',Math.max(0,bytes.length-128))) &&
    bytes.includes('startxref') && !/\/(?:JavaScript|JS|Launch|EmbeddedFile|OpenAction|RichMedia)\b/.test(bytes.toString('latin1'))) return 'p'
  throw Error(invalid)
}

// O log usa a própria linha da conversa: tipo, tamanho em base 36 e 32 bytes de SHA-256.
function parseEntry(row) {
  const {message,sender,created_at,id}=row
  const entry={id:String(id),sender,created_at,message}
  if(!message.startsWith(prefix)) return {entry}
  const [header,...lines]=message.split('\n')
  const match=/^~rec1:([pjnw])([0-9a-z]{1,5}):([A-Za-z0-9_-]{43})$/.exec(header)
  if(!match) return {entry}
  const [,kind,size,checksum]=match
  return {entry:{...entry,message:lines.join('\n'),receipt:{type:formats[kind],size:parseInt(size,36)}},checksum}
}

export function readEntry(row) {
  return parseEntry(row).entry
}

const context='booking-receipt:v1'
const bind=row=>row.booking_id+'\n'+row.sender+'\n'+row.message

// Um objeto por arquivo e pedido. A mesma foto em outro pedido recebe outra chave.
function objectPath(bookingId,digest) {
  return bookingId+'/'+digest+'.bin'
}
export function receiptStore(storage,secret) {
  return {
    async verify(){
      // Testa o mesmo caminho com uma carga sintética e sem criar agendamento.
      const id=randomUUID(),probe=Buffer.from('Teste privado de integridade · '+randomUUID())
      const path=objectPath(id,hash(probe))
      const sealed=seal(probe,secret,id,context,'storage-test')
      await storage.put(path,sealed)
      try {
        const stored=await storage.get(path)
        const bytes=unseal(stored,secret,id,context,'storage-test',probe.length)
        if(!bytes.equals(probe)) throw Error(unavailable)
      } finally {await storage.remove(path)}
    },
    async save(row,input,insert) {
      const encoded=input?.data
      if(!encoded || Object.keys(input).length!==1) throw Error(invalid)
      if(typeof encoded!=='string'||encoded.length>maxReceiptBytes*4/3) throw Error(invalid)
      const bytes=Buffer.from(encoded,'base64')
      if(bytes.length<16 || bytes.toString('base64')!==encoded) throw Error(invalid)
      const kind=identify(bytes),checksum=hash(bytes)
      const message=prefix+kind+bytes.length.toString(36)+':'+checksum+(row.message?'\n'+row.message:'')
      const path=objectPath(row.booking_id,checksum)
      const record={...row,message}
      const sealed=seal(bytes,secret,row.booking_id,context,bind(record))
      await storeAndInsert(storage,path,sealed,()=>insert(record))
    },
    async load(row) {
      const {entry:{receipt},checksum}=parseEntry(row)
      if(!receipt) throw Error('Comprovante indisponível.')
      const sealed=await storage.get(objectPath(row.booking_id,checksum))
      try {
        const bytes=unseal(sealed,secret,row.booking_id,context,bind(row),maxReceiptBytes)
        if(bytes.length!==receipt.size || hash(bytes)!==checksum || formats[identify(bytes)]!==receipt.type) throw Error()
        return {data:bytes.toString('base64')}
      } catch {throw Error(unavailable)}
    }
  }
}
export function validChatText(value) {
  return !value?.startsWith(prefix)
}
