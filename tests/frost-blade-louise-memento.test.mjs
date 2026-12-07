import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Texture,Vector3} from 'three'
import {makeLouise} from '../lib/frost-blade-louise.mjs'
import {bladeSetup,stepBlade} from '../lib/frost-blade-drill.mjs'
import {FROST_RULES} from '../lib/playground-frost.mjs'

const {memento:m}=FROST_RULES
const {root,pose,collarPosition}=makeLouise(new Texture())
const bones=root.children.filter(b=>b.isBone)
const events=s=>stepBlade(s,4500).jactonImpacts
const gripAt=hit=>hit.at-m.slamHitOffset-m.carryDuration

function sample(s,ending=0){
  const p=s.player,ms=p.mode==='ready'?-1:s.now+ending-p.modeSince
  root.position.set(p.x,p.y,p.z)
  root.rotation.y=Math.PI-p.yaw
  const at=root.position.clone(),q=root.quaternion.clone()
  pose(ms,null,0,p.mode,s)
  assert.ok(root.position.equals(at) && root.quaternion.equals(q))
  return Object.fromEntries(bones.map(b=>[b.name,b.position.clone()]))
}
function near(a,b,limit=1e-6){
  for(const key of Object.keys(a))assert.ok(a[key].distanceTo(b[key])<limit,key)
}

test('the catch keeps the incoming air or interrupted sword pose and grips the lifted collar',()=>{
  for(const key of ['memento','reaperParadoxReaperMemento']){
    const start=bladeSetup(key),at=gripAt(events(start).find(e=>e.action==='memento'))
    const air=key!=='memento'
    const source=air?start:stepBlade(stepBlade(start,at-74),0,{action:'light'})
    const hold=stepBlade(source,at-source.now)
    assert.equal(hold.player.mode,'mementoHeld')
    assert.equal(hold.mementoFrom.player.mode,air?'launch':'light')
    near(sample(hold.mementoFrom),sample(hold))
    near(sample(stepBlade(source,at-source.now-1)),sample(hold),.018)
    const lift=stepBlade(hold,122),heave=stepBlade(hold,m.carryDuration)
    const early=sample(lift)
    const collar=collarPosition(0,new Vector3())
    assert.ok(collar.y>1.72 && collar.y<1.83)
    assert.ok(Math.hypot(collar.x-lift.rival.x,collar.z-lift.rival.z)<.68)
    assert.ok(early.LeftAnkle.y-early.RightAnkle.y>.10)
    sample(heave)
    assert.ok(collarPosition(0,new Vector3()).y>collar.y+.12)
    near(sample(lift),early)
  }
})

test('an airborne grip replaces the fall, but a missed grip still collapses smoothly',()=>{
  const s=bladeSetup('reaperParadoxReaperMemento'),at=gripAt(events(s).find(e=>e.action==='memento'))
  const incoming=stepBlade(s,at-1)
  assert.ok(incoming.player.launchEndsDown)
  assert.ok(sample(incoming).Hood.y>1.2)
  const hold=stepBlade(incoming,1)
  assert.ok(!hold.player.launchEndsDown)
  near(sample(incoming),sample(hold),.01)
  const miss=stepBlade({...incoming,rival:{...incoming.rival,yaw:incoming.rival.yaw+Math.PI}},1)
  assert.equal(miss.rival.mode,'mementoMiss')
  const dt=miss.player.modeUntil-miss.now,down=stepBlade(miss,dt)
  assert.equal(down.player.mode,'down')
  near(sample(stepBlade(miss,dt-1)),sample(down),.002)
  assert.ok(sample(stepBlade(down,340)).Hood.y<.20)
  near(sample(stepBlade(down,down.player.modeUntil-down.now-1)),sample(s),.001)
})

test('the throw, rebound and rise join at every boundary and fit inside the wall',()=>{
  const s=bladeSetup('mementoWall'),hit=events(s)[0],at=gripAt(hit)
  const floor=sample(stepBlade(s,hit.at))
  assert.ok(floor.Hood.y<.20)
  near(sample(stepBlade(s,hit.at-1)),floor,.004)
  assert.ok(sample(stepBlade(s,hit.at+59)).LeftAnkle.y>floor.LeftAnkle.y+.19)
  near(sample(stepBlade(s,hit.at+250)),floor)
  near(sample(stepBlade(s,hit.at+m.downTime-1)),sample(s),.001)
  const v=new Vector3()
  for(let t=at;t<=hit.at+m.downTime;t+=15){
    const points=sample(stepBlade(s,t))
    for(const side of ['Left','Right']){
      for(const [a,b] of [['Shoulder','Elbow'],['Elbow','Wrist'],['Hip','Knee'],['Knee','Ankle']]){
        const expected=root.getObjectByName(side+a).length
        assert.ok(Math.abs(points[side+a].distanceTo(points[side+b])-expected)<1e-6)
      }
    }
    root.updateMatrixWorld(true)
    root.traverse(mesh=>{
      if(!mesh.isMesh)return
      for(let i=0;i<mesh.geometry.attributes.position.count;i+=97){
        mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld)
        assert.ok(v.y>-.012 && v.z<FROST_RULES.bound,t+' '+mesh.name)
      }
    })
  }
})

test('interrupting a hold releases the aerial pose without a snap or slam',()=>{
  const s=bladeSetup('memento'),at=gripAt(events(s)[0])
  for(const elapsed of [85,140,m.carryDuration+75]){
    const held=stepBlade(s,at+elapsed)
    const rival={...held.rival,mode:'frozen',modeSince:held.now,modeUntil:held.now+1000}
    const air=stepBlade({...held,rival},0)
    assert.equal(air.player.mode,'launch')
    near(sample(held),sample(air))
    const dt=air.player.modeUntil-air.now
    near(sample(stepBlade(air,dt-1)),sample(stepBlade(air,dt)),.002)
    assert.equal(stepBlade(air,dt).player.hp,s.player.hp)
  }
})

test('Paradox launches from the actual rise, lethal contacts keep the preceding pose',()=>{
  const start=bladeSetup('reaperMementoParadoxReaper')
  const hits=events(start)
  const launch=hits.find(e=>e.action==='paradox').at
  const air=stepBlade(start,launch)
  assert.equal(air.player.mode,'launch')
  near(sample(stepBlade(start,launch-1)),sample(air),.028)
  const rising=sample(stepBlade(start,launch+270))
  assert.ok(rising.Hood.z<rising.Hips.z-.4)
  for(const hit of hits.filter(e=>e.action==='memento'||e.at===launch||e.at===hits.at(-1).at)){
    const seed=bladeSetup('reaperMementoParadoxReaper')
    seed.player.hp=hits.filter(h=>h.at<=hit.at).reduce((sum,h)=>sum+h.damage,0)
    const end=stepBlade(seed,4500)
    assert.equal(end.player.mode,'ko')
    assert.equal(end.now,hit.at)
    near(sample(stepBlade(seed,hit.at-1)),sample(end),.028)
    const settled=sample(end,650)
    assert.ok(settled.Hood.y<.20)
    near(sample(end,950),settled)
  }
})
