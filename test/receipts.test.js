import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID,randomBytes,createHash} from 'node:crypto'
import {handle} from '../lib/gallery.js'
import {receiptStore,maxReceiptBytes,readEntry} from '../lib/receipts.js'
import {chatLog} from '../lib/chat-log.js'
import {privateReceipts} from '../lib/receipt-storage.js'

const pdf=Buffer.from('%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n'+'Pagamento de exemplo\n'.repeat(180)+'startxref\n0\n%%EOF\n')
const payload=file=>({data:file.toString('base64')})
function fixture(){
  const files=new Map(),rows=[],items=[]
  const storage={
    async put(path,sealed){
      if(files.has(path)) throw Error('Duplicado')
      files.set(path,Buffer.from(sealed))
    },
    async get(path){return files.get(path)},
    async remove(path){files.delete(path)}
  }
  const secret=randomBytes(32),history=chatLog(storage,secret)
  const db={
    requireOwner:token=>assert.equal(token,'owner'),
    busyDates:()=>[],
    createBooking:item=>items.push({...item,status:'pending'}),
    getBooking:filter=>items.find(item=>Object.entries(filter).every(([k,v])=>item[k]===v)),
    updateBooking:(item,status)=>{item.status=status},
    receipts:receiptStore(storage,secret),
    addMessage:row=>history.write(row,record=>rows.push({...record,id:String(rows.length+1),created_at:new Date().toISOString()})),
    messages:(id,after)=>Promise.all(rows.filter(row=>row.booking_id===id && (!after || BigInt(row.id)>BigInt(after))).map(row=>history.read(row))),
    async receiptMessage(id,messageId){
      const row=rows.find(m=>m.booking_id===id && m.id===messageId)
      if(row) return history.read(row)
    }
  }
  return {db,files,rows,items,history,secret,storage}
}
const book=db=>handle(db,{action:'book',day:'2099-11-15',name:'Cliente',email:'teste@example.org',details:'Teste'})
const upload=receipt=>({action:'message',receipt})

test('O comprovante gera uma linha compacta, sem o arquivo, e volta com os mesmos bytes',async()=>{
  const {db,files,rows,items}=fixture()
  const {access}=await book(db)
  const input=payload(pdf)
  const sum=createHash('sha256').update(pdf).digest('base64url')
  await handle(db,{...upload(input),access,sender:'owner'})
  assert.equal(rows.length,1)
  assert.equal(rows[0].sender,'client')
  assert.ok(Buffer.byteLength(rows[0].message)<128)
  assert.ok(!rows[0].message.includes(sum))
  const [[path,sealed]]=files
  assert.ok(!path.includes(access))
  assert.ok(sealed.length<pdf.length)
  assert.ok(!sealed.includes('Pagamento de exemplo'))
  const thread=await handle(db,{action:'thread',id:items[0].id},'owner')
  const [entry]=thread.messages
  assert.deepEqual(entry.receipt,{type:'pdf',size:pdf.length})
  assert.ok(!JSON.stringify(thread).includes(sum))
  assert.ok(!JSON.stringify(thread).includes(input.data))
  assert.ok(!JSON.stringify(thread).includes(path))
  const get={action:'receipt',messageId:entry.id}
  assert.deepEqual(await handle(db,{...get,access}),input)
  assert.equal((await handle(db,{...get,id:items[0].id},'owner')).data,input.data)
  await assert.rejects(handle(db,{...upload(input),access}),/Duplicado/)
  assert.equal(rows.length,1)
  assert.equal(files.size,1)
})

test('O vínculo impede acesso cruzado, link inválido, envio forjado e uso depois do cancelamento',async()=>{
  const {db,items,files}=fixture()
  const first=await book(db),other=await book(db)
  const id=items[0].id
  const input=payload(pdf)
  await handle(db,{...upload(input),id,message:'Legenda privada'},'owner')
  const get={action:'receipt',messageId:'1'}
  await assert.rejects(handle(db,{...get,id}))
  await assert.rejects(handle(db,{...get,id:items[1].id},'owner'))
  await assert.rejects(handle(db,{...get,...other,id}))
  await assert.rejects(handle(db,{...get,access:'0'.repeat(64)}))
  await assert.rejects(handle(db,{...get,...first,messageId:'1&or=(id.gt.0)'}))
  await assert.rejects(handle(db,{action:'message',...first,message:'~rec1:fake'}))
  const result=await handle(db,{action:'thread',...first})
  assert.equal(result.messages[0].message,'Legenda privada')
  assert.equal(result.messages[0].sender,'owner')
  await handle(db,{action:'bookingStatus',status:'cancelled',id},'owner')
  await assert.rejects(handle(db,{...get,...first}))
  await assert.rejects(handle(db,{...upload(input),...first}))
  await assert.rejects(handle(db,{...upload(input),id},'owner'))
  assert.equal((await handle(db,{...get,id},'owner')).data,input.data)
  assert.equal(files.size,1)
})

test('Nada adulterado passa pela verificação de integridade ou pelo isolamento entre pedidos',async()=>{
  const {db,files,items,rows,history,storage,secret}=fixture()
  const a=await book(db),b=await book(db)
  const receipt=payload(pdf)
  await handle(db,{...upload(receipt),...a,message:'Confidencial'})
  await handle(db,{...upload(receipt),...b})
  const [first,second]=files.values()
  const row=await history.read(rows[0])
  assert.notDeepEqual(first,second)
  assert.ok(!rows[0].message.includes('Confidencial'))
  await assert.rejects(history.read({...rows[0],sender:'owner'}))
  await assert.rejects(history.read({...rows[0],booking_id:items[1].id}))
  await assert.rejects(receiptStore(storage,randomBytes(32)).load(row))
  await assert.rejects(db.receipts.load({...row,message:row.message+'x'}))
  for(const offset of [0,4,14,first.length-1]){
    first[offset]^=1
    await assert.rejects(db.receipts.load(row))
    first[offset]^=1
  }
  assert.equal((await db.receipts.load(row)).data,receipt.data)
  assert.equal(secret.length,32)
})

test('Recusa arquivos disfarçados, PDF ativo, tamanho inválido antes de gravar',async()=>{
  const {db,files,rows}=fixture()
  const access=await book(db)
  for(const value of [null,{},payload(Buffer.from('<html>arquivo falso</html>')),
    payload(Buffer.from('%PDF-1.4\n/JavaScript\nstartxref\n12\n%%EOF')),
    payload(Buffer.alloc(maxReceiptBytes+1)),{...payload(pdf),path:'outro-pedido'},
    {...payload(pdf),data:pdf.toString('base64')+'!'}]){
    await assert.rejects(handle(db,{...upload(value),...access}))
  }
  assert.equal(rows.length,0)
  assert.equal(files.size,0)
  db.addMessage=async()=>{throw Object.assign(Error('Limite atingido'),{rejected:true})}
  await assert.rejects(handle(db,{...upload(payload(pdf)),...access}),/Limite/)
  assert.equal(files.size,0)
})

test('Histórico mantém textos antigos, cifra textos novos e atualiza sem repetir mensagens',async()=>{
  const {db,rows,items}=fixture()
  const client=await book(db)
  const id=items[0].id
  rows.push({booking_id:id,id:'1',sender:'owner',message:'Mensagem anterior'})
  const message=randomBytes(1500).toString('base64')
  await handle(db,{...client,action:'message',message})
  await handle(db,{...client,action:'message',message:'Olá'})
  assert.ok(rows[1].message.length<=2000)
  assert.ok(!rows[2].message.includes('Olá'))
  const all=await handle(db,{...client,action:'thread'})
  assert.deepEqual(all.messages.map(row=>row.message),['Mensagem anterior',message,'Olá'])
  assert.deepEqual((await handle(db,{...client,action:'thread',after:'2'})).messages,[all.messages[2]])
  await assert.rejects(handle(db,{...client,action:'thread',after:'1&limit=4'}))
  assert.equal(readEntry(rows[0]).message,'Mensagem anterior')
})

test('Storage exige bucket privado e grava somente o objeto binário pelo servidor',async t=>{
  const bucket=privateReceipts('https://teste.invalid','sb_secret_exemplo')
  const calls=[],bytes=randomBytes(40)
  const responses=[{public:true},{code:'NoSuchBucket'},null,{public:false},null,{public:false},bytes,null]
  t.mock.method(globalThis,'fetch',async(url,opts)=>{
    const value=responses.shift()
    calls.push({path:new URL(url).pathname,...opts})
    if(value?.code) return Response.json(value,{status:404})
    return Buffer.isBuffer(value)?new Response(value):Response.json(value)
  })
  const target=randomUUID()+'/teste.bin'
  await assert.rejects(bucket.put(target,bytes))
  assert.equal(calls.length,1)
  await bucket.put(target,bytes)
  assert.equal(JSON.parse(calls[2].body).public,false)
  assert.equal(calls[4].method,'POST')
  assert.equal(calls[4].headers['Content-Type'],'application/octet-stream')
  assert.deepEqual(calls[4].body,bytes)
  assert.deepEqual(await bucket.get(target),bytes)
  assert.ok(calls[6].path.includes('/authenticated/'))
  await bucket.remove(target)
  assert.equal(calls[7].method,'DELETE')
})

test('Só o fotógrafo pode verificar anexos e o teste remove o arquivo temporário',async()=>{
  const {db,rows,files}=fixture()
  const client=await book(db)
  await assert.rejects(handle(db,{action:'verifyReceipts',...client}))
  const result=await handle(db,{action:'verifyReceipts'},'owner')
  assert.match(result.notice,/prontos/)
  assert.equal(rows.length,0)
  assert.equal(files.size,0)
})
