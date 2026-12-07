import assert from 'node:assert/strict'
import test from 'node:test'
import { PerspectiveCamera,Scene,Texture,TextureLoader } from 'three'
import { createFrostEffects } from '../lib/playground-frost-effects.mjs'
import {
  FROST_JACTON_CUT_OFF,frostJactonCutOffFrames,frostJactonArmorFlash,
  FROST_JACTON_MEMENTO,FROST_JACTON_PARADOX,FROST_JACTON_REAPER,FROST_JACTON_RUN,frostJactonAttackGrip,frostJactonHoldMix,
  frostJactonMementoFrames,frostJactonMementoPalms,frostJactonMementoVictimTile,frostJactonMementoVictimCollar,
  frostJactonParadoxFrames,frostJactonPose,frostJactonReaperFrames,frostJactonSignalWindows,frostJactonRunMotion,frostJactonRunFrames,
} from '../lib/playground-frost-jacton-art.mjs'
import { createFrost,stepFrost } from '../lib/playground-frost.mjs'

test('Jacton selects the authored front, left, right and rear silhouettes without mirroring',()=>{
  const standing={mode:'idle'}
  const angles=[Math.PI,-Math.PI/2,Math.PI/2,0]
  for(const [column,bearing] of angles.entries()) {
    assert.deepEqual(frostJactonPose(standing,bearing,undefined,true),{column,row:0,holding:true})
  }
  assert.equal(frostJactonPose(standing,Math.PI*.78,2,true).column,2)
})

test('fixed Jacton keeps all existing target states readable with or without the holding preview',()=>{
  for(const [unit,row] of [
    [{mode:'idle'},0],[{mode:'hurt'},0],[{mode:'held'},0],[{mode:'launch'},1],
    [{mode:'down'},2],[{mode:'frozen',freezePose:'down'},2],[{mode:'frozen',freezePose:'launch'},1],
    [{mode:'frozen',freezePose:'standing'},0],[{mode:'ko'},3],
  ]) {
    const pose=frostJactonPose(unit,Math.PI,0,true)
    assert.equal(pose.row,row)
    assert.equal(pose.holding,unit.mode==='idle')
  }
  assert.equal(frostJactonPose({mode:'tell'},0,undefined,false).holding,false)
})

test('two holding beats meet through a reversible blend and static reduced motion',()=>{
  assert.deepEqual([0,1100,1200,1300,2400,2500,2600].map(time=>frostJactonHoldMix(time,false)),[0,0,.5,1,1,.5,0])
  assert.equal(frostJactonHoldMix(1550,true),0)
})

test('the four-view run cycle follows distance and wraps without inserting idle art',()=>{
  assert.deepEqual([FROST_JACTON_RUN.columns,FROST_JACTON_RUN.rows,FROST_JACTON_RUN.footY],[4,4,.125])
  const chase={mode:'chase',y:0,groundY:0}
  let run=frostJactonRunMotion(chase,null,10,.034)
  const sample=(time,reduce=false)=>frostJactonRunFrames(run,time,reduce,'hold')
  assert.deepEqual(sample(10),{atlas:'run',row:0,previousAtlas:'hold',previousRow:0,mix:0})
  assert.equal(sample(31).mix,.5)
  assert.equal(sample(60).row,0)
  for(const [index,row] of [1,2,3,0].entries()) {
    run=frostJactonRunMotion(chase,run,120*(index+1),.36)
    const frame=sample(120*(index+1))
    assert.equal(frame.row,row)
    assert.equal(frame.previousAtlas,'run')
    assert.equal(frame.previousRow,index)
  }
  assert.deepEqual(sample(480,true),{atlas:'run',row:0,mix:1})
})

test('blocked chase fades to standing and an airborne opponent never begins running',()=>{
  const chase={mode:'chase',y:0,groundY:0}
  assert.equal(frostJactonRunMotion(chase,null,10,0),null)
  assert.equal(frostJactonRunMotion({...chase,y:.25},null,10,.034),null)
  const shortMove=frostJactonRunMotion(chase,null,10,.034)
  assert.equal(frostJactonRunFrames(frostJactonRunMotion(chase,shortMove,32,0),32,false,'hold'),null)
  const running=frostJactonRunMotion(chase,null,10,.5)
  const stop=frostJactonRunMotion(chase,running,32,0)
  assert.deepEqual(frostJactonRunFrames(stop,32,false,'hold'),{atlas:'hold',row:0,previousAtlas:'run',previousRow:1,mix:0})
  assert.equal(frostJactonRunFrames(stop,53,false,'hold').mix,.5)
  assert.equal(frostJactonRunMotion(chase,stop,74,0),null)
})

test('a normal Reaper approach reaches two frames and carries the last stride into windup',()=>{
  let state=createFrost('reaper'),run=null
  const rows=new Set()
  for(let tick=0;tick<40&&state.rival.mode==='chase';tick++) {
    const next=stepFrost(state,10)
    const distance=Math.hypot(next.rival.x-state.rival.x,next.rival.z-state.rival.z)
    run=frostJactonRunMotion(next.rival,run,next.now,distance)
    state=next
    if(state.rival.mode==='chase') rows.add(frostJactonRunFrames(run,state.now,false,'hold').row)
  }
  assert.equal(state.rival.mode,'reaperWindup')
  assert.deepEqual([...rows],[0,1])
  const last=frostJactonRunFrames(run,state.now,false,'hold')
  assert.deepEqual(last,{atlas:'hold',row:0,previousAtlas:'run',previousRow:1,mix:0})
})

test('Reaper reads preparation, thrust and three ordered follow-throughs from its own atlas',()=>{
  const rules={slashInterval:220,slashCount:3}
  const frames=(mode,time,reducedMotion=false)=>
    frostJactonReaperFrames({mode,modeSince:500},time,rules,reducedMotion)
  assert.equal(frames('idle',500),null)
  assert.deepEqual(frames('reaperWindup',500),{row:0,previousRow:-1,mix:0})
  assert.deepEqual(frames('reaperThrust',521),{row:1,previousRow:0,mix:.5})
  assert.deepEqual(frames('reaperSlash',500,true),{row:2,previousRow:1,mix:1})
  assert.deepEqual(frames('reaperSlash',720),{row:3,previousRow:2,mix:0})
  assert.deepEqual(frames('reaperSlash',982),{row:4,previousRow:3,mix:1})
  assert.equal(FROST_JACTON_REAPER.columns,4)
  assert.equal(frames('reaperSlash',1600,true).row,FROST_JACTON_REAPER.rows-1)
  assert.equal(frostJactonPose({mode:'reaperThrust'},Math.PI,0,true).holding,true)
})

test('Cut Off blends the three four-view frames into a low landing and recovery',()=>{
  const unit={mode:'cutOff',modeSince:500}
  const rules={backstep:180,duration:360}
  const sample=(elapsed,reduce=false)=>frostJactonCutOffFrames(unit,unit.modeSince+elapsed,rules,reduce)
  assert.deepEqual([FROST_JACTON_CUT_OFF.columns,FROST_JACTON_CUT_OFF.rows,FROST_JACTON_CUT_OFF.footY],[4,3,.125])
  assert.deepEqual(sample(0),{atlas:'cutOff',row:0,previousAtlas:'hold',previousRow:0,mix:0})
  assert.equal(sample(100).row,1)
  assert.deepEqual(sample(180),{atlas:'cutOff',row:2,previousAtlas:'cutOff',previousRow:1,mix:0})
  assert.equal(sample(180,true).mix,1)
  assert.equal(sample(265).row,2)
  assert.deepEqual(sample(296),{atlas:'hold',row:0,previousAtlas:'cutOff',previousRow:2,mix:0})
  assert.equal(sample(359).atlas,'hold')
  assert.equal(frostJactonCutOffFrames({...unit,mode:'recover'},900,rules,false),null)
})

test('Cut Off uses violet at 30% and crimson below 30% for confirmed armor hits',async t=>{
  const crimson=new Texture({width:1280,height:640})
  const violet=new Texture({width:1280,height:640})
  const ice=new Texture({width:1280,height:640})
  t.mock.method(TextureLoader.prototype,'loadAsync',async url=>{
    if(url.endsWith('jacton-crimson-effects.webp')) return crimson
    if(url.endsWith('jacton-violet-effects.webp')) return violet
    if(url.endsWith('jacton-ice-effects.webp')) return ice
    return new Texture(url.endsWith('ice-blades-painted.webp')?{width:384,height:192}:{width:1024,height:512})
  })
  const scene=new Scene(), camera=new PerspectiveCamera(), effect=createFrostEffects(scene)
  const armor=scene.getObjectByName('frost-fx-cut-off-armor')
  const base=createFrost('reaper')
  const prepare={...base,now:510,rival:{...base.rival,mode:'cutOff',modeSince:500,modeUntil:860}}
  try {
    assert.equal(await effect.loadArt(),true)
    effect.update(prepare,{camera})
    assert.equal(armor.visible,false)

    const hit={at:540,x:0,y:0,z:2}
    const contact={...prepare,now:540,rival:{...prepare.rival,hp:540,cutOffArmorHit:hit}}
    effect.update(contact,{camera})
    assert.ok(armor.visible&&armor.material.opacity>0)
    assert.strictEqual(armor.material.map.source,violet.source)
    const enraged={...contact,rival:{...contact.rival,hp:539}}
    effect.update(enraged,{camera})
    assert.ok(armor.visible&&armor.material.opacity>0)
    assert.strictEqual(armor.material.map.source,crimson.source)
    assert.equal(frostJactonArmorFlash(hit,540,true),1)
    effect.update(contact,{camera,reducedMotion:true})
    assert.equal(armor.visible,true)
    effect.update({...contact,now:675},{camera,reducedMotion:true})
    assert.equal(armor.visible,false)

    const faded={...contact,now:715}
    effect.update(faded,{camera})
    assert.equal(armor.visible,false)
  } finally { effect.dispose() }
})

test('Paradox blends through four-view jump poses and into the three shared slash follow-throughs',()=>{
  const rules={leapDuration:550,slashInterval:220,slashCount:3}
  const frame=(mode,elapsed,dedicatedArt=true,reducedMotion=false)=>
    frostJactonParadoxFrames({mode,modeSince:100},100+elapsed,rules,reducedMotion,dedicatedArt)
  assert.deepEqual(frame('paradoxWindup',21),{atlas:'paradox',row:0,previousAtlas:'hold',previousRow:0,mix:.5})
  assert.deepEqual(frame('paradoxLeap',275),{atlas:'paradox',row:1,previousAtlas:'paradox',previousRow:0,mix:1})
  assert.deepEqual(frame('paradoxLeap',373),{atlas:'paradox',row:2,previousAtlas:'paradox',previousRow:1,mix:.5})
  assert.deepEqual(frame('paradoxSlash',0),{atlas:'reaper',row:2,previousAtlas:'paradox',previousRow:2,mix:0})
  assert.deepEqual([0,220,440].map(ms=>frame('paradoxSlash',ms).row),[2,3,4])
  assert.equal(frame('paradoxLeap',200,false).row,3)
  assert.equal(frame('paradoxLeap',500,false).atlas,'reaper')
  assert.equal(frame('paradoxLeap',0,true,true).mix,1)
  assert.equal(frame('idle',0),null)
  for(let column=0;column<FROST_JACTON_PARADOX.columns;column++) {
    const grips=Array.from({length:FROST_JACTON_PARADOX.rows},(_,row)=>frostJactonAttackGrip('paradox',column,row))
    assert.ok(grips[2].point[1]<grips[0].point[1]&&grips[0].point[1]<grips[1].point[1])
    assert.ok(grips[2].angle<0 && grips[1].angle>0)
  }
})

test('Memento has separate reach, carry, slam and missed-grab poses',()=>{
  const rules={slamHitOffset:130}
  const frame=(mode,elapsed,duration,dedicatedArt=true,reducedMotion=false)=>
    frostJactonMementoFrames({mode,modeSince:100,modeUntil:100+duration},100+elapsed,rules,reducedMotion,dedicatedArt)
  assert.deepEqual(frame('mementoReach',42,95),{atlas:'memento',row:0,previousAtlas:'hold',previousRow:0,mix:1})
  assert.deepEqual(frame('mementoCarry',21,365),{atlas:'memento',row:1,previousAtlas:'memento',previousRow:0,mix:.5})
  assert.equal(frame('mementoSlam',45,340).mix,0)
  assert.equal(frame('mementoSlam',130,340).row,2)
  assert.equal(frame('mementoSlam',130,340).mix,1)
  assert.equal(frame('mementoMiss',105,705).row,3)
  assert.equal(frame('mementoMiss',705,705).atlas,'hold')
  assert.equal(frame('mementoMiss',705,705).mix,1)
  assert.equal(frame('mementoCarry',0,365,false,true).atlas,'reaper')
  assert.equal(frame('mementoReach',0,95,true,true).mix,1)
  assert.equal(frame('idle',0,100),null)
  for(let column=0;column<FROST_JACTON_MEMENTO.columns;column++) {
    const [reach,carry,slam]=[0,1,2].map(row=>frostJactonMementoPalms('memento',column,row))
    assert.ok(slam[1]<carry[1]&&slam[1]<reach[1])
    assert.equal(frostJactonMementoPalms('memento',column,3),undefined)
  }
})

test('Memento uses Louise’s lifted and descending art for the real hold only',()=>{
  const held={mode:'mementoHeld',modeSince:125}
  const reaction={row:3}
  const lifted=frostJactonMementoVictimTile(held,'mementoCarry',reaction,175)
  const tucked=frostJactonMementoVictimTile(held,'mementoCarry',reaction,235)
  assert.deepEqual(lifted,{column:0,row:3,mirror:false})
  assert.deepEqual(tucked,{column:1,row:3,mirror:false})
  assert.ok(frostJactonMementoVictimCollar(tucked)[1]<frostJactonMementoVictimCollar(lifted)[1])
  assert.deepEqual(frostJactonMementoVictimTile(held,'mementoSlam',reaction,500),{column:2,row:3,mirror:false})
  assert.equal(frostJactonMementoVictimTile({mode:'down'},'mementoSlam',reaction),null)
})

test('body signals use three ordered lens centers and stay hidden in rear view',()=>{
  for(const column of [0,1,2]) {
    const windows=frostJactonSignalWindows(column,true,.5)
    assert.equal(windows.length,3)
    assert.ok(windows[0][0]<windows[1][0]&&windows[1][0]<windows[2][0])
    assert.ok(windows.every(point=>point.every(part=>part>0&&part<1)))
  }
  assert.equal(frostJactonSignalWindows(3,false,0),undefined)
  assert.equal(frostJactonSignalWindows(3,true,.5),undefined)
})
