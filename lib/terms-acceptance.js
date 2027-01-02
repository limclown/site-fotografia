import {createCipheriv,createDecipheriv,hkdfSync,randomBytes,randomUUID} from 'node:crypto'
import {isIP} from 'node:net'
import {termsVersion} from '../public/contract.js'
import {PublicError} from './public-error.js'

const localKey=randomBytes(32)
const context='limclown:terms-acceptance:v1'
const lifetime=24*60*60*1000
const invalid='O aceite expirou ou é inválido. Marque a caixa novamente.'
const clean=(value,max)=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,max)||null:null

function key(){
  const secret=process.env.TERMS_ACCEPTANCE_KEY || process.env.SUPABASE_SECRET_KEY || localKey
  return hkdfSync('sha256',secret,'limclown',context,32)
}
function header(req,name){
  const value=req.headers?.[name]
  return typeof value==='string'?value:null
}
export function acceptanceRequestContext(req){
  // Cabeçalhos encaminhados só são considerados na infraestrutura Vercel.
  const forwarded=process.env.VERCEL==='1'?['x-vercel-forwarded-for','x-forwarded-for']:[]
  for(const name of forwarded){
    const ip=header(req,name)?.split(',')[0].trim()
    if(ip && isIP(ip)) return {ip,ipSource:name,userAgent:header(req,'user-agent'),acceptLanguage:header(req,'accept-language')}
  }
  const remote=req.socket?.remoteAddress
  return {ip:remote && isIP(remote)?remote:null,ipSource:remote && isIP(remote)?'socket':null,
    userAgent:header(req,'user-agent'),acceptLanguage:header(req,'accept-language')}
}
function browserDetails(ua){
  const browser=[['Edge',/(?:Edg|EdgiOS|EdgA)\/([\d.]+)/],['Opera',/(?:OPR|Opera)\/([\d.]+)/],
    ['Firefox',/(?:Firefox|FxiOS)\/([\d.]+)/],['Chrome',/(?:Chrome|CriOS)\/([\d.]+)/],
    ['Safari',/Version\/([\d.]+).*Safari\//]].find(([,pattern])=>pattern.test(ua))
  const match=browser?.[1].exec(ua)
  let os=null
  if(/Android/i.test(ua)) os='Android'+(ua.match(/Android[ /]([\d.]+)/i)?.[1]?' '+ua.match(/Android[ /]([\d.]+)/i)[1]:'')
  else if(/iPhone|iPad|iPod/i.test(ua)) os='iOS'+(ua.match(/(?:CPU (?:iPhone )?OS|iPhone OS) ([\d_]+)/i)?.[1]?' '+ua.match(/(?:CPU (?:iPhone )?OS|iPhone OS) ([\d_]+)/i)[1].replaceAll('_','.'):'')
  else if(/Windows NT/i.test(ua)) os='Windows'+(ua.match(/Windows NT ([\d.]+)/i)?.[1]?' NT '+ua.match(/Windows NT ([\d.]+)/i)[1]:'')
  else if(/Mac OS X/i.test(ua)) os='macOS'+(ua.match(/Mac OS X ([\d_\.]+)/i)?.[1]?' '+ua.match(/Mac OS X ([\d_\.]+)/i)[1].replaceAll('_','.'):'')
  else if(/Linux/i.test(ua)) os='Linux'
  const device=/iPad|Tablet|Android(?!.*Mobile)/i.test(ua)?'Tablet':/Mobile|iPhone|iPod|Android/i.test(ua)?'Celular':ua?'Computador ou outro':null
  return {browser:match?browser[0]+' '+match[1]:null,os,device}
}
function timezone(value){
  const zone=clean(value,80)
  if(!zone) return null
  try {new Intl.DateTimeFormat('pt-BR',{timeZone:zone});return zone} catch {return null}
}
export function issueTermsReceipt(request={},client={},scope='booking',now=Date.now()){
  client=client && typeof client==='object'?client:{}
  const userAgent=clean(request.userAgent,512)
  const evidence={id:randomUUID(),version:termsVersion,acceptedAt:new Date(now).toISOString(),
    nonRefundableAcknowledged:true,ip:request.ip && isIP(request.ip)?request.ip:null,
    ipSource:clean(request.ipSource,32),userAgent,...browserDetails(userAgent||''),
    acceptLanguage:clean(request.acceptLanguage,160),language:clean(client.language,40),
    timeZone:timezone(client.timeZone),platform:clean(client.platform,80),source:'web'}
  const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key(),iv)
  cipher.setAAD(Buffer.from(context))
  const body=Buffer.from(JSON.stringify({scope,evidence}))
  const encrypted=Buffer.concat([cipher.update(body),cipher.final()])
  return {receipt:Buffer.concat([iv,cipher.getAuthTag(),encrypted]).toString('base64url'),acceptedAt:evidence.acceptedAt}
}
export function readTermsReceipt(receipt,scope='booking',now=Date.now()){
  try {
    if(typeof receipt!=='string' || receipt.length>5000 || !/^[A-Za-z0-9_-]+$/.test(receipt)) throw Error()
    const bytes=Buffer.from(receipt,'base64url')
    if(bytes.length<30 || bytes.toString('base64url')!==receipt) throw Error()
    const cipher=createDecipheriv('aes-256-gcm',key(),bytes.subarray(0,12))
    cipher.setAAD(Buffer.from(context))
    cipher.setAuthTag(bytes.subarray(12,28))
    const data=JSON.parse(Buffer.concat([cipher.update(bytes.subarray(28)),cipher.final()]).toString('utf8'))
    const age=now-Date.parse(data.evidence.acceptedAt)
    if(data.scope!==scope || data.evidence.version!==termsVersion || !data.evidence.nonRefundableAcknowledged ||
      !Number.isFinite(age) || age<0 || age>lifetime) throw Error()
    return {...data.evidence,recordedAt:new Date(now).toISOString()}
  } catch {throw new PublicError(invalid)}
}
