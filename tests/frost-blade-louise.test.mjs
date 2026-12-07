import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Texture, Vector3 } from 'three'
import { makeLouise } from '../lib/frost-blade-louise.mjs'
import { actions, beginBlade, bladeSetup, captureCast, replayCast } from '../lib/frost-blade-drill.mjs'
import { FROST_RULES, createFrost, stepFrost } from '../lib/playground-frost.mjs'

const { root, pose, hand, leftHand } = makeLouise(new Texture())
const { windup, duration, advanceStart } = FROST_RULES.skills.light
function at(ms, action) {
  pose(ms, null, 1, action)
  return hand.getWorldPosition(new Vector3())
}

test('the right glove rises immediately, sweeps through aim at impact and returns to guard', () => {
  const start = at(-1), lifted = at(17)
  assert.ok(lifted.y > start.y && lifted.x < start.x)
  assert.ok(at(advanceStart).x < -.55)
  const hit = at(windup)
  assert.ok(Math.abs(hit.x) < .01 && hit.z > .68 && hit.y > 1.16 && hit.y < 1.32)
  assert.ok(hand.getWorldDirection(new Vector3()).distanceTo(new Vector3(0, 0, 1)) < 1e-6)
  assert.ok(at(325).x > .35)
  assert.ok(at(600).x < -.4)
  assert.ok(at(duration).distanceTo(start) < 1e-6)
  assert.ok(at(windup).distanceTo(hit) < 1e-6)
})

test('limb lengths are preserved through the stride and lunge; the front boot stays planted on recovery', () => {
  const joints = ['Right', 'Left'].flatMap(side =>
    [['Shoulder','Elbow'], ['Elbow','Wrist'], ['Hip','Knee'], ['Knee','Ankle']]
      .map(names => names.map(name => root.getObjectByName(side + name))))
  const ankle = root.getObjectByName('RightAnkle')
  pose(windup)
  const plant = ankle.position.clone()
  let previous = at(-1)
  for (let t = 0; t <= duration; t += 5) {
    const current = at(t)
    assert.ok(current.distanceTo(previous) < .08)
    previous = current
    if (t >= windup) assert.ok(plant.distanceTo(ankle.position) < 1e-6)
    for (const moving of [false, true]) {
      if (moving) pose(-1, t * 2 * Math.PI / duration)
      for (const [a,b] of joints) {
        assert.ok(Math.abs(a.position.distanceTo(b.position) - a.length) < .001)
      }
    }
  }
})

const point = name => root.getObjectByName(name).position

test('the left glove braces the elbow as the barrel recoils; all three packet frames face forward', () => {
  const { windup, packetInterval } = FROST_RULES.skills.burst
  const hit = at(windup, 'burst')
  for (let i = 0; i < 3; i++) {
    at(windup + i * packetInterval, 'burst')
    assert.ok(hand.getWorldDirection(new Vector3()).z > .999)
  }
  for (let t = windup; t <= 400; t += 5) {
    at(t, 'burst')
    const palm = root.getObjectByName('LeftWrist').localToWorld(new Vector3(.01, -.075, .006))
    const elbow = point('RightElbow')
    assert.ok(palm.y < elbow.y && palm.distanceTo(elbow) < .09)
  }
  const recoil = at(390, 'burst')
  assert.ok(recoil.y > hit.y + .12 && recoil.z < hit.z - .18)
})

test('Iceberg plants the lifted right boot on impact, keeping the free foot planted', () => {
  const { windup } = FROST_RULES.skills.spike
  at(-1)
  const left = point('LeftAnkle').clone(), right = point('RightAnkle').clone()
  at(204, 'spike')
  assert.ok(point('RightAnkle').y > right.y + .25)
  for (let i = 0; i <= windup; i++) {
    at(i, 'spike')
    assert.ok(point('LeftAnkle').equals(left))
  }
  const reach = at(windup, 'spike')
  assert.ok(point('RightAnkle').equals(right))
  assert.ok(reach.y < point('RightShoulder').y && reach.z > .64)
})

test('Dry Ice gathers at the left chest and sweeps to the right through the forward fan', () => {
  const { windup } = FROST_RULES.skills.freeze
  const gather = at(280, 'freeze')
  assert.ok(gather.x > .07 && gather.z < .25 && gather.y > 1.15)
  const spread = at(windup, 'freeze')
  assert.ok(spread.z > .6 && hand.getWorldDirection(new Vector3()).z > .999)
  assert.ok(at(600, 'freeze').x < -.5)
})

test('individual poses can be scrubbed out of order and meet at the same guard pose', () => {
  const start = at(-1)
  for (const action of ['burst','freeze','spike']) {
    const { windup, duration } = FROST_RULES.skills[action]
    const sample = at(windup, action)
    let last = at(0, action)
    assert.ok(last.distanceTo(start) < 1e-6)
    for (let ms = 5; ms <= duration; ms += 5) {
      const value = at(ms, action)
      assert.ok(value.distanceTo(last) < .08)
      last = value
    }
    assert.ok(last.distanceTo(start) < 1e-6)
    assert.ok(at(windup, action).distanceTo(sample) < 1e-6)
  }
})

function gloves(ms,action,state) {
  pose(ms,null,1,action,state)
  return [hand,leftHand].map(g=>g.getWorldPosition(new Vector3()))
}

test('the board rider carries both hands through early, mid and late stops', () => {
  const ride=stepFrost(createFrost('charge',{passiveRival:true}),0,{action:'slide'})
  for(const ms of [20,120,330,580]){
    const state=stepFrost(ride,ms)
    const from=gloves(ms,'slide',state)
    if(ms===330)assert.ok(from[1].x-from[0].x>1.16)
    const cut=stepFrost(state,0,{action:'light'})
    assert.equal(cut.player.mode,'slideCut')
    gloves(0,'slideCut',cut).forEach((pt,i)=>assert.ok(from[i].distanceTo(pt)<1e-6))
  }
})

test('both area gestures gather across opposite shoulders before opening at impact', () => {
  for(const [action,{windup,duration}] of [
    ['ultimate',FROST_RULES.skills.ultimate],['slideCut',FROST_RULES.hiddenSkills.slideCut],
  ]){
    const start=gloves(-1)
    const [right,left]=gloves(windup-148,action)
    assert.ok(right.x>.08 && left.x<-.08 && right.y>1.12 && left.y>1.12)
    const [r,l]=gloves(windup,action)
    assert.ok(r.x<-.55 && l.x>.55)
    for(let t=0;t<=windup;t+=4){
      const [a,b]=gloves(t,action)
      assert.ok(a.distanceTo(b)>.09)
    }
    gloves(duration,action).forEach((pt,i)=>assert.ok(pt.distanceTo(start[i])<1e-6))
  }
})

test('the grab branches only at the catch and the support hand stays at the lapel through impact', () => {
  const {windup,impact,duration}=FROST_RULES.skills.grab
  const state=createFrost('charge',{passiveRival:true})
  state.rival.z=state.player.z-1
  state.rival.x=state.player.x
  const cast=stepFrost(state,0,{action:'grab'})
  const success=t=>gloves(t,'grab',stepFrost(cast,t))
  const miss=t=>gloves(t,'grab')
  for(const t of [0,50,windup-1,windup]){
    const hit=success(t)
    miss(t).forEach((pt,i)=>assert.ok(pt.distanceTo(hit[i])<1e-6))
  }
  assert.ok(miss(190)[0].z>miss(windup)[0].z+.12)
  assert.ok(success(466)[0].z<-.1)
  assert.ok(success(548)[0].y>1.81)
  assert.ok(success(impact)[0].distanceTo(new Vector3(0,1.68,.75))<.05)
  for(let t=220;t<=impact;t+=10){
    assert.ok(success(t)[1].distanceTo(new Vector3(.09,1.27,.78))<.005)
  }
  const rest=gloves(-1)
  for(const sample of [success,miss])sample(duration).forEach((pt,i)=>assert.ok(pt.distanceTo(rest[i])<1e-6))
})

test('Defrost turns toward the raised left glove, sheds the crystal downward and can run while inspecting', () => {
  const [,rest]=gloves(-1)
  const [,raised]=gloves(330,'defrost')
  assert.ok(raised.x>.25 && raised.y>1.42)
  assert.ok(leftHand.getWorldDirection(new Vector3()).y>.9)
  assert.ok(root.getObjectByName('Hood').getWorldDirection(new Vector3()).x>.45)
  const [,flick]=gloves(540,'defrost')
  assert.ok(flick.y<raised.y-.49 && flick.x>raised.x+.1)
  assert.ok(leftHand.getWorldDirection(new Vector3()).y<-.55)
  assert.ok(gloves(FROST_RULES.hiddenSkills.defrost.duration,'defrost')[1].distanceTo(rest)<1e-6)
  pose(330,Math.PI/2,1,'defrost')
  assert.ok(point('LeftAnkle').z<-.29 && point('RightAnkle').z>.29)
  assert.ok(leftHand.getWorldDirection(new Vector3()).y>.9)
})

test('the cancel blend starts the right hand immediately and settles before every attack check', () => {
  for(const action of ['light','burst','spike','freeze','slide','ultimate','grab']){
    const interrupted={defrostFrom:331}
    const early=gloves(18,action,interrupted)
    assert.ok(early[0].distanceTo(gloves(18,action)[0])<1e-6)
    const [right,left]=gloves(70,action)
    const [r,l]=gloves(70,action,interrupted)
    assert.ok(r.distanceTo(right)<1e-6 && l.distanceTo(left)<1e-6)
  }
})

test('both arms lift while falling and stay connected to the landing crouch', () => {
  const rest=gloves(-1)
  const up=gloves(625,'fall')
  assert.ok(up.every(p=>p.y>1.49))
  gloves(0,'landing').forEach((p,i)=>assert.ok(up[i].distanceTo(p)<1e-6))
  const standing=point('Hips').y
  const planted=point('RightAnkle').clone()
  gloves(90,'landing')
  assert.ok(point('Hips').y<standing-.13)
  assert.ok(point('RightAnkle').distanceTo(planted)<1e-6)
  gloves(FROST_RULES.hiddenSkills.landing.duration,'landing')
    .forEach((p,i)=>assert.ok(rest[i].distanceTo(p)<1e-6))
  const falling=gloves(225,'fall')
  const state={now:225,player:{drop:{at:0,defrost:true}}}
  gloves(0,'defrost',state).forEach((p,i)=>assert.ok(falling[i].distanceTo(p)<1e-6))
})

test('a late wheel-up carries the source pose through touchdown or out of the landing crouch', () => {
  const before={fallFrom:615, now:645, player:{drop:{at:0,defrost:true}}}
  const after={...before,now:646, player:{drop:null}}
  const a=gloves(30,'defrost',before)
  gloves(31,'defrost',after).forEach((p,i)=>assert.ok(a[i].distanceTo(p)<.02))
  for(const t of [1,80,200,299]){
    const landing=gloves(t,'landing')
    gloves(0,'defrost',{landingFrom:t}).forEach((p,i)=>assert.ok(landing[i].distanceTo(p)<1e-6))
  }
})

function movingGloves(state,ms,lead=0) {
  pose(ms+lead, 1.5, .96, state.player.mode, state, {x:.6,z:.8}, ms, 1)
  return [hand,leftHand].map(g=>g.getWorldPosition(new Vector3()))
}

test('all attacks inherit both gloves when interrupting an airborne or landing Defrost', () => {
  const rail=bladeSetup('high')
  // Mid-fall, a late wheel crossing touchdown, and a landing crouch.
  for (const t of [300,720,785]) {
    const falling=stepFrost(rail,t,{moveZ:-1})
    assert.ok(falling.player.drop || falling.player.mode==='landing')
    const wheel=beginBlade(falling,'defrost')
    for (const delay of [0,32,115,350]) {
      const active=stepFrost(wheel,delay)
      const before=movingGloves(active,delay)
      for (const action of actions) {
        const cast=beginBlade(active,action)
        assert.equal(cast.player.mode,action)
        assert.equal(cast.player.modeSince,active.now)
        const after=movingGloves(cast,0,action==='light'?70:0)
        after.forEach((p,i)=>assert.ok(p.distanceTo(before[i])<1e-6))
        const state=stepFrost(cast,70)
        const settled=movingGloves(state,70)
        const target=movingGloves({...state,defrostExit:null,defrostFrom:null},70)
        settled.forEach((p,i)=>assert.ok(p.distanceTo(target[i])<1e-6))
      }
    }
  }
})

test('a mid-fall cancel starts moving immediately, survives scrubbing and keeps its impact time', () => {
  const falling=stepFrost(bladeSetup('high'),300,{moveZ:-1})
  const active=stepFrost(beginBlade(falling,'defrost'),32)
  const cast=beginBlade(active,'ultimate'), clip=captureCast(cast)
  const seek=ms=>movingGloves(replayCast(clip,ms).state,ms)
  const before=seek(0), frame=seek(17)
  assert.ok(frame.every((p,i)=>p.distanceTo(before[i])>.005))
  let previous=before
  for (let ms=2;ms<=70;ms+=2) {
    const next=seek(ms)
    next.forEach((p,i)=>assert.ok(p.distanceTo(previous[i])<.08))
    previous=next
  }
  assert.equal(replayCast(clip,299).state.rival.hp,1800)
  assert.equal(replayCast(clip,300).state.rival.hp,1430)
  assert.deepEqual(seek(17),frame)

  const board=stepFrost(beginBlade(active,'slide'),24)
  const from=movingGloves(board,24)
  movingGloves(beginBlade(board,'light'),0).forEach((p,i)=>assert.ok(p.distanceTo(from[i])<1e-6))
})
