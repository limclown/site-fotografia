import nodemailer from 'nodemailer'
export {website,emailContent} from './email-layout.js'

export const photographer='pics@limclown.com.br'

function mailTransport() {
  const password=process.env.ZOHO_SMTP_PASSWORD
  if(!password) throw Error('Envio indisponível.')
  return nodemailer.createTransport({
    host:process.env.ZOHO_SMTP_HOST || 'smtp.zoho.com',
    port:465,secure:true,
    auth:{user:photographer,pass:password},
    connectionTimeout:6000,greetingTimeout:6000,socketTimeout:10000,
    disableFileAccess:true,disableUrlAccess:true
  })
}

export async function verifyEmail(){
  if(!process.env.ZOHO_SMTP_PASSWORD) return {connected:false,notice:'Falta configurar a senha de aplicativo na Vercel.'}
  try {
    await mailTransport().verify()
    return {connected:true,notice:'Conexão e autenticação na Zoho confirmadas.'}
  } catch(error) {
    return {connected:false,notice:error.code==='EAUTH'?'A Zoho recusou a autenticação. Confira a senha de aplicativo.':'Não foi possível conectar ao servidor da Zoho.'}
  }
}

export async function sendEmail({to,subject,text,html}) {
  try {
    const result=await mailTransport().sendMail({
      from:{name:'Limclown Fotografia',address:photographer},to:{address:to},subject,text,html,
      textEncoding:'base64'
    })
    if(!result.accepted?.length) throw Error('O servidor recusou o destinatário.')
  } catch(error){
    // O erro completo do SMTP pode conter destinatários e trechos do e-mail.
    const category=['EAUTH','ETIMEDOUT','ECONNECTION','ESOCKET','EDNS','EENVELOPE','EMESSAGE'].includes(error.code)
      ?error.code:'UNAVAILABLE'
    console.warn('Zoho SMTP',category,Number.isInteger(error.responseCode)?error.responseCode:0)
    throw Error('Envio indisponível.')
  }
}
