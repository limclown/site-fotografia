// Os nomes enviados ficam no painel de processamento e não aparecem na entrega.
export function publicPhotoName(path,index) {
  const extension=/[.](jpeg|png|webp)$/i.exec(path||'')?.[1].toLowerCase()||'jpg'
  return 'foto-'+String(index+1).padStart(3,'0')+'.'+(extension==='jpeg'?'jpg':extension)
}
