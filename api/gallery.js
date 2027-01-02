import {handle} from '../lib/gallery.js'
import {configured,db} from '../lib/supabase.js'
import {acceptanceRequestContext} from '../lib/terms-acceptance.js'

const loginActions=new Set(['login','requestLoginCode','verifyLoginCode'])

export default async function handler(req,res) {
  res.setHeader('Cache-Control','private, no-store')
  if(req.method!=='POST' || !req.headers['content-type']?.startsWith('application/json')) return res.status(405).end()
  const login=loginActions.has(req.body?.action)
  if(login && !configured) return res.json({requested:true})
  if(!configured) return res.status(503).json({error:'Galerias em configuração.'})
  try {
    const result=await handle(db,req.body,req.headers.authorization?.replace(/^Bearer /,''),acceptanceRequestContext(req))
    if(login) return res.json(result)
    const editorPreview=['portfolioEditor','previewPortfolioPhoto','attachPortfolioUpload'].includes(req.body?.action)
    await db.signPreviews(result,{allowOriginalFallback:editorPreview})
    res.json(result)
  } catch(error) {
    // O visitante recebe a mesma confirmação mesmo se o registro ou o envio falhar.
    if(login) return res.json({requested:true})
    res.status(400).json({error:error.message})
  }
}
