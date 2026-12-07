import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Texture, Vector3 } from 'three'
import { bladeSetup,beginBlade,stepBlade } from '../lib/frost-blade-drill.mjs'
import { makeJacton } from '../lib/frost-blade-jacton.mjs'

const actor=makeJacton(new Texture())
const point=node=>node.getWorldPosition(new Vector3())
const joint=name=>point(actor.root.getObjectByName(name))
const tip=()=>point(actor.blade.tip)
function start(place){
  const s=bladeSetup(place)
  const seed=stepBlade(s,s.jactonCooldowns.reaper)
  assert.equal(seed.rival.mode,'reaperWindup')
  return seed
}
function pose(seed,t,control){
  const state=stepBlade(seed,t,control)
  actor.pose(state,seed)
  return state
}

test('Reaper thrust and descending cross cuts pass through the same mark on all four judgments',()=>{
  const base=new Vector3(),end=new Vector3()
  for(const place of ['stationary','reaper']){
    const seed=start(place)
    for(const t of [250,375,535,695]){
      const s=pose(seed,t)
      const aim=tip()
      assert.equal(s.lastRivalEvent.at,seed.now+t)
      assert.ok(s.lastRivalEvent.damage>0)
      assert.ok(aim.distanceTo(new Vector3(0,1.26,1.13))<.08)
      assert.ok(joint('armR').distanceTo(point(actor.blade.root))>.48)
      if(t===250)continue
      const sign=t===535?1:-1
      for(let ms=t-55;ms<=t+55;ms+=5){
        actor.sampleReaperEdge(s.rival,ms,base,end)
        pose(seed,ms)
        assert.ok(base.distanceTo(point(actor.blade.base))<1e-6)
        assert.ok(end.distanceTo(tip())<1e-6)
        if(ms===t-55)assert.ok(sign*end.x>.4&&end.y>1.6)
        if(ms===t+55)assert.ok(-sign*end.x>.45&&end.y<.84)
      }
      pose(seed,t)
      actor.sampleReaperEdge(s.rival,590,base,end)
      assert.ok(tip().distanceTo(aim)<1e-6)
    }
  }
})

test('The wrist crosses the body in alternating diagonals with a deeper, faster finish',()=>{
  const seed=start('stationary')
  const wrist=t=>{
    pose(seed,t)
    return point(actor.blade.root)
  }
  const sweeps=[375,535,695].map((hit,i)=>{
    const top=wrist(hit-55),bottom=wrist(hit+55)
    const direction=i===1?-1:1
    assert.ok(direction*top.x<-.30 && direction*bottom.x>.30)
    assert.ok(direction*(bottom.x-top.x)>.86)
    assert.ok(top.y-bottom.y>.69)
    const crossing=wrist(hit-15).distanceTo(wrist(hit+15))
    assert.ok(crossing>.45)
    return {top,bottom,crossing}
  })
  for(const previous of sweeps.slice(0,2)){
    assert.ok(sweeps[2].top.y>previous.top.y+.03)
    assert.ok(sweeps[2].bottom.y<previous.bottom.y-.07)
    assert.ok(sweeps[2].crossing>previous.crossing*1.10)
  }
})

test('Reaper plants both feet during cuts, and the standing variant keeps its trailing foot down',()=>{
  const soles=actor.root.getObjectByName('Carbon rubber'),v=new Vector3()
  for(const place of ['stationary','reaper']){
    const seed=start(place)
    pose(seed,250)
    const right=joint('ankleR'),left=joint('ankleL')
    for(let t=0;t<=950;t+=10){
      pose(seed,t)
      actor.root.updateMatrixWorld(true)
      if(place==='stationary')assert.ok(left.distanceTo(joint('ankleL'))<.002)
      if(t>=250&&t<=750){
        assert.ok(right.distanceTo(joint('ankleR'))<.002)
        assert.ok(left.distanceTo(joint('ankleL'))<.002)
      }
      for(let i=0;i<soles.geometry.attributes.position.count;i+=29)
        assert.ok(soles.getVertexPosition(i,v).y>-.003)
    }
  }
})

test('Miss and loss recover without playing cuts, and freeze can interrupt the lunge',()=>{
  const seed=start('reaper')
  const recent={x:0,z:1,phase:.4,run:1,stride:1,turn:0,brake:0,at:seed.now}
  actor.pose({...seed,rival:{...seed.rival,motion:recent}})
  const running=tip()
  actor.pose({...seed,rival:{...seed.rival,motion:{...recent,at:seed.now-1}}})
  assert.ok(tip().distanceTo(running)>.05)
  for(const time of [320,430,480,590,640,750]){
    const s=pose(seed,time,{moveX:1})
    assert.equal(s.rival.mode,'reaperMiss')
    assert.ok(tip().x<.2&&tip().y<1.28)
  }
  const weak={...seed,player:{...seed.player,hp:1}}
  const loss=pose(weak,250)
  assert.equal(loss.phase,'loss')
  actor.pose({...loss,now:loss.now+340})
  assert.ok(tip().z<.48)

  const setup=bladeSetup('reaper')
  const cast=beginBlade(stepBlade(setup,setup.jactonCooldowns.reaper-120),'ultimate')
  assert.equal(pose(cast,299).rival.mode,'reaperThrust')
  const before=tip()
  assert.equal(pose(cast,300).rival.mode,'frozen')
  assert.ok(tip().distanceTo(before)<.02)
})
