export const website='https://www.limclown.com.br/'
const photos=['guitarra','danca','palco']

function escapeHtml(value) {
  return String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
    .replaceAll('"','&quot;').replaceAll("'",'&#39;')
}

function dateBlock(date) {
  const [day,month,year]=date.split('/')
  const instant=new Date(year+'-'+month+'-'+day+'T12:00:00Z')
  const format=options=>instant.toLocaleDateString('pt-BR',{...options,timeZone:'UTC'})
  return `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin:22px 0">
    <tr><td width="80" align="center" bgcolor="#bcb0ff" style="padding:9px 0;border-radius:14px;color:#151320">
      <strong style="font:36px/38px Georgia,serif">${escapeHtml(day)}</strong><br>
      <span style="font:bold 12px/18px Arial,sans-serif;letter-spacing:2px">${format({month:'short'}).replace('.','').toUpperCase()}</span>
    </td><td style="padding-left:18px;font:15px/23px Arial,sans-serif;color:#cac9d4">
      Data solicitada<br><strong style="font-size:18px;color:#f6f4ef">${escapeHtml(date)}</strong><br>${format({weekday:'long'})}
    </td></tr></table>`
}

// A versão em texto e a versão visual compartilham os mesmos dados e o mesmo destino.
export function emailContent({label,title,date,message,code,button,href,note}) {
  const text=[title,date && 'Data solicitada: '+date,message,code && 'Código de acesso: '+code,
    href && button+':\n'+href,note,'Limclown Fotografia'].filter(Boolean).join('\n\n')
  const images=photos.map(file=>`<td width="33.33%" style="padding:0 3px">
    <img src="${website}fotos/responsivas/${file}-640.webp" alt="" width="176" height="148"
      style="display:block;width:100%;height:148px;object-fit:cover;object-position:center 38%;border-radius:12px;border:0">
  </td>`).join('')
  const html=`<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <style>
    @media(max-width:500px){
      .space{padding-left:20px!important;padding-right:20px!important}
      .photos img{height:100px!important}
      h1{font-size:34px!important}
    }
  </style>
</head>
<body style="margin:0;padding:0;background:#08090d">
<table role="presentation" width="100%" bgcolor="#08090d" cellpadding="0" cellspacing="0">
<tr><td align="center" style="padding:24px 8px">
  <table role="presentation" width="600" bgcolor="#101116" cellpadding="0" cellspacing="0"
    style="width:100%;max-width:600px;border:1px solid #303139;border-radius:20px;color:#f6f4ef;font:16px/25px Arial,sans-serif">
    <tr><td class="space" style="padding:26px 36px 24px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
        <td style="font:bold 37px/40px Georgia,serif;letter-spacing:-2.5px;color:#f6f4ef">limclown<span style="color:#a69bfa">.</span></td>
        <td align="right" style="font:11px Arial,sans-serif;letter-spacing:2px;color:#cac9d4">FOTOGRAFIA</td>
      </tr></table>
    </td></tr>
    <tr><td style="padding:0 12px">
      <table role="presentation" class="photos" width="100%" cellpadding="0" cellspacing="0"><tr>${images}</tr></table>
    </td></tr>
    <tr><td class="space" style="padding:30px 36px 28px">
      <div style="color:#bcb0ff;font:bold 11px/16px Arial,sans-serif;letter-spacing:2px">${escapeHtml(label.toUpperCase())}</div>
      <h1 style="margin:10px 0 18px;font:normal 42px/1.1 Georgia,serif;letter-spacing:-1.5px;color:#f6f4ef">${escapeHtml(title)}</h1>
      ${date?dateBlock(date):''}
      <p style="color:#e1dfe8;font:16px/25px Arial,sans-serif;margin:0;overflow-wrap:anywhere">${escapeHtml(message)}</p>
      ${code?`<p style="background:#1c1c28;border:1px solid #424054;border-radius:12px;color:#d0c8ff;padding:16px;margin:20px 0 0;font: bold ${code.length>10?'16':'28'}px/1.5 Consolas,monospace;word-break:break-all">${escapeHtml(code)}</p>`:''}
      ${href?`<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:24px"><tr>
        <td bgcolor="#bcb0ff" style="border-radius:32px">
          <a href="${escapeHtml(href)}" style="display:inline-block;padding:15px 24px;font:bold 15px/20px Arial,sans-serif;text-decoration:none;color:#171426">${escapeHtml(button)} &nbsp; ↗</a>
        </td></tr></table>`:''}
      ${note?`<p style="color:#b9b8c5;font:13px/20px Arial,sans-serif;margin:22px 0 0">${escapeHtml(note)}</p>`:''}
    </td></tr>
    <tr><td class="space" style="border-top:1px solid #303139;padding:20px 36px;color:#babac5;font:13px/20px Arial,sans-serif">
      Limclown Fotografia &nbsp; · &nbsp; <a href="${website}" style="color:#bcb0ff;text-decoration:none">limclown.com.br</a>
    </td></tr>
  </table>
</td></tr></table>
</body></html>`
  return {text,html}
}
