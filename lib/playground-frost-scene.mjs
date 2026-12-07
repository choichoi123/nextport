import * as THREE from 'three'
import { createFrostEffects } from './playground-frost-effects.mjs'
import { buildFrostHead,buildFrostUrbanHead } from './playground-frost-head.mjs'
import { buildFrostLimbs,buildFrostUrbanLimbs } from './playground-frost-limbs.mjs'
import { buildFrostScoutBody,buildFrostUrbanBody } from './playground-frost-scout-body.mjs'
import {
  FROST_JACTON_HOLD,FROST_JACTON_REACTIONS,FROST_JACTON_RUN,FROST_JACTON_REAPER,FROST_JACTON_PARADOX,FROST_JACTON_MEMENTO,
  FROST_JACTON_CUT_OFF,frostJactonCutOffFrames,frostJactonArmorFlash,
  frostJactonPose,frostJactonReaperFrames,frostJactonParadoxFrames,frostJactonMementoFrames,
  frostJactonMementoVictimTile,frostJactonMementoVictimCollar,frostJactonMementoPalms,frostJactonAttackGrip,
  frostJactonHoldMix,frostJactonSignalWindows,frostJactonHead,frostJactonRunMotion,frostJactonRunFrames,
} from './playground-frost-jacton-art.mjs'
import { FROST_SPRITE_TILE_HEIGHT,FROST_SPRITE_TILE_WIDTH } from './playground-frost-sprite-atlas.mjs'
import {
  FROST_ILLUSTRATION,FROST_SKILL_ILLUSTRATION,FROST_GRAB_ILLUSTRATION,FROST_SKILL_TRANSITIONS,FROST_GRAB_TRANSITIONS,
  FROST_DIRECTIONAL_RUN,FROST_DIRECTIONAL_SKILLS,FROST_DIRECTIONAL_GRAB,
  FROST_DIRECTIONAL_SKILL_TRANSITIONS,FROST_DIRECTIONAL_GRAB_TRANSITIONS,
  FROST_DIRECTIONAL_BRAKE,FROST_DIRECTIONAL_BRAKE_STEP_TIME,FROST_DIRECTIONAL_BRAKE_DURATION,
  FROST_HIDDEN_ILLUSTRATION,FROST_REACTION_ILLUSTRATION,FROST_REACTION_RECOVERY_ILLUSTRATION,
  FROST_AIRBORNE_REACTION_ILLUSTRATION,frostAirborneReactionTile,
  FROST_SLIDE_SETTLE_TIME,FROST_DEFEAT_DISPLAY_DURATION,
  FROST_FRONT_VIEW,FROST_FRONT_SKILLS,FROST_FRONT_GRAB,FROST_FRONT_MOVEMENT,FROST_ANGULAR_HIDDEN,
  frostFrontMovementTile,frostFrontSkillTile,frostAngularHiddenTile,frostFrontGlove,frostFrontOpenHands,frostAngularDefrostGlove,
  frostDirectionalRunTile,frostDirectionalSkillTile,frostDirectionalGlove,frostScreenView,
  frostDirectionalBrakeTile,
  frostGrabIllustrationGlove,frostGrabIllustrationPose,frostGrabIllustrationTile,
  frostIllustrationGlove,frostIllustrationPose,frostIllustrationTile,
  frostSkillIllustrationGlove,frostSkillIllustrationPose,frostSkillIllustrationTile,
  frostDefrostGlove,frostHiddenIllustrationTile,frostOpenHands,frostReactionIllustrationTile,frostDefeatPose,frostDefeatElevation,
} from './playground-frost-illustration.mjs'
import { FROST_RULES,frostArcMissReason,frostFloorAt,isFrostJactonEnraged } from './playground-frost.mjs'
import { FROST_HIGH_MOTION_PACKS,frostHighAtlasSections,frostHighPoseAtlas,frostHighPoseFrame,frostHighStateAtlas,frostPreparationMotionPlan } from './playground-frost-art-quality.mjs'
import { createFrostDrawingBuffer,createFrostRenderResolution } from './playground-frost-render-resolution.mjs'
import { createFrostTextureUploader } from './playground-frost-texture-upload.mjs'
import { createFrostCombatUploadGuard,createFrostOpeningUploadGate } from './playground-frost-opening-upload.mjs'

const { bound,gridSize,platform } = FROST_RULES
const lerp = THREE.MathUtils.lerp
const clamp = THREE.MathUtils.clamp
const ease = (value, from, to) => THREE.MathUtils.smoothstep(value, from, to)
const vector = (x=0,y=0,z=0) => new THREE.Vector3(x,y,z)
const groundY = .025
const scoutPalette={suit:0x233d43,thigh:0x2b484a,shell:0x176365,edge:0x438b83,
  strap:0xdba847,skin:0xc8a089,lens:0x91ead6}
const urbanPalette={suit:0x454952,thigh:0x2a2e37,shell:0x373b43,edge:0x757f8b,
  strap:0xb0b9be,skin:0xc49178,lens:0x9cddd7}
const spriteView={width:2.5,height:2.75,focus:1.12,rise:1.43,distance:3.38}
const jactonAtlasSpecs={hold:FROST_JACTON_HOLD,reactions:FROST_JACTON_REACTIONS,run:FROST_JACTON_RUN,
  reaper:FROST_JACTON_REAPER,paradox:FROST_JACTON_PARADOX,memento:FROST_JACTON_MEMENTO,cutOff:FROST_JACTON_CUT_OFF}
const jactonKnifeArt={url:'/images/playground/frost-training/jacton-signal-knife.webp',
  tileWidth:1052,tileHeight:204,columns:1,rows:1}
// These row views retain their original atlas identity for HD selection.
const openingSwordArt={...FROST_DIRECTIONAL_SKILLS,rows:1}
const openingSwordTransitionsArt={...FROST_DIRECTIONAL_SKILL_TRANSITIONS,rows:1}
const spriteFraming=mode=>mode==='ko'?1.5:1
const turnBlendDuration=90
const brakeEnterDuration=35
const brakeStepBlendDuration=24
const brakeExitDuration=60
const stopBlendDuration=100
const diagonalReleaseGrace=65
const skillHandoffDuration=88
const airHandoffDuration=60
const hiddenPoseBlendDuration=28
const strideBlendDuration=26
const startBlendDuration=48
const preparationBlendDuration=36
const recoveryBlendDuration=28
const reactionBlendDuration=40
const launchBlendDuration=38
const downRecoveryTime=145

function rng(seed) {
  return () => {
    seed = (Math.imul(1664525,seed)+1013904223)>>>0
    return seed/4294967296
  }
}

function mat(color, properties={}) {
  return new THREE.MeshStandardMaterial({ color, roughness:.83, ...properties })
}

function mesh(parent, geometry, material, x=0,y=0,z=0) {
  const item=new THREE.Mesh(geometry,material)
  item.position.set(x,y,z)
  parent.add(item)
  return item
}

function group(parent,x=0,y=0,z=0) {
  const item=new THREE.Group()
  item.position.set(x,y,z)
  parent.add(item)
  return item
}

function ground(parent,geometry,material,x=0,z=0,y=groundY) {
  const item=mesh(parent,geometry,material,x,y,z)
  item.rotation.x=-Math.PI/2
  return item
}

function scoutFabric() {
  const size=64, noise=rng(314)
  const pixels=new Uint8Array(size*size*4)
  for (let y=0;y<size;y++) for (let x=0;x<size;x++) {
    const yarn=(x%4<2?y:x)%4<2?10:0
    const shade=230+yarn+Math.floor(noise()*13)
    pixels.set([shade,shade,shade,255],(y*size+x)*4)
  }
  const texture=new THREE.DataTexture(pixels,size,size)
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping
  texture.repeat.set(3,3)
  texture.magFilter=THREE.LinearFilter
  texture.minFilter=THREE.LinearMipmapLinearFilter
  texture.generateMipmaps=true
  texture.colorSpace=THREE.SRGBColorSpace
  texture.needsUpdate=true
  return texture
}

function shadowTexture() {
  const size=32, pixels=new Uint8Array(size*size*4)
  for (let y=0;y<size;y++) for (let x=0;x<size;x++) {
    const distance=Math.hypot((x+.5)/size*2-1,(y+.5)/size*2-1)
    const alpha=1-ease(distance,.16,.98)
    pixels.set([255,255,255,Math.round(alpha*255)],(y*size+x)*4)
  }
  const texture=new THREE.DataTexture(pixels,size,size)
  texture.magFilter=THREE.LinearFilter
  texture.needsUpdate=true
  return texture
}

function buildYard(scene,signalStation) {
  const floor=new THREE.MeshBasicMaterial({color:signalStation?0x455b67:0x849aa6,toneMapped:false})
  ground(scene,new THREE.PlaneGeometry(180,180),floor,0,0,-.018)

  const grid=new THREE.GridHelper(bound*2,bound*2/gridSize,
    signalStation?0x6b8997:0x698591,signalStation?0x506b79:0x778f9c)
  grid.position.y=-.008
  scene.add(grid)

  // The square edge marks the arena boundary on the one-unit grid.
  const edge=new THREE.RingGeometry((bound-.075)*Math.SQRT2,bound*Math.SQRT2,4,1,Math.PI/4)
  const border=new THREE.MeshBasicMaterial({color:signalStation?0x886f4f:0x4e6875,toneMapped:false})
  ground(scene,edge,border,0,0,.001)

  const lowWall=.24
  const barrier=new THREE.BoxGeometry(bound*2,lowWall,.10)
  for(const side of [-1,1]) {
    mesh(scene,barrier,border,0,lowWall*.5,side*bound)
    mesh(scene,barrier,border,side*bound,lowWall*.5,0).rotation.y=Math.PI/2
  }

  const {x,z,width,depth,height}=platform
  const block=new THREE.BoxGeometry(width,height,depth)
  const concrete=new THREE.MeshBasicMaterial({color:signalStation?0x304653:0x526d79,toneMapped:false})
  const top=new THREE.MeshBasicMaterial({color:signalStation?0x7896a2:0x9cb4bd,toneMapped:false})
  const structure=mesh(scene,block,[concrete,concrete,top,concrete,concrete,concrete],x,height/2,z)
  structure.name='frost-training-platform'
  const topGrid=new THREE.GridHelper(width,width/gridSize,0x648f9b,0x7799a3)
  topGrid.name='frost-training-platform-grid'
  topGrid.scale.z=depth/width
  topGrid.position.set(x,height+.008,z)
  scene.add(topGrid)
  return {structure,platformMaterials:[concrete,top,topGrid.material]}
}

function buildSignalStation(scene) {
  const wall=0x263844, steel=0x415767, tunnel=0x0f1820
  const light=0xa8d8da, trim=0x7093a3, signal=0xe6ab69
  const surfaces=new Map()
  function box(color,x,y,z,width,height,depth) {
    if(!surfaces.has(color)) surfaces.set(color,[])
    surfaces.get(color).push([x,y,z,width,height,depth])
  }

  box(tunnel,0,2.5,-18,25,7,.7)
  box(wall,0,5.6,0,23,.5,24)
  box(steel,0,4.55,-10.45,7,.75,.74)
  box(trim,0,4.06,-10.01,5.85,.085,.12)
  for(const side of [-1,1]) {
    box(wall,side*10.85,2.62,0,.45,5.24,23)
    box(wall,side*6.9,2.62,-10.5,8.5,5.24,.48)
    box(steel,side*3.1,2.2,-10.48,.77,4.4,.75)
    box(steel,side*10.72,1.28,0,.18,.33,21)
    box(trim,side*10.59,1.52,0,.1,.065,21)
    box(signal,side*7,.012,-9.2,3.4,.04,.09)
    for(const x of [9.48,10.1]) box(steel,side*x,-.005,-1,.095,.17,22)
    for(let z=-10;z<=9;z+=.65) box(tunnel,side*9.8,-.025,z,1.16,.063,.16)
    for(const z of [-8,-4,0,4,8]) {
      box(steel,side*10.33,2.65,z,.57,5.3,.46)
      box(light,side*9.96,3.65,z,.16,.38,.14)
    }
  }
  for(const z of [-8,-4,0,4,8]) {
    box(steel,0,5.12,z,21,.28,.55)
    for(const x of [-5,5]) {
      box(tunnel,x,4.92,z,2.6,.18,.42)
      box(light,x,4.81,z,2.3,.08,.23)
    }
  }
  box(tunnel,4.05,2.77,-10.17,1.28,.57,.19)
  for(let i=0;i<3;i++) box(i===2?signal:trim,3.71+i*.34,2.77,-10.05,.22,.25,.12)

  // Batch static scenery so combat effects keep their existing render budget.
  const cube=new THREE.BoxGeometry(1,1,1)
  const pose=new THREE.Object3D()
  for(const [color,boxes] of surfaces) {
    const batch=new THREE.InstancedMesh(cube,new THREE.MeshBasicMaterial({color,toneMapped:false}),boxes.length)
    boxes.forEach(([x,y,z,width,height,depth],index)=>{
      pose.position.set(x,y,z)
      pose.scale.set(width,height,depth)
      pose.updateMatrix()
      batch.setMatrixAt(index,pose.matrix)
    })
    scene.add(batch)
  }
}

function makeGroundMarkers(scene,shared,color) {
  const shadow=ground(scene,shared.disk,new THREE.MeshBasicMaterial({map:shared.shadow,color:0x101a22,
    opacity:.53,transparent:true,depthWrite:false}),0,0,.046)
  shadow.scale.set(1.48,1.14,1)
  const badge=ground(scene,shared.fighterRing,new THREE.MeshBasicMaterial({color,transparent:true,opacity:.7,depthWrite:false}),0,0,.047)
  return {shadow,badge}
}

function makeScout(scene,palette,shared,rival,urban=false) {
  const root=group(scene), body=group(root)
  const fabric={map:shared.fabric,bumpMap:shared.fabric,bumpScale:.004,roughness:.91}
  const materials={
    suit:mat(palette.suit,fabric), thigh:mat(palette.thigh,fabric),
    shell:mat(palette.shell,urban?{...fabric,bumpScale:.0026,roughness:.81}:{metalness:.23,roughness:.57}),
    edge:mat(palette.edge,{metalness:.32,roughness:.49}),
    leather:mat(urban?0x22282f:0x18292c,{roughness:.88}), strap:mat(palette.strap,fabric),
    metal:mat(0x647b7e,{metalness:.47,roughness:.44}), skin:mat(palette.skin,{roughness:.71}),
    lens:mat(palette.lens,{metalness:.48,roughness:.27,emissive:palette.lens,emissiveIntensity:.27}),
  }
  const waist=group(body,0,1.00,0)
  const upper=group(waist,0,.128,0)
  const head=group(upper,0,.67,-.02)
  const hem=group(waist,rival?-.18:.18,.17,.11)
  if(urban) {
    buildFrostUrbanBody(waist,upper,hem,materials)
    buildFrostUrbanHead(head,materials)
  } else {
    buildFrostScoutBody(waist,upper,hem,materials,rival)
    buildFrostHead(head,materials,rival)
  }
  const {arms,legs}=urban?buildFrostUrbanLimbs(upper,waist,materials):buildFrostLimbs(upper,waist,materials,rival)
  const {shadow,badge}=makeGroundMarkers(scene,shared,palette.lens)
  return {root,body,waist,upper,head,hem,arms,legs,shadow,badge}
}

function stateProgress(unit,now) {
  const duration=unit.modeUntil-unit.modeSince
  return duration>0&&Number.isFinite(duration)?clamp((now-unit.modeSince)/duration,0,1):0
}

function poseBlade(fighter,elapsed,amount) {
  const {windup,duration}=FROST_RULES.skills.light
  const chamber=windup*.56
  const load=amount*ease(elapsed,0,chamber)*(1-ease(elapsed,chamber,windup))
  const cut=amount*ease(elapsed,chamber,windup)*(1-ease(elapsed,windup,duration-58))
  const follow=amount*ease(elapsed,windup,windup+45)*(1-ease(elapsed,windup+45,duration))
  const [guard,strike]=fighter.arms
  const [frontLeg,rearLeg]=fighter.legs

  fighter.body.position.x+=.04*load-.035*cut-.035*follow
  fighter.body.position.z+=.026*load-.057*cut-.031*follow
  fighter.waist.position.y-=.043*load+.053*cut+.021*follow
  fighter.waist.rotation.y+=-.17*load+.20*cut+.22*follow
  fighter.upper.rotation.x+=.065*load-.14*cut-.095*follow
  fighter.upper.rotation.y+=-.28*load+.24*cut+.39*follow
  fighter.upper.rotation.z+=-.062*load+.065*cut+.11*follow
  fighter.head.rotation.y+=.33*load-.34*cut-.43*follow

  strike.shoulder.rotation.x+=.37*load+1.65*cut+1.07*follow
  strike.shoulder.rotation.y+=-.30*load+.15*cut+.10*follow
  strike.shoulder.rotation.z+=.52*load-.31*cut-.69*follow
  strike.elbow.rotation.x+=-.49*load+.36*cut-.10*follow
  strike.glove.rotation.z=-.18*load+.11*cut+.20*follow
  guard.shoulder.rotation.x+=.52*load+.48*cut+.37*follow
  guard.elbow.rotation.x-=.20*load+.31*cut+.13*follow

  frontLeg.hip.rotation.x+=.02*load+.045*cut
  frontLeg.knee.rotation.x+=.08*load+.12*cut+.075*follow
  rearLeg.hip.rotation.x+=-.092*load+.110*cut+.08*follow
  rearLeg.knee.rotation.x+=.13*load+.045*cut
  fighter.hem.rotation.y+=-.16*load+.18*cut+.26*follow
}

function poseBurst(fighter,unit,elapsed,amount,event) {
  const {windup,packetInterval,packetDamage,duration}=FROST_RULES.skills.burst
  const chamber=windup*.69
  const packet=event?.action==='burst'&&event.at>=unit.modeSince+windup?event:null
  const releases=packet?(packet.finalHit?packet.hitIndex:packet.hits??1):packetDamage.length
  const lastRelease=windup+packetInterval*(releases-1)
  const load=amount*ease(elapsed,0,chamber)*(1-ease(elapsed,chamber,windup))
  const press=amount*ease(elapsed,chamber,windup)*(1-ease(elapsed,lastRelease+19,duration))
  const settle=amount*ease(elapsed,lastRelease+9,lastRelease+67)*(1-ease(elapsed,lastRelease+67,duration))
  const age=packet?unit.modeSince+elapsed-packet.at:elapsed-windup
  const recoil=amount*ease(age,0,10)*(1-ease(age,10,packetInterval))

  fighter.body.position.z+=.049*load-.069*press+.013*recoil
  fighter.waist.position.y-=.076*load+.035*press+.025*settle
  fighter.waist.rotation.y+=-.083*load+.12*press
  fighter.upper.rotation.x+=-.10*load-.17*press+.10*recoil+.055*settle
  fighter.upper.rotation.y+=-.19*load+.14*press-.12*recoil
  fighter.head.rotation.y+=.22*load-.19*press+.09*recoil

  for (const [index,arm] of fighter.arms.entries()) {
    const lead=index===1
    const side=lead?1:-1
    arm.shoulder.rotation.x+=.93*load+(lead?1.75:1.49)*press-.25*recoil+.20*settle
    arm.shoulder.rotation.y+=side*(.21*load+.09*press)
    arm.shoulder.rotation.z-=side*(.29*load+.23*press-.10*settle)
    arm.elbow.rotation.x+=-.60*load+(lead?.36:.22)*press-.22*recoil-.29*settle
    arm.glove.rotation.x=.19*load+.23*press-.13*recoil
  }
  fighter.legs[0].hip.rotation.x+=.07*load+.076*press
  fighter.legs[0].knee.rotation.x+=.19*load+.115*press
  fighter.legs[1].hip.rotation.x-=.04*load+.087*press
  fighter.legs[1].knee.rotation.x+=.15*load+.035*press
  fighter.hem.rotation.x+=.18*load-.14*press+.13*settle
}

const cleatPoint=vector()
function animateScout(fighter,unit,now,rival,reducedMotion,speed,lastPlayerEvent) {
  const p=stateProgress(unit,now),mode=unit.mode
  const down=mode==='down'||mode==='ko'||unit.freezePose==='down'&&mode==='frozen'
  const launching=mode==='launch'
  const burstFall=launching||unit.downFromLaunch
  const fallen=mode==='ko'||mode==='frozen'&&down?1:down?(burstFall?1:ease(p,0,.46))*(1-ease(p,.81,1)):launching?ease(p,0,.94):0
  const groundHeight=unit.groundY??0
  const elevation=unit.y??groundHeight
  const idle=reducedMotion?0:Math.sin(now*.005+(rival?.6:0))*.014
  const gait=!reducedMotion&&speed>.016?Math.sin(now*.016)*clamp(speed*7,0,.59):0
  const action=FROST_RULES.skills[mode]
  const impact=action?clamp(action.windup/action.duration,.12,.88):.49
  const push=p<impact?ease(p,0,impact):1-ease(p,impact,1)
  const tell=mode==='tell'?ease(p,0,1):mode==='charge'?1-ease(p,0,.3):0
  const cross=mode==='charge'?ease(p,0,.3)*(1-.25*ease(p,.5,1)):mode==='recover'?.75*(1-ease(p,0,.85)):0
  const slide=mode==='slide'?1-.49*ease(p,.62,1):0
  const frozen=mode==='frozen'?1:0
  const held=mode==='held'?ease(p,0,.29):0
  const hand=action&&mode!=='slide'&&mode!=='light'&&mode!=='burst'?push:0
  const flinch=mode==='hurt'?Math.sin(p*Math.PI):launching?1-ease(p,.14,.85):0
  const channel=mode==='ultimate'?ease(p,0,impact):0
  const forwardFall=burstFall||unit.fallBack?-1:1
  fighter.root.position.set(unit.x,elevation,unit.z)
  fighter.root.rotation.y=-unit.yaw
  fighter.body.rotation.set(-1.50*fallen*forwardFall,0,-.11*fallen)
  fighter.body.position.set(0,fallen*.10,fallen*.43*forwardFall)
  fighter.shadow.position.set(unit.x,groundHeight+.046,unit.z)
  fighter.shadow.material.opacity=lerp(.53,.26,clamp(elevation-groundHeight,0,1))
  fighter.badge.position.set(unit.x,groundHeight+.047,unit.z)
  fighter.badge.material.opacity=down?.26:launching?.45:frozen?.99:.62
  fighter.waist.position.y=1.0+idle-.18*slide-.139*tell-.035*frozen-.056*flinch-.115*channel-.065*held
  fighter.waist.rotation.y=.27*cross-.24*tell-.21*hand
  fighter.upper.rotation.set(-.105-.40*slide-.37*cross+.13*tell+.17*flinch-.25*held,
    -.41*hand+.26*cross,-.088+gait*.17+.16*flinch)
  fighter.head.rotation.x=.045+.17*slide-.064*hand+.18*held
  fighter.head.rotation.y=.06+.17*hand-.11*cross
  fighter.hem.rotation.set(.06+Math.abs(gait)*.32-.42*slide+.21*tell,0,0)
  for (const [index,arm] of fighter.arms.entries()) {
    const side=index===0?-1:1
    const rear=index===0?rival:false
    const gesture=mode==='freeze'||mode==='ultimate' ? hand : hand*(index===1?1:.07)
    const lead=side===1
    arm.shoulder.rotation.set(-.35+side*gait*.7-1.04*gesture-(lead?.79:.18)*cross+.44*tell+.45*slide+.23*channel+.77*held,
      side*(.11+.26*frozen),side*(.16+.30*tell+.32*frozen+.1*flinch+.62*channel))
    arm.elbow.rotation.x=-(.48+.28*tell+.57*frozen+.20*flinch+.34*held)+.33*gesture+.24*cross-(rear?.16:0)
    arm.glove.rotation.set(0,0,0)
  }
  for(const [i,leg] of fighter.legs.entries()) {
    const side=i===0?1:-1
    leg.hip.rotation.set(-.06+side*(.15+gait)-.33*slide+.30*tell-.16*cross,side*.13,side*(.065+.20*slide+.10*tell))
    leg.knee.rotation.x=.25+.35*slide+.34*tell+.20*frozen+Math.max(0,side*gait)*.43
  }
  // Rig space faces -Z; positive shoulder pitch travels toward the target.
  const elapsed=now-unit.modeSince, amount=reducedMotion?.58:1
  if(mode==='light') poseBlade(fighter,elapsed,amount)
  if(mode==='burst') poseBurst(fighter,unit,elapsed,amount,lastPlayerEvent)
  for(const {hip,knee,boot} of fighter.legs) boot.rotation.x=-knee.rotation.x*.64-hip.rotation.x*.60
  if(fallen<1) {
    // Preserve a supporting shoe even as the pelvis lowers into a crouch.
    fighter.root.updateMatrixWorld(true)
    const sole=Math.min(...fighter.legs.map(leg=>leg.boot.localToWorld(cleatPoint.set(0,-.063,-.11)).y))
    fighter.body.position.y+=clamp(elevation+.012-sole,-.27,.13)*(1-fallen)
  }
}

function createTrainingMarkers(scene) {
  const material=(color,opacity)=>new THREE.MeshBasicMaterial({
    color,opacity,transparent:true,depthWrite:false,side:THREE.DoubleSide,
  })
  const target=ground(scene,new THREE.RingGeometry(.87,1,42),material(0x78dbe4,.32),0,0,.058)
  const ring=new THREE.RingGeometry(.85,1,56)
  const down=ground(scene,ring,material(0xe2b76c,.76),0,0,.071)
  const hurt=ground(scene,ring,material(0xf7a168,.65),0,0,.066)
  const slideOrigin=ground(scene,new THREE.RingGeometry(.275,.320,32),material(0x5fadc3,.60),0,0,.064)
  slideOrigin.name='frost-slide-origin'
  const slideStop=ground(scene,new THREE.RingGeometry(.368,.417,40),material(0xfed4a0,.88),0,0,.067)
  slideStop.name='frost-slide-stop'
  const danger=group(scene)
  const plane=new THREE.PlaneGeometry(1,1)
  const lane=ground(danger,plane,material(0xe47155,.35),0,-.50,.042)
  const edge=material(0xffbb7d,.74)
  const arrow=material(0xffbc75,.71)
  for(const side of [-1,1]) {
    ground(danger,plane,edge,side*.5,-.50,.044).scale.set(.019,1,1)
    for(let i=1;i<=5;i++) {
      const trail=ground(danger,plane,arrow,side*.15,-i*.16,.046)
      trail.scale.set(.045,.12,1)
      trail.rotateZ(side*1.04)
    }
  }
  return {target,down,hurt,danger,lane,edge,arrow,slideOrigin,slideStop}
}

function updateTrainingMarkers(markers,state,now,reducedMotion,jactonColor) {
  const {target,down,hurt,danger,lane,edge,arrow,slideOrigin,slideStop}=markers
  const {player,rival,lastEvent}=state

  const path=player.mode==='slide'||player.mode==='slideCut'?state.slidePath:null
  slideOrigin.visible=Boolean(path)
  if(path) slideOrigin.position.set(path.startX,frostFloorAt(path.startX,path.startZ)+.064,path.startZ)
  slideStop.visible=Boolean(path&&state.slideStopped)
  if(slideStop.visible) slideStop.position.set(player.x,(player.groundY??0)+.067,player.z)

  target.visible=player.mode==='spike'
  if(target.visible) {
    const {targetX,targetZ}=player
    target.position.set(targetX,frostFloorAt(targetX,targetZ)+.058,targetZ)
    target.scale.setScalar(FROST_RULES.skills.spike.radius)
  }

  down.visible=rival.mode==='down'||rival.mode==='ko'
  if(down.visible) {
    down.position.set(rival.x,(rival.groundY??0)+.071,rival.z)
    down.scale.setScalar(.82)
  }

  const hurtAge=lastEvent?.type==='rivalHit'?now-lastEvent.at:Infinity
  hurt.visible=hurtAge>=0&&hurtAge<440
  if(hurt.visible) {
    hurt.position.set(lastEvent.x,.066,lastEvent.z)
    if(jactonColor) hurt.material.color.copy(jactonColor)
    else hurt.material.color.setHex(0xf7a168)
    hurt.material.opacity=(1-hurtAge/440)*.82
    hurt.scale.setScalar(reducedMotion?.69:.34+(hurtAge/440)*.85)
  }

  danger.visible=state.phase==='active'&&(rival.mode==='tell'||rival.mode==='charge')
  if(danger.visible) {
    const progress=stateProgress(rival,now),charge=rival.mode==='charge'
    const range=FROST_RULES.rival.chargeRange*(charge?1-progress:1)
    danger.position.set(rival.x,0,rival.z)
    danger.rotation.y=-rival.yaw
    const width=Math.min(1.20,Math.max(.78,FROST_RULES.rival.radius*3))
    danger.scale.set(width,1,Math.max(.12,range))
    if(jactonColor) {
      lane.material.color.copy(jactonColor)
      edge.color.copy(jactonColor)
      arrow.color.copy(jactonColor)
    } else {
      lane.material.color.setHex(0xe47155)
      edge.color.setHex(0xffbb7d)
      arrow.color.setHex(0xffbc75)
    }
    lane.material.opacity=charge?.75:reducedMotion?.46:.24+progress*.26
  }
}

function scoutRenderer(canvas,options) {
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,...options})
  renderer.toneMapping=THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure=1.05
  return renderer
}

function addYardLighting(scene) {
  scene.add(new THREE.HemisphereLight(0xb0e3ef,0x43504e,2.05))
  const sun=new THREE.DirectionalLight(0xffd8a3,2.1)
  sun.position.set(-7,9,4)
  scene.add(sun)
  const bounce=new THREE.DirectionalLight(0x87c9f5,2.45)
  bounce.position.set(6,5,-7)
  scene.add(bounce)
}

function scoutSurfaces() {
  return {fabric:scoutFabric(),disk:new THREE.PlaneGeometry(1,1),
    shadow:shadowTexture(),fighterRing:new THREE.RingGeometry(.45,.474,42)}
}

function disposeScene(scene,renderer,atlasTextures=[]) {
  const geometries=new Set(),materials=new Set(),textures=new Set(atlasTextures)
  scene.traverse(item=>{
    if(item.geometry&&!item.isSprite) geometries.add(item.geometry)
    if(Array.isArray(item.material)) {
      for(const material of item.material) materials.add(material)
    } else if(item.material) materials.add(item.material)
    if(item.isSkinnedMesh) item.skeleton.dispose()
  })
  for(const geometry of geometries) geometry.dispose()
  for(const material of materials) {
    if(material.map) textures.add(material.map)
    if(material.bumpMap) textures.add(material.bumpMap)
    material.dispose()
  }
  for(const texture of textures) texture.dispose()
  renderer.dispose()
}

// The offline generator retains the earlier 3D character models.
export function createFrostSpriteBaker(canvas,{urban=false}={}) {
  const renderer=scoutRenderer(canvas,{alpha:true,preserveDrawingBuffer:true})
  const scene=new THREE.Scene()
  renderer.setSize(FROST_SPRITE_TILE_WIDTH,FROST_SPRITE_TILE_HEIGHT,false)
  addYardLighting(scene)
  const scout=makeScout(scene,urban?urbanPalette:scoutPalette,scoutSurfaces(),false,urban)
  scout.shadow.visible=scout.badge.visible=false
  const {width,height,focus,rise,distance}=spriteView
  const camera=new THREE.OrthographicCamera(-width/2,width/2,height/2,-height/2,.1,20)
  const burst=FROST_RULES.skills.burst
  return {
    render(mode,elapsed,heading) {
      const moving=mode==='walk'
      const unit={x:0,z:0,yaw:0,mode:moving?'ready':mode,modeSince:0,
        modeUntil:mode==='hurt'?FROST_RULES.player.hitStun:FROST_RULES.skills[mode]?.duration??Infinity}
      const hitIndex=clamp(1+Math.floor((elapsed-burst.windup)/burst.packetInterval),1,3)
      const event=mode==='burst'&&elapsed>=burst.windup
        ?{action:'burst',at:burst.windup+(hitIndex-1)*burst.packetInterval,hitIndex,hits:3,finalHit:hitIndex===3}
        :null
      camera.position.set(Math.sin(heading)*distance,focus+rise,Math.cos(heading)*distance)
      camera.lookAt(0,focus,0)
      camera.zoom=1/spriteFraming(mode)
      camera.updateProjectionMatrix()
      animateScout(scout,unit,elapsed,false,false,moving?.38:0,event)
      renderer.render(scene,camera)
    },
    dispose() { disposeScene(scene,renderer) },
  }
}

function makeSprite(scene) {
  const material=new THREE.SpriteMaterial({transparent:true,alphaTest:.04,toneMapped:false})
  const sprite=new THREE.Sprite(material)
  sprite.visible=false
  scene.add(sprite)
  return sprite
}

function makeJactonAttackKnife(scene) {
  // The flipped illustration puts the middle of the handle 20% from the left edge.
  const geometry=new THREE.PlaneGeometry(1,jactonKnifeArt.tileHeight/jactonKnifeArt.tileWidth).translate(.3,0,0)
  const material=new THREE.MeshBasicMaterial({transparent:true,alphaTest:.04,depthWrite:false,toneMapped:false})
  const knife=mesh(scene,geometry,material)
  knife.renderOrder=5
  knife.visible=false
  return knife
}

const jactonArmorColors={crimson:new THREE.Color(0xff465e),violet:new THREE.Color(0xb075ff)}

function enablePoseBlend(sprite,armorOutline=false) {
  const uniforms = {
    frostPreviousMap:{value:null},
    frostPreviousTransform:{value:new THREE.Matrix3()},
    frostPoseMix:{value:1},
  }
  if(armorOutline) {
    uniforms.frostArmorFlash={value:0}
    uniforms.frostArmorColor={value:jactonArmorColors.violet}
    uniforms.frostArmorScale={value:new THREE.Vector2(1,1)}
  }
  sprite.material.customProgramCacheKey=()=>armorOutline?'frost-pose-armor':'frost-pose'
  sprite.material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms)
    shader.vertexShader=shader.vertexShader
      .replace('#include <uv_pars_vertex>', `#include <uv_pars_vertex>
        uniform mat3 frostPreviousTransform;
        varying vec2 vFrostPreviousUv;`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        vFrostPreviousUv = (frostPreviousTransform * vec3(uv, 1.0)).xy;`)
    // Mix both poses before drawing so overlapping opaque pixels never reveal the arena.
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <map_pars_fragment>', `#include <map_pars_fragment>
        uniform sampler2D frostPreviousMap;
        uniform float frostPoseMix;
        varying vec2 vFrostPreviousUv;
        ${armorOutline?`
          uniform float frostArmorFlash;
          uniform vec3 frostArmorColor;
          uniform vec2 frostArmorScale;
          float frostArmorEdge(sampler2D atlas, vec2 uv, float pixelScale) {
            vec2 stepUv = (3.5 * pixelScale) / vec2(textureSize(atlas, 0));
            float horizontal = max(texture2D(atlas, uv + vec2(stepUv.x, 0.0)).a,
              texture2D(atlas, uv - vec2(stepUv.x, 0.0)).a);
            float vertical = max(texture2D(atlas, uv + vec2(0.0, stepUv.y)).a,
              texture2D(atlas, uv - vec2(0.0, stepUv.y)).a);
            return max(horizontal, vertical);
          }
        `:''}`)
      .replace('#include <map_fragment>', `
        #ifdef USE_MAP
          vec4 pose = texture2D(map, vMapUv);
          if (frostPoseMix < 1.0) {
            vec4 previousPose = texture2D(frostPreviousMap, vFrostPreviousUv);
            float currentWeight = pose.a * frostPoseMix;
            float previousWeight = previousPose.a * (1.0 - frostPoseMix);
            float alpha = currentWeight + previousWeight;
            vec3 color = (pose.rgb * currentWeight + previousPose.rgb * previousWeight) / max(alpha, 0.0001);
            pose = vec4(color, alpha);
          }
          ${armorOutline?`
            if (frostArmorFlash > 0.0 && pose.a < 1.0) {
              float edge = frostArmorEdge(map, vMapUv, frostArmorScale.x);
              if (frostPoseMix < 1.0) {
                edge = mix(frostArmorEdge(frostPreviousMap, vFrostPreviousUv, frostArmorScale.y), edge, frostPoseMix);
              }
              float rim = (1.0 - pose.a) * smoothstep(0.10, 0.78, edge) * frostArmorFlash;
              float alpha = pose.a + rim;
              vec3 tint = mix(frostArmorColor, vec3(1.0), edge * 0.30);
              pose = vec4((pose.rgb * pose.a + tint * rim) / max(alpha, 0.0001), alpha);
            }
          `:''}
          diffuseColor *= pose;
        #endif`)
  }
  return uniforms
}

async function loadIllustration(loader,illustration,retries) {
  const {url,tileWidth,tileHeight,columns,rows}=illustration
  try {
    const texture=await loader.loadAsync(retries?`${url}?retry=${retries}`:url)
    const {width,height}=texture.image
    if(width!==columns*tileWidth||height!==rows*tileHeight) {
      texture.dispose()
      return null
    }
    texture.colorSpace=THREE.SRGBColorSpace
    texture.minFilter=THREE.LinearFilter
    texture.generateMipmaps=false
    texture.matrixAutoUpdate=false
    return texture
  } catch {
    return null
  }
}

async function loadBitmapIllustration(loader,illustration,retries) {
  const {url,tileWidth,tileHeight,columns,rows}=illustration
  try {
    const bitmap=await loader.loadAsync(retries?`${url}?retry=${retries}`:url)
    if(bitmap.width!==columns*tileWidth||bitmap.height!==rows*tileHeight) {
      bitmap.close()
      return null
    }
    const texture=new THREE.Texture(bitmap)
    texture.flipY=false
    texture.colorSpace=THREE.SRGBColorSpace
    texture.minFilter=THREE.LinearFilter
    texture.generateMipmaps=false
    texture.matrixAutoUpdate=false
    texture.needsUpdate=true
    texture.addEventListener('dispose',()=>bitmap.close())
    return texture
  } catch {
    return null
  }
}

function baseFrame(atlases,mode,time,direction) {
  return {art:FROST_ILLUSTRATION,map:atlases.base,tile:frostIllustrationTile(frostIllustrationPose(mode,time),direction),glove:null}
}

function runFrame(atlases,time,side,moving) {
  if(side===FROST_FRONT_VIEW) {
    return {art:FROST_FRONT_MOVEMENT,map:atlases.frontMovement,tile:frostFrontMovementTile(time,moving),glove:null}
  }
  return {art:FROST_DIRECTIONAL_RUN,map:atlases.directionalRun,tile:frostDirectionalRunTile(time,side,moving),glove:null}
}

function brakeFrame(atlases,time,side) {
  if(side===FROST_FRONT_VIEW) {
    return {art:FROST_FRONT_MOVEMENT,map:atlases.frontMovement,tile:frostFrontMovementTile(time,false,true),glove:null}
  }
  return {art:FROST_DIRECTIONAL_BRAKE,map:atlases.directionalBrake,tile:frostDirectionalBrakeTile(time,side),glove:null}
}

function hiddenFrame(atlases,mode,time,duration,direction,side) {
  if(side&&atlases.angularHidden) {
    const tile=frostAngularHiddenTile(mode,time,duration,side)
    const hands=mode==='defrost'?{left:frostAngularDefrostGlove(tile)}:null
    return {art:FROST_ANGULAR_HIDDEN,map:atlases.angularHidden,tile,hands}
  }
  if(!atlases.hidden) return baseFrame(atlases,mode==='landing'?'hurt':'ready',time,direction)
  const tile=frostHiddenIllustrationTile(mode,time,duration)
  const hands=mode==='defrost'?{left:frostDefrostGlove(tile.column)}:null
  return {art:FROST_HIDDEN_ILLUSTRATION,map:atlases.hidden,tile,hands}
}

function castFrame(atlases,mode,time,burstEnd,held,hit,side,direction,skill) {
  const grab=mode==='grab'
  const artwork=mode==='slideCut'?'ultimate':mode
  side=skillView(atlases,mode,side)
  const frontMap=grab?atlases.frontGrab:atlases.frontSkills
  if(side===FROST_FRONT_VIEW) {
    const pose=grab?frostGrabIllustrationPose(time,held,hit,false,skill)
      :frostSkillIllustrationPose(artwork,time,burstEnd,false,skill)
    if(pose===null) return null
    const tile=frostFrontSkillTile(artwork,pose)
    const hands=mode==='slideCut'?frostFrontOpenHands(pose):null
    return {art:grab?FROST_FRONT_GRAB:FROST_FRONT_SKILLS,map:frontMap,tile,glove:frostFrontGlove(mode,pose),hands}
  }
  const openingSword=mode==='light'&&side&&atlases.openingSword
  const openingTransition=mode==='light'&&side&&atlases.openingSwordTransitions
  const keyArt=openingSword?openingSwordArt
    :side?(grab?FROST_DIRECTIONAL_GRAB:FROST_DIRECTIONAL_SKILLS):(grab?FROST_GRAB_ILLUSTRATION:FROST_SKILL_ILLUSTRATION)
  const keyMap=openingSword||(side?(grab?atlases.directionalGrab:atlases.directionalSkills):(grab?atlases.grab:atlases.skills))
  const transitionArt=openingTransition?openingSwordTransitionsArt
    :side?(grab?FROST_DIRECTIONAL_GRAB_TRANSITIONS:FROST_DIRECTIONAL_SKILL_TRANSITIONS)
    :(grab?FROST_GRAB_TRANSITIONS:FROST_SKILL_TRANSITIONS)
  const transitionMap=openingTransition||(side?(grab?atlases.directionalGrabTransitions:atlases.directionalSkillTransitions)
    :(grab?atlases.grabTransitions:atlases.skillTransitions))
  const pose=grab?frostGrabIllustrationPose(time,held,hit,Boolean(transitionMap),skill)
    :frostSkillIllustrationPose(artwork,time,burstEnd,Boolean(transitionMap),skill)
  if(pose===null) return null
  const tile=side?frostDirectionalSkillTile(artwork,pose,side)
    :grab?frostGrabIllustrationTile(pose):frostSkillIllustrationTile(artwork,pose,direction)
  const glove=side?frostDirectionalGlove(mode,pose,side)
    :grab?frostGrabIllustrationGlove(pose)
    :frostSkillIllustrationGlove(mode,pose,tile.diagonal)??frostIllustrationGlove(mode,tile.diagonal,tile.mirror)
  const hands=mode==='slideCut'?frostOpenHands(pose,side,tile.diagonal):null
  return {art:tile.transition?transitionArt:keyArt,map:tile.transition?transitionMap:keyMap,tile,glove,hands}
}

function setSpriteTileMatrix(matrix,frame) {
  const {column,row,mirror}=frame.tile
  const {columns,rows,tileWidth,tileHeight}=frame.art
  const width=columns*tileWidth, height=rows*tileHeight
  const x=(column*tileWidth+(mirror?tileWidth-.5:.5))/width
  const y=1-((row+1)*tileHeight-.5)/height
  matrix.setUvTransform(x,y,(mirror?-1:1)*(tileWidth-1)/width,(tileHeight-1)/height,0,0,0)
}

function applySpriteFrame(sprite,frame,map=frame.map) {
  sprite.material.map=map
  setSpriteTileMatrix(map.matrix,frame)
}

function atlasView(copies,texture) {
  if(!copies.has(texture)) {
    const view=texture.clone()
    view.needsUpdate=true
    copies.set(texture,view)
  }
  return copies.get(texture)
}

function spriteAnchor(output,point,old,mix,sprite,camera) {
  const anchor=point??old
  if(!anchor) return null
  const x=old?lerp(old[0],anchor[0],mix):anchor[0]
  const y=old?lerp(old[1],anchor[1],mix):anchor[1]
  return output.set((x-.5)*sprite.scale.x,(y-sprite.center.y)*sprite.scale.y,0)
    .applyQuaternion(camera.quaternion).add(sprite.position)
}

function sameSpritePose(first,second) {
  return first.map===second.map&&first.tile.row===second.tile.row&&first.tile.column===second.tile.column&&
    first.tile.mirror===second.tile.mirror
}

function hiddenMotion(mode) {
  return mode==='defrost'||mode==='drop'||mode==='landing'
}

function groundMotion(mode) {
  return mode==='ready'||mode==='walk'
}

function orientMotion(motion,heading,yaw,now) {
  const relative=heading-yaw
  const side=frostScreenView(Math.sin(relative),Math.cos(relative),motion.side)
  if(motion.side===undefined) {
    motion.fromSide=motion.side=side
    motion.turnedAt=now-turnBlendDuration
  } else if(side!==motion.side) {
    const visible=now-motion.turnedAt<turnBlendDuration*.5?motion.fromSide:motion.side
    motion.fromSide=visible
    motion.side=side
    motion.turnedAt=now
  }
  motion.mix=ease(now,motion.turnedAt,motion.turnedAt+turnBlendDuration)
  return motion
}

function movementView(atlases,side) {
  return (side===FROST_FRONT_VIEW?atlases?.frontMovement:atlases?.directionalRun)?side:0
}

function idleFrame(atlases,time,side,direction) {
  const view=movementView(atlases,side)
  return view?runFrame(atlases,time,view,false):baseFrame(atlases,'ready',time,direction)
}

function skillView(atlases,mode,side) {
  const grab=mode==='grab'
  if(side===FROST_FRONT_VIEW) return (grab?atlases?.frontGrab:atlases?.frontSkills)?side:0
  if(mode==='light'&&atlases?.openingSword) return side
  return (grab?atlases?.directionalGrab:atlases?.directionalSkills)?side:0
}

function holdOffset(side) {
  if(side===FROST_FRONT_VIEW) return .55
  return side?side*.31:-.73
}

function blendPose(directions,frame,mode,skill,time,burstEnd,held,now) {
  const previous=directions.pose
  const impact=mode==='grab'&&held?skill?.impact:skill?.windup
  const releaseEnd=mode==='burst'?burstEnd:impact+24
  const releasing=time>=impact&&(time<=releaseEnd||(previous?.mode===mode&&previous.time<impact))
  if(!previous || releasing || hiddenMotion(mode)) {
    directions.motionBlend=null
    return null
  }

  let blend=directions.motionBlend
  if(!sameSpritePose(previous.frame,frame)) {
    let duration=0
    if(mode==='walk') duration=previous.mode==='walk'?strideBlendDuration:startBlendDuration
    else if(frame.airborne||previous.frame.airborne) duration=launchBlendDuration
    else if(frame.reaction||(previous.frame.reaction&&mode==='ready')) duration=reactionBlendDuration
    else if(mode==='ready'&&previous.skill) duration=recoveryBlendDuration
    else if(skill) {
      const preparing=time<impact
      duration=Math.min(preparing?preparationBlendDuration:recoveryBlendDuration,(preparing?impact:skill.duration)-time)
    }
    // A very short recovery tile should read as its own pose without carrying the old outline to the next action.
    const lead=Math.min(10,(now-previous.at)*.5)
    const source=previous.visibleFrame
    blend=duration>=16&&!sameSpritePose(source,frame)?{frame:source,mode,at:now-lead,duration}:null
  }

  directions.motionBlend=blend?.mode===mode&&now<blend.at+blend.duration?blend:null
  return directions.motionBlend
}

function animateSprite(sprite,poseBlend,state,camera,now,speed,reducedMotion,depth,atlases,directions,anchors,previewSword,mouseSword,defeatElapsed,readyMotion,resolvePose) {
  const {player:unit,lastPlayerEvent:event}=state
  const {skills}=FROST_RULES
  const moving=unit.mode==='ready'&&!unit.drop&&speed>.016
  const walking=moving&&!reducedMotion
  const descending=unit.mode==='ready'&&unit.drop&&!unit.drop.defrost
  const mode=previewSword?'light':walking?'walk':descending?'drop':unit.mode
  const skill=previewSword?skills.light:unit.skill??skills[mode]
  let time=previewSword?0:walking?now:now-(descending?unit.drop.at:unit.modeSince)
  if(mode==='slide'&&state.slidePath?.straight&&time>skill.windup) {
    const arrival=state.slidePath.endsAt-unit.modeSince
    time=time<arrival
      ?lerp(skill.windup,FROST_SLIDE_SETTLE_TIME,(time-skill.windup)/(arrival-skill.windup))
      :lerp(FROST_SLIDE_SETTLE_TIME,skill.duration,(time-arrival)/(skill.duration-arrival))
  }
  const fromCamera=Math.atan2(camera.position.x-unit.x,camera.position.z-unit.z)
  const direction=fromCamera+unit.yaw
  const rising=mode==='down'&&!reducedMotion&&unit.modeUntil-now<downRecoveryTime
  const recoveryMap=rising?atlases.reactionRecovery:null
  const reactionMode=mode==='ko'?frostDefeatPose(defeatElapsed,reducedMotion)
    :mode==='launch'||mode==='mementoHeld'?'knockback':rising&&!recoveryMap?'hurt':mode
  const lastReaction=directions.reaction?.hit===unit.hitsTaken?directions.reaction:null
  const reaction=frostReactionIllustrationTile(reactionMode,fromCamera+(unit.reactionYaw??unit.yaw),lastReaction?.row)
  directions.reaction=reaction?{hit:unit.hitsTaken,row:reaction.row}:null
  const cast=directions.cast?.mode===mode?directions.cast:null
  const runSide=moving&&!previewSword?movementView(atlases,directions.runSide):0
  const held=Boolean(state.grab)
  let frame,other=null,mix=1,burstEnd
  if(reaction) {
    const airborne=frostJactonMementoVictimTile(unit,state.rival.mode,reaction,now)
      ??frostAirborneReactionTile(unit,now,reaction.row)
    if(airborne) {
      frame={art:FROST_AIRBORNE_REACTION_ILLUSTRATION,map:atlases.airborne,tile:airborne,glove:null,reaction:true,airborne:true}
    } else {
      frame=recoveryMap
        ?{art:FROST_REACTION_RECOVERY_ILLUSTRATION,map:recoveryMap,tile:{column:reaction.row,row:0,mirror:false},glove:null,reaction:true}
        :{art:FROST_REACTION_ILLUSTRATION,map:atlases.reactions,tile:reaction,glove:null,reaction:true}
    }
  } else if(hiddenMotion(mode)) {
    const duration=skill?.duration??300
    const view=directions.hidden
    frame=hiddenFrame(atlases,mode,time,duration,direction,view?.side)
    if(view&&!reducedMotion&&view.fromSide!==view.side&&view.mix<1) {
      mix=view.mix
      other=hiddenFrame(atlases,mode,time,duration,direction,view.fromSide)
    }
  } else if(runSide) {
    frame=runFrame(atlases,now-directions.runSince,runSide,walking)
  } else if(skill) {
    if(mode==='burst') {
      const {windup,packetInterval}=skill
      const packet=event?.action==='burst'&&event.at>=unit.modeSince+windup?event:null
      const releases=packet?(packet.finalHit?packet.hitIndex:packet.hits??1):skill.packetDamage.length
      burstEnd=windup+packetInterval*(releases-1)
    }
    const hit=event?.type==='grabImpact'&&event.at>=unit.modeSince
    const rearHeading=cast?.rearHeading??direction
    // Only the pictured windup jumps ahead. Camera anchors follow that frame, while gameplay and effects keep real time.
    const poseTime=mode==='light'&&(previewSword||mouseSword)?Math.max(time,skill.windup*.75):time
    const side=cast?.side??0
    frame=castFrame(atlases,mode,poseTime,burstEnd,held,hit,side,rearHeading,skill)??idleFrame(atlases,time,side,rearHeading)
    if(cast&&!reducedMotion&&cast.fromSide!==side&&cast.mix<1) {
      mix=cast.mix
      other=castFrame(atlases,mode,poseTime,burstEnd,held,hit,cast.fromSide,rearHeading,skill)??idleFrame(atlases,time,cast.fromSide,rearHeading)
    }
  } else {
    const stance=mode==='ready'?directions.stance:null
    frame=stance?idleFrame(atlases,time,stance.side,direction):baseFrame(atlases,mode,time,direction)
    const stop=directions.stop
    if(stop&&mode==='ready'&&!reducedMotion) {
      const elapsed=now-stop.at
      const previousSide=movementView(atlases,stop.side)
      if(previousSide&&(previousSide===FROST_FRONT_VIEW||atlases.directionalBrake)) {
        const brake=brakeFrame(atlases,elapsed,stop.side)
        // All stop drawings share the world-position anchor with the last stride.
        if(elapsed<FROST_DIRECTIONAL_BRAKE_DURATION) {
          frame=brake
          if(elapsed<brakeEnterDuration) {
            other=runFrame(atlases,stop.gait,stop.side,true)
            mix=ease(elapsed,0,brakeEnterDuration)
          } else if(elapsed>=FROST_DIRECTIONAL_BRAKE_STEP_TIME&&elapsed<FROST_DIRECTIONAL_BRAKE_STEP_TIME+brakeStepBlendDuration) {
            other=brakeFrame(atlases,0,stop.side)
            mix=ease(elapsed,FROST_DIRECTIONAL_BRAKE_STEP_TIME,FROST_DIRECTIONAL_BRAKE_STEP_TIME+brakeStepBlendDuration)
          }
        } else {
          other=brake
          mix=ease(elapsed,FROST_DIRECTIONAL_BRAKE_DURATION,FROST_DIRECTIONAL_BRAKE_DURATION+brakeExitDuration)
        }
      } else {
        other=previousSide?runFrame(atlases,stop.gait,previousSide,true):baseFrame(atlases,'walk',stop.gait,direction)
        mix=ease(elapsed,0,stopBlendDuration)
      }
    } else if(stance&&!reducedMotion&&stance.fromSide!==stance.side&&stance.mix<1) {
      other=idleFrame(atlases,time,stance.fromSide,direction)
      mix=stance.mix
    }
  }

  const previous=directions.pose
  const cancelledDefrost=previous?.mode==='defrost'&&Object.hasOwn(skills,mode)
  if(cancelledDefrost&&!reducedMotion&&previous.frame.hands?.left) {
    directions.defrostExit={point:previous.frame.hands.left,progress:previous.defrostProgress,yaw:previous.yaw,at:now}
  }
  const inHandoff=directions.handoff
  const landingContinues=inHandoff?.fromLanding&&groundMotion(previous?.mode)&&groundMotion(mode)&&
    now<inHandoff.at+inHandoff.duration
  if(previous?.mode!==mode&&!landingContinues) {
    const fromLanding=previous?.mode==='landing'&&groundMotion(mode)
    const edgeTransition=(mode==='drop'&&groundMotion(previous?.mode))||fromLanding
    const connects=previous&&!reaction&&!cancelledDefrost&&(previous.mode==='defrost'||mode==='defrost'||mode==='slideCut'||
      (previous.mode==='drop'&&mode==='landing')||edgeTransition)
    directions.handoff=connects&&!reducedMotion&&!previewSword?{
      frame:previous.visibleFrame,at:now,duration:edgeTransition?airHandoffDuration:skillHandoffDuration,
      fromLanding,
    }:null
  } else if(hiddenMotion(mode)&&!other&&!reducedMotion&&!directions.handoff&&
    !sameSpritePose(previous.frame,frame)) {
    directions.handoff={frame:previous.visibleFrame,at:now,duration:hiddenPoseBlendDuration}
  }
  const handoff=directions.handoff
  if(handoff&&!reducedMotion&&now<handoff.at+handoff.duration) {
    other=handoff.frame
    mix=ease(now,handoff.at,handoff.at+handoff.duration)
  } else directions.handoff=null
  if(!reducedMotion&&!other&&!previewSword&&!cancelledDefrost) {
    const blend=blendPose(directions,frame,mode,skill,time,burstEnd,held,now)
    if(blend) {
      other=blend.frame
      mix=ease(now,blend.at,blend.at+blend.duration)
    }
  } else directions.motionBlend=null
  const defrostProgress=mode==='defrost'?time/(skill?.duration??FROST_RULES.hiddenSkills.defrost.duration):null
  // If another transition starts early, use the pose that was actually most visible.
  const visibleFrame=other&&mix<.5?other:frame
  directions.pose={mode,frame,visibleFrame,skill,time,at:now,defrostProgress,
    yaw:mode==='defrost' ? directions.hidden?.heading??unit.yaw : unit.yaw}

  const {footY}=frame.art
  // Pick the texture at cast start so an HD download cannot change resolution mid-pose.
  if(directions.motionPoseSince!==unit.modeSince || previous?.mode!==mode) {
    directions.motionPoseSince=unit.modeSince
    directions.motionArtwork=readyMotion
  }
  const motion=readyMotion===directions.motionArtwork?readyMotion:null
  const display=resolvePose(frame,motion)
  applySpriteFrame(sprite,display)
  const fading=other&&mix<1
  poseBlend.frostPoseMix.value=fading?mix:1
  poseBlend.frostPreviousMap.value=display.map
  if(fading) {
    const previousDisplay=resolvePose(other,motion)
    poseBlend.frostPreviousMap.value=previousDisplay.map
    setSpriteTileMatrix(poseBlend.frostPreviousTransform.value,previousDisplay)
  }

  // Anchor the visible foot point and use the model's torso perspective scale.
  const elevation=frostDefeatElevation(unit,defeatElapsed,reducedMotion)
  sprite.position.set(unit.x,elevation,unit.z)
  const footDepth=depth.copy(sprite.position).applyMatrix4(camera.matrixWorldInverse).z
  const torsoDepth=depth.set(unit.x,elevation+spriteView.focus,unit.z).applyMatrix4(camera.matrixWorldInverse).z
  const scale=footDepth/torsoDepth
  const {width,height}=spriteView
  sprite.center.set(.5,footY)
  sprite.scale.set(width*scale,height*scale,1)

  // Convert the painted glove to a point on the same camera-facing plane.
  const old=fading?other:null
  anchors.left=spriteAnchor(anchors.leftPoint,frame.hands?.left,old?.hands?.left,mix,sprite,camera)
  anchors.right=spriteAnchor(anchors.rightPoint,frame.hands?.right,old?.hands?.right,mix,sprite,camera)
  anchors.heldCollar=mode==='mementoHeld'?spriteAnchor(anchors.heldCollarPoint,
    frostJactonMementoVictimCollar(frame.tile),
    old?.art===FROST_AIRBORNE_REACTION_ILLUSTRATION?frostJactonMementoVictimCollar(old.tile):null,mix,sprite,camera):null
  const exit=directions.defrostExit
  if(exit&&!reducedMotion&&mode!=='defrost'&&now<exit.at+skillHandoffDuration) {
    anchors.defrostExit={progress:exit.progress,yaw:exit.yaw,opacity:1-ease(now,exit.at,exit.at+skillHandoffDuration),
      left:spriteAnchor(anchors.defrostExitPoint,exit.point,null,1,sprite,camera)}
  } else anchors.defrostExit=directions.defrostExit=null
  return spriteAnchor(depth,frame.glove,old?.glove,mix,sprite,camera)
}

function combatLook(state,yaw,runHeading) {
  const {player,rival}=state
  const skill=player.skill??FROST_RULES.skills[player.mode]
  const {range,halfAngle,sideReach}=skill
  const dx=rival.x-player.x,dz=rival.z-player.z
  const opponent=Math.atan2(dx,-dz)
  const distance=Math.hypot(dx,dz)
  if(rival.hp>0&&sideReach&&!frostArcMissReason(player,rival,skill)) return opponent
  if(rival.hp>0&&!sideReach&&distance<=range) {
    if(player.mode==='ultimate') return opponent
    const turn=Math.atan2(Math.sin(opponent-player.yaw),Math.cos(opponent-player.yaw))
    if(halfAngle&&Math.abs(turn)<=halfAngle) return opponent
  }
  if(player.mode==='ultimate'&&Number.isFinite(runHeading)) return runHeading
  return Number.isFinite(player.yaw)?player.yaw:yaw
}

const optionalIllustrations={
  grabTransitions:FROST_GRAB_TRANSITIONS,
  directionalRun:FROST_DIRECTIONAL_RUN,directionalSkills:FROST_DIRECTIONAL_SKILLS,directionalGrab:FROST_DIRECTIONAL_GRAB,
  directionalSkillTransitions:FROST_DIRECTIONAL_SKILL_TRANSITIONS,directionalGrabTransitions:FROST_DIRECTIONAL_GRAB_TRANSITIONS,
  directionalBrake:FROST_DIRECTIONAL_BRAKE,hidden:FROST_HIDDEN_ILLUSTRATION,reactionRecovery:FROST_REACTION_RECOVERY_ILLUSTRATION,
  frontMovement:FROST_FRONT_MOVEMENT,frontSkills:FROST_FRONT_SKILLS,frontGrab:FROST_FRONT_GRAB,angularHidden:FROST_ANGULAR_HIDDEN,
}
const playerIllustrations=[FROST_ILLUSTRATION,FROST_SKILL_ILLUSTRATION,FROST_SKILL_TRANSITIONS,FROST_GRAB_ILLUSTRATION,
  FROST_REACTION_ILLUSTRATION,FROST_AIRBORNE_REACTION_ILLUSTRATION,...Object.values(optionalIllustrations)]
const stateIllustrations=new Map()
for(const spec of [...playerIllustrations,...Object.values(jactonAtlasSpecs)]) {
  const art=frostHighStateAtlas(spec)
  if(art) stateIllustrations.set(spec.url,art)
}
const highStateTextureBudget=80*1024**2
const highMotionPackLimit=2
const backgroundUploadQuietMs=800
const drawingBufferQuietMs=360
const motionSlot=()=>({wanted:null,ready:new Map(),pending:new Map(),loading:false,failed:new Set()})

function activeJactonMotion(mode) {
  if(mode.startsWith('paradox')) return 'paradox'
  if(mode.startsWith('memento')) return 'memento'
  return mode==='cutOff'?'cutOff':null
}

export function createFrostScene(canvas,{onArtChange=()=>{},antialias=true,signalStation=false}={}) {
  const renderer=scoutRenderer(canvas,{powerPreference:'high-performance',antialias})
  const openingBitmapLoader=!antialias&&typeof globalThis.createImageBitmap==='function'
    ?new THREE.ImageBitmapLoader().setOptions({imageOrientation:'flipY',premultiplyAlpha:'none'}):null
  const preparedStandardTextures=new WeakSet()
  const textureUploader=createFrostTextureUploader(renderer,{recoverySpacingMs:()=>preparation?0:45})
  const resolution=createFrostRenderResolution()
  const drawingBuffer=createFrostDrawingBuffer(renderer,globalThis.CSS?.supports?.('object-view-box','inset(0)'))
  const openingUploads=createFrostOpeningUploadGate()
  const combatUploads=createFrostCombatUploadGuard()
  let viewportWidth=0,viewportHeight=0,viewportDpr=1,adaptiveResolution=false
  renderer.localClippingEnabled=true
  const scene=new THREE.Scene()
  scene.background=new THREE.Color(signalStation?0x253745:0xb4c6d1)
  scene.fog=new THREE.FogExp2(scene.background,signalStation?.026:.045)
  addYardLighting(scene)
  const camera=new THREE.PerspectiveCamera(49,1,.12,85)
  const ray=new THREE.Raycaster(), pointer=new THREE.Vector2(), floor=new THREE.Plane(vector(0,1,0),-1.10)
  const focus=vector(), forward=vector(), right=vector(), intersection=vector(), aimSample=vector()
  const cameraInverseRotation=new THREE.Quaternion(),localFeet=vector()
  const shared=scoutSurfaces()
  const {structure,platformMaterials}=buildYard(scene,signalStation)
  if(signalStation) buildSignalStation(scene)
  structure.updateMatrixWorld()
  const platformBounds=new THREE.Box3().setFromObject(structure)
  const sightRay=new THREE.Ray(),sightDirection=vector(),sightHit=vector()
  const playerSprite=makeSprite(scene), spriteDepth=vector(),grabHead=vector()
  const playerHands={left:null,right:null,leftPoint:vector(),rightPoint:vector(),defrostExitPoint:vector(),heldCollarPoint:vector()}
  const poseBlend=enablePoseBlend(playerSprite),textureCopies=new Map()
  const playerMarkers=makeGroundMarkers(scene,shared,0x9cddd7)
  const rival=makeScout(scene,{suit:0x3d3032,thigh:0x463b39,shell:0x985744,edge:0xac7659,
    strap:0xb69a66,skin:0xae856b,lens:0xe3bd79},shared,true)
  const jacton=makeSprite(scene), jactonBlend=makeSprite(scene)
  const jactonAttackBlend=enablePoseBlend(jacton,true)
  const jactonKnife=makeJactonAttackKnife(scene)
  jactonBlend.renderOrder=jacton.renderOrder-1
  jactonBlend.material.depthWrite=false
  const jactonLensGeometry=new THREE.PlaneGeometry(1,1)
  const jactonLenses=Array.from({length:3},()=>{
    const material=new THREE.MeshBasicMaterial({color:0xffca72,transparent:true,opacity:.94,depthWrite:false,toneMapped:false})
    const lens=mesh(scene,jactonLensGeometry,material)
    lens.visible=false
    lens.renderOrder=jacton.renderOrder+1
    return lens
  })
  const jactonDepth=vector(),towardCamera=vector(),jactonPalms=vector(),jactonGlove=vector()
  const heldPalmScreen=vector(),heldCollarScreen=vector()
  const markers=createTrainingMarkers(scene)
  const effects=createFrostEffects(scene)
  const effectsArt=effects.loadArt()
  let previous=null,playerSpeed=0,rivalSpeed=0
  let grabOffset=-.73
  let platformOpacity=1
  let atlases=null,loadingArt=null,disposed=false,failedLoads=0
  let jactonAtlases=null,loadingJacton=null,jactonRetries=0,jactonColumn,jactonRun=null
  let jactonMotionKey=null,jactonMotionArtwork=null
  let highArt=null,playerArtReady=false
  let preparation=null,preparationFrame=null,preparingMotion=false
  let backgroundResumeAt=0,resolutionResumeAt=0,resolutionChangePending=false
  const directions={runSide:0,runSince:0,lastRunAt:-Infinity,runHeading:0,cast:null,moving:false,stop:null,pose:null,handoff:null}
  function canSubmitCombatArt() {
    const now=performance.now()
    return Boolean(preparation)||(openingUploads.canSubmit(now)&&combatUploads.canSubmit(now))
  }
  const canSubmitBackground=()=>Boolean(preparation)||(canSubmitCombatArt()&&performance.now()>=backgroundResumeAt)

  function disposeHDAtlas(pack) {
    if(!pack) return
    for(const {map} of pack.sections??[pack]) {
      textureCopies.get(map)?.dispose()
      textureCopies.delete(map)
      map.dispose()
    }
  }

  async function loadHDAtlas(loader,art,stillCurrent,priority,canSubmit=canSubmitCombatArt) {
    const sections=frostHighAtlasSections(art)
    async function prepare(part) {
      const map=await loadIllustration(loader,part,0)
      if(map&&stillCurrent()&&await textureUploader.prepare(map,stillCurrent,{priority,canSubmit,deferBitmap:true})&&stillCurrent()) return map
      map?.dispose()
      return null
    }
    if(!sections.length) {
      const map=await prepare(art)
      return map?{art,map}:null
    }
    // Publish the whole pack together so rotating during a cast cannot switch its quality.
    const loaded=[]
    for(const section of sections) {
      const map=await prepare(section.art)
      if(!map) {
        disposeHDAtlas({sections:loaded})
        return null
      }
      loaded.push({...section,map})
    }
    return {art,sections:loaded}
  }

  function updateDrawingBuffer() {
    const ratio=resolution.pixelRatio(viewportWidth,viewportHeight,viewportDpr,adaptiveResolution)
    drawingBuffer.resize(viewportWidth,viewportHeight,ratio,adaptiveResolution)
  }

  async function loadHighPoses(group,specs) {
    const selection=highArt
    if(!selection||selection.started.has(group)) return
    selection.started.add(group)
    const loader=new THREE.TextureLoader()
    for(const spec of specs) {
      if(highArt!==selection) return
      const art=frostHighPoseAtlas(spec)
      if(!art) continue
      const pack=await loadHDAtlas(loader,art,()=>highArt===selection,0,canSubmitBackground)
      if(pack&&highArt===selection) {
        selection.poses.set(spec.url,pack)
        onArtChange()
      } else disposeHDAtlas(pack)
    }
  }

  async function loadHighState(selection,source,art) {
    selection.loadingState=true
    try {
      const pack=await loadHDAtlas(new THREE.TextureLoader(),art,()=>highArt===selection,1)
      if(!pack||highArt!==selection) {
        disposeHDAtlas(pack)
        selection.failedStates.add(source)
        return
      }
      const bytes=art.columns*art.tileWidth*art.rows*art.tileHeight*4
      // The map is ordered by last draw so recent transition poses stay resident.
      for(const [key,old] of selection.states) {
        if(selection.stateBytes+bytes<=highStateTextureBudget) break
        selection.stateBytes-=old.bytes
        selection.states.delete(key)
        disposeHDAtlas(old)
      }
      selection.states.set(source,{...pack,bytes})
      selection.stateBytes+=bytes
      onArtChange()
    } finally {
      selection.loadingState=false
    }
  }

  function resolveHighPose(frame,motion) {
    const selection=highArt
    if(!selection) return frame
    const source=frame.art.url
    const spec=stateIllustrations.get(source)
    let statePack
    if(spec?.sourceRows.includes(frame.tile.row)) {
      statePack=selection.states.get(source)
      if(statePack) {
        selection.states.delete(source)
        selection.states.set(source,statePack)
      } else if(frame.map&&playerArtReady&&!selection.loadingState&&!selection.failedStates.has(source)) {
        void loadHighState(selection,source,spec)
      }
    }
    return frostHighPoseFrame(frame,selection.poses,motion,statePack)
  }

  function touchHighMotion(slot,key) {
    const ready=slot.ready.get(key)
    if(!ready) return false
    slot.ready.delete(key)
    slot.ready.set(key,ready)
    return true
  }

  async function fetchHighMotion(selection,actor,key) {
    const slot=selection[actor]
    let cancelled=false
    const current=()=>{
      const prompt=preparation?.current
      const wanted=highArt===selection&&(slot.wanted===key||(prompt?.actor===actor&&prompt.key===key))
      if(!wanted) cancelled=true
      return wanted
    }
    const art=FROST_HIGH_MOTION_PACKS[key]
    const pack=await loadHDAtlas(new THREE.TextureLoader(),art,current,slot.wanted===key?2:1.5)
    if(pack&&current()) {
      if(slot.ready.size===highMotionPackLimit) {
        const oldest=slot.ready.keys().next().value
        disposeHDAtlas(slot.ready.get(oldest))
        slot.ready.delete(oldest)
      }
      slot.ready.set(key,pack)
      onArtChange()
    } else {
      disposeHDAtlas(pack)
      if(!cancelled&&highArt===selection&&slot.wanted===key) slot.failed.add(key)
    }
  }

  function ensureHighMotion(selection,actor,key) {
    const slot=selection[actor]
    if(touchHighMotion(slot,key)||slot.failed.has(key)) return
    if(!slot.pending.has(key)) {
      slot.pending.set(key,fetchHighMotion(selection,actor,key).finally(()=>slot.pending.delete(key)))
    }
    return slot.pending.get(key)
  }

  async function loadHighMotion(selection,actor) {
    const slot=selection[actor]
    if(slot.loading) return
    slot.loading=true
    try {
      while(highArt===selection&&slot.wanted&&!slot.ready.has(slot.wanted)&&!slot.failed.has(slot.wanted)) {
        await ensureHighMotion(selection,actor,slot.wanted)
      }
    } finally {
      slot.loading=false
    }
  }

  function requestHighMotion(actor,key) {
    const selection=highArt
    if(!selection||!playerArtReady||!Object.hasOwn(FROST_HIGH_MOTION_PACKS,key)) return
    const slot=selection[actor]
    if(slot.wanted===key) return
    slot.wanted=key
    if(!touchHighMotion(slot,key)) void loadHighMotion(selection,actor)
  }

  function cancelPreparationFrame() {
    if(preparationFrame!==null) cancelAnimationFrame(preparationFrame)
    preparationFrame=null
  }

  async function warmPreparation(selection,request) {
    preparingMotion=true
    request.selection=selection
    try {
      for(const pack of request.plan) {
        if(highArt!==selection||preparation!==request) break
        request.current=pack
        await ensureHighMotion(selection,pack.actor,pack.key)
      }
    } finally {
      request.current=null
      preparingMotion=false
      schedulePreparation()
    }
  }

  function schedulePreparation() {
    const request=preparation,selection=highArt
    if(!request?.plan.length||!selection||!playerArtReady||request.selection===selection||preparingMotion||preparationFrame!==null) return
    if(request.plan.some(({actor})=>actor==='jactonMotion')&&!jactonAtlases) return
    // Let the interactive preparation screen paint before starting optional HD uploads.
    preparationFrame=requestAnimationFrame(()=>{
      preparationFrame=requestAnimationFrame(()=>{
        preparationFrame=null
        if(preparation===request&&highArt===selection) void warmPreparation(selection,request)
      })
    })
  }

  function setPreparationDrill(drill,pattern) {
    if((preparation?.drill??null)===drill&&preparation?.pattern===pattern) return
    cancelPreparationFrame()
    if(preparation&&!drill) {
      const now=performance.now()
      openingUploads.start(now)
      backgroundResumeAt=now+backgroundUploadQuietMs
    } else if(drill) {
      openingUploads.reset()
      combatUploads.reset()
    }
    preparation=drill?{drill,pattern,plan:frostPreparationMotionPlan(drill,pattern),current:null,selection:null}:null
    if(preparation&&highArt) {
      highArt.playerMotion.wanted=null
      highArt.jactonMotion.wanted=null
    }
    schedulePreparation()
  }

  function startHighArt() {
    const selection=highArt
    if(!selection||!playerArtReady) return
    void loadHighPoses('player',playerIllustrations)
    if(jactonAtlases) void loadHighPoses('jacton',Object.values(jactonAtlasSpecs))
    void effects.setHighArt(true,texture=>textureUploader.prepare(texture,()=>highArt===selection,
      {preferBitmap:false,canSubmit:canSubmitBackground}))
    schedulePreparation()
  }

  function setHighArt(enabled) {
    if(enabled&&renderer.capabilities.maxTextureSize<3840) return
    if(enabled===Boolean(highArt)) return
    if(enabled) {
      highArt={poses:new Map(),started:new Set(),playerMotion:motionSlot(),jactonMotion:motionSlot(),
        states:new Map(),stateBytes:0,loadingState:false,failedStates:new Set()}
      startHighArt()
      return
    }
    const previous=highArt
    highArt=null
    cancelPreparationFrame()
    effects.setHighArt(false)
    for(const group of [previous.poses,previous.states,previous.playerMotion.ready,previous.jactonMotion.ready]) {
      for(const pack of group.values()) disposeHDAtlas(pack)
    }
    directions.motionArtwork=null
    jactonMotionArtwork=null
    onArtChange()
  }

  function prepareFirstDraw(objects) {
    const bounds=renderer.getScissor(new THREE.Vector4())
    const clipped=renderer.getScissorTest()
    const {x,y,z:width,w:height}=renderer.getViewport(new THREE.Vector4())
    const visibility=objects.map(({visible,frustumCulled})=>({visible,frustumCulled}))
    try {
      for(const object of objects) {
        object.visible=true
        object.frustumCulled=false
      }
      // Use the real canvas program variants and keep the preparation draw to one pixel.
      renderer.setScissor(Math.floor(x+width*.5),Math.floor(y+height*.33),1,1)
      renderer.setScissorTest(true)
      renderer.render(scene,camera)
    } finally {
      objects.forEach((object,index)=>Object.assign(object,visibility[index]))
      renderer.setScissor(bounds)
      renderer.setScissorTest(clipped)
    }
    renderer.render(scene,camera)
  }

  async function waitForPreparationDraw(context) {
    const sync=context.fenceSync(context.SYNC_GPU_COMMANDS_COMPLETE,0)
    if(!sync) return
    try {
      context.flush()
      for(let attempt=0;attempt<25 && !disposed && !context.isContextLost();attempt++) {
        if(context.clientWaitSync(sync,0,0)!==context.TIMEOUT_EXPIRED) return
        await new Promise(resolve=>setTimeout(resolve,12))
      }
    } finally {
      context.deleteSync(sync)
    }
  }

  async function loadAndWarmStandardAtlas(loader,art,retries) {
    if(!openingBitmapLoader) return loadIllustration(loader,art,retries)
    const texture=await loadBitmapIllustration(openingBitmapLoader,art,retries)??await loadIllustration(loader,art,retries)
    if(!texture) return null
    if(disposed) {
      texture.dispose()
      return null
    }
    try {
      if(!renderer.getContext().isContextLost()) {
        renderer.initTexture(texture)
        preparedStandardTextures.add(texture)
      }
    } catch {
      // A failed early transfer can still be retried by the normal renderer.
    }
    return texture
  }

  async function preparePlayerArt(art) {
    if(typeof renderer.compileAsync!=='function') return
    try {
      await effectsArt
      const context=renderer.getContext()
      if(disposed || context.isContextLost()) return
      const {textures,objects}=effects.preparationResources()
      await renderer.compileAsync(scene,camera)
      for(const texture of [...textures,...Object.values(art)]) {
        if(preparedStandardTextures.has(texture)) continue
        if(openingBitmapLoader&&(texture===art.directionalSkills||texture===art.directionalSkillTransitions)) continue
        // Give the loading screen a chance to paint between atlas uploads.
        await new Promise(resolve=>setTimeout(resolve,0))
        if(disposed || context.isContextLost()) return
        // Cold in-between poses would otherwise synchronously transfer on the first cast.
        if(texture===art.skillTransitions) {
          if(await textureUploader.prepare(texture,()=>!disposed)) continue
          if(disposed || context.isContextLost()) return
        }
        renderer.initTexture(texture)
      }
      prepareFirstDraw([...objects,playerSprite])
      await waitForPreparationDraw(context)
    } catch {
      // The normal draw can retry GPU preparation without rejecting valid sprite art.
    }
  }

  async function loadPlayerArt() {
    if(disposed) return false
    if(!loadingArt) {
      const loader=new THREE.TextureLoader()
      const coreArt=Promise.all([
        loadAndWarmStandardAtlas(loader,FROST_ILLUSTRATION,failedLoads),
        loadAndWarmStandardAtlas(loader,FROST_SKILL_ILLUSTRATION,failedLoads),
        loadAndWarmStandardAtlas(loader,FROST_GRAB_ILLUSTRATION,failedLoads),
        loadAndWarmStandardAtlas(loader,FROST_REACTION_ILLUSTRATION,failedLoads),
        loadAndWarmStandardAtlas(loader,FROST_AIRBORNE_REACTION_ILLUSTRATION,failedLoads),
        loadAndWarmStandardAtlas(loader,FROST_SKILL_TRANSITIONS,failedLoads),
      ])
      const diagonalArt=openingBitmapLoader?Promise.all([
        loadAndWarmStandardAtlas(loader,{...openingSwordArt,url:'/images/playground/frost-training/louise-opening-sword.webp'},failedLoads),
        loadAndWarmStandardAtlas(loader,{...openingSwordTransitionsArt,url:'/images/playground/frost-training/louise-opening-sword-inbetweens.webp'},failedLoads),
      ]):null
      loadingArt=coreArt.then(async ([base,skills,grab,reactions,airborne,skillTransitions])=>{
        if(disposed||!base||!skills||!grab||!reactions||!airborne) {
          base?.dispose()
          skills?.dispose()
          grab?.dispose()
          reactions?.dispose()
          airborne?.dispose()
          skillTransitions?.dispose()
          if(diagonalArt) void diagonalArt.then(entries=>entries.forEach(texture=>texture?.dispose()))
          loadingArt=null
          failedLoads++
          return false
        }
        const art=atlases={base,skills,grab,reactions,airborne}
        if(skillTransitions) art.skillTransitions=skillTransitions
        playerSprite.material.map=base
        playerSprite.material.needsUpdate=true
        poseBlend.frostPreviousMap.value=base
        // Additional views keep loading in parallel with the initial GPU preparation.
        for(const [name,illustration] of Object.entries(optionalIllustrations)) {
          void loadIllustration(loader,illustration,failedLoads).then(texture=>{
            if(!texture) return
            if(disposed) texture.dispose()
            else art[name]=texture
          })
        }
        await preparePlayerArt(art)
        if(diagonalArt) {
          const [sword,transitions]=await diagonalArt
          if(disposed) {
            sword?.dispose()
            transitions?.dispose()
          } else {
            if(sword) art.openingSword=sword
            if(transitions) art.openingSwordTransitions=transitions
          }
        }
        if(!disposed) {
          playerArtReady=true
          startHighArt()
        }
        return !disposed
      })
    }
    return (await loadingArt)&&!disposed
  }

  async function loadJactonArt() {
    if(disposed) return false
    if(!loadingJacton) {
      const loader=new THREE.TextureLoader()
      const attacks=['reaper','paradox','memento'].map(key=>[key,loadIllustration(loader,jactonAtlasSpecs[key],jactonRetries)])
      const knifeArt=loadIllustration(loader,jactonKnifeArt,jactonRetries)
      loadingJacton=Promise.all([
        loadIllustration(loader,FROST_JACTON_HOLD,jactonRetries),
        loadAndWarmStandardAtlas(loader,FROST_JACTON_REACTIONS,jactonRetries),
        loadIllustration(loader,FROST_JACTON_RUN,jactonRetries),
        loadIllustration(loader,FROST_JACTON_CUT_OFF,jactonRetries),
      ]).then(([hold,reactions,run,cutOff])=>{
        if(disposed||!hold||!reactions) {
          hold?.dispose()
          reactions?.dispose()
          run?.dispose()
          cutOff?.dispose()
          for(const [,request] of attacks) void request.then(texture=>texture?.dispose())
          void knifeArt.then(texture=>texture?.dispose())
          loadingJacton=null
          jactonRetries++
          return false
        }
        const art=jactonAtlases={hold,reactions}
        if(run) art.run=run
        if(cutOff) art.cutOff=cutOff
        for(const [key,request] of attacks) void request.then(texture=>{
          if(!texture) return
          if(disposed) texture.dispose()
          else art[key]=texture
        })
        void knifeArt.then(texture=>{
          if(!texture) return
          if(disposed) texture.dispose()
          else {
            texture.matrix.setUvTransform(1,0,-1,1,0,0,0)
            jactonKnife.material.map=texture
            jactonKnife.material.needsUpdate=true
          }
        })
        startHighArt()
        return true
      })
    }
    return (await loadingJacton)&&!disposed
  }

  function renderJacton(unit,time,grabbedLift,reducedMotion,showKnife,signalLevel) {
    const groundHeight=unit.groundY??0
    const elevation=(unit.y??groundHeight)+grabbedLift
    const bearing=Math.atan2(camera.position.x-unit.x,camera.position.z-unit.z)+unit.yaw
    const pose=frostJactonPose(unit,bearing,jactonColumn,showKnife)
    jactonColumn=pose.column
    const memento=jactonAtlases.memento||jactonAtlases.reaper
      ?frostJactonMementoFrames(unit,time,FROST_RULES.memento,reducedMotion,Boolean(jactonAtlases.memento)):null
    const attack=memento
      ??frostJactonParadoxFrames(unit,time,FROST_RULES.paradox,reducedMotion,Boolean(jactonAtlases.paradox))
      ??frostJactonReaperFrames(unit,time,FROST_RULES.reaper,reducedMotion)
      ??(jactonAtlases.cutOff&&frostJactonCutOffFrames(unit,time,FROST_RULES.cutOff,reducedMotion))
    const attackAtlas=attack?.atlas??'reaper'
    const actionPose=attack&&jactonAtlases[attackAtlas]?attack:null
    const stanceAtlas=pose.holding?'hold':'reactions'
    const runPose=jactonRun&&frostJactonRunFrames(jactonRun,time,reducedMotion,stanceAtlas)
    const motionPose=actionPose??(unit.mode==='chase'?runPose:null)
    const atlas=actionPose?attackAtlas:motionPose?.atlas??stanceAtlas
    const map=jactonAtlases[atlas]
    const art=jactonAtlasSpecs[atlas]
    const mix=!attack&&!motionPose&&pose.holding?frostJactonHoldMix(time,reducedMotion):0
    const tile={column:pose.column,row:motionPose?.row??(mix>0?1:pose.row),mirror:false}
    const fading=mix>0&&mix<1
    const frame={art,map,tile}
    const motionKey=activeJactonMotion(unit.mode)
    const readyMotion=highArt?.jactonMotion.ready.get(motionKey)
    if(jactonMotionKey!==motionKey) {
      jactonMotionKey=motionKey
      jactonMotionArtwork=readyMotion
    }
    const highMotion=readyMotion===jactonMotionArtwork?readyMotion:null
    const display=resolveHighPose(frame,highMotion)
    jacton.position.set(unit.x,elevation,unit.z)
    const footDepth=jactonDepth.copy(jacton.position).applyMatrix4(camera.matrixWorldInverse).z
    const torsoDepth=jactonDepth.set(unit.x,elevation+spriteView.focus,unit.z).applyMatrix4(camera.matrixWorldInverse).z
    const scale=footDepth/torsoDepth
    jacton.scale.set(spriteView.width*scale,spriteView.height*scale,1)
    jacton.center.set(.5,art.footY)
    applySpriteFrame(jacton,display)
    const enteringFromRun=actionPose&&runPose?.previousAtlas==='run'&&
      (actionPose.previousAtlas==='hold'||actionPose.previousRow<0)
    const previousAtlas=enteringFromRun?'run':motionPose?.previousAtlas??(motionPose?.previousRow<0?'hold':atlas)
    const previousRow=enteringFromRun?runPose.previousRow:Math.max(0,motionPose?.previousRow??0)
    jactonAttackBlend.frostPoseMix.value=motionPose?.mix??1
    jactonAttackBlend.frostArmorFlash.value=frostJactonArmorFlash(unit.cutOffArmorHit,time,reducedMotion)*.85
    const armorScale=jactonAttackBlend.frostArmorScale.value
    armorScale.set(display.art.tileWidth/art.tileWidth,1)
    if(motionPose&&motionPose.mix<1) {
      const previous={art:jactonAtlasSpecs[previousAtlas],map:jactonAtlases[previousAtlas],tile:{...tile,row:previousRow}}
      const previousDisplay=resolveHighPose(previous,highMotion)
      jactonAttackBlend.frostPreviousMap.value=previousDisplay.map
      setSpriteTileMatrix(jactonAttackBlend.frostPreviousTransform.value,previousDisplay)
      armorScale.y=previousDisplay.art.tileWidth/previous.art.tileWidth
    } else jactonAttackBlend.frostPreviousMap.value=display.map
    jacton.material.opacity=fading?mix:1
    jacton.material.depthWrite=!fading
    jacton.visible=true
    jactonBlend.visible=fading
    if(fading) {
      jactonBlend.position.copy(jacton.position)
      jactonBlend.scale.copy(jacton.scale)
      jactonBlend.center.copy(jacton.center)
      const idle=resolveHighPose({...frame,tile:{...tile,row:0}})
      applySpriteFrame(jactonBlend,idle,atlasView(textureCopies,idle.map))
      jactonBlend.material.opacity=(1-mix)*(1+.56*mix)
    }

    const grip=actionPose&&!memento&&frostJactonAttackGrip(atlas,pose.column,actionPose.row)
    jactonKnife.visible=Boolean(grip&&jactonKnife.material.map)
    if(grip) {
      const previous=frostJactonAttackGrip(previousAtlas,pose.column,previousRow)
      spriteAnchor(jactonGlove,grip.point,previous?.point,actionPose.mix,jacton,camera)
      towardCamera.set(0,0,1).applyQuaternion(camera.quaternion)
      jactonKnife.position.copy(jactonGlove).addScaledVector(towardCamera,-.005)
      jactonGlove.addScaledVector(towardCamera,.015)
      const angleDifference=previous?grip.angle-previous.angle:0
      const angle=grip.angle-(1-actionPose.mix)*Math.atan2(Math.sin(angleDifference),Math.cos(angleDifference))
      jactonKnife.quaternion.copy(camera.quaternion)
      jactonKnife.rotateZ(angle)
      jactonKnife.scale.setScalar(.53*scale*(pose.column%3===0?.77:1))
      jactonKnife.material.opacity=previous?1:actionPose.mix
    }

    rival.shadow.position.set(unit.x,groundHeight+.046,unit.z)
    rival.shadow.material.opacity=lerp(.53,.26,clamp(elevation-groundHeight,0,1))
    rival.badge.position.set(unit.x,groundHeight+.047,unit.z)
    rival.badge.material.opacity=pose.row>=2?.26:pose.row===1?.45:unit.mode==='frozen'?.99:.62

    const windows=!motionPose&&pose.row===0?frostJactonSignalWindows(pose.column,pose.holding,mix):null
    towardCamera.set(0,0,1).applyQuaternion(camera.quaternion)
    const spacingX=windows?(windows[2][0]-windows[0][0])*jacton.scale.x/2:0
    const spacingY=windows?(windows[0][1]-windows[2][1])*jacton.scale.y/2:0
    for(const [index,lens] of jactonLenses.entries()) {
      const window=windows?.[index]
      lens.visible=Boolean(window)
      if(!lens.visible) continue
      const [x,y]=window
      const lit=index<signalLevel
      lens.material.color.setHex(lit?0xffca72:0x312920)
      lens.material.opacity=lit?.96:.80
      spriteAnchor(lens.position,[x,1-y],null,1,jacton,camera)
      lens.position.addScaledVector(towardCamera,.012)
      lens.quaternion.copy(camera.quaternion)
      lens.rotateZ(Math.atan2(spacingY,spacingX))
      lens.scale.set(Math.hypot(spacingX,spacingY)*.77,.008*jacton.scale.y,1)
    }
    const palms=memento&&frostJactonMementoPalms(atlas,pose.column,actionPose?.row)
    return {
      head:frostJactonHead(pose.column,pose.row),
      glove:grip?jactonGlove:null,
      palms:palms?spriteAnchor(jactonPalms,palms,frostJactonMementoPalms(previousAtlas,pose.column,previousRow),actionPose.mix,jacton,camera):null,
    }
  }

  function alignMementoCollar(state,now,palms) {
    const {player:held,rival:carrier}=state
    const collar=playerHands.heldCollar
    if(!collar||!palms) return
    // Match the painted collar to the hands at the victim's own camera depth.
    // Only the drawn sprite shifts. A grounded foot and simulation stay on the original surface.
    const lifted=ease(now,held.modeSince,held.modeSince+112)
    const releasing=carrier.mode==='mementoSlam'
      ?ease(now-carrier.modeSince,0,FROST_RULES.memento.slamHitOffset):0
    heldCollarScreen.copy(collar).project(camera)
    heldPalmScreen.copy(palms).project(camera)
    heldPalmScreen.z=heldCollarScreen.z
    heldPalmScreen.unproject(camera).sub(collar).clampLength(0,.77)
    playerSprite.position.addScaledVector(heldPalmScreen,lifted*(1-releasing))
    const raisedFeet=Math.min(.09,Math.max(0,held.y-held.groundY))
    playerSprite.position.y=Math.max(playerSprite.position.y,held.groundY+raisedFeet)
  }

  function placeCamera(state,yaw,pitch,reducedMotion,defeatElapsed=FROST_DEFEAT_DISPLAY_DURATION) {
    const portrait=camera.aspect<1
    const origin=state.player
    const defeated=origin.mode==='ko'
    const launched=origin.mode==='launch'
    const launchWindup=origin.mode==='hurt'&&origin.reaction==='launch'
    const down=origin.mode==='down'
    const event=state.lastRivalEvent
    const slamAge=event?.action==='memento'&&event.stage==='slam'?state.now-event.at:Infinity
    const carried=origin.mode==='mementoHeld'
    const grabView=defeated||reducedMotion?0
      :carried?ease(state.now,origin.modeSince,origin.modeSince+150):1-ease(slamAge,0,190)
    let framing=0
    if(defeated) framing=reducedMotion?1:ease(defeatElapsed,65,310)
    else if(launchWindup) framing=.55*ease(state.now,origin.modeSince,origin.modeUntil)
    else if(launched) framing=.55+.45*ease(state.now-origin.modeSince,0,105)
    else if(down) {
      const entry=origin.downFromLaunch?1:ease(state.now-origin.modeSince,0,100)
      framing=reducedMotion?1:entry*ease(origin.modeUntil-state.now,0,downRecoveryTime)
    }
    const pullback=portrait&&defeated?clamp((.69/camera.aspect-1)*3.6,0,2.6)*framing:0
    const distance=(portrait?3.72:3.38)+pullback+grabView*1.04
    const height=portrait?2.71:2.55
    const offset=portrait?.63:.82
    const viewYaw=yaw-grabView*.99
    forward.set(Math.sin(viewYaw),0,-Math.cos(viewYaw))
    right.set(Math.cos(viewYaw),0,Math.sin(viewYaw))
    const baseY=frostDefeatElevation(origin,defeatElapsed,reducedMotion)
    // Follow part of the launch to show the gap above the floor, then catch up for contact.
    const follow=launched?lerp(.46,1,ease(state.now,origin.modeUntil-160,origin.modeUntil)):1
    const cameraY=lerp(origin.launchFromY??baseY,baseY,follow)
    camera.position.set(origin.x,cameraY+height,origin.z).addScaledVector(forward,-distance).addScaledVector(right,offset)
    // The center reticle sights the starter opponent's torso at the default
    // view angle. Camera offset and portrait framing keep that focus fixed.
    const lookAhead=4.70-grabView*1.50
    const sight=lookAhead+distance
    const viewingPitch=(pitch-.17)+Math.atan2(height-1.10,sight)
    focus.set(origin.x,cameraY+height-Math.tan(viewingPitch)*sight,origin.z).addScaledVector(forward,lookAhead)
    camera.lookAt(focus)
    if(framing>0) {
      // Low poses need room above the skills and footer. Aim and render use the same time-derived camera.
      localFeet.set(origin.x,baseY,origin.z).sub(camera.position)
        .applyQuaternion(cameraInverseRotation.copy(camera.quaternion).invert())
      if(portrait) {
        camera.rotateY(-Math.atan2(localFeet.x,-localFeet.z)*framing)
        localFeet.set(origin.x,baseY,origin.z).sub(camera.position)
          .applyQuaternion(cameraInverseRotation.copy(camera.quaternion).invert())
      }
      const feetY=portrait&&defeated?.36:.61
      const targetAngle=Math.atan((1-2*feetY)*Math.tan(THREE.MathUtils.degToRad(camera.fov*.5)))
      camera.rotateX((Math.atan2(localFeet.y,-localFeet.z)-targetAngle)*framing)
    }
    camera.updateMatrixWorld()
  }

  function aimAt(state,{yaw=state.player.yaw,pitch=.17,nx=0,ny=0,aimAtRival=false,forSlide=false,reducedMotion=false,defeatElapsed}={}) {
    placeCamera(state,yaw,pitch,reducedMotion,defeatElapsed)
    ray.setFromCamera(pointer.set(nx,ny),camera)
    const slope=-ray.ray.direction.y
    floor.constant=forSlide?0:-lerp(1.1,0,ease(slope,.35,.65))
    const point=slope>.05?ray.ray.intersectPlane(floor,intersection):null
    const obstacle=ray.intersectObject(structure,false)[0]
    if(aimAtRival||forSlide) {
      const target=state.rival
      const {origin,direction}=ray.ray
      const horizontal=direction.x**2+direction.z**2
      const depth=((target.x-origin.x)*direction.x+(target.z-origin.z)*direction.z)/Math.max(.001,horizontal)
      const sample=ray.ray.at(depth,aimSample)
      const feet=target.y??0
      const top=feet+(target.mode==='down'||target.freezePose==='down'?.56:1.9)
      // A reticle on the target projects to its feet for a ground strike or slide.
      if(depth>0&&depth<(obstacle?.distance??Infinity)&&sample.y>=feet-(forSlide?.08:0)&&sample.y<=top&&
        Math.hypot(sample.x-target.x,sample.z-target.z)<=FROST_RULES.rival.radius) {
        return {x:target.x,z:target.z,y:target.groundY??0}
      }
    }
    if(obstacle&&(!point||obstacle.distance<ray.ray.origin.distanceTo(point))) {
      return {x:obstacle.point.x,z:obstacle.point.z,y:platform.height}
    }
    const {x,z}=point??ray.ray.at(18,intersection)
    return forSlide?{x,z,y:0}:{x:clamp(x,-bound,bound),z:clamp(z,-bound,bound),y:0}
  }

  function updateDirections(state,yaw,ms,displayTime,pendingSwordYaw) {
    const {player,now}=state
    if(!previous||ms<0) {
      directions.runSide=0
      directions.lastRunAt=-Infinity
      directions.cast=null
      directions.moving=false
      directions.stop=null
      directions.pose=null
      directions.handoff=null
      directions.hidden=null
      directions.defrostExit=null
      directions.stance={heading:player.yaw}
    }
    if(player.mode==='ready'&&!player.drop&&ms>0) {
      const dx=player.x-previous.px,dz=player.z-previous.pz
      if(playerSpeed>.016) {
        const side=frostScreenView(dx*right.x+dz*right.z,dx*forward.x+dz*forward.z,directions.runSide)
        directions.stance.heading=Math.atan2(dx,-dz)
        if(side) {
          if(side!==directions.runSide||!directions.moving) directions.runSince=now
          directions.lastRunAt=now
          directions.runHeading=Math.atan2(dx,-dz)
        }
        // Two key-up events can reach separate renders after a diagonal run.
        if(side||now-directions.lastRunAt>=diagonalReleaseGrace) directions.runSide=side
        directions.moving=true
        directions.stop=null
      } else if(directions.moving) {
        const side=movementView(atlases,directions.runSide)
        directions.stop={at:now,side,gait:side?previous.displayTime-directions.runSince:previous.displayTime}
        directions.runSide=0
        directions.moving=false
      }
    } else if(player.mode!=='ready'||player.drop) {
      directions.runSide=0
      directions.moving=false
      directions.stop=null
    }
    if(directions.stop&&displayTime>=directions.stop.at+FROST_DIRECTIONAL_BRAKE_DURATION+brakeExitDuration) directions.stop=null

    const previewSword=Number.isFinite(pendingSwordYaw)
    const castMode=previewSword?'light':player.mode
    const castAt=previewSword?null:player.modeSince
    if(Object.hasOwn(FROST_RULES.skills,castMode)||castMode==='slideCut') {
      if(directions.cast?.mode!==castMode||directions.cast.at!==castAt) {
        const runHeading=now-directions.lastRunAt<180?directions.runHeading:undefined
        const heading=previewSword?pendingSwordYaw:combatLook(state,yaw,runHeading)
        const rearHeading=Math.atan2(camera.position.x-player.x,camera.position.z-player.z)+(previewSword?pendingSwordYaw:player.yaw)
        directions.cast={mode:castMode,at:castAt,heading,rearHeading}
        directions.stance.heading=heading
      }
    } else directions.cast=null
    const cast=directions.cast
    if(cast) orientMotion(cast,cast.heading,yaw,displayTime)

    const motion=player.mode==='ready'&&player.drop&&!player.drop.defrost?'drop':player.mode
    if(hiddenMotion(motion)) {
      const hidden=directions.hidden??={heading:motion==='defrost'?player.yaw:directions.stance.heading}
      orientMotion(hidden,hidden.heading,yaw,displayTime)
    } else directions.hidden=null
    if(player.mode==='ready'&&!player.drop) {
      const stance=directions.stance
      orientMotion(stance,stance.heading,yaw,displayTime)
    } else if(Number.isFinite(player.reactionYaw)) {
      directions.stance.heading=player.reactionYaw
    }
  }

  function platformOccludes(actor) {
    sightDirection.set(actor.x,(actor.y??0)+.68,actor.z).sub(camera.position)
    const distance=sightDirection.lengthSq()
    sightRay.set(camera.position,sightDirection.normalize())
    const hit=sightRay.intersectBox(platformBounds,sightHit)
    return Boolean(hit&&camera.position.distanceToSquared(hit)<distance)
  }

  function fadePlatform(state,ms,reducedMotion) {
    const blocked=platformOccludes(state.player)||(state.rival.hp>0&&platformOccludes(state.rival))
    const target=blocked?.16:1
    const blend=!previous||ms<0||reducedMotion?1:1-Math.exp(-ms/(blocked?48:95))
    platformOpacity=lerp(platformOpacity,target,blend)
    if(Math.abs(target-platformOpacity)<.01) platformOpacity=target
    const transparent=platformOpacity<1
    for(const material of platformMaterials) {
      material.opacity=platformOpacity
      if(material.transparent!==transparent) {
        material.transparent=transparent
        material.depthWrite=!transparent
        material.needsUpdate=true
      }
    }
  }

  return {
    loadPlayerArt,
    loadJactonArt,
    setPreparationDrill,
    setHighArt,
    resize(width,height,pixelRatio=1,adaptive=true) {
      if (!(width>0&&height>0)) return
      const sizeChanged=viewportWidth!==width||viewportHeight!==height
      if(sizeChanged||viewportDpr!==pixelRatio||adaptiveResolution!==adaptive) resolution.resetSamples()
      viewportWidth=width
      viewportHeight=height
      viewportDpr=pixelRatio
      adaptiveResolution=adaptive
      updateDrawingBuffer()
      resolutionChangePending=false
      camera.aspect=width/height
      camera.fov=camera.aspect<1?55:49
      camera.updateProjectionMatrix()
    },
    sampleFrame(frameInterval) {
      if(adaptiveResolution&&!resolutionChangePending) resolutionChangePending=resolution.sample(frameInterval)
    },
    resetFrameSamples:resolution.resetSamples,
    render(state,{yaw=state.player.yaw,pitch=.17,reducedMotion=false,pendingSwordYaw=null,mouseSword=false,defeatElapsed,rivalDefeatElapsed,
      rivalLook='scout',jactonHolding=false,jactonSignal=0}={}) {
      if(!preparation&&(state.player.mode!=='ready'||state.player.drop||activeJactonMotion(state.rival.mode)||state.rival.mode==='jactonTell')) {
        // Give the current action and its effect tail precedence over optional artwork.
        backgroundResumeAt=performance.now()+backgroundUploadQuietMs
      }
      placeCamera(state,yaw,pitch,reducedMotion,defeatElapsed)
      const ms=previous?state.now-previous.now:0
      let rivalDistance=0
      fadePlatform(state,ms,reducedMotion)
      if(ms>0) {
        playerSpeed=clamp(Math.hypot(state.player.x-previous.px,state.player.z-previous.pz)/ms*80,0,1)
        rivalDistance=Math.hypot(state.rival.x-previous.rx,state.rival.z-previous.rz)
        rivalSpeed=clamp(rivalDistance/ms*80,0,1)
      } else if(ms<0) playerSpeed=rivalSpeed=0
      const now=performance.now()
      if(!preparation&&state.phase==='active') {
        const rivalMode=state.rival.mode
        const active=state.player.mode!=='ready'||Boolean(state.player.drop)||playerSpeed>.016||
          Boolean(activeJactonMotion(rivalMode))||rivalMode.startsWith('reaper')||
          rivalMode==='tell'||rivalMode==='charge'||rivalMode==='jactonTell'
        if(active||Number.isFinite(pendingSwordYaw)) resolutionResumeAt=now+drawingBufferQuietMs
        if(highArt) {
          openingUploads.observe(now,active)
          combatUploads.observe(now,active)
        }
      } else if(!preparation&&highArt) {
        openingUploads.reset()
        combatUploads.reset()
      }
      // Apply the new raster after a quiet interval, including on browsers that need a resize.
      if(resolutionChangePending&&(preparation||state.phase!=='active'||now>=resolutionResumeAt)) {
        resolutionChangePending=false
        updateDrawingBuffer()
      }
      const displayTime=state.now+(rivalDefeatElapsed??0)
      const jactonColor=state.rival.kind==='jacton'
        ?jactonArmorColors[isFrostJactonEnraged(state.rival)?'crimson':'violet']:null
      const previewSword=Number.isFinite(pendingSwordYaw)
      updateDirections(state,yaw,ms,displayTime,previewSword?pendingSwordYaw:null)
      previous={now:state.now,displayTime,px:state.player.x,pz:state.player.z,rx:state.rival.x,rz:state.rival.z}
      const {grab}=state
      const grabCast=state.player.mode==='grab'?directions.cast:null
      const grabSide=skillView(atlases,'grab',grabCast?.side??0)
      const previousGrabSide=skillView(atlases,'grab',grabCast?.fromSide??0)
      const grabMix=reducedMotion?1:grabCast?.mix??1
      let rivalPose=state.rival
      let grabbedLift=0
      const desiredGrabOffset=lerp(holdOffset(previousGrabSide),holdOffset(grabSide),grabMix)
      grabOffset=grab?lerp(grabOffset,desiredGrabOffset,clamp(ms/62,0,1)):desiredGrabOffset
      if(grab) {
        // The camera-facing sprites need room to show both the left hand and collar.
        // The placement here stays separate from the actors' simulation coordinates.
        const grip=ease(displayTime,grab.caughtAt,grab.caughtAt+86)
        const recovery=grab.endAt-grab.impactAt
        const settleAt=grab.impactAt+Math.min(65,recovery*.48)
        const offset=grabOffset*grip*(1-ease(displayTime,settleAt,grab.endAt))
        const x=state.rival.x+right.x*offset,z=state.rival.z+right.z*offset
        rivalPose={...state.rival,x,z,yaw:Math.atan2(state.player.x-x,z-state.player.z)}
        grabbedLift=.14*grip*(1-ease(displayTime,grab.impactAt,grab.impactAt+Math.min(95,recovery)))
      }
      if(signalStation && state.phase==='win') {
        rivalPose={...rivalPose,mode:frostDefeatPose(rivalDefeatElapsed??Infinity,reducedMotion),
          y:frostDefeatElevation(rivalPose,rivalDefeatElapsed,reducedMotion)}
      }
      const showJacton=rivalLook==='jacton'&&Boolean(jactonAtlases)
      let jactonPose=null
      rival.root.visible=!showJacton
      if(showJacton) {
        requestHighMotion('jactonMotion',activeJactonMotion(state.rival.mode))
        jactonAttackBlend.frostArmorColor.value=jactonColor??jactonArmorColors.violet
        if(ms<0) {
          jactonColumn=undefined
          jactonRun=null
        } else if(ms>0&&jactonAtlases.run) jactonRun=frostJactonRunMotion(state.rival,jactonRun,displayTime,rivalDistance)
        jactonPose=renderJacton(rivalPose,displayTime,grabbedLift,reducedMotion,jactonHolding,jactonSignal)
      } else {
        jacton.visible=jactonBlend.visible=jactonKnife.visible=false
        for(const lens of jactonLenses) lens.visible=false
        jactonColumn=undefined
        jactonRun=null
        animateScout(rival,rivalPose,displayTime,true,reducedMotion,rivalSpeed)
        rival.root.position.y+=grabbedLift
      }
      playerSprite.visible=Boolean(atlases)
      playerMarkers.shadow.visible=playerMarkers.badge.visible=playerSprite.visible
      const playerGround=state.player.groundY??0
      playerMarkers.shadow.position.set(state.player.x,playerGround+.046,state.player.z)
      playerMarkers.badge.position.set(state.player.x,playerGround+.047,state.player.z)
      playerMarkers.badge.material.opacity=state.player.mode==='ko'?.26:.62
      const defeatTime=state.player.mode==='ko'?defeatElapsed:undefined
      const motionKey=state.player.mode==='slideCut'?'ultimate':state.player.mode
      requestHighMotion('playerMotion',motionKey)
      const glove=playerSprite.visible
        ?animateSprite(playerSprite,poseBlend,state,camera,displayTime+(defeatTime??0),playerSpeed,
          reducedMotion,spriteDepth,atlases,directions,playerHands,previewSword,mouseSword,defeatTime??Infinity,
          highArt?.playerMotion.ready.get(motionKey),resolveHighPose)
        :null
      if(playerSprite.visible) alignMementoCollar(state,displayTime,jactonPose?.palms)
      const head=grab||state.lastPlayerEvent?.type==='grabImpact'?(jactonPose
        ?spriteAnchor(grabHead,[jactonPose.head[0],1-jactonPose.head[1]],null,1,jacton,camera):rival.head.getWorldPosition(grabHead)):null
      if(head) head.y+=.08
      updateTrainingMarkers(markers,state,displayTime,reducedMotion,jactonColor)
      const grabHammerFacing=lerp(previousGrabSide>0?-1:1,grabSide>0?-1:1,grabMix)
      const louiseFacing=directions.cast?.heading??(state.player.mode==='defrost'?directions.hidden?.heading:state.player.yaw)
      effects.update(state,{now:displayTime,reducedMotion,glove,hands:playerSprite.visible?playerHands:null,
        head,camera,grabSide,grabHammerFacing,jactonGlove:jactonPose?.glove,mementoPalms:jactonPose?.palms,louiseFacing})
      renderer.render(scene,camera)
    },
    aimAt,
    dispose() {
      disposed=true
      setHighArt(false)
      textureUploader.dispose()
      effects.dispose()
      drawingBuffer.dispose()
      disposeScene(scene,renderer,[...Object.values(atlases??{}),...Object.values(jactonAtlases??{}),...textureCopies.values()])
    },
  }
}
