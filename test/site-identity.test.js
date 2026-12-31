import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'

test('O site referencia apenas os ícones próprios do Limclown',async()=>{
  const html=await readFile('public/index.html','utf8')
  const svg=await readFile('public/icon.svg','utf8')
  const ico=await readFile('public/favicon.ico')
  const png=await readFile('public/apple-touch-icon.png')
  assert.match(html,/href="\/icon[.]svg[?]v=limclown-1"/)
  assert.match(html,/href="\/favicon[.]ico[?]v=limclown-1"/)
  assert.doesNotMatch(html+svg,/ticketrix/i)
  assert.match(svg,/#a69bfa/)
  assert.equal(ico.readUInt16LE(2),1)
  assert.equal(ico.readUInt16LE(4),4)
  assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a')
})
