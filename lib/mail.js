import nodemailer from 'nodemailer'

const address='pics@limclown.com.br'

export async function sendEmail({to,subject,text}) {
  const password=process.env.ZOHO_SMTP_PASSWORD
  if(!password) throw Error('Envio indisponível.')
  const transport=nodemailer.createTransport({
    host:process.env.ZOHO_SMTP_HOST || 'smtppro.zoho.com',
    port:465,secure:true,
    auth:{user:address,pass:password},
    connectionTimeout:6000,greetingTimeout:6000,socketTimeout:10000,
    disableFileAccess:true,disableUrlAccess:true
  })
  const result=await transport.sendMail({
    from:{name:'Limclown Fotografia',address},to:{address:to},subject,text,
    textEncoding:'base64'
  })
  if(!result.accepted?.length) throw Error('O servidor recusou o destinatário.')
}
