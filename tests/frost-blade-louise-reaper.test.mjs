import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Texture,Vector3} from 'three'
import {makeLouise} from '../lib/frost-blade-louise.mjs'
import {createFrost,stepFrost} from '../lib/playground-frost.mjs'

const {root,pose,hand}=makeLouise(new Texture())
function initial() {
  const state=createFrost('reaper')
  state.rival.x=0
  state.rival.z=state.player.z-3
  return state
}
const point=name=>root.getObjectByName(name).position.clone()
const glove=()=>hand.getWorldPosition(new Vector3())
function sample(state,seed,ending=0) {
  const p=state.player, t=state.now+ending-p.modeSince
  pose(p.mode==='ready'?-1:t,null,0,p.mode,state,null,t,1,seed)
  return point('Hood')
}

test('Reaper rocks Louise back then alternates across both shoulders without moving either boot',()=>{
  const start=initial()
  const rest=sample(start),left=point('LeftAnkle'),right=point('RightAnkle')
  const hits=stepFrost(start,1200).jactonImpacts
  assert.equal(hits.length,4)
  for (const {at,strike} of hits) {
    const impact=sample(stepFrost(start,at))
    assert.ok(impact.distanceTo(rest)<1e-6)
    const hit=stepFrost(start,at+44)
    assert.equal(hit.player.mode,'hurt')
    const lean=sample(hit).sub(rest)
    assert.ok(strike ? (strike===2?lean.x:-lean.x)>.06 : lean.z<-.10)
    assert.ok(lean.y>-.08)
    assert.equal(point('LeftAnkle').distanceTo(left),0)
    assert.equal(point('RightAnkle').distanceTo(right),0)
    sample(stepFrost(start,at+700))
    assert.ok(sample(hit).sub(rest).distanceTo(lean)<1e-6)
  }
  const back=stepFrost(start,hits[0].at+44,{yaw:Math.PI})
  assert.ok(sample(back).z>rest.z+.1)
  assert.ok(sample(stepFrost(start,1200)).distanceTo(rest)<1e-6)
})

test('an interrupted sword blends from the actual raised hand exactly once',()=>{
  const start=initial()
  const [thrust,cut]=stepFrost(start,1200).jactonImpacts
  const cast=stepFrost(stepFrost(start,thrust.at-106),0,{action:'light'})
  sample(stepFrost(cast,105),cast)
  const handBefore=glove()
  sample(stepFrost(cast,106),cast)
  assert.ok(glove().distanceTo(handBefore)<.01)
  sample(stepFrost(cast,cut.at-cast.now),cast)
  const handAfter=glove()
  pose()
  assert.ok(glove().distanceTo(handAfter)<1e-6)
  sample(stepFrost(cast,106),cast)
  assert.ok(glove().distanceTo(handBefore)<.01)
})

test('only a lethal blow collapses Louise and the settled pose can be scrubbed backwards',()=>{
  const start=initial()
  start.player.hp=40
  const lost=stepFrost(start,1200)
  assert.equal(lost.player.mode,'ko')
  assert.ok(sample(lost).y>1.3)
  const floor=sample(lost,null,650)
  assert.ok(floor.y>.10 && floor.y<.2)
  assert.ok(sample(lost,null,900).distanceTo(floor)<1e-6)
  assert.ok(sample(lost,null,250).y>.6)
  assert.ok(sample(lost,null,650).distanceTo(floor)<1e-6)
})

test('a running hit keeps the ankles above sole height when gathering the stride',()=>{
  for(let i=0;i<8;i++)for(let j=0;j<12;j++){
    const dir={x:Math.sin(i*Math.PI/4),z:Math.cos(i*Math.PI/4)}
    for(const t of [0,20,42,68,84]){
      pose(t,j*Math.PI/6,1,'hurt',null,dir,t,1)
      for(const side of ['Left','Right'])assert.ok(point(side+'Ankle').y>=.118-1e-7)
    }
  }
})
