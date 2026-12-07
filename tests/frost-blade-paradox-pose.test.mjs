import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Texture, Vector3 } from 'three'
import { bladeSetup,beginBlade,stepBlade } from '../lib/frost-blade-drill.mjs'
import { makeJacton } from '../lib/frost-blade-jacton.mjs'
import { FROST_RULES } from '../lib/playground-frost.mjs'

const actor=makeJacton(new Texture())
const rule=FROST_RULES.paradox
const cuts=Array.from({length:rule.slashCount},(_,i)=>rule.impact+rule.slashHitOffset+i*rule.slashInterval)
const point=n=>n.getWorldPosition(new Vector3())
const joint=name=>point(actor.root.getObjectByName(name))
const tip=()=>point(actor.blade.tip)
function start(place='paradox'){
  const s=bladeSetup(place)
  return stepBlade(s,s.jactonCooldowns[place==='reaperThenParadox'?'reaper':'paradox'])
}
function pose(seed,t,input){
  const state=stepBlade(seed,t,input)
  actor.pose(state,seed)
  return state
}

test('Paradox coils, leaps with a raised fist and tucked boots, then slams just above the landing surface',()=>{
  for(const place of ['paradox','paradoxLedge','paradoxDown']){
    const seed=start(place)
    pose(seed,rule.windup)
    assert.ok(joint('hips').y<.75)
    const {rival:r}=pose(seed,rule.windup+rule.leapDuration*.5)
    const floor=r.paradoxLanding.y-r.groundY
    assert.ok(tip().y-floor>3.3)
    assert.ok(point(actor.blade.root).y-joint('Head').y>.22)
    assert.ok(joint('ankleR').y-floor>1.7&&joint('ankleL').y-floor>1.65)
    assert.ok(joint('ankleR').z-joint('ankleL').z>.55)
    const hit=pose(seed,rule.impact)
    assert.equal(hit.lastRivalEvent.stage,'slam')
    assert.ok(hit.lastRivalEvent.damage>0)
    assert.ok(tip().y>=0&&tip().y<.08&&tip().z>.65)
    assert.ok(joint('hips').y<.7)

    // Sample backwards, adding the ballistic height exactly once.
    // Also test across a change of groundY during the ledge climb.
    const base=new Vector3(),end=new Vector3(),planted=tip()
    for(let ms=cuts.at(-1)+55;ms>=rule.windup;ms-=5){
      const {rival}=pose(seed,ms)
      actor.sampleParadoxEdge(rival,ms,base,end)
      base.y+=rival.y-rival.groundY
      end.y+=rival.y-rival.groundY
      assert.ok(base.distanceTo(point(actor.blade.base))<1e-6)
      assert.ok(end.distanceTo(tip())<1e-6)
    }
    pose(seed,rule.impact)
    actor.sampleParadoxEdge(hit.rival,cuts[2],base,end)
    assert.ok(tip().distanceTo(planted)<1e-6)
  }
})

test('Alternating rising cuts meet Louise higher on every hit while the feet stay planted',()=>{
  const seed=start(),soles=actor.root.getObjectByName('Carbon rubber'),vertex=new Vector3()
  pose(seed,rule.impact)
  const left=joint('ankleL'),right=joint('ankleR')
  let previous=0
  for(const [i,hit] of cuts.entries()){
    const sign=i===1?-1:1
    pose(seed,hit-55)
    const low=tip()
    const s=pose(seed,hit)
    assert.equal(s.lastRivalEvent.at,s.now)
    assert.ok(s.lastRivalEvent.damage>0)
    const centre=tip()
    assert.ok(Math.abs(centre.x)<.08&&centre.z>.85)
    assert.ok(centre.y>previous+.1&&centre.y-s.player.y>.65)
    previous=centre.y
    pose(seed,hit+55)
    const high=tip()
    assert.ok(sign*low.x<-.7&&sign*high.x>.4)
    assert.ok(high.y-low.y>1)
  }
  for(let t=0;t<=rule.duration+145;t+=10){
    pose(seed,t)
    if(t>=rule.impact&&t<=cuts.at(-1)+55){
      assert.ok(right.distanceTo(joint('ankleR'))<.002)
      assert.ok(left.distanceTo(joint('ankleL'))<.002)
    }
    actor.root.updateMatrixWorld(true)
    for(let i=0;i<soles.geometry.attributes.position.count;i+=29)
      assert.ok(soles.getVertexPosition(i,vertex).y>-.003)
  }
})

test('Both chains inherit the previous recovery and linked Reaper reaches the airborne target',()=>{
  for(const order of ['reaperThenParadox','paradoxThenReaper']){
    const seed=start(order)
    const recovery=pose(seed,rule.duration)
    const link=recovery.rival.modeUntil-seed.now
    const joints=['hips','Head','ankleL','ankleR','Signal tip']
    pose(seed,link-.1)
    const before=joints.map(joint)
    const state=pose(seed,link)
    assert.equal(state.rival.jactonStep,1)
    for(const [i,name] of joints.entries())assert.ok(joint(name).distanceTo(before[i])<.003)
    if(order!=='paradoxThenReaper')continue
    for(const t of [FROST_RULES.reaper.impact,...cuts]){
      const s=pose(seed,link+t)
      assert.equal(s.player.mode,'launch')
      assert.ok(s.lastRivalEvent.damage>0)
      assert.ok(tip().y>1.45&&tip().z>1)
      const base=new Vector3(),end=new Vector3()
      actor.sampleReaperEdge(s.rival,t,base,end)
      assert.ok(end.distanceTo(tip())<1e-6)
    }
  }
})

test('A miss or loss stops the follow-ups, and a leap can be frozen and thawed without snapping',()=>{
  const seed=start()
  for(const ms of cuts){
    assert.equal(pose(seed,ms,{moveZ:1}).rival.mode,'paradoxMiss')
    assert.ok(tip().x<0&&tip().y<.95)
  }
  const loss=pose({...seed,player:{...seed.player,hp:1}},rule.impact)
  assert.equal(loss.phase,'loss')
  actor.pose({...loss,now:loss.now+340})
  assert.ok(tip().z<.48)

  const prep=bladeSetup('paradox')
  const cast=beginBlade(stepBlade(prep,prep.jactonCooldowns.paradox-120),'ultimate')
  const at=cast.player.skill.windup
  assert.equal(pose(cast,at-.1).rival.mode,'paradoxLeap')
  const before=tip()
  const frozen=pose(cast,at)
  assert.equal(frozen.rival.mode,'frozen')
  assert.ok(tip().distanceTo(before)<.01)
  const thaw=frozen.rival.modeUntil-cast.now
  pose(cast,thaw-.1)
  const held=tip()
  assert.equal(pose(cast,thaw).rival.mode,'down')
  assert.ok(tip().distanceTo(held)<.01)
})
