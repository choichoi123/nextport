import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene,Texture,Vector3} from 'three'
import {createReaperFx} from '../lib/frost-blade-reaper-fx.mjs'
import {makeJacton} from '../lib/frost-blade-jacton.mjs'
import {bladeSetup,stepBlade} from '../lib/frost-blade-drill.mjs'
import {FROST_RULES} from '../lib/playground-frost.mjs'

const actor=makeJacton(new Texture())
const scene=new Scene(),draw=createReaperFx(scene,actor)
const active=c=>c.parent.visible&&c.visible
const effects=name=>scene.getObjectsByProperty('name',name)
const first=name=>scene.getObjectByName(name)
const startAt=name=>stepBlade(bladeSetup(name),820)

test('Reaper effects follow the cut order, vanish on a miss, and leave the grip view clear',()=>{
  const thrust=scene.getObjectByName('Reaper thrust')
  const contact=scene.getObjectByName('Reaper contact')
  const cuts=thrust.parent.children.filter(c=>c.name==='Reaper trail')
  const start=stepBlade(bladeSetup('reaper'),820)
  draw(stepBlade(start,250))
  assert.ok(active(thrust)&&contact.visible)
  assert.ok(!cuts.some(active))
  for(const [i,t] of [375,535,695].entries()){
    const state=stepBlade(start,t)
    draw(state)
    assert.ok(active(cuts[i])&&!active(thrust))
    assert.ok(cuts.slice(i+1).every(c=>!active(c)))
    const tint=cuts[i].material.uniforms.tint.value
    assert.equal(tint.getHex(),0xba65ff)
    draw({...state,rival:{...state.rival,hp:539}})
    assert.equal(tint.getHex(),0xff2951)
    draw(state,true)
    assert.ok(!cuts.some(active)&&!contact.visible)
  }
  draw(stepBlade(start,535,{moveX:1}))
  assert.ok(!cuts.some(active)&&!contact.visible)
})

test('the descending ribbon follows the real blade tip, including a moving leap to the ledge',()=>{
  const plunge=first('Paradox descent'),ground=first('Paradox impact')
  const {position,uv,travel}=plunge.geometry.attributes
  const {windup,leapDuration}=FROST_RULES.paradox
  for(const place of ['paradox','paradoxLedge']){
    const start=startAt(place)
    for(let i=2;i<position.count;i+=2){
      const u=uv.getX(i)
      const s=stepBlade(start,windup+(1+u)*leapDuration/2)
      const r=s.rival
      actor.root.position.set(r.x,r.groundY,r.z)
      actor.root.rotation.y=Math.PI-r.yaw
      actor.pose(s,start)
      draw(s)
      assert.ok(active(plunge))
      const tip=actor.blade.tip.getWorldPosition(new Vector3())
      const center=plunge.localToWorld(new Vector3().fromBufferAttribute(position,i))
      const offset=plunge.material.uniforms.approach.value
      center.x+=travel.getX(i)*offset.x
      center.z+=travel.getX(i)*offset.y
      assert.ok(center.distanceTo(tip)<.00001)
      if(u===1){
        assert.ok(active(ground))
        assert.ok(ground.getWorldPosition(new Vector3()).distanceTo(tip)<.04)
      }
    }
  }
})

test('Paradox misses leave a floor impact only, and contact particles rise with the launched player',()=>{
  const start=startAt('paradox')
  const jets=first('Paradox rise'),ground=first('Paradox impact'),contact=first('Reaper contact')
  const cuts=effects('Paradox trail')
  draw(stepBlade(start,385,{moveZ:1}))
  assert.ok(active(ground)&&!active(jets)&&!cuts.some(active)&&!contact.visible)
  for(const ms of [250,375,535,695]){
    const hit=stepBlade(start,ms)
    draw(hit)
    assert.ok(contact.visible)
    assert.equal(active(jets),ms<510)
    const offset=contact.position.y-hit.player.y
    const after=stepBlade(hit,54)
    draw(after)
    assert.ok(Math.abs(contact.position.y-after.player.y-offset)<1e-6)
  }
  const hit=stepBlade(startAt('paradoxDown'),375)
  draw({...hit,rival:{...hit.rival,hp:539}})
  assert.equal(jets.material.uniforms.tint.value.getHex(),0xff2951)
  assert.ok(active(cuts[0]))
  draw(hit,true)
  assert.ok(!active(ground)&&!active(jets)&&!cuts.some(active)&&!contact.visible)
})

test('seeking across either combo selects only the current set of three strokes',()=>{
  const sets=['Paradox trail','Reaper trail','Air Reaper trail'].map(effects)
  for(const place of ['paradoxThenReaper','reaperThenParadox']){
    const start=startAt(place)
    for(const step of [1,0,1]){
      const set=place==='paradoxThenReaper'?step*2:1-step
      for(const [strike,ms] of [375,535,695].entries()){
        draw(stepBlade(start,step*830+ms))
        assert.ok(active(sets[set][strike]))
        assert.ok(!sets[set].slice(strike+1).some(active))
        assert.ok(sets.every((cuts,i)=>i===set||!cuts.some(active)))
        assert.ok(!active(first('Reaper thrust')))
      }
    }
  }
})

test('a lethal impact fades without starting any further cuts',()=>{
  const cuts=effects('Paradox trail')
  for(const hp of [FROST_RULES.paradox.slamDamage,FROST_RULES.paradox.slamDamage+1]){
    const start=startAt('paradox')
    start.player.hp=hp
    const loss=stepBlade(start,600)
    assert.equal(loss.phase,'loss')
    draw(loss)
    assert.ok(active(first('Paradox impact')))
    assert.equal(active(first('Paradox rise')),hp>FROST_RULES.paradox.slamDamage)
    for(const dt of [0,140,260,400]){
      draw({...loss,now:loss.now+dt})
      assert.equal(cuts.some(active),hp>FROST_RULES.paradox.slamDamage&&dt<190)
      assert.ok(!cuts.slice(1).some(active))
    }
    assert.ok(!active(first('Paradox impact'))&&!first('Reaper contact').visible)
  }
})
