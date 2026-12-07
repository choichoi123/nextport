import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { createShoulderCamera, getStartPitch } from '../lib/frost-blade-camera.mjs'
import { createBladeLook } from '../lib/frost-blade-controls.mjs'
import { bladeSetup, beginBlade, stepBlade } from '../lib/frost-blade-drill.mjs'
import { FROST_RULES, frostFloorAt } from '../lib/playground-frost.mjs'

function setup(aspect=16/9){
  const camera=new PerspectiveCamera(36,aspect,.05,65)
  return {camera,...createShoulderCamera(camera)}
}
const body=(p,y=0)=>new Vector3(p.x,p.y+y,p.z)
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7)

test('the right shoulder and centre sight frame practice opponents on wide and narrow screens',()=>{
  for(const aspect of [16/9,.43]){
    const {camera,place,aim}=setup(aspect)
    for(const target of ['touch','center','run','wall','high','paradoxLedge','down','frozen']){
      const s=bladeSetup(target),{player:p,rival:r}=s,pitch=getStartPitch(s)
      const {fade}=place(s,p.yaw,pitch)
      assert.equal(camera.fov,48)
      if(target==='touch')assert.ok(fade>0&&fade<.8)
      if(target==='run')assert.equal(fade,1)
      const feet=body(p).project(camera),torso=body(r,target==='down'?.24:1.05).project(camera)
      assert.ok(feet.x<-.05&&feet.x>-.7&&Math.abs(feet.y)<.86)
      assert.ok(Math.abs(torso.x)<.3&&Math.abs(torso.y)<.2)
      for(const action of ['spike','slide']){
        const point=aim(s,action,p.yaw,pitch)
        near(point.x,r.x)
        near(point.z,r.z)
      }
    }
  }
})

test('directional parallax follows the centre ray at close range without pulling misses toward the rival',()=>{
  const {camera,place,aim}=setup()
  const s=bladeSetup('touch'),{player:p,rival:r}=s
  place(s)
  const ray=camera.getWorldDirection(new Vector3())
  const hit=camera.position.clone().addScaledVector(ray,(r.z-camera.position.z)/ray.z)
  r.x=hit.x
  const direction=Math.atan2(r.x-p.x,p.z-r.z)
  for(const action of ['light','grab','burst','freeze']){
    near(aim(s,action).yaw,direction)
    const cast=beginBlade(s,action,aim(s,action))
    near(cast.player.yaw,direction)
    assert.notEqual(stepBlade(cast,cast.player.skill.windup).lastPlayerEvent.type,'miss')
  }
  r.x+=.18
  assert.ok(Math.abs(aim(s,'grab').yaw-Math.atan2(r.x-p.x,p.z-r.z))>.1)
  const off=bladeSetup('edge')
  near(aim(off,'grab').yaw,off.player.yaw)
  const miss=beginBlade(off,'spike',aim(off,'spike'))
  assert.equal(stepBlade(miss,miss.player.skill.windup).lastPlayerEvent.type,'miss')
  // Looking steeply down never picks an actor between the camera and caster.
  Object.assign(r,{x:0,z:p.z+1})
  for(const pitch of [-.48,.17,1.17])assert.ok(aim(s,'slide',0,pitch).z<p.z)
})

test('the platform blocks ground targeting, shortens the camera boom and restores opacity on exit',()=>{
  const {camera,place,aim}=setup()
  const s=bladeSetup('center')
  const {x,z,depth,height}=FROST_RULES.platform
  Object.assign(s.player,{x,z:z+3})
  Object.assign(s.rival,{x,z:z-2})
  const ledge=aim(s,'slide')
  near(ledge.z,z+depth/2)
  assert.equal(frostFloorAt(ledge.x,ledge.z),height)
  assert.equal(beginBlade(s,'slide',ledge).slidePath.landHeight,height)
  s.player.z=z+depth/2+.07
  assert.equal(place(s,Math.PI).fade,0)
  assert.ok(camera.position.z>=z+depth/2)
  assert.equal(place(bladeSetup('run')).fade,1)
  Object.assign(s.player,{x:8.55,z:8.55})
  for(const pitch of [-.48,.17,1.17]){
    place(s,-Math.PI/4,pitch)
    assert.ok(camera.position.y>.15)
    assert.ok(Math.hypot(camera.position.x,camera.position.z)<15)
  }
})

test('a crowded wall still permits forward follow-ups and repeated aims do not depend on the last frame',()=>{
  const {camera,aim,place}=setup()
  const s=bladeSetup('wall'),q=aim(s,'slide')
  const arrived=stepBlade(beginBlade(s,'slide',q),FROST_RULES.skills.slide.duration)
  for(const action of ['grab','light','burst']){
    const point=aim(arrived,action,0)
    assert.ok(Math.abs(point.yaw)<.36)
    const cast=beginBlade(arrived,action,point)
    assert.notEqual(stepBlade(cast,cast.player.skill.windup).lastPlayerEvent.type,'miss')
  }
  place(arrived,2,.67)
  camera.fov=36
  assert.deepEqual(aim(s,'slide'),q)
  assert.equal(camera.fov,48)
})

test('mouse assist brings a near miss onto the actual shoulder sight with the same pitch and response at 30/60/120 Hz',()=>{
  for(const [placement,offset] of [['center',.72],['down',-.44]]){
    const s=bladeSetup(placement),pitch=getStartPitch(s),direction=Math.sign(offset)
    s.rival.x+=offset
    const results=[]
    for(const hz of [30,60,120]){
      const shoulder=setup(),look=createBladeLook()
      look.set(0,pitch)
      look.move(direction,0,true)
      const initial=look.yaw
      assert.equal(shoulder.aim(s,'slide',initial,pitch).target,undefined)
      for(let frame=0;frame<hz;frame++){
        look.settleMouse(1000/hz,(yaw,p)=>shoulder.assistYawError(s,yaw,p))
      }
      assert.ok((look.yaw-initial)*direction>.08)
      near(look.pitch,pitch)
      const hit=shoulder.aim(s,'slide',look.yaw,pitch)
      assert.deepEqual([hit.target,hit.x,hit.z],['rival',s.rival.x,s.rival.z])
      assert.equal(shoulder.aim(s,'spike',look.yaw,pitch).target,undefined)
      results.push(look.yaw)
    }
    near(results[0],results[1])
    near(results[1],results[2])
  }
})

test('the mouse cannot pick up a hidden, high, distant, rear or defeated rival',()=>{
  const {assistYawError:error}=setup()
  const s=bladeSetup('center'),{player:p,rival:r}=s
  r.x+=.70
  assert.ok(error(s,0,.17)>0)
  assert.equal(error(s,0,-.48),0)
  r.mode='down'
  assert.equal(error(s,0,.17),0)
  assert.ok(error(s,0,getStartPitch(s))>0)
  r.mode='ready'
  r.x=p.x+2
  assert.equal(error(s,0,.17),0)
  r.x=p.x
  r.z=p.z-8
  assert.equal(error(s,0,.17),0)
  r.z=p.z+1
  assert.equal(error(s,0,.17),0)
  const {x,z}=FROST_RULES.platform
  Object.assign(p,{x,z:z+3})
  Object.assign(r,{x:x+.16,z:z-2})
  assert.equal(error(s,0,.17),0)
  Object.assign(p,{x:0,z:2.32})
  Object.assign(r,{x:.35,z:0})
  assert.ok(error(s,0,.17)>0)
  assert.equal(error({...s,phase:'win'},0,.17),0)
  r.hp=0
  assert.equal(error(s,0,.17),0)
})
