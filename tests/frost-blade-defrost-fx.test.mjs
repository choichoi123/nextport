import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Group,Scene,Matrix4,Vector3 } from 'three'
import { createFrostDefrost } from '../lib/frost-blade-defrost.mjs'
import { bladeSetup,beginBlade,actions } from '../lib/frost-blade-drill.mjs'
import { stepFrost } from '../lib/playground-frost.mjs'

function setup(){
  const scene=new Scene(), root=new Group(), leftHand=new Group()
  scene.add(root)
  root.add(leftHand)
  root.position.set(2,0,1)
  root.rotation.y=1.5
  function pose(t){leftHand.position.set(.35,1.7-.001*t,.46)}
  const draw=createFrostDefrost(scene,{root,leftHand,pose})
  const cast=beginBlade(bladeSetup('center'),'defrost')
  const glove=scene.getObjectByName('Defrost glove'), chips=scene.getObjectByName('Defrost chips')
  const seek=(seed,t)=>{
    pose(t)
    draw(stepFrost(seed,t),seed,t)
  }
  return {cast,seek,glove,chips,leftHand}
}

test('Defrost grows only on the left glove and releases chips in actor space on the wrist snap',()=>{
  const {cast,seek,glove,chips,leftHand}=setup()
  assert.equal(glove.parent,leftHand)
  seek(cast,0)
  assert.equal(glove.visible,false)
  seek(cast,320)
  assert.equal(glove.visible,true)
  assert.equal(glove.scale.z,1)
  seek(cast,539)
  assert.equal(chips.visible,false)
  seek(cast,540)
  assert.equal(chips.visible,true)
  const matrix=new Matrix4()
  chips.getMatrixAt(0,matrix)
  const from=chips.localToWorld(new Vector3().setFromMatrixPosition(matrix))
  const at=leftHand.localToWorld(new Vector3(0,0,.22))
  assert.ok(from.distanceTo(at)<.06)
  seek(cast,640)
  assert.equal(glove.visible,false)
  assert.equal(chips.visible,true)
  const positions=chips.instanceMatrix.array.slice()
  seek(cast,800)
  assert.equal(chips.visible,false)
  seek(cast,640)
  assert.deepEqual(chips.instanceMatrix.array,positions)
})

test('each skill immediately takes over, fading the departing ice without starting a cancelled flick',()=>{
  const {cast,seek,glove,chips}=setup()
  for(const key of actions){
    const next=beginBlade(stepFrost(cast,520),key)
    seek(next,0)
    assert.equal(glove.visible,true,key)
    const material=glove.children[0].material
    assert.equal(material.opacity,1)
    seek(next,42)
    assert.ok(material.opacity>0 && material.opacity<.55)
    assert.equal(chips.visible,false)
    seek(next,85)
    assert.equal(glove.visible,false)
  }
  const after=beginBlade(stepFrost(cast,560),'light')
  seek(after,42)
  assert.equal(chips.visible,true)
  assert.ok(chips.material.opacity>0 && chips.material.opacity<.55)
  seek(after,85)
  assert.equal(chips.visible,false)
  for(const seed of [beginBlade(cast,'light'),beginBlade(bladeSetup('near'),'light')]){
    seek(seed,80)
    assert.equal(glove.visible,false)
    assert.equal(chips.visible,false)
  }
})
