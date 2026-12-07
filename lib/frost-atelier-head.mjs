import * as T from 'three'

// The portrait is sculpted in millimetres relative to the chin. +Z is forward.
const { sin, cos, abs, PI, exp } = Math
const mix = (a, b, t) => a + (b - a) * t
const ease = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const bell = x => exp(-x * x)
const V = (x, y, z) => new T.Vector3(x, y, z)
const color = x => new T.Color(x)
const material = (name, options) => new T.MeshStandardMaterial({name, ...options})

function add(group, name, geom, mat) {
  const mesh = new T.Mesh(geom, mat)
  mesh.name = name
  group.add(mesh)
  return mesh
}

// Periodic rings with welded seam normals and an independent UV seam.
function rings(cols, rows, sample, reverse = false) {
  const geom = new T.BufferGeometry()
  const pts = [], colors = [], tex = [], tris = []
  for (let i = 0; i <= rows; i++) {
    for (let j = 0; j <= cols; j++) {
      const u = j / cols, v = i / rows
      const [p, c, uv] = sample(u, v)
      pts.push(...p.toArray())
      tex.push(...(uv ?? [u, v]))
      if (c) colors.push(Math.min(1,c.r), Math.min(1,c.g), Math.min(1,c.b))
      if (i && j) {
        const d = i * (cols + 1) + j, b = d - cols - 1
        if (reverse) tris.push(b - 1, d, b, b - 1, d - 1, d)
        else tris.push(b - 1, b, d, b - 1, d, d - 1)
      }
    }
  }
  geom.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
  geom.setAttribute('uv', new T.Float32BufferAttribute(tex, 2))
  if (colors.length) geom.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geom.setIndex(tris)
  geom.computeVertexNormals()
  const n = geom.attributes.normal
  for (let i = 0; i <= rows; i++) {
    const a = i * (cols + 1), b = a + cols
    const avg = V().fromBufferAttribute(n, a).add(V().fromBufferAttribute(n, b)).normalize()
    n.setXYZ(a, ...avg.toArray())
    n.setXYZ(b, ...avg.toArray())
  }
  return geom
}

// Cubic interpolation of non-uniform cross sections.
function section(profile, y) {
  let j = 1
  while (j < profile.length - 1 && profile[j][0] < y) j++
  const a = profile[Math.max(j - 2, 0)], b = profile[j - 1], c = profile[j]
  const d = profile[Math.min(j + 1, profile.length - 1)]
  const h = c[0] - b[0], t = Math.max(0, Math.min(1, (y - b[0]) / h))
  return b.slice(1).map((_, i) => {
    const k = i + 1
    return mix(b[k], c[k], t*t*(3-2*t)) + t*(1-t)*h*
      ((1-t)*(c[k]-a[k])/(c[0]-a[0]) - t*(d[k]-b[k])/(d[0]-b[0]))
  })
}

const skull = [
  // height, Louise width/2, Jacton width/2, front, side depth, back
  [-2,.1,.1,55,55,55],[0,12,16,65,51,37],[5,23,27,73,43,9],
  [14,35,38,77,28,-22],[24,47,50,75,15,-43],[36,55,60,76,4,-59],
  [52,60,63,76,0,-76],[70,63,65,74,-3,-88],[88,68,69,75,-4,-95],
  [109,69,70,76,-5,-97],[123,69,71,80,-6,-97],[150,72,72,80,-7,-95],
  [173,69,68,73,-7,-85],[195,53,53,51,-6,-65],[209,27,27,26,-5,-35],
  [214,.1,.1,-4,-4.1,-4.2]
]

// The colour bake and the sculpt share this projection so the brows, eyes
// and lips stay aligned even where the jaw and cheek contour tapers.
export function portraitRing(y, male) {
  const [wl,wj,front,mid,back] = section(skull,y)
  return a => {
    const f=cos(a)
    const z=mid+(f>=0?(front-mid)*f**.71:(mid-back)*f)
    return V((male?wj:wl)*sin(a),y,z)
  }
}

function facialRelief(x,y,male) {
  const r=abs(x), eye=male?107.5:105.6, dx=r-(male?30.5:32)
  const lid=y-eye-.052*dx
  const line=Math.sqrt((dx/16)**2+(lid/5.1)**2)
  const lip=y-(male?44:40)+.003*r*r
  const tip=male?74.7:72
  const spot=(a,b,w,h)=>bell((r-a)/w)*bell((y-b)/h)
  const eyes= -11*bell(dx/21)*bell(lid/12)
    + 7.5*bell(dx/13.8)*bell(lid/7.6)
    + .95*bell((line-1.08)/.23) - .58*bell((line-1.42)/.25)
    + (male?5:3)*spot(26,eye+14+.13*dx,25,7)
  const muzzle= 4*spot(0,44,26,21)+spot(4,56,2.9,7) - 1.8*spot(0,26,19,4.7)
  const lips= bell(r/20)*(3.9*bell((lip-3-1.3*bell((r-6)/4))/4.4)
    + 4.5*bell((lip+5)/5.1)-2.2*bell(lip/1.4))
  const cheek=(male?3.5:3)*spot(41,84,24,19)-(male?1.4:.65)*spot(48,56,16,21)
  const bridge=(male?14:10.8)*spot(0,tip+12,11,30)*ease(tip-16,tip+4,y)
  const nose=bridge+8.7*spot(0,tip,10.8,10)+4.1*spot(0,tip-6,4.6,6)
    +6.8*spot(12,tip-3,6.6,7)-1.4*spot(8,tip-7,3.7,2.3)
  return nose+eyes+cheek+muzzle+lips+(male?2.6:1.4)*spot(0,16,24,12)
}

// Width from the chin to the cheekbone in mm. Taper more gradually
// below the ear, retaining the broader lower jaw on Jacton.
const jaw = [
  [-2,.1,.1],[0,10.5,13],[5,20,24],[14,30.5,35],[24,39.5,44.5],
  [36,48,52.5],[52,56,59.5],[70,62,64.5],[88,67,68.5],[109,69,70],
]

function faceRing(y,male) {
  const project=portraitRing(y,male)
  const [,,front,mid,back]=section(skull,y)
  const width=section(jaw,y)[male?1:0], taper=1-ease(75,101,y)
  const mouth=.78*bell((y-(male?44:40))/23)
  return a=>{
    const p=project(a), f=cos(a)
    const relief=f>0?facialRelief(p.x,y,male)*ease(0,.4,f):0
    // Preserve the width of the mouth while drawing in the jaw corners.
    p.x=mix(p.x,width*sin(a),taper*(1-mouth*ease(.42,.92,f)))
    // A single tangent runs across the side of the jaw. Roll the cheek
    // towards the ear instead of carrying a flat front around the corner.
    const depth=(front-back)*.5+(front+back-2*mid)*.5*f
    const round=mid+f*depth*(1+.055*(1-f*f))
    p.z=mix(p.z,round,taper)+relief
    jawProfile(p,a,male)
    return p
  }
}

// The mandible rises towards the ear and turns inward at its back edge.
// Leave the front mask untouched so the expression still matches the UV bake.
function jawProfile(p,a,male) {
  const side=ease(.52,1.15,abs(a)), {y,z}=p
  if(!side||y>104)return
  const angleY=31-.34*z
  const edge=bell((y-angleY)/12)*bell((z-14)/42)
  const hollow=bell((z+16)/16)*bell((y-48)/19)
  const nape=ease(-4,-30,z)*bell((y-31)/20)
  p.x+=sin(a)*side*((male?4.5:2.6)*edge-3.2*hollow-6*nape)
  // Bring the underjaw up into the neck behind the almost level chin.
  p.y+=side*(male?9:11)*ease(44,-12,z)*bell((y-10)/29)
}

// Redistribute existing rows above the knit. The two diagonal cords run
// from behind the ear towards the collarbone, with a softer throat between.
function neckProfile(male, textured) {
  const heights=[[0,-104],[.19,-38],[.75,20],[1,63]]
  return rings(48,16,(u,v)=>{
    const a=(u-.5)*2*PI, f=cos(a)
    const y=section(heights,v)[0]
    const base=(male?50.5:41.5)+7*ease(0,-76,y)-5*ease(20,63,y)
    const d=abs(a)-mix(.37,1.89,ease(-80,46,y))
    const tendon=bell(d/.24), hollow=bell((d+.32)/.34)
    const r=base+(male?4.1:2.5)*tendon-1.8*hollow
    const throat=(male?3:1)*bell(a/.33)*bell((y+10)/11)
    const z=-9+5*ease(-18,26,y)+(r-1.4)*f+throat
    const collar=male?-26:-10
    const shade=1-(.62+.12*f)*ease(-27,22-16*f,y)-.22*ease(collar+9,collar-3,y)
    const c=color(textured?0xf8efea:male?0x846451:0x9f6f50).multiplyScalar(shade*(1+.08*tendon-.11*hollow))
    // Mirror the featureless temple area around the neck. Keep the seam at the nape.
    return [V(r*sin(a),y,z),c,[.29-.28*abs(a)/PI,.54+y/225]]
  })
}

// A closed pinna. Most rows describe the exposed folds; the last few
// turn behind the rim and meet the skull. h is up, w towards the cheek.
function earProfile(s,male,textured) {
  return rings(48,22,(u,t)=>{
    const a=u*2*PI, k=t*22, outside=k<=17.01
    const r=Math.max(.0005,outside?k/17:cos((k-17)*PI/10))
    const h=25*cos(a)*r, w=(14.6+3*cos(a))*sin(a)*r
    const size=male?1:.91
    const y=83+1.1*h*size,z=(male?-5:-10)+(w-.18*h)*size
    const spot=(x,b,sx,sy)=>bell((w-x)/sx)*bell((h-b)/sy)
    const rim=bell((r-.87)/.115)*ease(-23,-12,h)*(1-ease(1,8,w)*ease(13,3,h))
    const bowl=spot(1,-2,7.2,8.4), canal=spot(4,-4,2.7,3.7)
    const ridge=bell((w+6.2-.025*h*h)/2.45)*ease(-17,-9,h)*ease(18,11,h)
    const fork=bell((h-8.4-.52*w)/2.1)*ease(-7,-3,w)*ease(9,4,w)
    const root=bell((h-3.8-.05*w*w)/2)*ease(-2,2,w)
    const tragus=spot(8.1,-3.2,2.8,4.1), lobe=spot(1,-19,8,6)
    const fold=3.8*rim+2.9*ridge+2.1*fork+2.2*root+4.1*tragus
      +2.7*spot(.3,-11,3.5,2.8)+2.2*lobe-3.7*bowl-1.8*canal
    // The front edge blends into the cheek; the back stands off the scalp.
    const base=(male?69:67.5)+.15*h+5.4-.43*w
    const x=outside?base+fold-3.5*ease(7,14,w):mix(base-3,56,ease(17,21,k))
    const tone=outside ? .9+.037*fold-.26*bowl-.28*canal-.10*bell((r-.69)/.09) : .63
    const c=color(textured?0xffebe3:male?0x98705b:0xb57b58).multiplyScalar(Math.max(.12,tone))
    return [V(s*x,y,z),c,[.24+w/420,.46+h/215]]
  },s===1)
}

function ears(head,male,map) {
  const pinna=material('Helix',{map,vertexColors:true,roughness:.78,side:T.DoubleSide})
  for(const s of [-1,1]) {
    add(head,'Ear',earProfile(s,male,!!map),pinna)
    if(!male){
      const loop=add(head,'Brass hoop',new T.TorusGeometry(4.3,.85,8,24),
        material('Brass',{color:0xe0b778,metalness:.62,roughness:.35}))
      loop.position.set(s*71,58,-5)
      loop.rotation.y=s*.65
    }
  }
}

export function buildPortrait(male,map=null) {
  const portrait=new T.Group(), head=new T.Group()
  portrait.name='Portrait'
  portrait.position.y=male?1.613:1.505
  portrait.scale.setScalar(male?.001094:.001)
  portrait.add(head)
  head.rotation.set(male?.035:-.055, male?.103:.079, male?.005:-.08,'YXZ')
  const skin=material('Skin',{map,roughness:.82})
  let ring
  const face=rings(168,156,(u,v)=>{
    // Additional sampling density near the eyelids, mouth and nose.
    const a=(u-.5)*2*PI - .61*sin((u-.5)*2*PI)
    const y=-2+v*166+50*ease(.79,1,v)
    if(u===0)ring=faceRing(y,male)
    return [ring(a),null,[a/(2*PI)+.5,(y+2)/216]]
  })
  add(head,'Face',face,skin)
  add(portrait,'Neck',neckProfile(male,!!map),material('Neck',{map,vertexColors:true,roughness:.86}))
  ears(head,male,map)
  coiffure(head,male)
  return portrait
}

function strandMap() {
  const data = new Uint8Array(256 * 256 * 4)
  for (let y=0; y<256; y++) for (let x=0; x<256; x++) {
    const a = x*PI/128 + 0.013*sin(y*.026 + x*PI/64)
    const light = 198 + 20*cos(6*a+sin(a*4)) + 23*cos(11*a) + 26*cos(29*a) + 14*sin(64*a) + 11*sin(89*a)
    data.set([Math.min(255,light), Math.min(255,light), Math.min(255,light), 255], (256*y+x)*4)
  }
  const t = new T.DataTexture(data,256,256)
  t.colorSpace=T.SRGBColorSpace
  t.wrapS=T.RepeatWrapping
  t.generateMipmaps=true
  t.minFilter=T.LinearMipmapLinearFilter
  t.magFilter=T.LinearFilter
  t.needsUpdate=true
  return t
}

function coiffure(head, male) {
  const strands=strandMap()
  const hair = material('Brushed fibres', {roughness:.66, vertexColors:true, map:strands, bumpMap:strands, bumpScale:.00012, side:T.DoubleSide})
  const base = male ? 0x302b32 : 0x57232d
  let serial=0
  function strand(points, width, thickness, tint, k) {
    const curve = new T.CatmullRomCurve3(points.map(p=>V(...p)))
    let center, breadth, depth, taper
    return rings(width>2?10:5, width>2?24:20, (u,t)=>{
      if (u===0) {
        center=curve.getPoint(t)
        const dir=curve.getTangent(t)
        const radial=V(center.x, Math.max(0,center.y-110), center.z+6)
        const w=dir.clone().cross(radial).normalize()
        // Keep the moving frame continuous where the lock turns outward.
        if (breadth && w.dot(breadth)<0) w.negate()
        breadth=w
        depth=w.clone().cross(dir)
        taper=.012 + ease(0,.21,t)**.51*(1-ease(.53,1,t))**.74
      }
      const a=2*PI*u
      const p=center.clone().addScaledVector(breadth,sin(a)*width*taper)
        .addScaledVector(depth,cos(a)*thickness*taper)
      const c=color(tint).multiplyScalar((.63+.46*abs(cos(a))) *
        (.52+.55*sin(PI*t)+.15*sin(17*t+k))*(1+.14*cos(k*4)))
      return [p,c]
    })
  }
  const lock = (p,w,d,tint=base) => add(head,'Tress',strand(p,w,d,tint,serial++),hair)
  // Hairline, nape and crown. Short layers follow the shape of the skull.
  const profile = [
    [24,54,40,-70],[61,71,66,-92],[102,80,82,-105],[150,82,87,-103],
    [174,78,84,-93],[194,66,68,-77],[209,47,49,-52],[220,16,18,-21],[221,.2,.2,-.2]
  ]
  function cap(a, y, extra=0) {
    const [rx,zf,zb]=section(profile,y), c=cos(a)
    const power=c>=0?.79:1
    return [sin(a)*(rx+extra),y,(c>=0?zf+extra:zb-extra)*abs(c)**power]
  }
  const hem=a=>28+85*ease(-.68,-.02,cos(a))+55*ease(.05,.76,cos(a))+3*sin(4*a)-3*bell(a/.2)
  const scalp=rings(92,26,(u,v)=>{
    const a=(u-.5)*2*PI
    const temple=male?bell((abs(a)-1.35)/.14):0
    const y=mix(hem(a)-22*temple,221,v)
    const inset=-7*(1-ease(0,.28,v))+temple*(-5+8*ease(0,.12,v))*(1-ease(.19,.4,v))
    return [V(...cap(a,y,inset)),color(base).multiplyScalar(.5),[u*6,v]]
  })
  add(head,'Hairline',scalp,hair)
  // Ends of the short layers around each ear. Sweep them back over
  // the helix, leaving a short taper in front of the ear at the temple.
  const ends={
    0:[64,94,18], 1:[78,113,-9], 2:[76,98,-31], 3:[69,78,-37],
    19:[-55,33,-41],20:[-62,49,-37],21:[-72,76,-32],
    22:[-76,105,-28],23:[-77,112,-7],24:[-64,93,18],25:[-74,110,26]
  }
  for(let i=0;i<26;i++) {
    const a=1.28+i*.15
    const points=[cap(a-.46,204),cap(a-.25,172,3),cap(a,128,3)]
    if(male&&ends[i]){
      const tip=ends[i], mid=points[2].map((x,k)=>mix(x,tip[k],.5))
      mid[0]+=Math.sign(tip[0])*2
      mid[1]+=3
      lock([...points,mid,tip],10.4,4.2)
    }else{
      const y=hem(a)-4+4*sin(9*i)
      const end=male?cap(a+.17,y-1,1):[sin(a)*76, -6+17*sin(i*5), cos(a)*79]
      lock([...points,cap(a+.08,(y+128)/2,4),end],10.4,4.8)
    }
  }
  if(male) {
    // Combed back from an off-centre part, with silver at the temples.
    for(const s of [-1,1]) {
      for(let i=0;i<13;i++){
        const a=.58+.046*i, y=184-4.7*i+2*sin(i)
        const sweep=2.7*cos(i*1.9)
        const pts=[cap(s*a,y,-13),cap(s*(a+.27),y+7+sweep,4),
          cap(s*(a+.73),y-6+sweep,9),cap(s*(a+1.14),y-20,6),
          cap(s*(a+1.4),y-46,3)]
        lock(pts,8.1,4.1,i===9?0xa6a0a4:i===10?0x7d767a:base)
        if(i>=6)lock(pts.map(([X,Y,Z],j)=>[X+s*4,Y+3*cos(j+i),Z]),1,.6,i===7||i===10?0xb4b0ad:0x524952)
      }
    }
    for(let i=0;i<16;i++){
      const x=(i-7.5)*8.4
      const r=(x/69)**2, drift=x>27?10:-27
      const pts=[[x,152+5*sin(i*.73)-7*r,74-36*r],
        [x+11,196-17*r,83-33*r],[x+drift*.47,225-40*r+3*cos(i*1.6),44-13*r],
        [x*.89+drift,222-57*r,-17],[x*.83+drift*.8,200-53*r,-68+11*r],
        [x*.6+drift,156,-96+15*r]]
      lock(pts,11,6.6,i%3===0?0x433a40:base)
      lock(pts.map(([X,Y,Z],j)=>[X+3*sin(j+i),Y+8*sin(j*.66),Z+(j?10*cos(j):-8)]),.74,.4,0x62585a)
    }
    lock([[16,187,78],[-6,199,92],[-38,181,84],[-55,151,75],[-53,128,71]],3.5,1.5)
    lock([[6,187,80],[-36,184,86],[-58,158,69],[-65,126,60]],1.1,.7)
    // Finer, overlapping waves at the part and temples break up the rows.
    for (const s of [-1,1]) for(let k=0;k<13;k++){
      const t=k/13
      const y=s<0?162+26*t:165+19*t
      const pts=[[20,y,68],[s*22+14,y+20+3*cos(k),86-9*t-7*s],
        [s*57, y+16+4*sin(k),69-5*s],[s*(86+3*cos(k)),y-12,37],
        [s*(90+5*sin(k)),y-27,0],[s*85,y-51,-27]]
      lock(pts,k%4===0?1.1:5.7, k%4===0?.72:2.4,k%3===0?0x56484a:base)
    }
  } else {
    // Wavy asymmetric bob, with the copper streak passing the outer brow.
    for(const s of [-1,1]){
      for(let i=0;i<11;i++){
        const z=72-i*10, drift=sin(i*1.72)*9
        const pts=[[-16,204-29*(z/78)**2,z],
          [s*47,201-24*(z/78)**2,z+12],[s*(78-.002*z*z),147,z+1],
          [s*(87+4*cos(i)),92,z-15+drift],[s*(78+drift),48,z-23],
          [s*(79-drift),17,z-22+drift],[s*(63+drift),-13+20*sin(i*3),z-9]]
        lock(pts,12,5.6, i%3===0?0x793939:base)
      }
    }
    for (let i=0;i<7;i++) {
      const k=i*4
      const pts=[[-20+k*.3,163+k,69-k*.24],[5+k*.4,174+k,93-k*.5],
        [36+k*.52,153+k*.74,93-k*.34],[60+k*.66,111+k*.89,78-k*.45],
        [78+k*.53,84+k,66-k*.49],[79+k*.43,61+k,61-k*.34],[69+k*.5,39+k,65-k*.22]]
      lock(pts,9,4,i<4?[0xac4a2c,0xd6703c,0xbe592e,0x964329][i]:base)
      lock(pts.map(([X,Y,Z],j)=>[X+6*sin(j+i),Y+6*cos(j),Z+4.7]),.72,.45,i<3?0xe68349:0x894635)
    }
    for(let i=0;i<5;i++) {
      const k=i*5
      lock([[-15,165+k,80-k*.4],[-40,168+k,85-k*.5],
        [-62,140+k,70-k*.6],[-74-k*.4,102+k,50-k*.5],[-64,77,55-k]],8,4,i%2?base:0x723133)
    }
    for (const s of [-1,1]) for(let i=0;i<4;i++){
      const k=i*6
      lock([[s*64,130,68-k],[s*(67+k),95,60-k],[s*70,68,62-k],
        [s*(68-k),39,58],[s*73,16-k,48],[s*58,2-k,46]],2.8-i*.53,1.7-i*.3,i===0?0x944531:base)
    }
    for (let i=0;i<5;i++){
      const k=4*i
      lock([[-19,159+k,74],[-6,174+k,93],[21+k,148+k*.8,100],
        [62+k,112+k,87-k],[92,94+k,58],[98-i,65+k,44],[87,49+k,35]],
        i%2?1.3:5.8,i%2?.77:2.2,[0xbe512c,0xf08c49,0xd76835,0xa84222,0x743131][i])
      lock([[-12,170+k,76],[-33,169+k,93],[-55-k*.7,133+k,79-k*.25],
        [-76-k,115,67-k],[-94,86,36],[-77,66,40]],i%2?1.2:5,1.8,i===1?0x944536:base)
    }
    lock([[-26,172,85],[-50,151,83],[-58,111,72],[-70,87,65],[-63,73,67],[-56,64,64]],2.6,1.3)
    lock([[-11,168,83],[4,156,94],[21,133,90],[57,108,83],[73,77,64]],1.6,1,0xb04a27)
  }
}
