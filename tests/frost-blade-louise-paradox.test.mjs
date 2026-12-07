import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Texture} from 'three'
import {makeLouise} from '../lib/frost-blade-louise.mjs'
import {beginBlade,bladeSetup,stepBlade} from '../lib/frost-blade-drill.mjs'

const {root,pose}=makeLouise(new Texture())
const bones=root.children.filter(child=>child.isBone)
function sample(state,ending=0,seed) {
  const p=state.player,falling=p.mode==='ready'&&p.drop&&!p.drop.defrost
  const ms=falling?state.now-p.drop.at:p.mode==='ready'?-1:state.now+ending-p.modeSince
  root.position.set(p.x,p.y,p.z)
  const at=root.position.clone()
  pose(ms,null,0,falling?'fall':p.mode,state,null,ms,0,seed)
  assert.ok(root.position.equals(at))
  return Object.fromEntries(bones.map(b=>[b.name,b.position.clone()]))
}
function near(a,b,limit=1e-6) {
  for(const name of Object.keys(a))assert.ok(a[name].distanceTo(b[name])<limit,name)
}
const impacts=start=>stepBlade(start,3300).jactonImpacts

test('the sword finishes in the actual ledge fall before touchdown',()=>{
  const cast=beginBlade(bladeSetup('high'),'light')
  const end=cast.player.modeUntil
  const air=stepBlade(cast,end)
  assert.equal(air.player.mode,'ready')
  assert.ok(air.player.drop && air.player.y>air.player.groundY)
  const last=sample(stepBlade(cast,end-1))
  near(last,sample(air),.001)
  const landing=stepBlade(air,60)
  assert.equal(landing.player.mode,'landing')
  near(sample(air),sample(stepBlade(cast,landing.player.modeSince)),.001)
  near(sample(stepBlade(cast,end-1)),last)
})

test('a Paradox slam picks up a ledge fall or landing without dropping either wrist',()=>{
  for(const wait of [90,180]){
    const start=stepBlade(stepBlade(bladeSetup('paradoxLedge'),wait),490,{moveZ:-1})
    const at=impacts(start).find(e=>e.stage==='slam').at
    const before=stepBlade(start,at-start.now-1),hit=stepBlade(before,1)
    assert.equal(before.player.mode,wait===90?'landing':'ready')
    assert.equal(hit.player.mode,'launch')
    assert.equal(hit.paradoxFrom.at,at)
    near(sample(before),sample(hit),.009)
    const air=stepBlade(hit,140)
    near(sample(air),sample({...air,paradoxFrom:null}))
    near(sample(before),sample(hit),.009)
  }
})

test('a standalone slam tips Louise onto her back in flight and joins a prone landing and recovery',()=>{
  for(const preset of ['paradox','paradoxLedge','reaperThenParadox']){
    const start=bladeSetup(preset),rest=sample(start)
    const slam=impacts(start).find(e=>e.stage==='slam')
    const air=stepBlade(start,slam.at)
    assert.equal(air.player.mode,'launch')
    near(sample(air),rest)
    const apex=sample(stepBlade(start,air.player.launchApexAt))
    assert.ok(apex.Hood.z<apex.Hips.z-.4)
    assert.ok(Math.abs(apex.Hood.y-apex.Hips.y)<.2)
    assert.ok(apex.RightAnkle.y>rest.RightAnkle.y+.28)
    assert.ok(apex.LeftAnkle.z>apex.Hips.z+.25)
    const end=air.player.modeUntil,landing=stepBlade(start,end)
    assert.equal(landing.player.mode,'down')
    near(sample(stepBlade(start,end-1)),sample(landing),.001)
    assert.ok(sample(stepBlade(landing,250)).Hood.y<.20)
    near(sample(stepBlade(start,landing.player.modeUntil-1)),rest,.001)
    near(sample(stepBlade(start,landing.player.modeUntil)),rest)
    near(sample(stepBlade(start,air.player.launchApexAt)),apex)
  }
})

test('only landed cuts rock alternating shoulders, even when stationary Reaper holds the flight clock',()=>{
  const start=bladeSetup('paradoxThenReaper')
  const hits=impacts(start)
  assert.equal(hits.length,8)
  for(const {action,strike,at} of hits.slice(1)){
    const state=stepBlade(start,at+40),p=state.player
    assert.equal(p.mode,'launch')
    if(action==='reaper')assert.equal(p.y,stepBlade(start,at).player.y)
    const hit=sample(state)
    const miss=sample({...state,lastRivalEvent:{...state.lastRivalEvent,type:'rivalMiss'}})
    near(miss,sample({...state,lastRivalEvent:null}))
    const lean=hit.Hood.clone().sub(miss.Hood)
    assert.ok(strike?(strike===2?lean.x:-lean.x)>.045:lean.length()>.10)
    near(sample(state),hit)
  }
})

test('after the aerial Reaper cuts Louise rolls onto her back, rebounds and rises',()=>{
  for(const key of ['paradoxThenReaper','reaperMementoParadoxReaper']){
    const start=bladeSetup(key),rest=sample(start)
    const hit=stepBlade(start,4500).jactonImpacts.at(-1)
    assert.equal(hit.action,'reaper')
    const {airHangUntil,modeUntil:end}=stepBlade(start,hit.at).player
    const beforeFall=sample(stepBlade(start,airHangUntil))
    assert.ok(beforeFall.Hood.z<beforeFall.Hips.z-.4)
    const halfway=sample(stepBlade(start,(airHangUntil+end)/2))
    assert.ok(halfway.Hood.y>.20 && halfway.Hood.y<beforeFall.Hood.y)
    const contact=stepBlade(start,end)
    assert.equal(contact.player.mode,'down')
    const floor=sample(contact)
    assert.ok(floor.Hood.y<.20)
    near(sample(stepBlade(start,end-1)),floor,.002)
    assert.ok(sample(stepBlade(contact,60)).LeftAnkle.y>floor.LeftAnkle.y+.18)
    near(sample(stepBlade(contact,265)),floor)
    near(sample(stepBlade(start,contact.player.modeUntil-1)),rest,.001)
    near(sample(stepBlade(start,contact.player.modeUntil)),rest)
    near(sample(stepBlade(start,(airHangUntil+end)/2)),halfway)
  }
})

test('launch preserves a downed pose or an interrupted sword exactly at contact',()=>{
  const down=bladeSetup('paradoxDown'),floor=sample(down)
  assert.ok(floor.Hood.y<.2)
  const slam=impacts(down)[0].at
  near(sample(stepBlade(down,slam)),floor)
  const rising=sample(stepBlade(down,slam+266))
  assert.ok(rising.Hood.z<rising.Hips.z-.4)
  const touchdown=stepBlade(down,stepBlade(down,slam).player.modeUntil)
  assert.equal(touchdown.player.mode,'down')
  const prone=sample(touchdown)
  assert.ok(prone.Hood.y<.20)
  near(sample(stepBlade(down,touchdown.now-1)),prone,.002)
  const start=bladeSetup('paradox')
  const cast=stepBlade(stepBlade(start,impacts(start)[0].at-112),0,{action:'light'})
  assert.equal(cast.player.mode,'light')
  const air=stepBlade(cast,112)
  assert.equal(air.player.mode,'launch')
  near(sample(stepBlade(cast,111)),sample(air,0,cast),.015)
})

test('a lethal slam or airborne cut starts from the contact pose and settles without stretching the legs',()=>{
  for(const [preset,hp] of [['paradoxDown',18],['paradoxDown',29],['paradoxThenReaper',85]]){
    const start=bladeSetup(preset)
    start.player.hp=hp
    const end=stepBlade(start,3300)
    assert.equal(end.player.mode,'ko')
    near(sample(stepBlade(start,end.now-1)),sample(end),.015)
    const floor=sample(end,650)
    assert.ok(floor.Hood.y>.1 && floor.Hood.y<.2)
    for(let t=0;t<650;t+=23){
      const points=sample(end,t)
      for(const side of ['Left','Right']){
        for(const [a,b] of [['Hip','Knee'],['Knee','Ankle']]){
          const length=points[side+a].distanceTo(points[side+b])
          assert.ok(Math.abs(length-root.getObjectByName(side+a).length)<1e-6)
        }
      }
    }
    near(sample(end,800),floor)
  }
})
