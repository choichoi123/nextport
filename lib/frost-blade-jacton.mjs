import { rivalPractice, stepBlade } from './frost-blade-drill.mjs'
import { Bone, Group, MathUtils, Skeleton, SkinnedMesh, BufferAttribute, Vector3, Quaternion } from 'three'
import { clearGrabSoles, poseJactonGait, turnJacton } from './frost-blade-jacton-gait.mjs'
import { makeJactonHand } from './frost-blade-jacton-hand.mjs'
import { makeJactonAttackPose } from './frost-blade-reaper-pose.mjs'
import { batchHair } from './frost-atelier.mjs'
import { buildPortrait } from './frost-atelier-head.mjs'
import { buildJactonBody } from './frost-atelier-jacton.mjs'

const { smoothstep: ease, DEG2RAD: rad } = MathUtils
const hipsY = .96

// Rest positions are in the coordinates of the uniform. The weight pass
// runs before batching, so fingers and coat buttons cannot follow a thigh.
function bindUniform(root) {
  const bones = [], joints = {}
  function add(name, parent, x, y, z) {
    const b = new Bone()
    b.name = name
    joints[name] = { b, x, y, z, index: bones.length }
    bones.push(b)
    b.position.set(x, y, z)
    if (parent) b.position.sub(joints[parent])
    const owner = parent ? joints[parent].b : root
    owner.add(b)
  }
  add('hips', null, 0, hipsY, 0)
  add('chest', 'hips', 0, 1.135, 0)
  for (const s of [-1, 1]) {
    const side = s < 0 ? 'R' : 'L'
    const arm = 'arm' + side, leg = 'leg' + side
    add(arm, 'chest', .206*s+.005, 1.419+.012*s, -.014+.004*s)
    add('elbow'+side, arm, .263*s, 1.178+.012*s, -.032+.004*s)
    add(leg, 'hips', .08*s-.013, .953, -.011)
    add('knee'+side, leg, .137*s, .539, s<0 ? -.004 : .087)
    add('ankle'+side, 'knee'+side, s<0 ? -.157 : .189, .133, s<0 ? -.047 : .068)
  }
  add('wristL','elbowL',.287,.958,.072)
  add('gloveL','wristL',.287,.958,.072)

  const outfit = buildJactonBody((g, region) => {
    const v = g.attributes.position, size = v.count * 4
    const weights = new Float32Array(size), indices = new Uint16Array(size)
    const side = region.at(-1)
    const arm = region.startsWith('arm'), leg = region.startsWith('leg')
    const keys = region==='gloveL' ? [region] : arm ? ['chest', region, 'elbow'+side] :
      leg ? ['hips', region, 'knee'+side, 'ankle'+side] :
      ['hips', 'chest', side==='R'?'legR':'legL']
    const ids = keys.map(key => joints[key].index)
    for (let i=0; i<v.count; i++) {
      const y=v.getY(i), k=i*4
      indices.set(ids, k)
      if (region==='gloveL')weights[k]=1
      else if (arm) {
        const h=y-(side==='R' ? -.012 : .012)
        const a=ease(h, 1.343, 1.515), e=1-ease(h, 1.088, 1.268)
        weights[k]=a
        weights[k+1]=1-a-e
        weights[k+2]=e
      } else if (leg) {
        const hip=ease(y, .832, 1.012), thigh=ease(y, .43, .644), calf=ease(y, .165, .252)
        weights[k]=hip
        weights[k+1]=thigh-hip
        weights[k+2]=calf-thigh
        weights[k+3]=1-calf
      } else {
        const chest=ease(y, 1.012, 1.27)
        // Each half of the split follows its own thigh, even at the
        // overlapping front edges. Match the trouser weights all around
        // the hips so raised or trailing legs stay beneath the coat.
        const skirt=1-ease(y, .832, 1.012)
        weights[k]=1-chest-skirt
        weights[k+1]=chest
        weights[k+2]=skirt
      }
    }
    g.setAttribute('skinIndex', new BufferAttribute(indices, 4))
    g.setAttribute('skinWeight', new BufferAttribute(weights, 4))
  },{grip:true,tailored:true})
  root.updateMatrixWorld(true)
  const skeleton = new Skeleton(bones)
  for (const part of outfit.children) {
    const mesh = new SkinnedMesh(part.geometry, part.material)
    mesh.name = part.name
    mesh.bind(skeleton, root.matrixWorld)
    mesh.frustumCulled = false
    root.add(mesh)
  }
  return Object.fromEntries(bones.map(b => [b.name,b]))
}

// Hips Y/Z and pitch, ribs pitch/twist, head pitch/tilt, then left and
// right shoulder pitch/spread/elbow and hip/knee/ankle angles (degrees).
const ready = [hipsY,0,0, 3,-4, -4,1,  -6,0,-10,  1,3,-16,   0,0,0, 0,0,0]
const floor = [.18,0,-89, 1,0, 7,-6,  1,36,-2,   3,44,-4,   -5,18,-9, -10,13,-8]
const fall = [
  [0, ready],
  [.12,[.963,-.024,-8, -9,-21, -14,7,  -28,15,-27, -13,34,-25,   2,5,11,  6,4,9]],
  [.39,[.789,0,-36, -8,-16, 2,11,  -42,28,-24, -29,54,-11,   -17,19,-13,  -2,9,15]],
  [.72,[.5,.032,-70, 4,-7, 18,4,  -7,48,-6, 5,63,0,   -20,26,-24, -12,20,4]],
  [.94,[.202,0,-93, 4,-3, 19,-4,  3,39,-1, 5,46,0,   -10,23,-15, -11,16,-7]],
  [1, floor],
]
// Weight rolls up onto the shoulder blades, knees tuck, boots kick down,
// the chest comes forward and the knees absorb the return to standing.
const rise = [
  [0, floor],
  [.08,[.188,0,-87, 3,0, 10,-10,  0,34,-5, -2,42,-6,   -3,15,-8, -10,8,-7]],
  [.28, floor],
  [.45,[.267,-.04,-101, 1,0, 22,0,  -27,16,-34, -31,18,-30,   -43,59,-26, -47,57,-16]],
  [.56,[.594,-.12,-58, 11,4, 21,4,  -45,32,-10, -36,38,-7,   -21,17,-4, -26,17,-12]],
  [.67,[.92,-.048,-7, 20,5, -5,3,  -29,30,-14, -27,34,-9,   -24,22,-5, -35,36,-14]],
  [.76,[.89,-.07,12, 17,7, -12,2,  -22,21,-17, -24,28,-9,   -31,28,-9, -40,46,-18]],
  [1, ready],
]

// Monotone cubic interpolation keeps velocity continuous at pose keys
// without joint overshoot. Sampling is stateless for slow motion and seeks.
function track(keys) {
  const tangent = keys.map(([t, pose], i) => pose.map((x, j) => {
    if (!i || i===keys.length-1) return 0
    const a=(x-keys[i-1][1][j])/(t-keys[i-1][0])
    const b=(keys[i+1][1][j]-x)/(keys[i+1][0]-t)
    return a*b > 0 ? 2*a*b/(a+b) : 0
  }))
  return (t, out) => {
    let i=0
    while (i+2<keys.length && keys[i+1][0]<t) i++
    const [start,a]=keys[i], [end,b]=keys[i+1]
    const dt=end-start, u=MathUtils.clamp((t-start)/dt,0,1), v=1-u
    for (let j=0; j<a.length; j++) {
      out[j]=a[j]+(b[j]-a[j])*u*u*(3-2*u)+u*v*dt*(v*tangent[i][j]-u*tangent[i+1][j])
    }
  }
}
const sampleFall = track(fall), sampleRise = track(rise)
const legNames=['legL','kneeL','ankleL','legR','kneeR','ankleR']

function blend(p,from,weight) {
  for(let i=0;i<p.length;i++) p[i]=MathUtils.lerp(p[i],from[i],weight)
}

// A two-bone solve plants both boots back on the original footprints.
// Local leg flexion is around X; the X separation of the feet is fixed.
function plantFoot(b,side,mix) {
  const hip=b['leg'+side], knee=b['knee'+side], ankle=b['ankle'+side]
  const h=hip.position, k=knee.position, a=ankle.position
  const root=b.hips, pitch=root.rotation.x
  const sin=Math.sin(pitch), cos=Math.cos(pitch)
  const dz=h.z+k.z+a.z-(root.position.z+h.y*sin+h.z*cos)
  const dy=root.position.y+h.y*cos-h.z*sin-(hipsY+h.y+k.y+a.y)
  const d=Math.hypot(dy,dz), dir=Math.atan2(dz,dy)
  const l1=Math.hypot(k.y,k.z), l2=Math.hypot(a.y,a.z)
  const angle=(l,r) => Math.acos(MathUtils.clamp((d*d+l*l-r*r)/(2*d*l),-1,1))
  const thigh=Math.atan2(k.z,-k.y)-dir-angle(l1,l2)
  const calf=Math.atan2(a.z,-a.y)-dir+angle(l2,l1)
  hip.rotation.x=MathUtils.lerp(hip.rotation.x,thigh-pitch,mix)
  knee.rotation.x=MathUtils.lerp(knee.rotation.x,calf-thigh,mix)
  ankle.rotation.x=MathUtils.lerp(ankle.rotation.x,-calf,mix)
}

export function makeJacton(skinTexture) {
  const root = new Group()
  root.name = 'Jacton'
  const b = bindUniform(root)
  const portrait = buildPortrait(true, skinTexture)
  const head = portrait.children[0]
  head.name = 'Head'
  batchHair(head)
  b.chest.add(portrait)
  portrait.position.y -= 1.135
  const blade=makeJactonHand()
  blade.root.position.sub(b.elbowR.getWorldPosition(new Vector3()))
  b.elbowR.add(blade.root)
  b.wristL.add(blade.left)
  const attacks=makeJactonAttackPose(b,head,blade,track)
  root.traverse(m => { if (m.isMesh) m.castShadow = m.receiveShadow = true })

  // Held by the collar: weight sinks onto both boots, head slightly
  // forward of the shoulders. The pulled coat meets Louise's left glove.
  const held=[.781,0,8, 10,-3, 4,-4,  -6,18,-32, -13,13,-59]
  b.hips.position.y=held[0]
  b.hips.rotation.x=held[2]*rad
  plantFoot(b,'L',1)
  plantFoot(b,'R',1)
  held.push(...legNames.map(name=>b[name].rotation.x/rad))
  b.hips.position.y=hipsY
  for(const bone of Object.values(b))bone.rotation.x=0

  const p = new Float32Array(ready.length)
  const catches = new WeakMap()
  const joints=[...Object.values(b),head,blade.root]
  const up=new Vector3(0,1,0), offset=new Vector3(), turn=new Quaternion(), startRotation=new Quaternion()
  // Reconstruct the outgoing pose on demand. Sampling before the actual
  // launch also covers the final Shard packet and a launch deferred to thaw.
  // Never infer the pose from the previously rendered frame (seeks skip it).
  function interruptedPose(seed, at, louise, fatalSlide=false) {
    if (!seed || seed.now >= at) return
    let cache=catches.get(seed)
    if(!cache) catches.set(seed,cache=new Map())
    if(cache.has(at))return cache.get(at)
    // A slide resolves at the end of the first step that overlaps. Replaying
    // up to at - epsilon may still overlap, recursively relaunching the
    // target. Reconstruct its incoming pose without a second contact.
    const source=seed.player.mode==='slide'?{...seed,slideHasHit:true}:seed
    const before = stepBlade(source,Math.max(0,at-seed.now-.001))
    if (before.rival.modeSince>=at) return
    let target
    if(louise && before.rival.mode==='mementoReach'){
      const neg=new Vector3(),pos=new Vector3()
      louise.sampleCastCollars(before,seed,neg,pos)
      target={collarPosition:(s,out)=>out.copy(s<0?neg:pos)}
    }
    pose(before,seed,target)
    const from=p.slice()
    // Include the planting solve, any lift, and the collar pull.
    const y=b.hips.position.y
    from[0]=y-Math.max(0,before.rival.y-before.rival.groundY)
    from[1]=b.hips.position.z
    for(const [i,name] of legNames.entries())from[13+i]=b[name].rotation.x/rad
    const entry={from,y,rival:before.rival}
    // A planted boot and a turning torso have rotations on all three
    // axes. Keep these, including the short stagger between Shard hits.
    if(fatalSlide||['idle','hurt','chase','recover','cutOff'].includes(before.rival.mode)||/^(reaper|paradox|memento)/.test(before.rival.mode)){
      entry.hips=b.hips.position.clone()
      entry.joints=joints.map(joint=>joint.quaternion.clone())
      entry.grapple=blade.left.visible
    }
    cache.set(at,entry)
    return entry
  }

  function pose(state,seed,louise) {
    const {rival, player, now, lastPlayerEvent}=state
    const { mode, modeSince, modeUntil } = rival
    const age=now-modeSince
    // Cut Off adds its height after blending the grounded takeoff pose.
    let lift = mode==='cutOff'&&rival.hp>0?0:Math.max(0,rival.y-rival.groundY)
    let t = age/(modeUntil-modeSince)
    let idle=0, shiftX=0, twist=0, collapse=0, outgoing, mix=0
    // Gameplay can move the rival 0.24 cells instantly or reorient the
    // pair on a catch. Ease out only the visual offset within the new pose.
    function continueFrom(entry,weight) {
      if(!entry || weight<=0)return
      if(entry.joints){outgoing=entry;mix=weight;return}
      const prev=entry.rival
      const dx=prev.x-rival.x, dz=prev.z-rival.z
      const sin=Math.sin(rival.yaw), cos=Math.cos(rival.yaw)
      const yaw=rival.yaw-prev.yaw
      twist=weight*Math.atan2(Math.sin(yaw),Math.cos(yaw))
      shiftX=weight*(-dx*cos-dz*sin+Math.sin(yaw)*entry.from[1])
      const y=MathUtils.lerp(p[0]+lift,entry.y+prev.groundY-rival.groundY,weight)
      blend(p,entry.from,weight)
      p[0]=y-lift
      p[1]+=weight*(dx*sin-dz*cos+(Math.cos(yaw)-1)*entry.from[1])
    }
    if (!rival.hp && lastPlayerEvent?.action==='slide' && lastPlayerEvent.type==='hit') {
      // Lethal glide contact preserves the old mode, even halfway
      // through a rise. Victory replaces it at the end of the glide.
      // Use one impact clock across that boundary, including a hit
      // on the final tick when only the KO state is ever rendered.
      const at=lastPlayerEvent.at
      t=collapse=MathUtils.clamp((now-at)/240,0,1)
      const entry=t<1 ? interruptedPose(seed,at,louise,true) : null
      const recline=entry ? ease(-entry.from[2],8,89) : 0
      sampleFall(MathUtils.lerp(recline,1,t),p)
      p[0]+=.14*(1-recline)*Math.sin(Math.PI*t)
      lift=0
      continueFrom(entry,1-ease(t,0,.65))
    } else if (mode==='ko') {
      lift=0
      p.set(floor)
      t=1
    } else if (rival.hp===0 && lastPlayerEvent &&
      !['held','launch','down'].includes(mode)) {
      // A lethal Shard packet can skip launch. Start falling at that
      // impact, even when the engine waits until recovery to declare KO.
      const at=lastPlayerEvent.at
      const entry=interruptedPose(seed,at,louise)
      t=MathUtils.clamp((now-at)/Math.min(325,player.modeUntil-at),0,1)
      lift*=1-ease(t,0,1)
      if(mode==='frozen'&&rival.freezePose==='down')p.set(floor)
      else {
        sampleFall(t,p)
        p[0]+=.14*Math.sin(Math.PI*t)
      }
      continueFrom(entry,1-ease(t,0,.5))
    } else if (mode==='held') {
      const entry=age<166 && interruptedPose(seed,modeSince,louise)
      lift=Math.max(0, player.y-rival.groundY)
      p.set(held)
      p[1]=Math.hypot(player.x-rival.x,player.z-rival.z)-.989
      const clutch=ease(age,0,166)
      continueFrom(entry,1-clutch)
      if(entry)p[0]+=.15*clutch*(1-clutch)
    } else if (mode==='launch') {
      // A fatal cast ends the simulation when the player recovers. Land by
      // then so that the KO pose doesn't snap out of the airborne pose.
      if (rival.hp===0 && player?.modeUntil>modeSince) {
        t=(now-modeSince)/(Math.min(player.modeUntil,modeUntil)-modeSince)
        lift*=1-ease(t,.6,1)
      }
      // Finish the blend before the earliest possible next cast. Keep a
      // prone target reclined through the kick, without replaying ready.
      const entry=t<.44 && interruptedPose(seed,modeSince,louise)
      const from=entry && (['down','launch'].includes(entry.rival.mode) ||
        (entry.rival.mode==='frozen' && entry.rival.freezePose!=='standing')) && entry.from
      if (from) {
        const reclined=ease(-from[2],12,40)
        sampleFall(t+reclined*.33*(1-t/.44)**2,p)
        blend(p,from,1-ease(t,0,.44))
      } else {
        sampleFall(t,p)
        idle=1-ease(t,0,.11)
        if(entry?.joints)continueFrom(entry,1-ease(age,0,128))
      }
    } else if (mode==='down') {
      const heldImpact=rival.downFromHammer
      const direct=heldImpact || (lastPlayerEvent?.at===modeSince && lastPlayerEvent.type==='down') ||
        // A frozen leap is classified as standing, but thaws into a
        // knockdown above the floor. Only prone targets skip the fall.
        (rival.lastThawedAt===modeSince && rival.freezePose!=='down')
      const fallTime=Math.min(heldImpact?175:280,(modeUntil-modeSince)*.28)
      if(direct && age<fallTime) {
        const entry=interruptedPose(seed,modeSince,louise)
        const f=age/fallTime
        const recline=heldImpact ? .32 : entry ? .54*ease(-entry.from[2],12,43) : 0
        sampleFall(MathUtils.lerp(recline,1,f),p)
        // The knees give before the torso hits the floor. Clear the
        // heels during that rotation without adding an airborne state.
        // A caught airborne target retains a nonzero engine Y even
        // after the collar has visibly pulled him down to glove height.
        lift=heldImpact ? 0 : lift*(1-ease(f,0,1))
        p[0]+=.12*Math.sin(Math.PI*f)
        continueFrom(entry,1-ease(f,0,.57))
        if(heldImpact){
          const buckle=Math.sin(Math.PI*ease(f,0,.61))
          p[5]+=26*buckle
          p[13]-=14*buckle
          p[16]-=23*buckle
          p[14]+=9*buckle
          p[17]+=24*buckle
        }
        collapse=f
      } else if (!rival.hp) {
        p.set(floor)
        lift=0
        collapse=1
      } else {
        lift=0
        // Stay prone between the hammer fall and the final 440 ms get-up.
        if(heldImpact)t=Math.max(.28,1-.72*(modeUntil-now)/440)
        sampleRise(direct ? Math.max(t,.28) : t,p)
        idle=ease(t,.83,1)
      }
    } else if (mode==='hurt') {
      // A hit in the volley recoils through the chest and shoulder before
      // the next packet. It changes no damage, timing or world position.
      const entry=interruptedPose(seed,modeSince,louise)
      p.set(ready)
      p[3]-=12
      p[4]-=9
      p[5]-=7
      p[7]-=12
      p[11]+=10
      continueFrom(entry,1-ease(age,0,85))
    } else if (mode==='frozen') {
      const entry=age<130 ? interruptedPose(seed,modeSince,louise) : null
      if(rival.freezePose==='down')lift=0
      if (rival.freezePose==='launch') sampleFall(.45,p)
      else p.set(rival.freezePose==='down' ? floor : ready)
      const lock=ease(age,0,130)
      continueFrom(entry,1-lock)
      if(entry?.rival?.mode==='held')p[0]+=.15*lock*(1-lock)
    } else if(mode==='jactonTell') {
      // Carry the last approach step into the tell, then plant for the attack.
      if(rival.motion?.at===modeSince)idle=1-ease(age,0,Math.min(modeUntil-modeSince,140))
      p.set(ready)
      const weight=Math.sin(Math.PI*MathUtils.clamp(t,0,1))
      const enteringGrab=rival.jactonIntent==='memento'
      p[0]-=(rival.jactonIntent==='paradox'?.14:.075)*weight
      p[3]+=(enteringGrab?17:8)*weight
      p[4]+=(enteringGrab?0:-11)*weight
      p[10]-=12*weight
      p[12]-=16*weight
      p[13]-=10*weight
      p[14]+=19*weight
      p[16]-=10*weight
      p[17]+=19*weight
    } else {
      p.set(ready)
      idle=1
    }
    const slack=rival.hp===0 ? ease(mode==='down'?collapse:t,.66,1) : 0
    const breath=Math.sin(now*.0025)*idle
    b.hips.position.set(shiftX,p[0]+lift,p[1])
    b.hips.rotation.set(p[2]*rad,twist,0,'YXZ')
    b.chest.rotation.set((p[3]+.75*breath)*rad,p[4]*rad,0)
    head.rotation.set((p[5]-.43*breath-10*slack)*rad,(-p[4]*.45+39*slack)*rad,p[6]*rad,'YXZ')
    b.armL.rotation.set((p[7]+9*slack)*rad,0,(p[8]+.7*breath+21*slack)*rad,'ZXY')
    b.elbowL.rotation.set(p[9]*rad,0,0)
    b.armR.rotation.set((p[10]+6*slack)*rad,0,-(p[11]+.7*breath-18*slack)*rad,'ZXY')
    b.elbowR.rotation.set(p[12]*rad,0,0)
    blade.root.quaternion.identity()
    b.wristL.quaternion.identity()
    for(let i=0;i<legNames.length;i++)b[legNames[i]].rotation.set(p[13+i]*rad,0,0)
    if (mode==='down' && rival.hp>0 && t>.59) {
      const plant=ease(t,.59,.67)
      plantFoot(b,'L',ease(t,.59,.675))
      plantFoot(b,'R',plant)
      b.hips.position.y += .1*plant*(1-plant)
    }
    if((state.footwork||rivalPractice(state)) && idle>0 && mode!=='launch' && mode!=='paradoxLeap'){
      const moving=mode==='idle'||mode==='chase'
      const approaching=(mode==='jactonTell'||mode==='reaperWindup'||mode==='paradoxWindup'||mode==='mementoReach')&&rival.motion?.at===modeSince
      const gait=approaching||(moving&&rival.motion?.since===modeSince)?rival.motion:null
      const thaw=rival.lastThawedAt===modeSince?ease(age,0,130):1
      poseJactonGait(b,head,gait,now,idle*thaw)
    }
    const grapple=(rival.hp>0&&attacks.apply(state,louise))||(mix>.42&&outgoing?.grapple)
    if(rival.hp>0&&rivalPractice(state))turnJacton(b,head,state)
    blade.grapple(Boolean(grapple))
    // The original relaxed left glove is part of the batched uniform.
    // Collapse only its vertices inside the cuff while showing the fist.
    b.gloveL.scale.setScalar(grapple?.001:1)
    if(outgoing){
      const prev=outgoing.rival
      turn.setFromAxisAngle(up,rival.yaw-prev.yaw)
      offset.copy(outgoing.hips).applyQuaternion(turn)
      // Grab and direct knockdown may also shift the engine origin at
      // impact. Keep the silhouette continuous while it catches up.
      if(mode!=='launch'){
        const dx=prev.x-rival.x,dz=prev.z-rival.z
        offset.x-=dx*Math.cos(rival.yaw)+dz*Math.sin(rival.yaw)
        offset.z+=dx*Math.sin(rival.yaw)-dz*Math.cos(rival.yaw)
      }
      offset.y+=prev.groundY-rival.groundY
      b.hips.position.lerp(offset,mix)
      for(let i=0;i<joints.length;i++){
        const q=outgoing.joints[i]
        joints[i].quaternion.slerp(joints[i]===b.hips?startRotation.multiplyQuaternions(turn,q):q,mix)
      }
    }
    if(mode==='held'&&age<166)clearGrabSoles(b)
  }
  return { root, pose, blade, gripPosition:attacks.gripPosition,
    sampleReaperEdge:attacks.sampleReaperEdge,sampleParadoxEdge:attacks.sampleParadoxEdge }
}
