import {fullCrop,readCrop,changeCrop,dragCrop} from './photo-framing.js'
import {updatePhotoCrop} from './photo-crop.js'

export function openFramingEditor({photo,crop,visual,trigger,onApply}) {
  const dialog=document.createElement('dialog')
  dialog.id='framing-dialog'
  dialog.setAttribute('aria-labelledby','framing-title')
  dialog.setAttribute('aria-describedby','framing-help')
  dialog.innerHTML=`<div class="framing-content">
    <div class="row"><h2 id="framing-title">Enquadrar foto</h2><button type="button" class="pill framing-close" aria-label="Fechar">×</button></div>
    <p id="framing-help">Escolha a área exibida na capa do início. O portfólio, as galerias e a ampliação mostram a foto inteira.</p>
    <div class="framing-workspace">
      <div><h3>Área da foto</h3><p>Arraste a seleção ou ajuste os controles. Use o canto para redimensionar.</p>
        <div class="framing-source"><div class="framing-source-image">${visual(photo,'Foto inteira','framing-source')}
          <div class="crop-selection"><span class="crop-handle" aria-hidden="true"></span></div></div></div></div>
      <div><h3>Prévia no início</h3><div class="framing-modes" role="group" aria-label="Formato da prévia">
        <button type="button" class="pill" data-mode="home" aria-pressed="true">Desktop</button>
        <button type="button" class="pill" data-mode="mobile" aria-pressed="false">Celular</button></div>
        <div class="framing-stage" data-mode="home">${visual({...photo,crop},'Prévia da capa','framing-preview')}</div></div>
    </div>
    <div class="framing-controls">
      <label>Posição horizontal <output data-value="x"></output><input type="range" data-field="x" min="0" max="80" step="1"></label>
      <label>Posição vertical <output data-value="y"></output><input type="range" data-field="y" min="0" max="80" step="1"></label>
      <label>Largura <output data-value="width"></output><input type="range" data-field="width" min="20" max="100" step="1"></label>
      <label>Altura <output data-value="height"></output><input type="range" data-field="height" min="20" max="100" step="1"></label>
    </div>
    <div class="tools"><button type="button" class="pill framing-reset">Restaurar imagem inteira</button>
      <button type="button" class="pill framing-cancel">Cancelar</button><button type="button" class="action framing-apply">Aplicar à foto</button></div>
  </div>`
  const source=dialog.querySelector('.framing-source-image'),selection=dialog.querySelector('.crop-selection')
  const preview=dialog.querySelector('.framing-stage img'),stage=dialog.querySelector('.framing-stage')
  const fields=[...dialog.querySelectorAll('[data-field]')],modes=[...dialog.querySelectorAll('[data-mode]')].filter(el=>el!==stage)
  let frame=readCrop(crop),drag=null
  function render() {
    for(const [property,value] of Object.entries({left:frame.x,top:frame.y,width:frame.width,height:frame.height})) {
      selection.style[property]=value+'%'
    }
    for(const field of fields) {
      const key=field.dataset.field
      field.max=String(key==='x'?100-frame.width:key==='y'?100-frame.height:key==='width'?100-frame.x:100-frame.y)
      field.value=frame[key]
      dialog.querySelector('[data-value="'+key+'"]').textContent=frame[key]+'%'
    }
    updatePhotoCrop(preview,frame)
  }
  for(const field of fields) field.oninput=()=>{frame=changeCrop(frame,field.dataset.field,Number(field.value));render()}
  for(const mode of modes) mode.onclick=()=>{
    stage.dataset.mode=mode.dataset.mode
    for(const button of modes) button.setAttribute('aria-pressed',String(button===mode))
  }
  source.onpointerdown=event=>{
    if(!event.isPrimary || event.button!==0 || !event.target.closest('.crop-selection')) return
    const bounds=source.getBoundingClientRect()
    if(!bounds.width || !bounds.height) return
    event.preventDefault()
    drag={id:event.pointerId,x:event.clientX,y:event.clientY,frame:{...frame},bounds,
      resize:!!event.target.closest('.crop-handle')}
    source.setPointerCapture(event.pointerId)
  }
  source.onpointermove=event=>{
    if(!drag || drag.id!==event.pointerId) return
    frame=dragCrop(drag.frame,(event.clientX-drag.x)*100/drag.bounds.width,
      (event.clientY-drag.y)*100/drag.bounds.height,drag.resize)
    render()
  }
  source.onpointerup=source.onpointercancel=source.onlostpointercapture=()=>{drag=null}
  dialog.querySelector('.framing-reset').onclick=()=>{frame={...fullCrop};render()}
  dialog.querySelector('.framing-close').onclick=dialog.querySelector('.framing-cancel').onclick=()=>dialog.close()
  dialog.querySelector('.framing-apply').onclick=()=>{onApply({...frame});dialog.close()}
  dialog.addEventListener('close',()=>{dialog.remove();if(trigger?.isConnected) trigger.focus()},{once:true})
  document.body.append(dialog)
  render()
  dialog.showModal()
}
