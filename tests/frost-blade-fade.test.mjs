import test from 'node:test'
import assert from 'node:assert/strict'
import { DoubleSide,FrontSide,Group,Mesh,MeshStandardMaterial,SkinnedMesh } from 'three'
import { createBladeFade } from '../lib/frost-blade-fade.mjs'

test('prewarm uses real skin and lighting once per renderer, without drawing or waiting',async()=>{
  const mat=new MeshStandardMaterial({side:DoubleSide})
  const root=new Group(),skin=new SkinnedMesh(undefined,mat),face=new Mesh(undefined,mat)
  root.add(skin,face)
  const fade=createBladeFade(root)
  const sword=new Mesh()
  skin.add(sword)
  const camera={},scene={},calls=[]
  let resolve
  const ready=new Promise(done=>{resolve=done})
  const renderer={
    compileAsync(body,c,s){
      calls.push({body,c,s,transparent:mat.transparent,opacity:mat.opacity})
      return ready
    },
  }
  fade.prepare(renderer,camera,scene)
  assert.equal(calls.length,1)
  const [{body,c,s,transparent,opacity}]=calls
  assert.equal(c,camera)
  assert.equal(s,scene)
  assert.equal(transparent,true)
  assert.ok(opacity>0&&opacity<1)
  assert.equal(body.children.length,2)
  assert.equal(body.children[0].isSkinnedMesh,true)
  assert.equal(body.children[0].geometry,skin.geometry)
  assert.equal(body.children[0].material,mat)
  assert.equal(body.children[0].children.length,0)
  assert.equal(skin.parent,root)
  assert.equal(mat.transparent,false)
  assert.equal(mat.opacity,1)
  fade.set(.4)
  fade.prepare(renderer,camera,scene)
  assert.equal(calls.length,1)
  fade.prepare({...renderer},camera,scene)
  assert.equal(calls.length,2)
  assert.equal(calls[1].transparent,false) // switched renderers while faded
  resolve()
  await ready
  assert.equal(mat.transparent,true)
  assert.equal(mat.opacity,.4)
  assert.equal(sword.material.transparent,false)
  fade.set(1)
  assert.equal(mat.transparent,false)
  assert.equal(mat.opacity,1)
})

test('interrupted preparation preserves side, opacity and original transparent materials',async()=>{
  const solid=new MeshStandardMaterial({side:DoubleSide})
  const glass=new MeshStandardMaterial({transparent:true,opacity:.75})
  const fade=createBladeFade(new Mesh(undefined,[solid,glass]))
  fade.prepare({compileAsync(){solid.side=FrontSide;throw new Error('lost')}})
  assert.equal(solid.side,DoubleSide)
  assert.equal(solid.transparent,false)
  assert.equal(glass.opacity,.75)
  fade.prepare({compileAsync:()=>Promise.reject(new Error('unsupported'))})
  fade.set(.5)
  await Promise.resolve()
  assert.equal(glass.opacity,.375)
  fade.set(1)
  assert.equal(glass.transparent,true)
  assert.equal(glass.opacity,.75)
})
