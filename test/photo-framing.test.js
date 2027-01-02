import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'

test('Galerias e visualizador preservam a fotografia inteira',async()=>{
  const css=await readFile(new URL('../public/style.css',import.meta.url),'utf8')
  const site=await readFile(new URL('../public/site.js',import.meta.url),'utf8')
  const rule=selector=>{
    const line=css.indexOf('\n'+selector+'{')
    assert.notEqual(line,-1,selector)
    const start=line+1
    return css.slice(start+selector.length+1,css.indexOf('}',start))
  }
  assert.match(site,/class="grid gallery-photos"/)
  for(const selector of ['.gallery-photos .picture .visual','#viewer #frame .visual']){
    const style=rule(selector)
    assert.match(style,/object-fit:contain/)
    assert.match(style,/object-position:center/)
    assert.match(style,/animation:none/)
  }
  assert.match(rule('#viewer #frame .visual'),/border-radius:0/)
  assert.match(rule('#viewer #frame'),/grid-row:2/)
  assert.match(rule('#viewer .prev'),/grid-row:3/)
  assert.match(rule('#viewer .next'),/grid-row:3/)
})
