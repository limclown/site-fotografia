import {apiErrorResponse} from './public-error.js'

const loginActions=new Set(['login','requestLoginCode','verifyLoginCode'])

export function createGalleryHandler({handle,configured,db,acceptanceRequestContext}) {
  return async function handler(req,res) {
    res.setHeader('Cache-Control','private, no-store')
    if(req.method!=='POST' || !/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||'')) return res.status(405).end()
    if(!req.body || typeof req.body!=='object' || Array.isArray(req.body))
      return res.status(400).json({error:'Confira os dados enviados.'})
    const login=loginActions.has(req.body.action)
    if(login && !configured) return res.json({requested:true})
    if(!configured) return res.status(503).json({error:'Galerias em configuração.'})
    try {
      const result=await handle(db,req.body,req.headers.authorization?.replace(/^Bearer /,''),acceptanceRequestContext(req))
      if(login) return res.json(result)
      const editorPreview=['portfolioEditor','previewPortfolioPhoto','attachPortfolioUpload'].includes(req.body.action)
      await db.signPreviews(result,{allowOriginalFallback:editorPreview})
      return res.json(result)
    } catch(error) {
      // O visitante recebe a mesma confirmação mesmo se o registro ou o envio falhar.
      if(login) return res.json({requested:true})
      const response=apiErrorResponse(error)
      return res.status(response.status).json(response.body)
    }
  }
}
