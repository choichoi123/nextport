import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Texture, Vector3 } from 'three'
import { makeJacton } from '../lib/frost-blade-jacton.mjs'
import { createFrost, stepFrost } from '../lib/playground-frost.mjs'
import { beginBlade, bladeSetup, stepBlade } from '../lib/frost-blade-drill.mjs'

test('Jacton follows the actual blade hit, landing and recovery and can seek backwards', () => {
  const { root, pose } = makeJacton(new Texture())
  const start = createFrost('charge', { passiveRival:true, rivalKind:'jacton' })
  const at = t => {
    const state = stepFrost(start,t,{ action:'light' })
    pose(state)
    root.updateMatrixWorld(true)
    return root.getObjectByName('Head').getWorldPosition(new Vector3())
  }
  const rest=at(249)
  assert.ok(rest.y>1.58)
  const apex=at(650)
  assert.ok(apex.z<-.36)
  assert.ok(at(1050).y<.27)
  const foot=root.getObjectByName('ankleR')
  for (const t of [1830,1900,2150,2200]) {
    at(t)
    assert.ok(foot.getWorldPosition(new Vector3()).distanceTo(new Vector3(-.157,.133,-.047))<.002)
  }
  assert.ok(at(2200).distanceTo(rest)<.02)
  assert.ok(at(650).distanceTo(apex)<1e-6)
  // Check that toe boxes and heels clear the floor through the kip-up.
  const soles=root.getObjectByName('Carbon rubber')
  const v=new Vector3()
  for (let t=1510;t<1900;t+=12) {
    at(t)
    for (let i=0;i<soles.geometry.attributes.position.count;i+=13) {
      assert.ok(soles.getVertexPosition(i,v).y>=-.002)
    }
  }
  start.rival.hp=16
  const dying=at(799)
  assert.ok(dying.distanceTo(at(800))<.004)
  assert.ok(at(3200).y<.27)
})

test('a prone Iceberg hit and airborne follow-ups continue the previous pose even when seeking', () => {
  const {root,pose}=makeJacton(new Texture())
  const down=beginBlade(bladeSetup('down'),'spike')
  const airborne=stepFrost(beginBlade(bladeSetup('near'),'spike'),800)
  const cases=[[down,300],[beginBlade(airborne,'light'),250],[beginBlade(airborne,'burst'),322]]
  for (const [cast,impact] of cases) {
    const sample = t => {
      const state=stepFrost(cast,t)
      pose(state,cast)
      root.updateMatrixWorld(true)
      return root.getObjectByName('Head').getWorldPosition(new Vector3())
    }
    const hit=sample(impact)
    assert.ok(hit.distanceTo(sample(impact-1))<.01)
    const after=stepFrost(cast,impact)
    assert.equal(after.rival.mode,'launch')
    assert.equal(after.rival.modeSince,cast.now+impact)
    for(let t=impact;t<after.rival.modeUntil-cast.now;t+=17){
      sample(t)
      assert.ok(root.getObjectByName('hips').rotation.x<-.5)
    }
    assert.ok(sample(impact).distanceTo(hit)<1e-6)
  }
})

test('a downed Jacton rises smoothly into Permafrost and stays upright through thaw',()=>{
  const {root,pose}=makeJacton(new Texture())
  const cast=beginBlade(bladeSetup('down'),'ultimate')
  const head=root.getObjectByName('Head')
  const height=ms=>{
    pose(stepBlade(cast,ms),cast)
    return head.getWorldPosition(new Vector3()).y
  }
  const down=height(299), contact=height(300), rising=height(365), standing=height(430)
  assert.ok(down<.3 && Math.abs(down-contact)<.01)
  assert.ok(rising>contact+.25 && rising<standing-.25)
  assert.ok(standing>1.5)
  assert.ok(Math.abs(standing-height(2299))<.005)
  assert.ok(Math.abs(standing-height(2300))<.005)
})

test('a moving Jacton enters stagger, launch, freeze and hold from the actual stride',()=>{
  const {root,pose}=makeJacton(new Texture())
  for(const [time,action,hit,mode] of [
    [1700,'ultimate',300,'frozen'], [1920,'burst',250,'hurt'],
    [1920,'burst',286,'hurt'], [1920,'burst',322,'launch'],
    [3540,'light',250,'launch'], [2340,'grab',95,'held'],
  ]){
    const seed=beginBlade(stepBlade(bladeSetup('steps'),time),action)
    function sample(ms){
      const state=stepBlade(seed,ms),r=state.rival
      root.rotation.y=Math.PI-r.yaw
      root.position.set(r.x,r.groundY,r.z)
      pose(state,seed)
      root.updateMatrixWorld(true)
      return ['Head','elbowR','ankleL','ankleR'].map(name=>root.getObjectByName(name).getWorldPosition(new Vector3()))
    }
    assert.equal(stepBlade(seed,hit).rival.mode,mode)
    const previous=sample(hit-1),impact=sample(hit)
    sample(hit+1100)
    const rewind=sample(hit)
    impact.forEach((v,i)=>{
      assert.ok(v.distanceTo(previous[i])<.02,action)
      assert.ok(v.distanceTo(rewind[i])<1e-6,action)
    })
  }
})

test('every lethal Shard packet flows into KO instead of holding a running or stagger pose',()=>{
  const {root,pose}=makeJacton(new Texture())
  for(const hp of [1,12,25]){
    const state=stepBlade(bladeSetup('steps'),2010)
    state.rival.hp=hp
    const cast=beginBlade(state,'burst')
    const at=ms=>{
      pose(stepBlade(cast,ms),cast)
      return root.getObjectByName('Head').getWorldPosition(new Vector3())
    }
    assert.ok(at(700).y<.27)
    assert.ok(at(799).distanceTo(at(800))<.004)
  }
})

test('a lethal glide during the rise continues from contact through victory, even on the final tick',()=>{
  const {root,pose}=makeJacton(new Texture())
  const close=bladeSetup('touch')
  close.rival.hp=88
  const volley=stepBlade(beginBlade(close,'burst'),800)
  const late=bladeSetup('down')
  late.rival.hp=10
  late.rival.z=late.player.z-7.905
  const midway={...late,rival:{...late.rival,z:late.player.z-7.65}}
  for(const [start,hitAt] of [[volley,1196],[midway,775],[late,800]]){
    const cast=beginBlade(start,'slide')
    function sample(state){
      const r=state.rival
      root.position.set(r.x,r.groundY,r.z)
      root.rotation.y=Math.PI-r.yaw
      pose(state,cast)
      return ['Head','elbowR','ankleL','ankleR'].map(key=>root.getObjectByName(key).getWorldPosition(new Vector3()))
    }
    const near=(a,b,limit)=>a.forEach((v,i)=>assert.ok(v.distanceTo(b[i])<limit))
    const before=stepBlade(cast,hitAt-1-start.now),hit=stepBlade(before,1)
    assert.equal(before.rival.mode,'down')
    assert.equal(before.rival.hp,10)
    assert.equal(hit.lastPlayerEvent.at,hitAt)
    assert.equal(hit.rival.hp,0)
    const rising=sample(before),contact=sample(hit)
    assert.ok(rising[0].y>1.4)
    near(rising,contact,.004)
    const win=stepBlade(hit,cast.player.modeUntil-hitAt)
    assert.equal(win.now,cast.player.modeUntil)
    assert.equal(win.phase,'win')
    assert.equal(win.rival.mode,'ko')
    if(hitAt<win.now)near(sample(stepBlade(hit,win.now-hitAt-1)),sample(win),start===volley?1e-6:.008)
    const floor=sample({...win,now:win.now+250})
    assert.ok(floor[0].y<.27)
    near(floor,sample({...win,now:win.now+600}),1e-6)
    near(contact,sample(hit),1e-6)
  }
})
