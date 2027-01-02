import test from 'node:test'
import assert from 'node:assert/strict'
import nodemailer from 'nodemailer'
import {handle} from '../lib/gallery.js'
import {photographer,website,emailContent} from '../lib/mail.js'

test('O e-mail exibe o título da galeria como texto mesmo com caracteres de HTML',()=>{
  const title='Show <b>ao vivo</b> & "Retratos"'
  const {text,html}=emailContent({label:'Galeria',title:'Acesso à galeria',message:title})
  assert.ok(text.includes(title))
  assert.ok(html.includes('Show &lt;b&gt;ao vivo&lt;/b&gt; &amp; &quot;Retratos&quot;'))
  assert.ok(!html.includes(title))
  assert.doesNotMatch(html,/<img\b|background-image|url\s*\(/i)
})

test('Criação, reenvio e renovação usam o código salvo e o destino fixo do fotógrafo',async()=>{
  const sent=[]
  let gallery
  const db={
    all:()=>gallery?[gallery]:[],
    requireOwner:token=>assert.equal(token,'owner'),
    create:row=>gallery=row,
    update:(id,changes)=>Object.assign(gallery,changes),
    sendEmail:mail=>sent.push(mail)
  }
  const draft={action:'create',title:'Ensaio',category:'Retratos',email:'outro@example.org'}
  await assert.rejects(handle(db,draft))
  assert.equal(sent.length,0)
  const first=await handle(db,draft,'owner')
  assert.equal(first.emailSent,true)
  const resend={action:'resendGalleryCode',id:gallery.id,to:'outro@example.org'}
  await assert.rejects(handle(db,resend))
  await handle(db,resend,'owner')
  assert.equal(gallery.code,first.code)
  const second=await handle(db,{action:'rotate',id:gallery.id},'owner')
  assert.notEqual(first.code,second.code)
  assert.equal(sent.length,3)
  for(const [index,code] of [first.code,first.code,second.code].entries()){
    assert.equal(sent[index].to,'pics@limclown.com.br')
    assert.ok(sent[index].text.includes(website+'#galeria/'+code))
    assert.ok(sent[index].html.includes(website+'#galeria/'+code))
    assert.ok(sent[index].text.includes('Ensaio'))
  }
  db.sendEmail=()=>{throw Error('Falha simulada')}
  const renewed=await handle(db,{action:'rotate',id:gallery.id},'owner')
  assert.equal(renewed.emailSent,false)
  assert.equal(renewed.code,gallery.code)
  assert.notEqual(renewed.code,second.code)
})

test('Acesso recusado recebe confirmação uniforme e avisa somente o fotógrafo',async t=>{
  Object.assign(process.env,{SUPABASE_URL:'https://example.invalid',SUPABASE_SECRET_KEY:'mock',
    OWNER_ID:'owner',ZOHO_SMTP_PASSWORD:'mock'})
  const {db}=await import('../lib/supabase.js')
  const messages=[],calls=[],events=[]
  const account={id:'owner',email:photographer,email_confirmed_at:'2026-01-01'}
  let allow=true,alert=true,sessionId='owner',authDenied=false,mailFailed=false
  t.mock.method(nodemailer,'createTransport',()=>({
    sendMail:async mail=>{
      if(mailFailed) throw Error('SMTP indisponível')
      messages.push(mail);return {accepted:[photographer]}
    }
  }))
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    const path=new URL(url).pathname
    calls.push(path)
    const body=options.body && JSON.parse(options.body)
    if(path==='/auth/v1/admin/users/owner') return Response.json(account)
    if(path==='/rest/v1/rpc/reserve_photo_login') return Response.json(allow)
    if(path==='/rest/v1/rpc/record_photo_login_event'){
      events.push(body)
      return Response.json(body.outcome==='denied' && alert)
    }
    if(path==='/auth/v1/admin/generate_link'){
      assert.deepEqual(body,{type:'magiclink',email:photographer})
      return Response.json({...account,email_otp:'12345678'})
    }
    if(path==='/auth/v1/token'){
      assert.deepEqual(body,{email:photographer,password:'secret'})
      return authDenied?Response.json({},{status:400}):Response.json({user:{id:sessionId},access_token:'mock-session'})
    }
    assert.equal(path,'/auth/v1/verify')
    assert.deepEqual(body,{type:'email',token:'12345678',email:photographer})
    if(authDenied) return Response.json({},{status:403})
    return Response.json({user:{id:sessionId},access_token:'mock-session'})
  })
  const input={action:'requestLoginCode',email:photographer,to:'extra@example.org'}
  assert.deepEqual(await handle(db,{...input,email:'outro@example.org'}),{requested:true})
  assert.deepEqual(events[0],{attempted_email:'outro@example.org',kind:'code_request',outcome:'denied'})
  assert.equal(messages[0].to.address,photographer)
  assert.ok(messages[0].text.includes('outro@example.org'))
  assert.ok(!messages[0].text.includes('extra@example.org'))
  assert.deepEqual(calls,['/rest/v1/rpc/record_photo_login_event'])
  alert=false
  account.email_confirmed_at=null
  assert.deepEqual(await handle(db,input),{requested:true})
  assert.equal(events.at(-1).outcome,'account_mismatch')
  assert.equal(messages.length,1)
  account.email_confirmed_at='2026-01-01'
  assert.deepEqual(await handle(db,input),{requested:true})
  assert.equal(messages[1].to.address,photographer)
  assert.ok(messages[1].text.includes('12345678'))
  assert.ok(messages[1].html.includes('12345678'))
  allow=false
  assert.deepEqual(await handle(db,input),{requested:true})
  assert.equal(events.at(-1).outcome,'rate_limited')
  assert.equal(messages.length,2)
  const verify={action:'verifyLoginCode',email:photographer,otp:'12345678'}
  assert.deepEqual(await handle(db,{...verify,otp:'123'}),{requested:true})
  assert.deepEqual(await handle(db,{...verify,email:'outro@example.org'}),{requested:true})
  assert.deepEqual(await handle(db,{action:'login',email:'outro@example.org',password:'secret'}),{requested:true})
  authDenied=true
  assert.deepEqual(await handle(db,{action:'login',email:photographer,password:'secret'}),{requested:true})
  assert.deepEqual(await handle(db,verify),{requested:true})
  assert.equal(events.at(-1).outcome,'denied')
  assert.ok(!JSON.stringify(events).includes('secret'))
  assert.ok(!JSON.stringify(events).includes('12345678'))
  alert=true;mailFailed=true
  assert.deepEqual(await handle(db,{...input,email:'<x>@example.org'}),{requested:true})
  assert.equal(events.at(-1).outcome,'notification_failed')
  authDenied=false
  sessionId='visitor'
  assert.deepEqual(await handle(db,verify),{requested:true})
  sessionId='owner'
  assert.deepEqual(await handle(db,verify),{token:'mock-session'})
  assert.deepEqual(await handle(db,{action:'login',email:photographer,password:'secret'}),{token:'mock-session'})
})
