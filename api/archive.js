import {serveArchive} from '../lib/archive.js'
import {configured,db} from '../lib/supabase.js'

export default async function handler(req,res) {
  if(!configured) {res.writeHead(503).end();return}
  await serveArchive(req,res,{findArchive:code=>db.findArchive(code),openOriginal:(path,signal)=>db.openOriginal(path,signal)})
}
