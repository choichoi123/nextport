import assert from 'node:assert/strict'
import test from 'node:test'
import { BoxGeometry, Group, Mesh, PerspectiveCamera } from 'three'
import { batchHair } from '../lib/frost-atelier.mjs'
import { buildPortrait } from '../lib/frost-atelier-head.mjs'
import { createBladeDetail } from '../lib/frost-blade-detail.mjs'

test('both portraits share all vertex data and recover the exact index order up close',()=>{
  const camera=new PerspectiveCamera(48,16/9,.1,100)
  const roots=[false,true].map(male=>{
    const root=buildPortrait(male,null)
    batchHair(root.children[0])
    return root
  })
  const snapshots=roots.flatMap(root=>['Face','Hair','Ear'].map(name=>{
    const g=root.getObjectByName(name).geometry
    return {name,g,index:g.index,attributes:{...g.attributes}}
  }))
  const detail=createBladeDetail(...roots)
  function view(enabled,z){
    camera.position.z=z
    camera.updateMatrixWorld()
    detail(enabled,camera,1440)
  }
  for(const [enabled,z] of [[true,5],[true,1],[true,5],[false,5]]){
    view(enabled,z)
    for(const {name,g,index,attributes} of snapshots){
      for(const key of Object.keys(attributes))assert.equal(g.attributes[key],attributes[key])
      if(name==='Ear'){assert.equal(g.index,index);continue}
      const {count,start}=g.drawRange
      assert.equal(g.index.version,0)
      if(enabled&&z===5){
        assert.equal(start,index.count)
        assert.ok(count<index.count*.65)
        assert.equal(count%6,0)
        const reduced=g.index.array.subarray(start,start+count)
        assert.ok(reduced.every(v=>v<attributes.position.count))
      }else{
        assert.equal(start,0)
        assert.equal(count,index.count)
        assert.deepEqual(g.index.array.subarray(0,count),index.array)
      }
    }
  }
})

test('unrecognized geometry stays untouched',()=>{
  const root=new Group(), mesh=new Mesh(new BoxGeometry())
  mesh.name='Face'
  mesh.geometry.clearGroups()
  root.add(mesh)
  const before=mesh.geometry.index
  createBladeDetail(root)(true,new PerspectiveCamera(),1440)
  assert.equal(mesh.geometry.index,before)
})
