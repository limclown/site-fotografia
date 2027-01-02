import {handle} from '../lib/gallery.js'
import {configured,db} from '../lib/supabase.js'
import {acceptanceRequestContext} from '../lib/terms-acceptance.js'
import {createGalleryHandler} from '../lib/gallery-api.js'

export default createGalleryHandler({handle,configured,db,acceptanceRequestContext})
