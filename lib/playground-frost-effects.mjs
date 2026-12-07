import * as THREE from 'three'
import { FROST_RULES, frostArcMissReason, frostFloorAt, isFrostJactonEnraged, sampleFrostSlide } from './playground-frost.mjs'
import { frostJactonArmorFlash } from './playground-frost-jacton-art.mjs'
import {
  applyLouiseEffectProfile,bindLouiseEffectProfiles,louiseProfileAtlases,louiseProfileAtlasSize,louiseProfileTiles,
  measureLouiseEffectProfile,prepareLouiseEffectMaterial,
} from './playground-frost-louise-effects-art.mjs'

const ATLAS_URL = '/images/playground/frost-training/ice-effects.webp'
const BLADE_ATLAS_URL = '/images/playground/frost-training/ice-blades-painted.webp'
const PAINTED_ICE_ATLAS_URL = '/images/playground/frost-training/jacton-ice-effects.webp'
const STORM_ICE_URL = '/images/playground/frost-training/permafrost-ice-field.webp'
const COLUMNS = 4
const ROWS = 2
const TILE_SIZE = 256
const bladeAtlasSize = {width:384,height:192,columns:2,rows:1}
const BLADE_GRIP_X = 50/bladeAtlasSize.width
const tiles = { blade:0,shot:1,fan:2,spike:3,trail:4,storm:5,hammer:6,fracture:7 }
const PAINTED_TILE_SIZE = 320
const paintedAtlasSize = {width:PAINTED_TILE_SIZE,height:PAINTED_TILE_SIZE,columns:COLUMNS,rows:ROWS}
const ENERGY_FALLBACK_TILE_SIZE = 48
const jactonTiles = { sweep:0,thrust:1,burst:2,spike:3,fissure:4,clasp:5,wave:6,wake:7 }
const jactonPalettes = {
  crimson: {
    url:'/images/playground/frost-training/jacton-crimson-effects.webp',
    fallbackTint:0xf36a81,
  },
  violet: {
    url:'/images/playground/frost-training/jacton-violet-effects.webp',
    fallbackTint:0xb385fc,
  },
}
const effectArtwork = {
  main:{url:ATLAS_URL,tiles:{width:TILE_SIZE,height:TILE_SIZE,columns:COLUMNS,rows:ROWS}},
  blades:{url:BLADE_ATLAS_URL,tiles:bladeAtlasSize},
  paintedIce:{url:PAINTED_ICE_ATLAS_URL,tiles:paintedAtlasSize,background:true},
  ...Object.fromEntries(Object.entries(jactonPalettes).map(([name,{url}])=>[name,{url,tiles:paintedAtlasSize,background:true}])),
  ...Object.fromEntries(Object.entries(louiseProfileAtlases).map(([name,url])=>[name,{url,profile:true}])),
  storm:{url:STORM_ICE_URL},
}
const { bound, platform, skills } = FROST_RULES
const profile = louiseProfileTiles
const { clamp,lerp,smoothstep } = THREE.MathUtils
const TAU = Math.PI * 2
const ICE = 0xc9f7ff
const VIOLET = 0xc4b3ff
const TRAIL_SEGMENTS = 12
const RAIL_HALF_WIDTH = .36
const SPIKE_CRACK_LEAD = 72
const SPIKE_LINGER = 365
const DRY_ICE_FIELD_HOLD = 85
const DRY_ICE_FIELD_END = 390
const STORM_SPREAD = 185
const STORM_ICE_HOLD = 1050
const STORM_ICE_LINGER = 1560
const STORM_SHARD_LINGER = 1260
const STORM_FLOOR_LIFT = .024
const HAMMER_LINGER = 420
const HAMMER_CAPS = [[46,22,57,96],[148,20,62,101]]
const SWORD_TRAIL_LINGER = 205
const SWORD_HIT_LINGER = 300

function timeFade(age, hold, end) {
  return 1 - smoothstep(age, hold, end)
}

// A small procedural atlas keeps cues visible if the painted detail texture cannot load.
function makeFallbackAtlas() {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  const size = 128
  canvas.width = COLUMNS * size
  canvas.height = ROWS * size
  const context = canvas.getContext('2d')
  if (!context) return null

  function crystal(points) {
    context.beginPath()
    points.forEach(([x,y], index) => index ? context.lineTo(x,y) : context.moveTo(x,y))
    context.closePath()
    context.fill()
    context.stroke()
  }

  function facet(x, y, width, height, rotation=0) {
    context.save()
    context.translate(x,y)
    context.rotate(rotation)
    crystal([[0,-height/2],[width/2,height*.17],[width*.20,height/2],[-width/2,height*.30]])
    context.restore()
  }

  for (let index = 0; index < COLUMNS * ROWS; index++) {
    context.save()
    context.translate((index % COLUMNS + .5) * size,(Math.floor(index / COLUMNS) + .5) * size)
    const fill = context.createLinearGradient(-48,-30,48,44)
    fill.addColorStop(0,'#f1fdff')
    fill.addColorStop(.32,'#8deaff')
    fill.addColorStop(.72,'#34b4e4')
    fill.addColorStop(1,'#126eac')
    context.fillStyle = fill
    context.strokeStyle = '#155580'
    context.lineWidth = 1.75
    if (index === tiles.blade) {
      context.beginPath()
      context.moveTo(-58,23)
      context.quadraticCurveTo(1,-51,58,7)
      context.quadraticCurveTo(1,-24,-58,23)
      context.fill()
      context.stroke()
    } else if (index === tiles.shot || index === tiles.trail) {
      for (let i = 0; i < 5; i++) facet((i%3-1)*18,(i-2)*13,7+i*1.8,79-i*8,Math.PI/2)
    } else if (index === tiles.fan) {
      for (let i = -3; i <= 3; i++) facet(i*15,Math.abs(i)*7-10,13,77,.24*i)
    } else if (index === tiles.spike) {
      crystal([[-48,48],[-15,-17],[-11,19],[6,-57],[27,26],[42,-1],[58,48]])
      facet(12,21,15,53,-.46)
    } else if (index === tiles.hammer) {
      crystal([[-7,53],[-9,-14],[9,-14],[7,53]])
      crystal([[-43,-38],[-24,-51],[32,-50],[43,-39],[39,-14],[-43,-14]])
    } else {
      for (let i = 0; i < 8; i++) {
        const angle = i * TAU / 8
        const radius = index === tiles.storm ? 28 : 36
        facet(radius * Math.sin(angle),-radius * Math.cos(angle),index === tiles.storm ? 13 : 9,35,angle)
      }
      facet(0,0,index === tiles.storm ? 29 : 17,index === tiles.storm ? 47 : 25,.33)
    }
    context.restore()
  }

  return new THREE.CanvasTexture(canvas)
}

function makeEnergyFallbackAtlas() {
  const size=ENERGY_FALLBACK_TILE_SIZE
  const width=COLUMNS*size
  const height=ROWS*size
  const rgba=new Uint8Array(width*height*4)
  for(const tile of Object.values(jactonTiles)) {
    const left=(tile%COLUMNS)*size
    const bottom=(ROWS-1-Math.floor(tile/COLUMNS))*size
    const streak=tile===jactonTiles.sweep || tile===jactonTiles.thrust || tile===jactonTiles.wake
    for(let row=1;row<size-1;row++) {
      const y=(2*row+1)/size-1
      for(let col=1;col<size-1;col++) {
        const x=(2*col+1)/size-1
        const angle=Math.atan2(y,x)
        const taper=1-smoothstep(Math.abs(x),.39,.94)
        const curve=tile===jactonTiles.sweep ? .24-.48*x*x : .055*Math.sin(x*5)
        const streakAlpha=taper*(1-smoothstep(Math.abs(y-curve),.04,.07+.23*taper))
        const rayWidth=.57+.31*Math.pow(Math.abs(Math.sin(angle*3+tile)),4)
        const burstAlpha=1-smoothstep(Math.hypot(x,y),.07,rayWidth)
        const offset=((bottom+row)*width+left+col)*4
        const alpha=streak?streakAlpha:burstAlpha
        rgba[offset]=rgba[offset+1]=rgba[offset+2]=Math.round(118+137*alpha)
        rgba[offset+3]=Math.round(215*alpha)
      }
    }
  }
  const texture=new THREE.DataTexture(rgba,width,height)
  texture.needsUpdate=true
  return texture
}

function atlasTile(atlas,index,width,height=width,columns=COLUMNS,rows=ROWS) {
  if (!atlas) return null
  const texture = atlas.clone()
  texture.offset.set((index%columns+1/width)/columns,(rows-1-Math.floor(index/columns)+1/height)/rows)
  texture.repeat.set((1-2/width)/columns,(1-2/height)/rows)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.generateMipmaps = false
  texture.minFilter = THREE.LinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

function releaseEffectAtlas(atlas) {
  if (!atlas) return
  atlas.maps?.forEach(map=>map?.dispose())
  atlas.hammerCaps?.forEach(map=>map.dispose())
  atlas.texture?.dispose()
}

function makeTiledAtlas(texture,width,height=width,columns=COLUMNS,rows=ROWS) {
  const maps=Array.from({length:columns*rows},(_,index)=>atlasTile(texture,index,width,height,columns,rows))
  return {texture,maps}
}

async function loadTiledAtlas(loader,url,{width,height,columns,rows}) {
  let texture
  try {
    texture=await loader.loadAsync(url)
    if (texture.image?.width===columns*width && texture.image?.height===rows*height) {
      return makeTiledAtlas(texture,width,height,columns,rows)
    }
  } catch {
    // Missing optional artwork leaves the active atlas available.
  }
  texture?.dispose()
  return null
}

async function loadEffectArtwork(loader,art,high=false) {
  const {tiles,profile}=art
  const url=high?art.url.replace(/\/([^/]+)$/,'/hd/$1'):art.url
  const scale=high?1.5:1
  if (tiles) return loadTiledAtlas(loader,url,{...tiles,width:tiles.width*scale,height:tiles.height*scale})

  let texture
  try {
    texture=await loader.loadAsync(url)
    const {width,height}=texture.image??{}
    const {columns,rows,tileSize}=louiseProfileAtlasSize
    const matches=profile
      ?width===columns*tileSize*scale && height===rows*tileSize*scale
      :width===height && (high?width===1152:width===768||width===1024)
    if (matches) {
      texture.colorSpace=THREE.SRGBColorSpace
      texture.generateMipmaps=!profile
      texture.minFilter=profile?THREE.LinearFilter:THREE.LinearMipmapLinearFilter
      texture.magFilter=THREE.LinearFilter
      if (!profile) {
        texture.wrapS=texture.wrapT=THREE.MirroredRepeatWrapping
        texture.anisotropy=4
      }
      texture.needsUpdate=true
      return {texture}
    }
  } catch {
    // Optional profiles and tiling textures can fall back independently.
  }
  texture?.dispose()
  return null
}

function makeArtMaterial(sprite, depthTest) {
  const Material = sprite ? THREE.SpriteMaterial : THREE.MeshBasicMaterial
  return new Material({ transparent:true,depthTest,depthWrite:false,toneMapped:false,alphaTest:.008 })
}

export function createFrostEffects(scene) {
  const layer = new THREE.Group()
  layer.name = 'frost-2d-effects'
  scene.add(layer)

  const art = []
  const jactonArt = []
  const plane = new THREE.PlaneGeometry(1,1)
  const hingedPlanes = new Map([[.5,plane]])
  const materials = []
  const geometries = [plane]
  const louiseView={side:0,other:0,mirrored:false}
  const louiseTextures={side:null,other:null}

  function illustration(name,tile,{
    ground=false,worldPlane=false,depthTest=true,originY=.5,order=8,jacton=false,paintedIceTile,
    louiseProfile,profilePin,mirrorProfile,
  }={}) {
    const material = makeArtMaterial(!ground&&!worldPlane,depthTest)
    if (worldPlane&&!hingedPlanes.has(originY)) {
      const geometry=new THREE.PlaneGeometry(1,1).translate(0,.5-originY,0)
      hingedPlanes.set(originY,geometry)
      geometries.push(geometry)
    }
    const object=ground||worldPlane?new THREE.Mesh(worldPlane?hingedPlanes.get(originY):plane,material):new THREE.Sprite(material)
    if (ground) object.rotation.x = -Math.PI / 2
    else if (worldPlane) {
      material.side=THREE.DoubleSide
      material.forceSinglePass=true
    } else object.center.y = originY
    object.name = `frost-fx-${name}`
    object.visible = false
    object.renderOrder = order
    if (louiseProfile!==undefined) {
      prepareLouiseEffectMaterial(object,louiseProfile,{pin:profilePin,mirror:mirrorProfile})
    }
    const collection = jacton ? jactonArt : art
    collection.push({ object,tile,paintedIceTile })
    materials.push(material)
    layer.add(object)
    return object
  }

  function spatialIllustration(name,tile,{headOnTile,originY=.5,...options}={}) {
    const face=illustration(name,tile,{...options,worldPlane:true,originY})
    const depth=illustration(`${name}-depth`,tile,{...options,worldPlane:true,originY})
    const headOn=headOnTile===undefined?null:illustration(`${name}-head-on`,headOnTile,options)
    face.userData.spatial={depth,headOn}
    return face
  }

  function floorRing(name, color, geometry) {
    const material = new THREE.MeshBasicMaterial({ color,transparent:true,depthWrite:false,toneMapped:false })
    const ring = new THREE.Mesh(geometry,material)
    ring.name = `frost-fx-${name}`
    ring.rotation.x = -Math.PI / 2
    ring.visible = false
    ring.renderOrder = 4
    materials.push(material)
    geometries.push(geometry)
    layer.add(ring)
    return ring
  }

  function railStrip(name,color) {
    const material = new THREE.MeshBasicMaterial({color,transparent:true,depthWrite:false,toneMapped:false,side:THREE.DoubleSide})
    const geometry = new THREE.BufferGeometry()
    const positions = new THREE.BufferAttribute(new Float32Array((TRAIL_SEGMENTS+1)*6),3)
    const indices = []
    positions.setUsage(THREE.DynamicDrawUsage)
    for(let segment=0;segment<TRAIL_SEGMENTS;segment++) {
      const left=segment*2
      indices.push(left,left+1,left+2,left+1,left+3,left+2)
    }
    geometry.setAttribute('position',positions)
    geometry.setIndex(indices)
    const strip = new THREE.Mesh(geometry,material)
    strip.name = `frost-fx-${name}`
    strip.visible = false
    strip.frustumCulled = false
    strip.renderOrder = 4
    materials.push(material)
    geometries.push(geometry)
    layer.add(strip)
    return strip
  }

  function jactonIllustration(name,tile,options) {
    return illustration(name,tile,{...options,jacton:true})
  }
  function jactonSpatial(name,tile,options) {
    return spatialIllustration(name,tile,{...options,jacton:true})
  }
  const reaperThrust=jactonSpatial('reaper-thrust',jactonTiles.thrust,{order:9,headOnTile:jactonTiles.burst})
  const reaperWake=jactonSpatial('reaper-thrust-wake',jactonTiles.wake,{order:7})
  const reaperStrokes=Array.from({length:3},(_,index)=>jactonSpatial(`reaper-stroke-${index+1}`,jactonTiles.sweep,{order:9,headOnTile:jactonTiles.wake}))
  const reaperEchoes=Array.from({length:3},(_,index)=>jactonSpatial(`reaper-echo-${index+1}`,jactonTiles.wake,{order:7}))
  const paradoxDrop=jactonSpatial('paradox-drop',jactonTiles.thrust,{order:9,headOnTile:jactonTiles.wake})
  const paradoxDropEcho=jactonSpatial('paradox-drop-echo',jactonTiles.sweep,{order:7})
  const paradoxStrokes=Array.from({length:3},(_,index)=>jactonSpatial(`paradox-stroke-${index+1}`,jactonTiles.sweep,{order:9,headOnTile:jactonTiles.wake}))
  const paradoxEchoes=Array.from({length:3},(_,index)=>jactonSpatial(`paradox-echo-${index+1}`,jactonTiles.wake,{order:7}))
  const paradoxTell=jactonIllustration('paradox-tell',jactonTiles.fissure,{ground:true,order:5})
  const paradoxSeams=jactonIllustration('paradox-floor-seams',jactonTiles.fissure,{ground:true,order:6})
  const paradoxImpact=jactonIllustration('paradox-impact',jactonTiles.wave,{ground:true,order:5})
  const paradoxPulse=jactonIllustration('paradox-pulse',jactonTiles.wave,{ground:true,order:5})
  const paradoxSpikes=[
    {side:-.56,forward:.08,delay:0,width:1.38,height:2.03,lean:-.24},
    {side:.48,forward:.28,delay:28,width:1.37,height:1.81,lean:.24},
    {side:-.05,forward:-.48,delay:51,width:1.21,height:1.21,lean:.13},
  ].map((offset,index)=>({...offset,object:jactonSpatial(`paradox-spire-${index+1}`,jactonTiles.spike,{originY:.08,order:7})}))
  const mementoClasp=jactonSpatial('memento-clasp',jactonTiles.clasp,{order:9})
  const mementoTrail=jactonSpatial('memento-carry',jactonTiles.wake,{order:6,headOnTile:jactonTiles.wave})
  const mementoDrop=jactonSpatial('memento-drop',jactonTiles.sweep,{order:9,headOnTile:jactonTiles.wake})
  const mementoImpact=jactonIllustration('memento-impact',jactonTiles.wave,{ground:true,order:5})
  const mementoGroundFlash=jactonIllustration('memento-ground-flash',jactonTiles.fissure,{ground:true,order:6})
  const mementoPowder=jactonIllustration('memento-powder',jactonTiles.burst,{originY:.27,order:8})
  const cutOffTrail=jactonSpatial('cut-off-trail',jactonTiles.wake,{order:6,headOnTile:jactonTiles.wave})
  const cutOffLanding=jactonIllustration('cut-off-landing',jactonTiles.wave,{ground:true,order:5})
  const cutOffArmor=jactonSpatial('cut-off-armor',jactonTiles.burst,{order:9})
  const jactonHitSparks=jactonSpatial('jacton-hit-sparks',jactonTiles.burst,{order:9})
  const hitFragments=Array.from({length:6},(_,index)=>jactonIllustration(`jacton-hit-fragment-${index+1}`,jactonTiles.thrust,{order:9}))
  const iceFrom=new THREE.Vector3(),iceTo=new THREE.Vector3()
  const deckLeft=platform.x-platform.width/2, deckRight=platform.x+platform.width/2
  const deckNear=platform.z-platform.depth/2, deckFar=platform.z+platform.depth/2
  const deckClip=[
    new THREE.Plane(new THREE.Vector3(1,0,0),-deckLeft),
    new THREE.Plane(new THREE.Vector3(-1,0,0),deckRight),
    new THREE.Plane(new THREE.Vector3(0,0,1),-deckNear),
    new THREE.Plane(new THREE.Vector3(0,0,-1),deckFar),
  ]

  function pointInAttack(target,unit,side,height,forward) {
    const sin=Math.sin(unit.yaw),cos=Math.cos(unit.yaw)
    return target.set(unit.x+side*cos+forward*sin,unit.y+height,unit.z+side*sin-forward*cos)
  }

  function paintIceBetween(object,camera,height,opacity,color,minimumWidth=.65,roll=0) {
    if(opacity<=.008) return
    const width=Math.max(minimumWidth,iceFrom.distanceTo(iceTo)*1.25)
    drawStreak(object,camera,(iceFrom.x+iceTo.x)*.5,(iceFrom.y+iceTo.y)*.5,(iceFrom.z+iceTo.z)*.5,
      width,height,opacity,color,iceTo.x-iceFrom.x,iceTo.y-iceFrom.y,iceTo.z-iceFrom.z,roll)
  }

  function paintJactonGround(object,x,y,z,width,depth,opacity,yaw,color) {
    const raised=y>=platform.height
    object.material.clippingPlanes=raised?deckClip:null
    draw(object,raised?clamp(x,deckLeft,deckRight):x,y,raised?clamp(z,deckNear,deckFar):z,
      width,depth,opacity,-yaw,color)
  }

  function drawIceContact(effect,hit,age,linger,motion,color,height,camera,yaw,chips=false) {
    const spread=motion?smoothstep(age,0,linger):.45
    const opacity=timeFade(age,38,linger)
    const power=hit.strike===3?1.16:1
    const width=lerp(.90,1.94,spread)*power
    const y=hit.y+height
    drawUpright(effect,camera,hit.x,y,hit.z,width,width,.96*opacity,color,yaw,.34+spread*.31)
    if(!motion||!chips) return
    for(const [index,fragment] of hitFragments.entries()) {
      const angle=-yaw+.30+index*TAU/hitFragments.length
      const radius=lerp(.22,.78+(index%3)*.22,spread)
      const lift=(.62+(index%3)*.21)*spread-.52*spread**2
      const size=(.42+(index%3)*.12)*(1-.35*spread)
      draw(fragment,hit.x+Math.cos(angle)*radius,y+lift+(index%2===0?.17:-.18),
        hit.z+Math.sin(angle)*radius,size,size*.76,.85*opacity,angle+spread*.72,color)
    }
  }

  function drawJactonHit(state,now,motion,camera) {
    const hit=state.lastRivalEvent
    if(state.phase!=='active'||hit?.type!=='rivalHit'||!hit.damage||
      (hit.action!=='reaper'&&hit.action!=='paradox')) return
    const age=now-hit.at,linger=motion?195:110
    if(age<0||age>=linger) return
    drawIceContact(jactonHitSparks,hit,age,linger,motion,jactonTint,hit.stage==='slam'?.62:1.14,
      camera,hit.yaw??state.rival.yaw,true)
  }

  function drawCutOffArmor(rival,now,motion,camera) {
    const hit=rival.cutOffArmorHit
    if(!frostJactonArmorFlash(hit,now,!motion)) return
    drawIceContact(cutOffArmor,hit,now-hit.at,motion?175:135,motion,jactonTint,.92,camera,hit.yaw??rival.yaw)
  }

  function drawJactonStrokes(strokes,echoes,rival,rules,age,motion,color,camera,heightOffset=0) {
    for(const [index,stroke] of strokes.entries()) {
      const elapsed=age-rules.slashHitOffset-index*rules.slashInterval
      const lead=motion?62:30,linger=motion?188:105
      if(elapsed< -lead||elapsed>=linger) continue
      const opacity=smoothstep(elapsed,-lead,-14)*timeFade(elapsed,35,linger)
      const release=motion?smoothstep(elapsed,-lead,29):1
      const side=(index%2===0?1:-1)*rules.slashHalfWidth*.80
      pointInAttack(iceFrom,rival,side,1.91+heightOffset,rules.slashReach*.65)
      pointInAttack(iceTo,rival,lerp(side*.13,-side,release),lerp(1.62,.59,release)+heightOffset,rules.slashReach*.76)
      paintIceBetween(stroke,camera,index===2?1.52:1.30,.97*opacity,color,.87)
      if(!motion) continue
      iceFrom.y+=.19
      iceTo.y+=.10
      iceTo.z+=.14*Math.cos(rival.yaw)
      iceTo.x-=.14*Math.sin(rival.yaw)
      paintIceBetween(echoes[index],camera,1.10,.58*opacity,color,1,.12)
    }
  }

  function drawReaper(state,now,motion,glove,camera) {
    if(state.phase!=='active') return
    const {rival,lastRivalEvent}=state
    const {reaper}=FROST_RULES
    const age=now-rival.modeSince
    const priming=rival.mode==='reaperWindup' && age>=reaper.windup*.42
    const thrusting=rival.mode==='reaperThrust'
    const afterglow=rival.mode==='reaperSlash' && lastRivalEvent?.stage==='thrust' && age<105
    if(priming||thrusting||afterglow) {
      const opacity=priming?.38:thrusting?lerp(.66,1,smoothstep(age,0,56)):timeFade(age,17,105)
      const reach=priming?.60:motion&&thrusting?lerp(.58,reaper.thrustReach,smoothstep(age,0,79)):reaper.thrustReach
      pointInAttack(iceFrom,rival,.34,1.27,.12)
      if(glove) iceFrom.copy(glove)
      pointInAttack(iceTo,rival,.02,1.42,reach+.18)
      paintIceBetween(reaperThrust,camera,priming?.46:.95,.97*opacity,jactonTint,priming?.58:1.49)
      if(motion && !priming) {
        iceFrom.y-=.16
        iceTo.y-=.16
        paintIceBetween(reaperWake,camera,1.02,.54*opacity,jactonTint,1.70)
      }
    }
    if(rival.mode==='reaperSlash') drawJactonStrokes(reaperStrokes,reaperEchoes,rival,reaper,age,motion,jactonTint,camera)
  }

  function drawParadox(state,now,motion,glove,camera) {
    if(state.phase!=='active') return
    const {rival,lastRivalEvent}=state
    const {paradox}=FROST_RULES
    const color=jactonTint
    const age=now-rival.modeSince,leaping=rival.mode==='paradoxLeap',slashing=rival.mode==='paradoxSlash'
    const sin=Math.sin(rival.yaw),cos=Math.cos(rival.yaw)
    const step=paradox.slamReach*.55
    const landing=rival.paradoxLanding??rival
    const floor=landing.y??rival.groundY??0
    const landX=landing.x+sin*step,landZ=landing.z-cos*step
    if(rival.mode==='paradoxWindup'||leaping) {
      const opacity=motion?(leaping?.74:.60):.65
      paintJactonGround(paradoxTell,landX,floor+.056,landZ,paradox.slamHalfWidth*1.89,paradox.slamReach,
        opacity,rival.yaw,color)
    }
    if(leaping && age>=paradox.leapDuration*.48) {
      const progress=smoothstep(age,paradox.leapDuration*.48,paradox.leapDuration)
      pointInAttack(iceFrom,rival,.30,1.29,.20)
      if(glove) iceFrom.copy(glove)
      iceTo.set(lerp(iceFrom.x,paradoxTell.position.x,.56+.44*progress),lerp(iceFrom.y,floor+.18,.50+.50*progress),
        lerp(iceFrom.z,paradoxTell.position.z,.56+.44*progress))
      paintIceBetween(paradoxDrop,camera,1.10,.96, color,1.12)
      if(motion) {
        iceTo.y+=.40
        paintIceBetween(paradoxDropEcho,camera,1.22,.64,color,1.15,-.20)
      }
    }
    const slam=lastRivalEvent?.action==='paradox' && lastRivalEvent.stage==='slam'?lastRivalEvent:null
    const since=slashing?age:slam?now-slam.at:Infinity
    if(since>=0 && since<(motion?330:148)) {
      const origin=slam?.origin??rival
      const y=slam?.origin?.y??rival.groundY??0
      const x=origin.x+sin*step,z=origin.z-cos*step
      const grow=motion?smoothstep(since,0,206):.61
      const fade=timeFade(since,77,motion?330:148)
      const width=lerp(1.25,3.74,grow),depth=lerp(.89,2.76,grow)
      paintJactonGround(paradoxSeams,x,y+.073,z,width,depth,.96*fade,rival.yaw+.20,color)
      paintJactonGround(paradoxImpact,x,y+.062,z,width*.89,depth*.91,.88*fade,rival.yaw-.24,color)
      if(motion && since>=29) {
        paintJactonGround(paradoxPulse,x,y+.057,z,width*1.15,depth*1.21,
          .61*smoothstep(since,29,74)*fade,rival.yaw+Math.PI,color)
      }
      const middleX=paradoxSeams.position.x,middleZ=paradoxSeams.position.z
      for(const [index,spike] of paradoxSpikes.entries()) {
        if((!motion && index>0)||since<spike.delay) continue
        const px=middleX+spike.side*cos+spike.forward*sin
        const pz=middleZ+spike.side*sin-spike.forward*cos
        if(frostFloorAt(px,pz)!==y) continue
        const rise=motion?smoothstep(since-spike.delay,0,70):1
        drawUpright(spike.object,camera,px,y+.079,pz,spike.width*lerp(.69,1,rise),spike.height*lerp(.20,1,rise),
          fade*lerp(.61,.97,rise),color,rival.yaw+index*.51,spike.lean)
      }
    }
    if(slashing) drawJactonStrokes(paradoxStrokes,paradoxEchoes,rival,paradox,age,motion,color,camera,.19)
  }

  function drawMemento(state,now,motion,palms,camera) {
    if(state.phase!=='active') return
    const {rival,player,lastRivalEvent}=state
    const {memento}=FROST_RULES
    const color=jactonTint
    const age=now-rival.modeSince
    if(rival.mode==='mementoReach' && palms) {
      const opacity=motion?lerp(.18,.52,smoothstep(age,12,42)):.42
      iceFrom.copy(palms)
      if(camera) iceFrom.lerp(camera.position,.006)
      drawUpright(mementoClasp,camera,iceFrom.x,iceFrom.y,iceFrom.z,.68,.47,opacity,color,rival.yaw,.23)
    } else if(player.mode==='mementoHeld' && rival.mode==='mementoCarry') {
      drawUpright(mementoClasp,camera,palms?.x??player.x,palms?.y??player.y+1.05,palms?.z??player.z,1.49,1.23,
        lerp(.84,.61,smoothstep(age,0,170)),color,rival.yaw,.23)
      if(motion) {
        pointInAttack(iceFrom,rival,-.27,.20,-1.42)
        pointInAttack(iceTo,rival,.08,.43,-.14)
        paintIceBetween(mementoTrail,camera,1.10,.68*smoothstep(age,8,68),color,1.83)
      }
    }
    if(player.mode==='mementoHeld' && rival.mode==='mementoSlam') {
      const fall=smoothstep(age,memento.slamHitOffset*.28,memento.slamHitOffset)
      pointInAttack(iceFrom,rival,.16,1.32,.73)
      iceTo.set(player.x,player.groundY+.09,player.z)
      paintIceBetween(mementoDrop,camera,1.19,.96*fall,color,1.43)
    }
    const hit=lastRivalEvent?.action==='memento' && lastRivalEvent.stage==='slam' &&
      lastRivalEvent.type==='rivalHit'?lastRivalEvent:null
    const since=hit?now-hit.at:Infinity,linger=motion?295:145
    if(since<0||since>=linger) return
    const grow=motion?smoothstep(since,0,211):.58
    const fade=timeFade(since,60,linger)
    const y=frostFloorAt(hit.x,hit.z)
    const width=lerp(1.06,3.14,grow),depth=lerp(.96,2.44,grow)
    paintJactonGround(mementoImpact,hit.x,y+.065,hit.z,width,depth,.93*fade,rival.yaw-.24,color)
    paintJactonGround(mementoGroundFlash,hit.x,y+.079,hit.z,width*.76,depth*.79,.86*fade,rival.yaw+.21,color)
    draw(mementoPowder,hit.x,y+.24,hit.z,1.52+.55*grow,1.11+.42*grow,.89*fade,-.11,color)
  }

  function drawCutOff(state,now,motion,camera) {
    const {rival,lastRivalEvent}=state
    if(state.phase!=='active'||rival.mode!=='cutOff'||lastRivalEvent?.type!=='rivalDodge' ||
      lastRivalEvent.action!=='cutOff') return
    const age=now-rival.modeSince
    const {backstep,duration}=FROST_RULES.cutOff
    const ground=rival.groundY,color=jactonTint
    if(motion && age<backstep+72 && Math.hypot(rival.x-lastRivalEvent.x,rival.z-lastRivalEvent.z)>.05) {
      const fade=smoothstep(age,0,42)*timeFade(age,backstep-18,backstep+72)
      iceFrom.set(lastRivalEvent.x,ground+.22,lastRivalEvent.z)
      iceTo.set(rival.x,rival.y+.41,rival.z)
      paintIceBetween(cutOffTrail,camera,1.01,.86*fade,color,1.28)
    }
    if(age>=backstep && age<duration) {
      const landAge=age-backstep
      const spread=motion?smoothstep(landAge,0,duration-backstep):.48
      paintJactonGround(cutOffLanding,rival.x,ground+.065,rival.z,lerp(.71,2.12,spread),lerp(.55,1.61,spread),
        .79*timeFade(landAge,24,duration-backstep),rival.yaw,color)
    }
  }

  function draw(object, x, y, z, width, height, opacity, angle=0, color=0xffffff) {
    if (opacity <= .008 || (object.material.isSpriteMaterial && !object.material.map) ||
      (object.geometry === plane && !object.material.map)) return
    object.visible = true
    object.position.set(x,y,z)
    object.scale.set(width,height,1)
    object.material.opacity = opacity
    object.material.color.setHex(color)
    applyLouiseEffectProfile(object,louiseView,louiseTextures.side,louiseTextures.other)
    if (object.material.isSpriteMaterial) object.material.rotation = angle
    else object.rotation.z = angle
  }

  const faceAlong=new THREE.Vector3()
  const faceAcross=new THREE.Vector3()
  const faceNormal=new THREE.Vector3()
  const depthNormal=new THREE.Vector3()
  const faceView=new THREE.Vector3()
  const faceFrame=new THREE.Matrix4()

  function aimFaces(camera,x,y,z) {
    faceNormal.crossVectors(faceAlong,faceAcross)
    if (camera) faceView.set(camera.position.x-x,camera.position.y-y,camera.position.z-z).normalize()
    else faceView.copy(faceNormal)
  }

  function drawFace(object,x,y,z,width,height,opacity,color,along,across,normal,roll) {
    if (!object.material.map||opacity<=.008) return
    const facing=Math.abs(normal.dot(faceView))
    draw(object,x,y,z,width,height,opacity*smoothstep(facing,.04,.68),0,color)
    if (!object.visible) return
    object.quaternion.setFromRotationMatrix(faceFrame.makeBasis(along,across,normal))
    object.rotateZ(roll)
  }

  function drawUpright(object,camera,x,y,z,width,height,opacity,color,yaw,lean=0) {
    faceAlong.set(Math.cos(yaw),0,Math.sin(yaw))
    faceAcross.set(0,1,0)
    aimFaces(camera,x,y+height*.35,z)
    depthNormal.copy(faceAlong).negate()
    const {depth}=object.userData.spatial
    drawFace(object,x,y,z,width,height,opacity,color,faceAlong,faceAcross,faceNormal,lean)
    drawFace(depth,x,y,z,width*.83,height*.95,opacity*.91,color,faceNormal,faceAcross,depthNormal,-lean*.75)
  }

  function drawStreak(object,camera,x,y,z,width,height,opacity,color,dx,dy,dz,roll=0) {
    faceAlong.set(dx,dy,dz)
    if (faceAlong.lengthSq()<.00001) faceAlong.set(1,0,0)
    else faceAlong.normalize()
    // These sheets meet on the real trajectory. The small end cap reads when it points at the camera.
    if (Math.abs(faceAlong.y)>.96) faceAcross.set(0,0,1)
    else faceAcross.set(0,1,0)
    faceAcross.addScaledVector(faceAlong,-faceAcross.dot(faceAlong)).normalize()
    aimFaces(camera,x,y,z)
    depthNormal.copy(faceAcross).negate()
    const {depth,headOn}=object.userData.spatial
    drawFace(object,x,y,z,width,height,opacity,color,faceAlong,faceAcross,faceNormal,roll)
    drawFace(depth,x,y,z,width*.98,height*.84,opacity*.78,color,faceAlong,faceNormal,depthNormal,roll)
    if (!headOn) return
    const axial=faceView.dot(faceAlong)
    const tip=Math.sign(axial)*Math.min(.64,width*.22)
    const alpha=smoothstep(Math.abs(axial),.72,.98)
    draw(headOn,x+faceAlong.x*tip,y+faceAlong.y*tip,z+faceAlong.z*tip,height*1.03,height*.85,
      opacity*alpha*.78,roll,color)
  }

  const blade = spatialIllustration('blade',tiles.blade,{headOnTile:tiles.fracture,louiseProfile:profile.sword})
  const bladeEcho = spatialIllustration('blade-echo',tiles.blade,{order:7,louiseProfile:profile.sword})
  const sword = illustration('crystal-sword',tiles.shot,{
    depthTest:false,order:11,louiseProfile:profile.heldSword,profilePin:[BLADE_GRIP_X,.5],
  })
  const swordTrail = Array.from({length:6},(_,index)=>({
    art:spatialIllustration(`crystal-sword-trail-${index}`,tiles.blade,{order:10,louiseProfile:profile.sword}),
    from:new THREE.Vector3(),to:new THREE.Vector3(),at:-Infinity,
  }))
  const swordFracture = illustration('crystal-sword-fracture',tiles.fracture,{order:10,louiseProfile:profile.impact,mirrorProfile:true})
  const swordChips = Array.from({length:8},(_,index)=>illustration(`crystal-sword-chip-${index}`,tiles.shot,{order:10}))
  const handCrystalArt={depthTest:false,order:11,louiseProfile:profile.defrost,profilePin:[33/256,.5]}
  const cutBlades = ['slide-cut-left','slide-cut-right'].map(name=>illustration(name,tiles.shot,handCrystalArt))
  const defrostBlade = illustration('defrost-glove',tiles.shot,handCrystalArt)
  const bladeSprites = [sword,...cutBlades,defrostBlade]
  for (const object of bladeSprites) object.center.x=.16
  const cutSweeps=['slide-cut-sweep-left','slide-cut-sweep-right'].map(name=>
    spatialIllustration(name,tiles.blade,{order:10,headOnTile:tiles.fracture,louiseProfile:profile.cut}))
  const cutChips=Array.from({length:5},(_,index)=>illustration(`slide-cut-chip-${index}`,tiles.shot,{order:10}))
  const defrostChips=Array.from({length:4},(_,index)=>illustration(`defrost-chip-${index}`,tiles.shot,{order:10}))
  const landFrost=illustration('landing-puff',tiles.fan,{originY:.15,order:5})
  const salvo = ['salvo-core','salvo-left','salvo-right'].map(name=>
    spatialIllustration(name,tiles.shot,{headOnTile:tiles.fracture,louiseProfile:profile.burst}))
  const salvoMuzzle = illustration('salvo-muzzle',tiles.fracture,{depthTest:false,order:11,louiseProfile:profile.impact,mirrorProfile:true})
  const packetHits = Array.from({length:skills.burst.packetDamage.length},(_,index) =>
    spatialIllustration(`packet-${index + 1}`,tiles.fracture,{paintedIceTile:jactonTiles.burst,louiseProfile:profile.impact}))
  const fan = spatialIllustration('dry-ice',tiles.fan,{order:7,louiseProfile:profile.fan})
  const fanEdges = ['dry-ice-left','dry-ice-right'].map(name=>
    spatialIllustration(name,tiles.fan,{order:6,louiseProfile:profile.fan}))
  const fanSource = illustration('dry-ice-chest-frost',tiles.fan,{order:7,louiseProfile:profile.fan})
  const fanWisps = Array.from({length:5},(_,index)=>
    spatialIllustration(`dry-ice-wisp-${index}`,tiles.fan,{order:6,louiseProfile:profile.fan}))
  const spikeArt={originY:.08,paintedIceTile:jactonTiles.spike,louiseProfile:profile.spike}
  const spike = spatialIllustration('iceberg',tiles.spike,spikeArt)
  const spikeFracture = illustration('iceberg-ground-fracture',tiles.fracture,{ground:true,order:5,paintedIceTile:jactonTiles.fissure})
  const seamShapes = [
    [[-.96,.22],[-.61,.28],[-.43,.12],[-.23,.18],[.05,-.05],[.31,-.08],[.51,-.32],[.91,-.44],[.56,-.26],[.36,-.01],[.08,.03],[-.20,.25],[-.43,.18],[-.57,.33]],
    [[-.34,.16],[-.26,.36],[-.37,.66],[-.36,.85],[-.43,.65],[-.33,.38],[-.40,.13]],
    [[.03,.01],[.02,-.25],[-.22,-.43],[-.23,-.73],[-.16,-.46],[.08,-.28],[.10,.02]],
    [[.29,-.02],[.50,.17],[.68,.13],[.86,.31],[.65,.18],[.49,.24],[.25,.03]],
  ].map(points=>new THREE.Shape(points.map(([x,y])=>new THREE.Vector2(x,y))))
  const spikeSeams = floorRing('iceberg-floor-seams',0x223d54,new THREE.ShapeGeometry(seamShapes))
  spikeSeams.renderOrder=6
  const spikePillars = [
    {side:-.43,forward:.37,width:1.04,height:2.09,delay:16,lean:-.12,tint:VIOLET},
    {side:.49,forward:.18,width:.94,height:1.83,delay:28,lean:.15,tint:ICE},
    {side:-.35,forward:-.34,width:.81,height:1.22,delay:42,lean:-.17,tint:ICE},
    {side:.29,forward:-.39,width:.72,height:.90,delay:56,lean:.19,tint:ICE},
  ].map((layout,index)=>({ ...layout,art:spatialIllustration(`iceberg-pillar-${index}`,tiles.spike,spikeArt) }))
  const fanShards = [
    {ahead:.25,side:-.44}, {ahead:.37,side:.38}, {ahead:.42,side:-.34}, {ahead:.51,side:.70},
    {ahead:.53,side:-.68}, {ahead:.61,side:.18}, {ahead:.70,side:-.51}, {ahead:.77,side:.61},
    {ahead:.82,side:-.24}, {ahead:.91,side:.07},
  ].map(({ahead,side},index)=>({
    ahead,side,
    object:spatialIllustration(`dry-ice-shard-${index}`,tiles.spike,{...spikeArt,order:6}),
  }))
  const railAhead = railStrip('slide-rail-ahead',0x77ddec)
  const railTraveled = railStrip('slide-rail-traveled',0x99def6)
  const trailAhead = Array.from({length:TRAIL_SEGMENTS},(_,index)=>illustration(`slide-ahead-${index+1}`,tiles.trail,{ground:true,order:5}))
  const trail = Array.from({length:TRAIL_SEGMENTS},(_,index) =>
    illustration(`slide-trail-${index+1}`,tiles.trail,{ground:true,order:5,louiseProfile:profile.slide}))
  const slideDust = illustration('slide-frost',tiles.fan,{originY:.22,order:6,louiseProfile:profile.slide,mirrorProfile:true})
  const stormRing = floorRing('permafrost-range',0x5195b5,new THREE.RingGeometry(.967,1,64))
  const stormFloor = illustration('permafrost-flake',tiles.storm,{ground:true,order:5})
  const stormRelease = spatialIllustration('permafrost-release',tiles.storm,{order:6,louiseProfile:profile.storm})
  const stormUniforms = {
    stormCenter:{value:new THREE.Vector2()}, stormRadius:{value:0}, stormOpacity:{value:0}, stormFront:{value:0},
    stormIceTile:{value:null}, stormHasIceTile:{value:false},
    stormHeightWindow:{value:new THREE.Vector2()}, stormWallGrowth:{value:0},
    stormDeck:{value:new THREE.Vector4(deckLeft,deckRight,deckNear,deckFar)},
    stormDeckHeight:{value:platform.height},
  }
  const stormMaterial = new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, toneMapped:false, uniforms:stormUniforms,
    vertexShader:`
      varying vec3 stormWorld;
      varying vec2 stormSurfacePoint;
      varying float stormSide;
      void main() {
        stormWorld = (modelMatrix * vec4(position, 1.0)).xyz;
        vec3 surfaceNormal = normalize(mat3(modelMatrix) * normal);
        stormSide = 1.0 - abs(surfaceNormal.y);
        vec2 wallPoint = vec2(dot(stormWorld.xz, abs(surfaceNormal.zx)), stormWorld.y);
        stormSurfacePoint = mix(stormWorld.xz, wallPoint, stormSide);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader:`
      varying vec3 stormWorld;
      varying vec2 stormSurfacePoint;
      varying float stormSide;
      uniform vec2 stormCenter;
      uniform float stormRadius, stormOpacity, stormFront;
      uniform sampler2D stormIceTile;
      uniform bool stormHasIceTile;
      uniform vec2 stormHeightWindow;
      uniform vec4 stormDeck;
      uniform float stormDeckHeight, stormWallGrowth;

      vec3 carvedIce(vec2 world) {
        vec2 pattern = world * 1.48;
        pattern += vec2(sin(pattern.y * 1.47), cos(pattern.x * 1.36)) * 0.12;
        vec3 axes = vec3(pattern.x, pattern.y * 0.91, (pattern.x + pattern.y) * 0.80);
        vec3 edges = abs(fract(axes) - 0.5);
        float seam = min(edges.x, min(edges.y, edges.z));
        float fissure = 1.0 - smoothstep(0.006, 0.037, seam);
        float relief = fract(sin(dot(floor(axes + 0.5), vec3(127.1, 311.7, 74.7))) * 43758.55);
        vec3 slab = mix(vec3(0.09, 0.27, 0.42), vec3(0.34, 0.58, 0.73), relief);
        return mix(slab, vec3(0.62, 0.91, 1.0), fissure * 0.71);
      }

      void main() {
        float edge = stormRadius - distance(stormWorld.xz, stormCenter);
        float coverage = smoothstep(0.0, clamp(fwidth(edge) * 1.4, 0.045, 0.14), edge);
        if (coverage <= 0.001) discard;
        if (stormSide < 0.5 && stormWorld.y < 0.1 &&
            stormWorld.x >= stormDeck.x && stormWorld.x <= stormDeck.y &&
            stormWorld.z >= stormDeck.z && stormWorld.z <= stormDeck.w) discard;
        if (stormSide > 0.5) {
          if (stormWorld.y < stormHeightWindow.x || stormWorld.y > stormHeightWindow.y) discard;
          float down = stormDeckHeight - stormWorld.y;
          float spill = stormWallGrowth * smoothstep(0.0, 0.72, edge);
          coverage *= 0.65 * smoothstep(down - 0.05, down + 0.17, spill);
        }

        // Different frequencies break repetition while leaving the larger painted fractures legible.
        vec2 point = stormSurfacePoint - mix(stormCenter, vec2(stormCenter.x + stormCenter.y, stormDeckHeight), stormSide);
        vec3 ice;
        if (stormHasIceTile) {
          vec3 large = texture2D(stormIceTile, point * 0.29 + vec2(0.44, 0.63)).rgb;
          vec2 skew = mat2(0.82, 0.57, -0.57, 0.82) * point;
          vec3 detail = texture2D(stormIceTile, skew * 0.63 + vec2(0.16, 0.76)).rgb;
          ice = mix(large, detail, 0.21 + 0.12 * sin(point.x * 0.8 + point.y * 1.7));
          ice = max(ice, vec3(0.045, 0.12, 0.21));
        } else {
          ice = carvedIce(point);
        }
        float rim = stormFront * (1.0 - smoothstep(0.015, 0.47, edge));
        float frost = 0.07 + 0.51 * rim;
        vec3 color = mix(ice, vec3(0.64, 0.88, 1.0), frost);
        gl_FragColor = vec4(color, coverage * stormOpacity * (0.94 + 0.06 * rim));
        #include <colorspace_fragment>
      }
    `,
  })
  materials.push(stormMaterial)
  function stormSurface(name,x,y,z,width,height,yaw=null) {
    const object = new THREE.Mesh(plane,stormMaterial)
    object.name = `frost-fx-permafrost-${name}`
    object.visible = false
    if (yaw===null) object.rotation.x=-Math.PI/2
    else object.rotation.y=yaw
    object.position.set(x,y,z)
    object.scale.set(width,height,1)
    object.renderOrder = -1
    layer.add(object)
    return object
  }

  // The same circular mask covers both floors and the eligible sides of the deck.
  const stormSurfaces = [
    { name:'field',x:0,z:0,y:0,width:bound*2,depth:bound*2 },
    { name:'surface',x:platform.x,z:platform.z,y:platform.height,width:platform.width,depth:platform.depth },
  ].map(surface=>({...surface,object:stormSurface(surface.name,surface.x,surface.y+STORM_FLOOR_LIFT,surface.z,
    surface.width,surface.depth)}))
  const stormWalls = [
    {name:'north',x:platform.x,z:deckNear-.014,width:platform.width,depth:0,yaw:Math.PI},
    {name:'south',x:platform.x,z:deckFar+.014,width:platform.width,depth:0,yaw:0},
    {name:'west',x:deckLeft-.014,z:platform.z,width:0,depth:platform.depth,yaw:-Math.PI/2},
    {name:'east',x:deckRight+.014,z:platform.z,width:0,depth:platform.depth,yaw:Math.PI/2},
  ].map(wall=>({...wall,object:stormSurface(`wall-${wall.name}`,wall.x,platform.height/2,wall.z,
    wall.width||wall.depth,platform.height-.038,wall.yaw)}))
  const fanUniforms = {
    fanOrigin:{value:new THREE.Vector2()}, fanForward:{value:new THREE.Vector2()},
    fanReach:{value:0}, fanMargin:{value:0}, fanAngleTangent:{value:Math.tan(skills.freeze.halfAngle)},
    fanOpacity:{value:0}, fanFront:{value:0},
    fanDeck:stormUniforms.stormDeck, stormIceTile:stormUniforms.stormIceTile,
    stormHasIceTile:stormUniforms.stormHasIceTile,
  }
  const fanMaterial = new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,toneMapped:false,uniforms:fanUniforms,
    vertexShader:`
      varying vec3 fanWorld;
      void main() {
        fanWorld = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader:`
      varying vec3 fanWorld;
      uniform vec2 fanOrigin, fanForward;
      uniform float fanReach, fanMargin, fanAngleTangent, fanOpacity, fanFront;
      uniform vec4 fanDeck;
      uniform sampler2D stormIceTile;
      uniform bool stormHasIceTile;

      void main() {
        vec2 delta = fanWorld.xz - fanOrigin;
        float forward = dot(delta, fanForward);
        float lateral = dot(delta, vec2(-fanForward.y, fanForward.x));
        float paddedSide = max(0.0, abs(lateral) - fanMargin);
        float leading = fanReach - length(vec2(forward, paddedSide));
        float angular = forward * fanAngleTangent - paddedSide;
        float edge = min(leading, min(forward, angular));
        float coverage = smoothstep(0.0, clamp(fwidth(edge) * 1.35, 0.035, 0.11), edge);
        if (coverage <= 0.001) discard;
        if (fanWorld.y < 0.1 && fanWorld.x >= fanDeck.x && fanWorld.x <= fanDeck.y &&
          fanWorld.z >= fanDeck.z && fanWorld.z <= fanDeck.w) discard;

        vec2 icePoint = vec2(lateral, forward);
        vec3 frost;
        if (stormHasIceTile) {
          vec3 sheet = texture2D(stormIceTile, icePoint * vec2(0.37, 0.54) + vec2(0.29, 0.41)).rgb;
          vec2 drift = mat2(0.89, 0.46, -0.46, 0.89) * icePoint;
          vec3 grains = texture2D(stormIceTile, drift * 0.86 + vec2(0.51, 0.17)).rgb;
          frost = mix(sheet, grains, 0.20);
        } else {
          vec2 planes = icePoint * vec2(1.95, 2.70);
          float veins = abs(fract(planes.y + planes.x * 0.57 + sin(planes.x * 1.35) * 0.17) - 0.5);
          float fragments = fract(sin(dot(floor(planes), vec2(127.1, 311.7))) * 43758.55);
          frost = mix(vec3(0.12, 0.30, 0.43), vec3(0.27, 0.54, 0.67), fragments);
          frost = mix(frost, vec3(0.58, 0.87, 1.0), 1.0 - smoothstep(0.026, 0.105, veins));
        }
        float rim = fanFront * (1.0 - smoothstep(0.025, 0.34, leading));
        vec3 color = mix(frost, vec3(0.62, 0.88, 0.98), 0.11 + rim * 0.56);
        gl_FragColor = vec4(color, coverage * fanOpacity * (0.70 + rim * 0.24));
        #include <colorspace_fragment>
      }
    `,
  })
  materials.push(fanMaterial)
  const fanSurfaces = stormSurfaces.map(({name,x,y,z,width,depth})=>{
    const object=new THREE.Mesh(plane,fanMaterial)
    object.name=`frost-fx-dry-ice-${name}`
    object.rotation.x=-Math.PI/2
    object.position.set(x,y+STORM_FLOOR_LIFT,z)
    object.scale.set(width,depth,1)
    object.renderOrder=-1
    object.visible=false
    layer.add(object)
    return {x,y,z,width,depth,object}
  })
  const stormClusters = [
    {fraction:.22,count:6,offset:.17,height:.33,width:.53},
    {fraction:.45,count:9,offset:.45,height:.52,width:.61},
    {fraction:.67,count:13,offset:.30,height:.75,width:.72},
    {fraction:.89,count:17,offset:.12,height:.54,width:.71},
  ].flatMap(({fraction,count,offset,height,width},band)=>Array.from({length:count},(_,index)=>{
    const angle=offset+index*TAU/count+Math.sin(index*2.31+band)*.10
    const distance=fraction+Math.cos(index*2.39+band)*.052
    const name = `${band}-${index}`
    return {
      distance,dx:Math.cos(angle)*distance,dz:Math.sin(angle)*distance,angle,band,index,
      height:height*(.59+(index%5)*.17),width:Math.min(width*(.78+(index%4)*.14),2*(skills.ultimate.range*(1-distance)-.055)),
      spire:spatialIllustration(`permafrost-spire-${name}`,tiles.spike,spikeArt),
    }
  }))
  const stormMist = Array.from({length:5},(_,index)=>
    illustration(`permafrost-mist-${index}`,tiles.fan,{order:6,louiseProfile:profile.storm,mirrorProfile:true}))
  const hammer = illustration('ice-hammer',tiles.hammer,{depthTest:false,order:11,louiseProfile:profile.hammer,profilePin:[.5,.345]})
  hammer.center.set(.5,.345)
  const hammerGlint = illustration('hammer-form-glint',tiles.fracture,{depthTest:false,order:12})
  const hammerChips = Array.from({length:5},(_,index) => illustration(`hammer-form-chip-${index}`,tiles.shot,{depthTest:false,order:12}))
  const hammerBreak = spatialIllustration('hammer-break',tiles.fracture,{depthTest:false,order:12,louiseProfile:profile.impact})
  const hammerRing = floorRing('hammer-impact-ring',0x96e9ff,new THREE.RingGeometry(.90,1,32))
  const breakBits = Array.from({length:10},(_,index) => illustration(`hammer-particle-${index}`,tiles.shot,{order:10}))
  const frostCoat = spatialIllustration('frozen-coat',tiles.spike,{originY:.13,order:6,louiseProfile:profile.spike})
  const frostShine = illustration('frozen-facets',tiles.fracture,{order:7})
  const thawCrack = illustration('thaw-crack',tiles.fracture,{order:9,louiseProfile:profile.impact,mirrorProfile:true})
  const thawChips = Array.from({length:6},(_,index)=>illustration(`thaw-chip-${index}`,tiles.shot,{order:9}))
  const hit = illustration('hit',tiles.fracture,{louiseProfile:profile.impact,mirrorProfile:true})

  let fallbackIce=makeTiledAtlas(makeFallbackAtlas(),128)
  const fallbackEnergy=makeTiledAtlas(makeEnergyFallbackAtlas(),ENERGY_FALLBACK_TILE_SIZE)
  const standardArtwork=new Map()
  const detailedArtwork=new Map()
  const selected=name=>detailedArtwork.get(name)??standardArtwork.get(name)
  const mainArtwork=()=>selected('main')??fallbackIce
  let highArtRequest = null
  let activeJactonPalette = 'violet'
  let jactonTint = jactonPalettes.violet.fallbackTint
  let loading = null
  let disposed = false

  function bindBladeMaps() {
    const bladeMaps=selected('blades')?.maps
    const fallback=mainArtwork().maps[tiles.shot]
    for (const object of bladeSprites) {
      object.material.map = bladeMaps?.[object===sword?0:1]??fallback
      object.material.needsUpdate = true
      object.center.set(bladeMaps?BLADE_GRIP_X:.16,.5)
    }
  }

  function bindJactonMaps() {
    const painted=selected(activeJactonPalette)
    const paletteMaps=painted?.maps??fallbackEnergy.maps
    jactonTint=painted?0xffffff:jactonPalettes[activeJactonPalette].fallbackTint
    for(const {object,tile} of jactonArt) {
      if (!object.material.map) object.material.needsUpdate=true
      object.material.map=paletteMaps[tile]
    }
  }

  function bindIceMaps() {
    const {maps,hammerCaps}=mainArtwork()
    const paintedIce=selected('paintedIce')
    for (const { object,tile,paintedIceTile } of art) {
      object.material.map = paintedIce?.maps[paintedIceTile]??maps[tile]
      object.material.needsUpdate = true
    }
    hammerCaps?.forEach((cap,index)=>{breakBits[index].material.map=cap})
    bindBladeMaps()
  }

  function bindProfiles() {
    louiseTextures.side=selected('side')?.texture??null
    louiseTextures.other=selected('other')?.texture??null
    for (const {object} of art) bindLouiseEffectProfiles(object,louiseTextures.side,louiseTextures.other)
  }

  function bindStormIce() {
    const storm=selected('storm')
    stormUniforms.stormIceTile.value=storm?.texture??null
    stormUniforms.stormHasIceTile.value=Boolean(storm)
  }

  const bindArtwork={main:bindIceMaps,paintedIce:bindIceMaps,blades:bindBladeMaps,
    side:bindProfiles,other:bindProfiles,storm:bindStormIce,
    crimson:()=>{if(activeJactonPalette==='crimson') bindJactonMaps()},
    violet:()=>{if(activeJactonPalette==='violet') bindJactonMaps()},
  }

  bindIceMaps()
  bindJactonMaps()
  const shatterPoint = new THREE.Vector3()
  const screenA = new THREE.Vector3()
  const screenB = new THREE.Vector3()
  const swordTip = new THREE.Vector3()
  const nextSwordTip = new THREE.Vector3()
  const trailAxis = new THREE.Vector3()
  const trailAcross = new THREE.Vector3()
  const trailNormal = new THREE.Vector3()
  const trailFrame = new THREE.Matrix4()
  let shatterEvent = null
  let shatterYaw = 0
  const shatterFacing={x:0,z:0,yaw:0}
  let spikeStart = null
  let stormStart = null
  const fanCast={since:-Infinity,at:0,x:0,y:0,z:0,yaw:0,artYaw:0,released:false,skill:skills.freeze}
  const fanFloorProbe={x:0,y:0,z:0}
  let swordAngle = 0
  let lastSwordAge = -Infinity
  let lastSwordTipAt = -Infinity
  let swordTrailCast = null
  let swordTrailFacing = null
  let swordTrailSlot = 0
  let swordImpact = null
  let shownSlidePath = null
  let slideStopAt = null
  let previousTime = 0

  function wristSide(player,anchor,camera,fallback) {
    if(!camera) return fallback
    screenA.copy(anchor).project(camera)
    screenB.set(player.x,anchor.y,player.z).project(camera)
    return Math.sign(screenA.x-screenB.x)||fallback
  }

  function drawSlideCut(player,skill,now,motion,hands,camera) {
    const age=now-player.modeSince-skill.windup
    const after=motion?smoothstep(age,-35,145):.60
    const growth=smoothstep(age,-skill.windup*.19,-skill.windup*.10)
    const opacity=growth*timeFade(age,70,245)
    for(const [index,blade] of cutBlades.entries()) {
      const anchor=index===0?hands?.left:hands?.right
      const tilt=lerp(.63,-.55,after)
      if (anchor) {
        const side=wristSide(player,anchor,camera,index===0?-1:1)
        const size=(.76+.34*growth)*(index===0?1.03:1)
        draw(blade,anchor.x,anchor.y,anchor.z,1.42*size,.71*size,opacity,side>0?tilt:Math.PI-tilt)
      }
    }
    if(age<0||age>=235) return
    const grow=motion?smoothstep(age,0,200):.55
    const fade=timeFade(age,36,235)
    const stride=lerp(.70,skill.range*.82,grow)
    const forward=Math.sin(player.yaw),front=-Math.cos(player.yaw)
    const x=player.x+forward*stride, y=(player.y??0)+1.09, z=player.z+front*stride
    for(const [index,slash] of cutSweeps.entries()) {
      const side=index===0?-1:1
      const spread=side*lerp(.20,.53,grow)
      const sweep=player.yaw+side*lerp(.26,.56,grow)
      drawStreak(slash,camera,x-front*spread,y+side*.085,z+forward*spread,lerp(1.38,2.17,grow),1.03,
        .93*fade,index===0?ICE:0xc5f7ff,Math.cos(sweep),side*.31,Math.sin(sweep))
    }
    if(motion) for(const [index,chip] of cutChips.entries()) {
      const spread=(index-2)*.30*grow
      const lift=.08+(index%3)*.17
      const size=.29+(index%2)*.09
      draw(chip,x-front*spread,y+lift*grow,z+forward*spread,size,size,.75*fade,spread+grow,ICE)
    }
  }

  function drawDefrost(player,progress,motion,left,camera,visibility=1,artYaw=player.yaw) {
    if(!left) return
    measureLouiseEffectProfile(louiseView,camera,player.x,player.z,artYaw)
    const form=smoothstep(progress,.12,.34)
    const fade=1-smoothstep(progress,.63,.86)
    const flick=motion?smoothstep(progress,.50,.72):.64
    const opacity=form*fade*visibility
    const side=wristSide(player,left,camera,-1)
    if (opacity>=.025) {
      const size=.48+.43*form
      const angle=lerp(1.80,2.91,flick)
      draw(defrostBlade,left.x,left.y,left.z,1.36*size,.68*size,opacity,side<0?angle:Math.PI-angle)
    }
    if(!motion||progress<.53||progress>=.98) return
    const spread=smoothstep(progress,.53,.96)
    const chipAlpha=smoothstep(progress,.53,.61)*(1-smoothstep(progress,.70,.98))*visibility
    for(const [index,chip] of defrostChips.entries()) {
      const size=.23+(index%2)*.08
      const lateral=-(.14+index*.17)*spread
      const forward=(index-1.5)*.10*spread
      const sin=Math.sin(player.yaw),cos=Math.cos(player.yaw)
      draw(chip,left.x+lateral*cos+forward*sin,left.y+.14*index*spread-spread**2*.59,
        left.z+lateral*sin-forward*cos,size,size,.75*chipAlpha,-side*spread*(index+1),ICE)
    }
  }

  function drawLanding(player,now,motion) {
    const age=now-player.modeSince
    const spread=motion?smoothstep(age,0,200):.54
    draw(landFrost,player.x,(player.groundY??0)+.078,player.z,.71+.68*spread,.31+.24*spread,
      .51*timeFade(age,18,220),0,ICE)
  }

  function clearSwordTrail() {
    swordTrailCast=null
    swordTrailFacing=null
    lastSwordTipAt=-Infinity
    swordTrailSlot=0
    for (const segment of swordTrail) segment.at=-Infinity
  }

  function traceSwordTip(now, age, skill) {
    const canTrace = age>=-Math.min(88,skill.windup*.33) && age<=Math.min(76,(skill.duration-skill.windup)*.80)
    if (canTrace && now>lastSwordTipAt && now-lastSwordTipAt<=60 && swordTip.distanceToSquared(nextSwordTip)>.0025) {
      const segment=swordTrail[swordTrailSlot]
      segment.from.copy(swordTip)
      segment.to.copy(nextSwordTip)
      segment.at=now
      swordTrailSlot=(swordTrailSlot+1)%swordTrail.length
    }
    swordTip.copy(nextSwordTip)
    lastSwordTipAt=now
  }

  function drawSwordTrail(now, camera) {
    if (!swordTrailFacing) return
    const {x,z,yaw}=swordTrailFacing
    measureLouiseEffectProfile(louiseView,camera,x,z,yaw)
    for (const {art,from,to,at} of swordTrail) {
      const age=now-at
      if (age<0 || age>=SWORD_TRAIL_LINGER) continue
      const width=Math.min(1.73,from.distanceTo(to)+.53)
      drawStreak(art,camera,(from.x+to.x)*.5,(from.y+to.y)*.5,(from.z+to.z)*.5,width,.32,
        .73*timeFade(age,22,SWORD_TRAIL_LINGER),ICE,to.x-from.x,to.y-from.y,to.z-from.z)
    }
  }

  function drawBlade(player, skill, now, age, motion, glove, camera) {
    const {windup,duration} = skill
    const raised = smoothstep(age,-windup*.55,-windup*.30)
    const cooling = timeFade(age,0,Math.max(1,(duration-windup)*.94))
    if (raised*cooling>.025 && glove && camera) {
      const size=.72+.28*raised
      const through=smoothstep(age,-windup*.33,68)
      const recover=smoothstep(age,74,Math.max(127,(duration-windup)*.70))
      const arc=motion?through*(1-recover):.66
      const azimuth=player.yaw-lerp(-.12,2.68,arc)
      const length=1.40*size*(1-sword.center.x)
      nextSwordTip.set(glove.x+Math.cos(azimuth)*length,glove.y+lerp(.12,-.25,arc),glove.z+Math.sin(azimuth)*length)
      screenA.copy(glove).project(camera)
      screenB.copy(nextSwordTip).project(camera)
      const horizontal=(screenB.x-screenA.x)*camera.aspect,vertical=screenB.y-screenA.y
      const targetAngle=Math.abs(horizontal)+Math.abs(vertical)>.0001 ? Math.atan2(vertical,horizontal) : swordAngle
      const turn = Math.atan2(Math.sin(targetAngle-swordAngle),Math.cos(targetAngle-swordAngle))
      swordAngle = motion&&age>=lastSwordAge ? swordAngle+turn*Math.min((age-lastSwordAge)/70,1) : targetAngle
      lastSwordAge = age
      draw(sword,glove.x,glove.y,glove.z,1.40*size,.70*size,raised*cooling*.98,swordAngle)
      if (motion) traceSwordTip(now,age,skill)
    } else lastSwordAge = -Infinity
    if (age < 0 || age >= 135) return
    const progress = motion ? smoothstep(age,0,120) : .5
    const alpha = timeFade(age,26,135)
    const side = lerp(.22,-.29,progress)
    const x = (glove?.x ?? player.x) + Math.sin(player.yaw)*.44 + Math.cos(player.yaw)*side
    const z = (glove?.z ?? player.z) - Math.cos(player.yaw)*.44 + Math.sin(player.yaw)*side
    const y = glove?.y ?? (player.y ?? 0)+1.28
    const widthFromSides=2*skill.sideReach
    const azimuth=player.yaw+lerp(.35,-.28,progress)
    const dx=Math.cos(azimuth),dz=Math.sin(azimuth)
    drawStreak(bladeEcho,camera,x,y-.075,z,1.98+widthFromSides,1.08,.45*alpha,ICE,dx,.18-.28*progress,dz,.10)
    drawStreak(blade,camera,x,y,z,lerp(1.44,2.15,progress)+widthFromSides,1.40,.97*alpha,0xffffff,dx,.22-.50*progress,dz)
  }

  function drawSwordImpact(event, now, motion, player, artYaw, camera) {
    if (event?.action==='light' && event.damage && swordImpact?.event!==event) {
      swordImpact={event,yaw:player.yaw,artYaw,x:player.x,z:player.z}
    }
    if (!swordImpact) return
    const {at,x,y=0,z}=swordImpact.event
    const age=now-at
    if (age<0 || age>=SWORD_HIT_LINGER) return
    measureLouiseEffectProfile(louiseView,camera,swordImpact.x,swordImpact.z,swordImpact.artYaw)
    const progress=motion?smoothstep(age,0,110):.60
    const size=lerp(.73,1.46,progress)
    draw(swordFracture,x,y+1.11,z,size,size,.94*timeFade(age,31,208),.29+progress*.45,ICE)
    if (!motion) return

    const time=age/SWORD_HIT_LINGER
    const travel=1-(1-time)**2
    const sin=Math.sin(swordImpact.yaw),cos=Math.cos(swordImpact.yaw)
    for (const [index,chip] of swordChips.entries()) {
      const side=(index%2===0?-1:1)*lerp(.21,.77+(index%4)*.19,travel)
      const forward=lerp(.08,.29+.16*(index%3),travel)
      const height=y+1.11+(.56+(index%4)*.26)*time-1.03*time**2
      const width=(.29+(index%3)*.085)*(1-.24*time)
      draw(chip,x+side*cos+forward*sin,height,z+side*sin-forward*cos,width,width*.79,
        .91*timeFade(age,77,SWORD_HIT_LINGER),side+index*.59+travel,ICE)
    }
  }

  function drawBurst(player, skill, age, motion, glove, camera) {
    if (age < 0 || age > 205) return
    const alpha = timeFade(age,65,205)
    const seconds = motion ? smoothstep(age,0,160) : .44
    const x=glove?.x ?? player.x,y=glove?.y ?? (player.y ?? 0)+1.17,z=glove?.z ?? player.z
    if (motion && age<110) {
      const size = lerp(.71,1.12,smoothstep(age,0,75))
      draw(salvoMuzzle,x,y,z,size,size,.69*timeFade(age,19,110),.23,ICE)
    }
    for (const [index, item] of salvo.entries()) {
      if (!motion && index > 0) break
      const side = index === 0 ? 0 : index === 1 ? -1 : 1
      const reach = lerp(.26,skill.range-.40,seconds)
      const forward = side ? reach*Math.cos(.39) : reach
      const lateral = side*(reach*Math.sin(.39)+skill.sideReach*seconds)
      const endX = x + Math.sin(player.yaw)*forward + Math.cos(player.yaw)*lateral
      const endZ = z - Math.cos(player.yaw)*forward + Math.sin(player.yaw)*lateral
      const size = index === 0 ? lerp(2.18,2.68,seconds) : lerp(1.29,1.64,seconds)
      drawStreak(item,camera,endX,y+index*.019,endZ,size,size*.78,alpha*(index ? .84 : .99),0xffffff,endX-x,0,endZ-z)
    }
  }

  function drawPacketHits(event, now, motion, camera, player, artYaw) {
    if (event?.action !== 'burst' || event.type !== 'hit') return
    measureLouiseEffectProfile(louiseView,camera,player.x,player.z,event.yaw??artYaw)
    for (const [index, object] of packetHits.entries()) {
      const packet = index + 1
      if (packet > event.hitIndex || (!motion && packet !== event.hitIndex)) continue
      const age = now-event.at+(event.hitIndex-packet)*skills.burst.packetInterval
      if (age < 0 || age > 228) continue
      const progress = motion ? smoothstep(age,0,190) : .45
      const power = packet === event.hits ? 1 : .81
      const size = lerp(.78,2.06,progress)*power
      const color = event.combo ? 0xd4e6ff : ICE
      const yaw = event.yaw ?? 0
      const stagger = (index-1)*.14
      drawUpright(object,camera,event.x+Math.cos(yaw)*stagger,(event.y ?? 0)+1.12+(index-1)*.16,
        event.z+Math.sin(yaw)*stagger,size,size,power*.98*timeFade(age,24,228),color,yaw,index*.80+.35*progress)
    }
  }

  function drawFan(player, skill, age, motion, camera) {
    const {range,spread,duration,windup} = skill
    const y = player.y ?? 0
    const linger = Math.max(1,duration-windup)
    const castFade = timeFade(age,linger*.35,linger)
    if (age < -spread || age >= linger) return
    const progress = motion ? smoothstep(age,-spread,0) : age < 0 ? .66 : 1
    const alpha = smoothstep(age,-spread,-spread*.85)*castFade
    const chest = y + 1.58
    const reach = lerp(.30,range*.83,progress)
    const width = lerp(.46,2.42+2*skill.sideReach,progress)
    const sourceFade=timeFade(age,-spread*.55,64)
    draw(fanSource,player.x+Math.sin(player.yaw)*.18,chest,player.z-Math.cos(player.yaw)*.18,
      lerp(.34,.79,progress),lerp(.39,.62,progress),.73*alpha*sourceFade,.07,ICE)
    drawUpright(fan,camera,player.x+Math.sin(player.yaw)*reach,chest,player.z-Math.cos(player.yaw)*reach,
      width,lerp(.42,1.45,progress),.91*alpha,0xffffff,player.yaw,-.09)
    if (!motion) return
    const edgeAlpha = smoothstep(progress,.07,.48)*alpha
    for (const [index, object] of fanEdges.entries()) {
      const side = index === 0 ? -1 : 1
      const angle = skill.halfAngle*lerp(.35,.76,progress)
      const forward = Math.cos(angle)*reach
      const lateral = side*(Math.sin(angle)*reach+skill.sideReach*progress)
      drawUpright(object,camera,player.x+Math.sin(player.yaw)*forward+Math.cos(player.yaw)*lateral,chest-.07,
        player.z-Math.cos(player.yaw)*forward+Math.sin(player.yaw)*lateral,
        width*.58,lerp(.38,.91,progress),.62*edgeAlpha,ICE,player.yaw-side*angle,side*.23)
    }
  }

  function fanReachesFloor(y,skill) {
    fanFloorProbe.x=fanCast.x
    fanFloorProbe.y=y
    fanFloorProbe.z=fanCast.z
    return !frostArcMissReason(fanCast,fanFloorProbe,skill)
  }

  function drawFanField(state,now,motion,camera,artYaw) {
    const {player,lastPlayerEvent}=state
    const active=player.mode==='freeze'
    if (active && fanCast.since!==player.modeSince) {
      fanCast.since=player.modeSince
      fanCast.skill=player.skill??skills.freeze
      fanCast.at=fanCast.since+fanCast.skill.windup
      fanCast.released=false
    }
    if (active && !fanCast.released) {
      fanCast.x=player.x
      fanCast.y=player.y??0
      fanCast.z=player.z
      fanCast.yaw=player.yaw
      fanCast.artYaw=artYaw
    }
    if (lastPlayerEvent?.action==='freeze' && lastPlayerEvent.at>=fanCast.at && fanCast.since!==-Infinity &&
      state.now>=fanCast.at && lastPlayerEvent.at<=fanCast.at+1) fanCast.released=true
    if (!active && !fanCast.released) return
    const {x,z,yaw,at}=fanCast
    const {range,spread,halfAngle,sideReach}=fanCast.skill
    const age=now-at
    const growth=motion?smoothstep(age,-spread*.68,0):Number(age>=0)
    if (growth<.012 || age>=DRY_ICE_FIELD_END) return

    const alpha=smoothstep(growth,.012,.20)*timeFade(age,DRY_ICE_FIELD_HOLD,DRY_ICE_FIELD_END)
    const reach=range*growth
    const frontX=Math.sin(yaw),frontZ=-Math.cos(yaw)
    const sideX=-frontZ,sideZ=frontX
    const margin=sideReach*lerp(.28,1,growth)
    const tangent=Math.tan(halfAngle)
    fanUniforms.fanOrigin.value.set(x,z)
    fanUniforms.fanForward.value.set(frontX,frontZ)
    fanUniforms.fanReach.value=reach
    fanUniforms.fanMargin.value=margin
    fanUniforms.fanAngleTangent.value=tangent
    fanUniforms.fanOpacity.value=alpha
    fanUniforms.fanFront.value=motion?timeFade(age,0,111):0

    const sideExtent=margin+reach*Math.sin(halfAngle)
    const left=x+Math.min(0,frontX*reach)-Math.abs(sideX)*sideExtent
    const right=x+Math.max(0,frontX*reach)+Math.abs(sideX)*sideExtent
    const near=z+Math.min(0,frontZ*reach)-Math.abs(sideZ)*sideExtent
    const far=z+Math.max(0,frontZ*reach)+Math.abs(sideZ)*sideExtent
    const floorAllowed=fanReachesFloor(0,fanCast.skill)
    const deckAllowed=fanReachesFloor(platform.height,fanCast.skill)
    for (const surface of fanSurfaces) {
      if (!(surface.y===0?floorAllowed:deckAllowed)) continue
      const x0=Math.max(left,surface.x-surface.width/2)
      const x1=Math.min(right,surface.x+surface.width/2)
      const z0=Math.max(near,surface.z-surface.depth/2)
      const z1=Math.min(far,surface.z+surface.depth/2)
      if (x1-x0<.005 || z1-z0<.005) continue
      surface.object.position.set((x0+x1)/2,surface.y+STORM_FLOOR_LIFT,(z0+z1)/2)
      surface.object.scale.set(x1-x0,z1-z0,1)
      surface.object.visible=true
    }

    measureLouiseEffectProfile(louiseView,camera,x,z,fanCast.artYaw)
    const shred=timeFade(age,70,310)
    if (shred>.02) for (const [index,tip] of fanShards.entries()) {
      if (!motion && index%2) continue
      const f=tip.ahead*range
      const s=tip.side*(sideReach+Math.min(f*tangent,Math.sqrt(range*range-f*f)))
      const slack=Math.max(0,Math.abs(s)-margin)
      const distance=Math.hypot(f,slack)
      if (distance>reach || slack>f*tangent) continue
      const px=x+frontX*f+sideX*s,pz=z+frontZ*f+sideZ*s
      const room=bound-Math.max(Math.abs(px),Math.abs(pz))
      if (room<.13) continue
      const floor=frostFloorAt(px,pz)
      if (!(floor===0?floorAllowed:deckAllowed)) continue
      const rise=motion?smoothstep(reach,distance,Math.min(range,distance+.42)):1
      const width=Math.min(room*1.7,.31+(index%3)*.08)
      drawUpright(tip.object,camera,px,floor+.030,pz,width,(.30+(index%4)*.083)*lerp(.29,1,rise),
        .75*alpha*shred*rise,ICE,yaw+index*.66,index%2?.063:-.063)
    }

    if (!motion || growth<.10 || age>=235) return
    const haze=alpha*timeFade(age,26,235)
    for (const [index,wisp] of fanWisps.entries()) {
      const f=reach*(.57+(index%3)*.105)
      const wing=(index-2)*.34
      const s=wing*(margin+Math.min(f*tangent,Math.sqrt(Math.max(0,reach*reach-f*f))))
      const px=x+frontX*f+sideX*s,pz=z+frontZ*f+sideZ*s
      if (Math.max(Math.abs(px),Math.abs(pz))>bound-.27) continue
      const floor=frostFloorAt(px,pz)
      if (!(floor===0?floorAllowed:deckAllowed)) continue
      drawStreak(wisp,camera,px,floor+.24+(index%3)*.10,pz,lerp(.45,1.25,growth),.31+(index%2)*.09,
        (.43+(index%3)*.05)*haze,ICE,frontX+sideX*wing*.35,.07,frontZ+sideZ*wing*.35)
    }
  }

  function drawSpike(player, now, motion, camera, artYaw) {
    let eruption = spikeStart
    if (player.mode === 'spike' && spikeStart?.cast !== player.modeSince) {
      const at = player.modeSince+(player.skill??skills.spike).windup
      if (now < at-SPIKE_CRACK_LEAD) return
      eruption = {
        cast:player.modeSince,at,x:player.targetX,z:player.targetZ,y:player.targetY??0,yaw:player.yaw,
        artYaw,castX:player.x,castZ:player.z,
      }
      // Once hit, the cluster stays at the marked spot through recovery and the next skill.
      if (now>=at) spikeStart=eruption
    }
    if (!eruption) return
    const {x,y,z,yaw,at} = eruption
    const age = now-at
    if (age>=SPIKE_LINGER || (!motion && age<0)) return
    measureLouiseEffectProfile(louiseView,camera,eruption.castX,eruption.castZ,eruption.artYaw)
    const spread = motion ? smoothstep(age,-SPIKE_CRACK_LEAD,26) : 1
    const fade = timeFade(age,156,SPIKE_LINGER)
    const cracks = lerp(.45,1,spread)
    draw(spikeFracture,x,y+.061,z,2.04*cracks,1.87*cracks,.63*spread*fade,yaw+.28,ICE)
    draw(spikeSeams,x,y+.067,z,.97*cracks,.92*cracks,.88*Math.sqrt(spread)*fade,yaw+.48)
    if (age<0) return

    const rise = motion ? smoothstep(age,0,91) : 1
    drawUpright(spike,camera,x,y+.075,z,lerp(1.03,1.61,rise),lerp(.56,2.92,rise),.97*fade,0xffffff,yaw)
    const sin = Math.sin(yaw), cos = Math.cos(yaw)
    for (const [index,pillar] of spikePillars.entries()) {
      if (motion ? age<pillar.delay : index%2!==0) continue
      const px = x+pillar.side*cos+pillar.forward*sin
      const pz = z+pillar.side*sin-pillar.forward*cos
      if (Math.max(Math.abs(px),Math.abs(pz))>=bound-.06) continue
      const lift = motion ? smoothstep(age,pillar.delay,pillar.delay+64) : 1
      drawUpright(pillar.art,camera,px,frostFloorAt(px,pz)+.075,pz,pillar.width*lerp(.69,1,lift),pillar.height*lerp(.24,1,lift),
        .87*fade*lerp(.35,1,lift),pillar.tint,yaw+index*.39,pillar.lean)
    }
  }

  function layoutRail(object,path,from,to,opacity) {
    if (to-from < .001 || opacity < .008) return
    const position=object.geometry.attributes.position
    for (let index=0;index<=TRAIL_SEGMENTS;index++) {
      const t=lerp(from,to,index/TRAIL_SEGMENTS)
      const point=sampleFrostSlide(path,t)
      const a=sampleFrostSlide(path,Math.max(0,t-.004))
      const b=sampleFrostSlide(path,Math.min(1,t+.004))
      const scale=RAIL_HALF_WIDTH/Math.max(.0001,Math.hypot(b.x-a.x,b.z-a.z))
      const x=(b.z-a.z)*scale,z=(a.x-b.x)*scale
      position.setXYZ(index*2,point.x+x,point.y+.06,point.z+z)
      position.setXYZ(index*2+1,point.x-x,point.y+.06,point.z-z)
    }
    position.needsUpdate=true
    object.material.opacity=opacity
    object.visible=true
  }

  function paintSlideTrail(segments,path,start,end,opacity,color) {
    if (opacity < .008) return
    for (const [index,object] of segments.entries()) {
      const from=Math.max(start,index/TRAIL_SEGMENTS)
      const to=Math.min(end,(index+1)/TRAIL_SEGMENTS)
      if (to <= from) continue
      const a = sampleFrostSlide(path,from)
      const b = sampleFrostSlide(path,to)
      const distance = Math.hypot(b.x-a.x,b.z-a.z)
      if (distance < .015) continue
      const y = (a.y+b.y)/2
      trailAxis.set(b.x-a.x,b.y-a.y,b.z-a.z)
      draw(object,(a.x+b.x)/2,y+.071,(a.z+b.z)/2,trailAxis.length()+.12,1.78,opacity,color)
      trailAcross.set(b.z-a.z,0,a.x-b.x).normalize()
      trailNormal.crossVectors(trailAxis.normalize(),trailAcross)
      trailFrame.makeBasis(trailAxis,trailAcross,trailNormal)
      object.quaternion.setFromRotationMatrix(trailFrame)
    }
  }

  function drawSlide(state, now, motion, camera) {
    const {slidePath:path,slideProgress=0,slideStopped,player} = state
    if (!path || now > path.endsAt+220) return
    if (shownSlidePath !== path) {
      shownSlidePath=path
      slideStopAt=null
    }
    if (slideStopped && slideStopAt===null) slideStopAt=player.mode==='slideCut'?player.modeSince:now
    const yaw=Math.atan2(path.targetX-path.startX,path.startZ-path.targetZ)
    measureLouiseEffectProfile(louiseView,camera,path.startX,path.startZ,yaw)
    const castAt=path.startsAt-skills.slide.windup
    const reveal=motion?lerp(.48,1,smoothstep(now,castAt,castAt+86)):1
    const fade=timeFade(now,path.endsAt,path.endsAt+220)
    const ahead=(slideStopAt===null?1:timeFade(now,slideStopAt,slideStopAt+155))*fade*reveal
    // The rail is visible to the endpoint from the cast; the traversed portion glows brighter.
    layoutRail(railAhead,path,slideProgress,1,.28*ahead)
    paintSlideTrail(trailAhead,path,slideProgress,1,.73*ahead,0xdcfaff)
    layoutRail(railTraveled,path,0,slideProgress,.43*fade)
    paintSlideTrail(trail,path,0,slideProgress,.94*fade,0xffffff)
    if (motion && slideProgress>0) {
      const tip = sampleFrostSlide(path,Math.max(0,slideProgress-.056))
      draw(slideDust,tip.x,tip.y+.12,tip.z,1.30,.75,.53*fade,.07,ICE)
    }
  }

  function drawStorm(player, skill, age, motion, camera) {
    const {windup,range,duration} = skill
    const release = duration - windup
    const y = player.y ?? 0
    if (age < 0) {
      const charge = smoothstep(age,-windup,0)
      draw(stormRing,player.x,y+.073,player.z,range,range,.39+charge*.34)
      const span = 2.77 + charge*1.07
      draw(stormFloor,player.x,y+.067,player.z,span,span,.24+charge*.27,charge*.7,VIOLET)
      drawUpright(stormRelease,camera,player.x,y+.83,player.z,1.36,1.36,.17+charge*.23,VIOLET,player.yaw,-charge*.6)
      return
    }
    const growth = motion ? smoothstep(age,0,release) : 1
    const fade = timeFade(age,Math.min(89,release*.75),release+42)
    draw(stormRing,player.x,y+.073,player.z,range,range,.47*fade)
    const span = lerp(3.34,4.42,growth)
    draw(stormFloor,player.x,y+.067,player.z,span,span,.35*fade,.39+growth*.23,VIOLET)
    drawUpright(stormRelease,camera,player.x,y+.94+growth*.28,player.z,lerp(1.98,3.25,growth),lerp(1.80,2.46,growth),
      .60*fade,0xffffff,player.yaw,-growth*.27)
  }

  function drawStormField(now, motion, event, camera, artYaw) {
    if (event?.action==='ultimate' && event.origin && stormStart?.event!==event) stormStart={event,artYaw}
    if (!stormStart) return
    const { at,origin:{x,y,z} } = stormStart.event
    const { range,riseLimit,dropLimit } = skills.ultimate
    const age = now-at
    if (age < 0 || age >= STORM_ICE_LINGER) return
    measureLouiseEffectProfile(louiseView,camera,x,z,stormStart.artYaw)
    const growth = motion ? lerp(.16,1,smoothstep(age,0,STORM_SPREAD)) : 1
    const radius = range*growth
    stormUniforms.stormCenter.value.set(x,z)
    stormUniforms.stormRadius.value = radius
    stormUniforms.stormOpacity.value = timeFade(age,STORM_ICE_HOLD,STORM_ICE_LINGER)
    stormUniforms.stormFront.value = motion ? timeFade(age,STORM_SPREAD,380) : 0
    stormUniforms.stormHeightWindow.value.set(y-dropLimit,y+riseLimit)
    const wallGrowth=motion?smoothstep(age,38,350):1
    stormUniforms.stormWallGrowth.value=(platform.height+.16)*wallGrowth
    for (const surface of stormSurfaces) {
      const nearestX = Math.max(0,Math.abs(x-surface.x)-surface.width/2)
      const nearestZ = Math.max(0,Math.abs(z-surface.z)-surface.depth/2)
      const height = surface.y-y
      if (height < -dropLimit || height > riseLimit || Math.hypot(nearestX,nearestZ)>=radius) continue
      const left=Math.max(surface.x-surface.width/2,x-radius)
      const right=Math.min(surface.x+surface.width/2,x+radius)
      const near=Math.max(surface.z-surface.depth/2,z-radius)
      const far=Math.min(surface.z+surface.depth/2,z+radius)
      surface.object.position.set((left+right)/2,surface.y+STORM_FLOOR_LIFT,(near+far)/2)
      surface.object.scale.set(right-left,far-near,1)
      surface.object.visible=true
    }
    const deckAllowed=platform.height-y>=-dropLimit && platform.height-y<=riseLimit
    if (deckAllowed && wallGrowth>0) for (const wall of stormWalls) {
      const nearestX=Math.max(0,Math.abs(x-wall.x)-wall.width/2)
      const nearestZ=Math.max(0,Math.abs(z-wall.z)-wall.depth/2)
      wall.object.visible=Math.hypot(nearestX,nearestZ)<radius
    }

    const shardFade=timeFade(age,810,STORM_SHARD_LINGER)
    if (shardFade>.01) for (const {distance,dx,dz,angle,band,index,height,width,spire} of stormClusters) {
      if (distance>growth || (!motion && index%2)) continue
      const px=x+dx*range,pz=z+dz*range
      const room=bound-Math.max(Math.abs(px),Math.abs(pz))
      if (room<.085) continue
      const floor = frostFloorAt(px,pz)
      if (floor-y>riseLimit || y-floor>dropLimit) continue
      const spread=motion?smoothstep(growth,distance-.018,Math.min(1,distance+.108)):1
      const span=Math.min(width,room*1.78)
      const tint = (index+band)%3===0 ? VIOLET : ICE
      drawUpright(spire,camera,px,floor+.031,pz,span,height*lerp(.34,1,spread),.91*shardFade*spread,tint,
        angle+Math.PI/2,.07*Math.sin(index*2.39))
    }
    if (motion) for (const [index, object] of stormMist.entries()) {
      const angle = index*TAU/stormMist.length+.38
      const px = x+Math.cos(angle)*radius*.79
      const pz = z+Math.sin(angle)*radius*.79
      if (Math.max(Math.abs(px),Math.abs(pz))>=bound-.12) continue
      const floor = frostFloorAt(px,pz)
      if (floor-y>riseLimit || y-floor>dropLimit) continue
      draw(object,px,floor+.52+.14*(index%3)+.31*growth,pz,1.45,.64,.28*timeFade(age,215,490),angle*.11,ICE)
    }
  }

  function drawGrab(state, now, motion, glove, head, facing, camera, artYaw) {
    const { grab,player,lastPlayerEvent:event } = state
    if (grab && player.mode === 'grab' && glove && now < grab.impactAt) {
      measureLouiseEffectProfile(louiseView,camera,player.x,player.z,artYaw)
      const hold = grab.impactAt-grab.caughtAt
      const progress = (now-grab.caughtAt)/hold
      const formed = smoothstep(progress,.46,.78)
      if (formed>0) {
        const swing = smoothstep(now,grab.impactAt-Math.min(72,hold*.288),grab.impactAt)
        const size = motion ? lerp(.40,1.68,formed) : 1.53
        const angle = lerp(-.47,1.16,swing)
        draw(hammer,glove.x,glove.y,glove.z,size,size,Math.min(.98,formed*1.75),angle*facing)
      }
      if (motion) {
        const gathering = smoothstep(progress,.36,.79)
        const fade = smoothstep(progress,.36,.51)*timeFade(progress,.67,.83)
        if (fade>.008) {
          draw(hammerGlint,glove.x,glove.y,glove.z,.45+gathering*.36,.46+gathering*.36,.87*fade,-gathering*.46)
          for (const [index, chip] of hammerChips.entries()) {
            const angle = index*TAU/hammerChips.length+gathering*1.48
            const radius = lerp(.64,.13,gathering)
            const lateral=Math.cos(angle)*radius
            const forward=Math.sin(angle+index*.51)*radius*.48
            const sin=Math.sin(player.yaw),cos=Math.cos(player.yaw)
            draw(chip,glove.x+lateral*cos+forward*sin,glove.y+Math.sin(angle)*radius,glove.z+lateral*sin-forward*cos,
              .27,.21,.92*fade,angle+.40,ICE)
          }
        }
      }
    }

    const sinceHit = event?.type === 'grabImpact' ? now-event.at : Infinity
    const duration = motion ? HAMMER_LINGER : 220
    if (sinceHit < 0 || sinceHit >= duration) return
    if (shatterEvent !== event) {
      shatterEvent = event
      shatterYaw = event.yaw ?? player.yaw
      shatterFacing.x=player.x
      shatterFacing.z=player.z
      shatterFacing.yaw=artYaw
      if (head) shatterPoint.copy(head)
      else shatterPoint.set(event.x,(event.y ?? 0)+1.66,event.z)
    }
    measureLouiseEffectProfile(louiseView,camera,shatterFacing.x,shatterFacing.z,shatterFacing.yaw)
    const {x,y,z} = shatterPoint
    const flash = motion ? smoothstep(sinceHit,0,112) : .46
    const flashFade = timeFade(sinceHit,30,motion ? 186 : duration)
    const scale = lerp(.91,2.29,flash)
    drawUpright(hammerBreak,camera,x,y,z,scale,scale,.97*flashFade,0xffffff,shatterYaw,.15+flash*.43)
    if (!motion) return

    const ripple = lerp(.31,1.12,smoothstep(sinceHit,0,155))
    draw(hammerRing,x,frostFloorAt(x,z)+.065,z,ripple,ripple,.41*timeFade(sinceHit,54,220))
    const elapsed = sinceHit/duration
    const travel = 1-(1-elapsed)**2
    const fade = timeFade(sinceHit,114,duration)
    for (const [index, object] of breakBits.entries()) {
      const cap = index<2
      const angle = shatterYaw + (cap ? (index===0 ? -.92 : .92) : index*2.40)
      const reach = lerp(.18,(cap ? 1.09 : .94)+(index%3)*.22,travel)
      const px = x+Math.sin(angle)*reach+Math.sin(shatterYaw)*.53*travel
      const pz = z-Math.cos(angle)*reach-Math.cos(shatterYaw)*.53*travel
      const lift = (.72+(index%4)*.38)*elapsed-1.94*elapsed**2
      const size = (cap ? .57 : .32+(index%3)*.06)*(1-elapsed*.27)
      draw(object,px,Math.max(frostFloorAt(px,pz)+.09,y+lift),pz,size,size*(cap ? 1.55 : .74),
        .96*fade,angle+(index%2===0 ? -1 : 1)*(1.28*travel),cap ? 0xffffff : ICE)
    }
  }

  function drawTargetState(rival, now, motion, camera) {
    if (rival.mode === 'frozen') {
      const glow = motion ? .84+.13*Math.sin((now-rival.modeSince)*.014) : .89
      const y = rival.y ?? 0
      const down = rival.freezePose === 'down'
      drawUpright(frostCoat,camera,rival.x,y+.075,rival.z,1.58,down?.64:1.58,.47*glow,ICE,rival.yaw)
      draw(frostShine,rival.x,y+(down?.22:1.02),rival.z,1.28,down?.65:1.32,.52*glow,-.08,ICE)
      return
    }
    const thaw = rival.thawEffect
    if (!thaw) return
    const age = now-thaw.at
    const duration = motion ? 220 : 135
    if (age < 0 || age >= duration) return
    const fade = timeFade(age,22,duration)
    const progress = age/duration
    const speed = 1-(1-progress)**2
    const height = thaw.y+(thaw.down?.26:.97)
    const size = motion ? lerp(.87,1.36,speed) : .94
    draw(thawCrack,thaw.x,height,thaw.z,size,thaw.down?size*.69:size,.60*fade,.18,ICE)
    if (!motion) return
    for (const [index, object] of thawChips.entries()) {
      const angle = .28+index*TAU/thawChips.length
      const radius = lerp(.28,.95+(index%3)*.14,speed)
      const lift = (.42+(index%3)*.24)*progress-.63*progress**2
      const size = lerp(.29,.20,progress)
      draw(object,thaw.x+Math.cos(angle)*radius,Math.max(thaw.y+.09,height+lift),thaw.z+Math.sin(angle)*radius,
        size,size*.74,.78*fade,angle+speed*.59,ICE)
    }
  }

  function drawHit(event, now, motion) {
    if ((!event?.damage && event?.type!=='launch') || ['grab','burst','light'].includes(event.action)) return
    const age = now-event.at
    if (age < 0 || age > 264) return
    const progress = motion ? smoothstep(age,0,227) : .6
    const scale = lerp(.53,1.26,progress)
    const y = (event.y ?? 0)+(event.action==='spike'||event.action==='slide'?.55:1.11)
    draw(hit,event.x,y,event.z,scale,scale,.84*timeFade(age,31,264),.37+progress*.52,
      event.action === 'ultimate' ? VIOLET : ICE)
  }

  function attachArtwork(artwork,name,loaded) {
    if (name==='main') {
      // The two largest fragments use the same normalized crops at both resolutions.
      loaded.hammerCaps=HAMMER_CAPS.map(([x,y,width,height])=>{
        const cap=loaded.maps[tiles.hammer].clone()
        cap.offset.x+=cap.repeat.x*x/TILE_SIZE
        cap.offset.y+=cap.repeat.y*(1-(y+height)/TILE_SIZE)
        cap.repeat.x*=width/TILE_SIZE
        cap.repeat.y*=height/TILE_SIZE
        cap.needsUpdate=true
        return cap
      })
    }
    artwork.set(name,loaded)
    bindArtwork[name]()
    if (name==='main' && artwork===standardArtwork) {
      releaseEffectAtlas(fallbackIce)
      fallbackIce=null
    }
  }

  async function loadStandardEffect(loader,name,artwork) {
    const loaded=await loadEffectArtwork(loader,artwork)
    if (!loaded) return false
    if (disposed) {
      releaseEffectAtlas(loaded)
      return false
    }
    attachArtwork(standardArtwork,name,loaded)
    return true
  }

  function resetHighEffects() {
    highArtRequest=null
    if (!detailedArtwork.size) return
    const previous=Array.from(detailedArtwork.values())
    detailedArtwork.clear()
    bindIceMaps()
    bindJactonMaps()
    bindProfiles()
    bindStormIce()
    previous.forEach(releaseEffectAtlas)
  }

  async function setHighArt(enabled,prepareTexture) {
    if (disposed) return
    if (!enabled) {
      resetHighEffects()
      return
    }
    if (!loading || highArtRequest) return
    const request=Symbol()
    highArtRequest=request
    const isCurrent=()=>!disposed && highArtRequest===request
    await loading
    if (!isCurrent()) return

    const loader=new THREE.TextureLoader()
    const requests=Object.entries(effectArtwork).map(([name,artwork])=>[name,loadEffectArtwork(loader,artwork,true)])
    for (const [name,pending] of requests) {
      const loaded=await pending
      if (!loaded) continue
      try {
        // Upload at most one HD sheet at a time, after its standard fallback is available.
        if (isCurrent() && await prepareTexture?.(loaded.maps?.[0]??loaded.texture)!==false && isCurrent()) {
          attachArtwork(detailedArtwork,name,loaded)
          continue
        }
      } catch {
        // A failed GPU upload leaves the standard effect active.
      }
      releaseEffectAtlas(loaded)
    }
  }

  return {
    loadArt() {
      if (disposed) return Promise.resolve(false)
      if (!loading) {
        const loader=new THREE.TextureLoader()
        const required=[]
        for (const [name,artwork] of Object.entries(effectArtwork)) {
          const ready=loadStandardEffect(loader,name,artwork)
          if (!artwork.background) required.push(ready)
        }
        loading=Promise.all(required).then(()=>standardArtwork.has('main'))
      }
      return loading
    },
    setHighArt,
    preparationResources() {
      const textures=[mainArtwork().maps[0],fallbackEnergy.maps[0]]
      for (const name of Object.keys(effectArtwork)) {
        if (name==='main') continue
        const active=selected(name)
        if (active) textures.push(active.maps?.[0]??active.texture)
      }
      return {
        textures,
        objects:layer.children,
      }
    },
    update(state,{
      now=state.now,reducedMotion=false,glove,hands,head,camera,grabSide=0,
      grabHammerFacing=grabSide>0?-1:1,jactonGlove,mementoPalms,louiseFacing=state.player.yaw,
    }={}) {
      const nextPalette=isFrostJactonEnraged(state.rival)?'crimson':'violet'
      if (nextPalette!==activeJactonPalette) {
        activeJactonPalette=nextPalette
        bindJactonMaps()
      }
      for (const object of layer.children) object.visible = false
      if (state.now < previousTime) {
        stormStart = spikeStart = shatterEvent = shownSlidePath = slideStopAt = swordImpact = null
        fanCast.since=-Infinity
        fanCast.released=false
        clearSwordTrail()
      }
      previousTime = state.now
      const {player,rival,lastPlayerEvent} = state
      if (player.mode !== 'light') lastSwordAge = -Infinity
      const motion = !reducedMotion
      if (!motion && swordTrailCast!==null) clearSwordTrail()
      if (motion && player.mode==='light' && swordTrailCast!==player.modeSince) {
        clearSwordTrail()
        swordTrailCast=player.modeSince
        swordTrailFacing={x:player.x,z:player.z,yaw:louiseFacing}
      }
      const skill = player.skill??skills[player.mode]??FROST_RULES.hiddenSkills?.[player.mode]
      const age = now-player.modeSince-(skill?.windup??0)
      measureLouiseEffectProfile(louiseView,camera,player.x,player.z,louiseFacing)
      switch (player.mode) {
        case 'light': drawBlade(player,skill,now,age,motion,glove,camera); break
        case 'burst': drawBurst(player,skill,age,motion,glove,camera); break
        case 'freeze': drawFan(player,skill,age,motion,camera); break
        case 'ultimate': drawStorm(player,skill,age,motion,camera); break
        case 'slideCut': if(skill) drawSlideCut(player,skill,now,motion,hands,camera); break
        case 'defrost': if(skill) drawDefrost(player,(now-player.modeSince)/skill.duration,motion,hands?.left,camera,1,louiseFacing); break
        case 'landing': drawLanding(player,now,motion); break
        default: break
      }
      if(motion&&hands?.defrostExit) {
        const {progress,opacity,left,yaw=louiseFacing}=hands.defrostExit
        drawDefrost(player,progress,motion,left,camera,opacity,yaw)
      }
      drawFanField(state,now,motion,camera,louiseFacing)
      drawSlide(state,now,motion,camera)
      drawSpike(player,now,motion,camera,louiseFacing)
      drawStormField(now,motion,lastPlayerEvent,camera,louiseFacing)
      drawGrab(state,now,motion,glove,head,grabHammerFacing,camera,louiseFacing)
      drawPacketHits(lastPlayerEvent,now,motion,camera,player,louiseFacing)
      measureLouiseEffectProfile(louiseView,camera,player.x,player.z,louiseFacing)
      drawTargetState(rival,now,motion,camera)
      drawReaper(state,now,motion,jactonGlove,camera)
      drawParadox(state,now,motion,jactonGlove,camera)
      drawMemento(state,now,motion,mementoPalms,camera)
      drawCutOff(state,now,motion,camera)
      drawJactonHit(state,now,motion,camera)
      drawCutOffArmor(rival,now,motion,camera)
      if (motion) drawSwordTrail(now,camera)
      measureLouiseEffectProfile(louiseView,camera,player.x,player.z,lastPlayerEvent?.yaw??louiseFacing)
      drawHit(lastPlayerEvent,now,motion)
      // The confirmed sword impact persists during follow-up skills as its shards fall.
      drawSwordImpact(lastPlayerEvent,now,motion,player,louiseFacing,camera)
    },
    dispose() {
      if (disposed) return
      disposed = true
      layer.removeFromParent()
      for (const material of materials) material.dispose()
      for (const geometry of geometries) geometry.dispose()
      for (const artwork of [fallbackIce,fallbackEnergy,...standardArtwork.values(),...detailedArtwork.values()]) releaseEffectAtlas(artwork)
    },
  }
}
