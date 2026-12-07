import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Texture,Vector3 } from 'three'
import { makeLouise } from '../lib/frost-blade-louise.mjs'
import { actions,beginBlade,bladeSetup,stepBlade } from '../lib/frost-blade-drill.mjs'

const {root,pose}=makeLouise(new Texture())
const meshes=root.children.filter(o=>o.isSkinnedMesh)

test('the fitted moving costume retains the original joints and four material batches',()=>{
  assert.equal(root.children.filter(o=>o.isBone).length,19)
  assert.equal(meshes.length,4)
  let triangles=0
  const n=new Vector3()
  for(const {geometry,skeleton} of meshes){
    triangles+=geometry.index.count/3
    const {position,normal,skinWeight,skinIndex}=geometry.attributes
    for(let i=0;i<position.count;i++){
      assert.ok(Math.abs(n.fromBufferAttribute(normal,i).lengthSq()-1)<1e-5)
      const a=skinWeight.getX(i),b=skinWeight.getY(i)
      assert.ok(a>=0 && b>=0 && Math.abs(a+b-1)<1e-6)
      assert.ok(skeleton.bones[skinIndex.getX(i)] && skeleton.bones[skinIndex.getY(i)])
    }
  }
  // Original costume had 125,139 triangles, excluding the portrait.
  assert.ok(triangles<100000)
})

test('both armholes, cuffs, tucked hem, neck roll and hood stay attached in motion',()=>{
  const attachments=[],v=new Vector3(),expected=new Vector3()
  for(const mesh of meshes){
    const p=mesh.geometry.attributes.position
    for(let i=0;i<p.count;i++){
      v.fromBufferAttribute(p,i)
      const side=v.x<0?'Right':'Left'
      let piece,bone
      if(mesh.name==='Louise • skin'){
        if(v.y<.895){piece=side+' glove';bone=side+'Wrist'}
        if(v.y>.972){piece=side+' sleeve';bone=side+'Elbow'}
      }
      if(mesh.name==='Louise • cloth'){
        if(Math.abs(v.y-.997)<1e-7 && Math.abs(v.x-.023)<.121){piece='hem';bone='Hips'}
        if(Math.abs(v.y-1.39)<1e-7 && Math.abs(Math.abs(v.x)-.096)<1e-7){piece=side+' armhole';bone='Chest'}
        if(v.y>1.48 && v.y<1.51 && Math.hypot(v.x,v.z)<.07){piece='roll';bone='Hood'}
        if(v.y>1.6 && i%13===0){piece='crown';bone='Hood'}
      }
      if(piece)attachments.push({piece,mesh,i,bone:root.getObjectByName(bone)})
    }
  }
  assert.equal(new Set(attachments.map(s=>s.piece)).size,9)
  function check(){
    root.updateMatrixWorld(true)
    for(const {piece,mesh,i,bone} of attachments){
      expected.fromBufferAttribute(mesh.geometry.attributes.position,i)
        .sub(bone.bindPoint).applyQuaternion(bone.quaternion).add(bone.position)
      assert.ok(mesh.getVertexPosition(i,v).distanceTo(expected)<1e-6,piece)
    }
  }
  for(const x of [-1,0,1]){
    pose(-1,1.32,1,'ready',null,{x,z:1-Math.abs(x)},-1,1)
    check()
  }
  for(const action of [...actions,'defrost']){
    const cast=beginBlade(bladeSetup('touch'),action)
    for(const t of [110,250,440,600]){
      pose(t,null,0,action,stepBlade(cast,t))
      check()
    }
  }
  for(const drill of ['mementoWall','paradox','paradoxThenReaper']){
    const start=bladeSetup(drill)
    for(let t=920;t<3300;t+=47){
      const s=stepBlade(start,t),p=s.player
      pose(p.mode==='ready'?-1:t-p.modeSince,null,0,p.mode,s)
      check()
    }
  }
})
