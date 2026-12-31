import {handle} from '../lib/gallery.js'
import {configured,db} from '../lib/supabase.js'

export default async function handler(req,res) {
  res.setHeader('Cache-Control','private, no-store')
  if(req.method!=='POST' || !req.headers['content-type']?.startsWith('application/json')) return res.status(405).end()
  if(!configured) return res.status(503).json({error:'Galerias em configuração.'})
  try {
    const result=await handle(db,req.body,req.headers.authorization?.replace(/^Bearer /,''))
    const editorPreview=['portfolioEditor','previewPortfolioPhoto','attachPortfolioUpload'].includes(req.body?.action)
    await db.signPreviews(result,{allowOriginalFallback:editorPreview})
    res.json(result)
  } catch(error) {
    res.status(400).json({error:error.message})
  }
}
