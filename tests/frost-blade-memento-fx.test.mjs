import test from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,Scene,Texture,Vector3} from 'three'
import {createReaperFx} from '../lib/frost-blade-reaper-fx.mjs'
import {makeJacton} from '../lib/frost-blade-jacton.mjs'
import {bladeSetup,stepBlade} from '../lib/frost-blade-drill.mjs'
import {FROST_RULES} from '../lib/playground-frost.mjs'

const actor=makeJacton(new Texture())
const scene=new Scene(),render=createReaperFx(scene,actor)
const parts=['rush','descent','rupture','sparks'].map(name=>scene.getObjectByName('Memento '+name))
const [rush,drop,ground,sparks]=parts
const {carryDuration,slamHitOffset,advanceDistance}=FROST_RULES.memento
const impactAt=carryDuration+slamHitOffset
const near=(a,b)=>assert.ok(Math.abs(a-b)<.00001,`${a} != ${b}`)

function reach(name='memento'){
  let s=bladeSetup(name)
  for(let i=0;i<200&&s.rival.mode!=='mementoReach';i++)s=stepBlade(s,35)
  assert.equal(s.rival.mode,'mementoReach')
  return s
}
const catchAt=s=>stepBlade(s,s.rival.modeUntil-s.now)
function draw(s,closeup=false){
  const r=s.rival
  actor.root.position.set(r.x,r.groundY,r.z)
  actor.root.rotation.y=Math.PI-r.yaw
  actor.pose(s)
  render(s,closeup)
  return parts.filter(mesh=>mesh.visible)
}

test('seeking either combo shows a grip flash, real travel and a rupture only at the damaging slam',()=>{
  for(const place of ['memento','reaperMementoParadoxReaper','reaperParadoxReaperMemento']){
    const caught=catchAt(reach(place))
    const hit=stepBlade(caught,impactAt)
    for(const s of [hit,caught,hit]){
      draw(s)
      assert.ok(sparks.visible)
      assert.ok(!scene.getObjectByName('Reaper contact').visible)
      assert.equal(ground.visible,s===hit)
      if(s===caught){
        const matrix=new Matrix4(),grip=new Vector3()
        for(const i of [0,1]){
          sparks.getMatrixAt(i,matrix)
          actor.gripPosition(i?1:-1,grip)
          near(grip.distanceTo(new Vector3().setFromMatrixPosition(matrix)),.12)
        }
      }else{
        near(ground.position.x,hit.lastRivalEvent.x)
        near(ground.position.z,hit.lastRivalEvent.z)
        near(ground.position.y,hit.player.groundY+.028)
      }
    }
    draw(stepBlade(caught,carryDuration/2))
    assert.ok(rush.visible&&!drop.visible&&!ground.visible)
    near(rush.scale.z,advanceDistance/2)
    draw(stepBlade(caught,impactAt-1))
    assert.ok(drop.visible&&!ground.visible)
    assert.equal(draw(hit,true).length,0)
    assert.equal(draw({...hit,mementoDrill:false}).length,0)
    assert.equal(draw(stepBlade(hit,415)).length,0)
  }
})

test('the rush shortens and fades once a wall stops the carry',()=>{
  const caught=catchAt(reach('mementoWall'))
  const end=stepBlade(caught,carryDuration)
  const travel=Math.hypot(end.player.x-caught.player.x,end.player.z-caught.player.z)
  assert.ok(travel>0&&travel<advanceDistance)
  const wallTime=carryDuration*travel/advanceDistance
  draw(stepBlade(caught,wallTime))
  assert.ok(rush.visible)
  near(rush.scale.z,travel)
  draw(stepBlade(caught,wallTime+121))
  assert.ok(!rush.visible)
  const hit=stepBlade(caught,impactAt)
  draw(hit)
  assert.ok(ground.visible)
  near(ground.material.uniforms.wall.value,FROST_RULES.bound)
  near(ground.position.z,end.player.z)
})

test('a miss or interrupted hold never creates a rupture, and a lethal hit fades in place',()=>{
  const start=reach()
  for(const target of [reach('mementoDown'),{...start,player:{...start.player,x:start.player.x+2}}]){
    const missed=catchAt(target)
    assert.equal(missed.rival.mode,'mementoMiss')
    for(const t of [0,180,impactAt])assert.equal(draw(stepBlade(missed,t)).length,0)
  }
  const caught=catchAt(start)
  const lifted=stepBlade(caught,63)
  draw(lifted)
  assert.ok(sparks.visible&&rush.visible)
  const interrupted={...lifted,rival:{...lifted.rival,mode:'frozen',modeSince:lifted.now,modeUntil:lifted.now+900}}
  for(const t of [5,impactAt])assert.equal(draw(stepBlade(interrupted,t)).length,0)
  const loss=stepBlade({...caught,player:{...caught.player,hp:1}},impactAt)
  assert.equal(loss.phase,'loss')
  draw(loss)
  assert.ok(ground.visible&&sparks.visible)
  assert.equal(draw({...loss,now:loss.now+411}).length,0)
})
