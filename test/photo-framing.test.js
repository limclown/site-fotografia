import test from 'node:test'
import assert from 'node:assert/strict'
import {fullCrop,validCrop,readCrop,isFullCrop,changeCrop,dragCrop,cropLayout} from '../public/photo-framing.js'

test('O recorte aceita somente percentuais inteiros dentro da imagem',()=>{
  assert.equal(validCrop({x:20,y:10,width:70,height:80}),true)
  for(const crop of [null,{x:30,y:0,width:80,height:100},{x:0,y:0,width:19,height:100},
    {x:'0',y:0,width:100,height:100},{x:0,y:0,width:Infinity,height:100}]) {
    assert.equal(validCrop(crop),false)
    assert.deepEqual(readCrop(crop),fullCrop)
  }
  assert.equal(isFullCrop(fullCrop),true)
})

test('Controles e arraste mantêm a seleção dentro da foto',()=>{
  const crop={x:20,y:10,width:50,height:70}
  assert.deepEqual(changeCrop(crop,'x',100),{...crop,x:50})
  assert.deepEqual(changeCrop(crop,'height',200),{...crop,height:90})
  assert.deepEqual(dragCrop(crop,-40,50),{...crop,x:0,y:30})
  assert.deepEqual(dragCrop(crop,-100,100,true),{...crop,width:20,height:90})
  assert.deepEqual(crop,{x:20,y:10,width:50,height:70})
})

test('A prévia preserva a proporção e enquadra a região em quadros diferentes',()=>{
  const crop={x:20,y:10,width:50,height:70}
  for(const [width,height] of [[600,400],[390,360]]) {
    const {window:frame,image}=cropLayout(crop,width,height,1000,800)
    assert.ok(Math.abs(image.width/image.height-1000/800)<1e-8)
    assert.ok(Math.abs(image.left+image.width*.2)<1e-8)
    assert.ok(Math.abs(image.top+image.height*.1)<1e-8)
    assert.ok(Math.abs(frame.width-image.width*.5)<1e-8)
    assert.ok(Math.abs(frame.height-image.height*.7)<1e-8)
    assert.ok(frame.left>=0 && frame.top>=0 && frame.width<=width && frame.height<=height)
  }
  assert.equal(cropLayout(crop,0,400,1000,800),null)
})
