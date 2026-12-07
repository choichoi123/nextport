import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Neck base to crown, in the scout rig's local space. The face points to -Z.
// Each station describes half-width, center depth, and front and back radii.
const profile = [
  [.032,.035,.005,.073,.057], [.044,.053,.001,.092,.062],
  [.060,.071,.003,.105,.069], [.078,.090,.007,.109,.079],
  [.097,.106,.012,.104,.094], [.119,.115,.014,.103,.109],
  [.139,.121,.014,.103,.116], [.164,.126,.014,.102,.124],
  [.185,.130,.015,.103,.132], [.207,.132,.018,.103,.136],
  [.228,.132,.019,.108,.137], [.249,.130,.022,.104,.136],
  [.279,.123,.026,.094,.127], [.304,.108,.027,.080,.111],
  [.323,.081,.031,.063,.083], [.338,.049,.029,.041,.049],
  [.347,.024,.028,.020,.025], [.352,.005,.028,.005,.007],
]
const tau=Math.PI*2
const {clamp,lerp}=THREE.MathUtils
const vec=(x,y,z)=>new THREE.Vector3(x,y,z)
const bump=(value,center,width)=>{
  const distance=(value-center)/width
  return Math.exp(-distance*distance)
}

function sampleProfile(height) {
  const y=clamp(height,profile[0][0],profile.at(-1)[0])
  const upper=profile.findIndex(station=>station[0]>=y)
  if(upper<=0) return profile[0]
  const low=profile[upper-1],high=profile[upper]
  const weight=(y-low[0])/(high[0]-low[0])
  return low.map((value,index)=>lerp(value,high[index],weight))
}

function contour(y,angle,anatomy) {
  const [,width,depth,front,back]=sampleProfile(y)
  const c=Math.cos(angle),x=Math.sin(angle)*width
  let z=depth-c*(c>0?front:back)
  if(anatomy&&c>0) {
    const temple=Math.abs(x)
    const faceMask=c*c
    const cheek=.021*bump(temple,.072,.033)*bump(y,.159,.032)
    const orbit=.018*bump(temple,.048,.024)*bump(y,.201,.015)
    const brow=.012*bump(temple,.048,.028)*bump(y,.224,.015)
    const bridge=.019*bump(x,0,.021)*bump(y,.186,.035)
    const nose=.032*bump(x,0,.021)*bump(y,.157,.017)
    const nostrils=.009*bump(temple,.020,.012)*bump(y,.149,.008)
    const philtrum=.010*bump(x,0,.026)*bump(y,.124,.015)
    const mouth=.009*bump(x,0,.045)*bump(y,.110,.015)
    const chin=.013*bump(x,0,.055)*bump(y,.066,.014)
    z-=faceMask*(cheek-orbit+brow+bridge+nose+nostrils+philtrum+mouth+chin)
  }
  return vec(x,y,z)
}

function front(x,y,offset=0) {
  const angle=Math.asin(clamp(x/sampleProfile(y)[1],-.985,.985))
  return vec(x,y,contour(y,angle,true).z-offset)
}

function add(parent,geometry,material) {
  const item=new THREE.Mesh(geometry,material)
  parent.add(item)
  return item
}

function pigment(base,multiplier) {
  const value=base.clone()
  value.color.multiplyScalar(multiplier)
  return value
}

function organicBand(parent,rows,columns,pick,material,colorAt,crown=false) {
  const points=[],colors=[],triangles=[]
  for(let row=0;row<=rows;row++) for(let column=0;column<columns;column++) {
    const angle=column*tau/columns
    const point=pick(row/rows,angle)
    points.push(...point)
    if(colorAt) colors.push(...colorAt(point,angle))
    if(row===rows) continue
    const here=row*columns+column
    const next=row*columns+(column+1)%columns
    triangles.push(here,here+columns,next,next,here+columns,next+columns)
  }
  if(crown) {
    const first=rows*columns, cap=points.length/3
    const front=pick(1,0), back=pick(1,Math.PI)
    const top=vec(0,front.y,(front.z+back.z)/2)
    points.push(...top)
    if(colorAt) colors.push(...colorAt(top,0))
    for(let i=0;i<columns;i++) triangles.push(cap,first+(i+1)%columns,first+i)
  }
  const geometry=new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3))
  if(colorAt) geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  geometry.setIndex(triangles)
  geometry.computeVertexNormals()
  return add(parent,geometry,material)
}

function tone(point,angle) {
  const {x,y}=point
  const face=Math.max(0,Math.cos(angle))**2
  const stubble=bump(y,.081,.042)*face
  const flush=bump(y,.154,.031)*bump(Math.abs(x),.071,.039)*face
  const eye=bump(y,.199,.017)*bump(Math.abs(x),.046,.030)*face
  const shade=1-.124*stubble-.106*eye
  return [shade+.054*flush,shade-.086*flush,shade-.045*flush]
}

// A plate follows the skull surface across both its edges and interior.
// Triangulate toward the middle, then subdivide once to keep limbs and
// headwear contours smooth without forcing a thick floating overlay.
function plate(parent,points,onSurface,material,negativeZ=false) {
  const center=points.reduce(([x,y],p)=>[x+p[0]/points.length,y+p[1]/points.length],[0,0])
  const points3=[]
  const pair=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2]
  const triangle=(a,b,c)=>{
    const invert=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]) < 0
    const corners=invert===negativeZ?[a,b,c]:[a,c,b]
    for(const point of corners) points3.push(...onSurface(...point))
  }
  for(const [i,a] of points.entries()) {
    const b=points[(i+1)%points.length], ac=pair(a,center), bc=pair(b,center), ab=pair(a,b)
    triangle(a,ab,ac)
    triangle(ab,b,bc)
    triangle(ac,ab,bc)
    triangle(ac,bc,center)
  }
  const geometry=new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(points3,3))
  geometry.computeVertexNormals()
  return add(parent,geometry,material)
}

function stroke(parent,anchors,radius,material) {
  const path=new THREE.CatmullRomCurve3(anchors)
  return add(parent,new THREE.TubeGeometry(path,Math.max(10,anchors.length*3),radius,5,false),material)
}

function aperture(x,y,radiusX,radiusY,count=18) {
  return Array.from({length:count},(_,i)=>{
    const angle=i*tau/count
    return [x+radiusX*Math.cos(angle),y+radiusY*Math.sin(angle)]
  })
}

function faceDetails(parent,skin,rim,rival) {
  const crease=pigment(skin,.35)
  const lid=pigment(skin,.68)
  const lip=pigment(skin,.80)
  lip.color.multiply(new THREE.Color(1.08,.81,.83))
  const sclera=new THREE.MeshStandardMaterial({color:0xd7c5ad,roughness:.56})
  const iris=new THREE.MeshStandardMaterial({color:rival?0x594237:0x36565a,roughness:.57})
  const pupil=new THREE.MeshStandardMaterial({color:0x111b20,roughness:.49})
  const glint=new THREE.MeshBasicMaterial({color:0xe4e4d6,toneMapped:false})
  const eyeY=.204
  for(const side of [-1,1]) {
    const x=side*.048
    const opening=Array.from({length:20},(_,i)=>{
      const a=i*tau/20,direction=Math.sin(a),dx=Math.cos(a)*.0224
      return [x+dx,eyeY+direction*(direction>0?.0086:.0058)+side*dx*.069]
    })
    plate(parent,opening,(x,y)=>front(x,y,.0019),sclera,true)
    plate(parent,aperture(x,eyeY+.0004,.0083,.0063),(x,y)=>front(x,y,.0027),iris,true)
    plate(parent,aperture(x,eyeY+.0004,.0034,.0050,14),(x,y)=>front(x,y,.0032),pupil,true)
    plate(parent,aperture(x-.0022,eyeY+.0029,.00145,.0012,10),(x,y)=>front(x,y,.0039),glint,true)
    stroke(parent,opening.slice(0,11).map(([x,y])=>front(x,y,.0029)),.00165,crease)
    stroke(parent,[front(x-side*.020,eyeY-.001,.0017),front(x,eyeY-.0062,.0019),
      front(x+side*.023,eyeY+.0014,.0017)],.00118,lid)
    stroke(parent,[front(x-side*.019,.226,.0021),front(x-side*.004,.231,.0035),
      front(x+side*.010,.233,.0038),front(x+side*.026,.228,.0024)],.0027,rim)
    plate(parent,aperture(side*.016,.149,.0048,.0024,12),(x,y)=>front(x,y,.0012),crease,true)
  }
  const mouth=[[-.033,.108],[-.018,.112],[-.005,.112],[0,.109],[.005,.112],[.018,.113],[.034,.108],
    [.018,.102],[0,.100],[-.018,.102]]
  plate(parent,mouth,(x,y)=>front(x,y,.0014),lip,true)
  stroke(parent,[front(-.033,.108,.002),front(-.011,.109,.0024),front(.012,.1098,.0025),front(.034,.108,.002)],.0015,crease)
}

function rimHeight(angle) {
  const frontness=Math.cos(angle)
  return .155+.094*Math.max(0,frontness)**1.8-.021*Math.max(0,-frontness)**2
}

function helmetPoint(amount,angle,extra=0) {
  const y=lerp(rimHeight(angle),.367,amount)
  const skull=contour(Math.min(.352,y-.007),angle,false)
  const padding=.014*Math.sin(Math.PI*clamp(amount,0,1))+.007*(1-amount)+extra
  const c=Math.cos(angle), s=Math.sin(angle)
  return vec(skull.x+s*padding,y,skull.z-c*padding)
}

function rearSurface(x,y,clearance) {
  let min=0,max=Math.PI/2
  let point
  // Find the shell position at this absolute width and height.
  for(let i=0;i<18;i++) {
    const angle=Math.PI-Math.sign(x||1)*(min+max)/2
    const amount=clamp((y-rimHeight(angle))/(.367-rimHeight(angle)),0,1)
    point=helmetPoint(amount,angle,clearance)
    if(Math.abs(point.x)<Math.abs(x)) min=(min+max)/2
    else max=(min+max)/2
  }
  return vec(x,y,point.z)
}

function ears(parent,skin,leather,metal,edge,lens,rival) {
  const cartilage=pigment(skin,.66)
  const sphere=new THREE.SphereGeometry(1,16,10)
  for(const side of [-1,1]) {
    const base=add(parent,sphere,skin)
    base.position.set(side*.120,.166,.020)
    base.scale.set(.026,.035,.023)
    base.rotation.x=-.18
    const concha=add(parent,sphere,cartilage)
    concha.position.set(side*.137,.164,.011)
    concha.scale.set(.007,.021,.012)
    stroke(parent,[vec(side*.137,.139,.019),vec(side*.145,.154,.034),vec(side*.146,.176,.033),
      vec(side*.139,.187,.011)],.0036,skin)
    const pod=add(parent,new THREE.CylinderGeometry(side===-1?.024:.018,.027,.018,7),metal)
    pod.rotation.z=Math.PI/2
    pod.position.set(side*.143,.196,.039)
    const housing=add(parent,new THREE.CylinderGeometry(.014,.018,.006,7),edge)
    housing.rotation.z=Math.PI/2
    housing.position.set(side*.152,.196,.039)
    if((side===-1&&!rival)||(side===1&&rival)) {
      const receiver=add(parent,new THREE.CylinderGeometry(.0065,.0075,.0035,7),lens)
      receiver.rotation.z=Math.PI/2
      receiver.position.set(side*.155,.197,.039)
    }
    stroke(parent,[vec(side*.131,.197,.058),vec(side*.139,.171,.048),vec(side*.122,.128,.028),
      front(side*.097,.080,.005),front(side*.071,.059,.004)],.0046,leather)
  }
}

function shellDetails(head,shell,edge,leather,strap,metal,lens,rival) {
  organicBand(head,24,54,helmetPoint,shell,null,true)
  organicBand(head,2,54,(t,angle)=>helmetPoint(t*.045,angle,.0016),edge)
  const panel=pigment(edge,.78)
  const rear=(x,y)=>rearSurface(x,y,.004)
  plate(head,[[-.069,.262],[-.049,.291],[.050,.291],[.070,.272],[.056,.210],[-.040,.190],[-.072,.207]],rear,panel)
  const high=(x,y)=>rearSurface(x,y,.007)
  plate(head,[[-.031,.270],[-.017,.283],[.047,.284],[.053,.272],[.016,.249],[-.037,.239]],high,leather)
  const offset=rival?-.041:.032
  plate(head,[[offset-.009,.212],[offset-.014,.276],[offset-.002,.283],[offset+.011,.272],
    [offset+.010,.224],[offset-.002,.203]],(x,y)=>rearSurface(x,y,.009),strap)
  for(let i=0;i<3;i++) {
    const y=.211+i*.011
    plate(head,[[-.040,y],[-.011,y+.003],[-.006,y+.008],[-.033,y+.006]],(x,y)=>rearSurface(x,y,.011),metal)
  }
  plate(head,[[-.017,.275],[-.011,.279],[.003,.277],[.001,.270],[-.014,.270]],(x,y)=>rearSurface(x,y,.011),lens)
  for(const angle of [rival?2.25:2.43,rival?3.81:3.86]) {
    stroke(head,[.12,.24,.40,.58,.70].map(t=>helmetPoint(t,angle,.0029)),.0022,leather)
  }
  // Keep the eyelids and nose exposed below the shaped front trim.
  stroke(head,[-.63,-.37,-.17,0,.17,.37,.63].map(a=>helmetPoint(.032,a,.008)),.0046,edge)
}

function mergeHeadSurfaces(head,parts) {
  const byMaterial=new Map(), replaced=new Set()
  for(const piece of parts) {
    if(!byMaterial.has(piece.material)) byMaterial.set(piece.material,[])
    byMaterial.get(piece.material).push(piece)
  }
  for(const [material,pieces] of byMaterial) {
    if(pieces.length<2) continue
    const geometry=pieces.map(piece=>{
      const copy=piece.geometry.index?piece.geometry.toNonIndexed():piece.geometry.clone()
      for(const name of Object.keys(copy.attributes)) if(name!=='position'&&name!=='normal') copy.deleteAttribute(name)
      piece.updateMatrix()
      replaced.add(piece.geometry)
      return copy.applyMatrix4(piece.matrix)
    })
    const combined=mergeGeometries(geometry)
    for(const item of geometry) item.dispose()
    head.remove(...pieces)
    add(head,combined,material)
  }
  const active=new Set(head.children.map(piece=>piece.geometry))
  for(const geometry of replaced) if(!active.has(geometry)) geometry.dispose()
}

function headAnatomy(head,skin,leather) {
  const skinShade=skin.clone()
  skinShade.vertexColors=true
  const spunNeck=new THREE.CylinderGeometry(.066,.080,.098,20,1)
  const neck=add(head,spunNeck,skin)
  neck.position.set(0,.054,.031)
  neck.rotation.x=-.082
  const neckline=add(head,new THREE.CylinderGeometry(.083,.091,.046,20,1),leather)
  neckline.position.set(0,.026,.024)
  organicBand(head,54,66,(t,angle)=>contour(lerp(.032,.352,t),angle,true),skinShade,tone)
}

export function buildFrostHead(head,{skin,shell,edge,leather,strap,metal,lens},rival=false) {
  const first=head.children.length
  headAnatomy(head,skin,leather)
  faceDetails(head,skin,leather,rival)
  ears(head,skin,leather,metal,edge,lens,rival)
  shellDetails(head,shell,edge,leather,strap,metal,lens,rival)
  mergeHeadSurfaces(head,head.children.slice(first))
  return head
}

function hoodPoint(amount,angle,clearance=0) {
  const c=Math.cos(angle), s=Math.sin(angle)
  const frontness=Math.max(0,c), rear=Math.max(0,-c)
  const hem=lerp(.023,.301,frontness**1.05)+.007*rear
  const y=lerp(hem,.378,amount)
  const skull=contour(Math.max(.052,y-.016),angle,false)
  const folds=.003*rear*Math.sin(6*angle+amount*9)*Math.sin(Math.PI*amount)
  const fall=(1-amount)**1.5
  const drape=.004+clearance+.033*fall+.014*bump(amount,.37,.22)+folds
  // Open the brow while the fabric follows the skull into the taller collar.
  return vec(skull.x+s*drape+.004*Math.sin(Math.PI*amount),y,skull.z-c*drape-.006*frontness*fall)
}

function hoodTone(point,angle) {
  const seam=.095*bump(Math.abs(point.x),.007,.012)*Math.max(0,-Math.cos(angle))
  const fold=.067*Math.sin(angle*7+point.y*34)*bump(point.y,.17,.11)
  const shade=.93+seam+fold
  return [shade*.96,shade,shade*1.033]
}

function shortHair(head) {
  const ash=new THREE.MeshStandardMaterial({color:0x484b4c,roughness:.94})
  const hairline=(amount,angle)=>{
    const c=Math.cos(angle),s=Math.sin(angle)
    const y=lerp(.192+.052*Math.max(0,c)**2+.010*s,.359,amount)
    const scalp=contour(y-.005,angle,false)
    const padding=.009+.009*bump(amount,.34,.22)
    return vec(scalp.x+s*padding,y,scalp.z-c*padding)
  }
  organicBand(head,14,36,hairline,ash,null,true)
  const forelock=new THREE.MeshStandardMaterial({color:0x81868a,roughness:.92})
  const highlight=(x,y)=>front(x,y,.024)
  plate(head,[[.012,.288],[.030,.282],[.038,.262],[.033,.248],[.025,.241],[.024,.256]],highlight,forelock,true)
  plate(head,[[.034,.285],[.041,.274],[.049,.261],[.044,.249],[.039,.254]],highlight,forelock,true)
}

export function buildFrostUrbanHead(head,{skin,shell,edge,leather}) {
  const first=head.children.length
  headAnatomy(head,skin,leather)
  faceDetails(head,skin,leather,false)
  shortHair(head)

  const cloth=shell.clone()
  cloth.metalness=0
  cloth.roughness=.91
  cloth.vertexColors=true
  organicBand(head,32,56,hoodPoint,cloth,hoodTone,true)

  const binding=pigment(edge,.72)
  binding.metalness=0
  binding.roughness=.89
  const edgePoint=angle=>hoodPoint(.014,angle,.0035)
  const faceOpening=Array.from({length:27},(_,index)=>edgePoint(-1.70+index*3.40/26))
  stroke(head,faceOpening,.0045,binding)
  const lining=Array.from({length:17},(_,index)=>hoodPoint(.038,-1.59+index*3.18/16,.004))
  stroke(head,lining,.0018,leather)

  // Two sewn panels soften the hood contour without a hard shell or crest.
  for(const angle of [2.29,3.96]) {
    const seam=[.05,.23,.42,.64,.82].map(t=>hoodPoint(t,angle,.0024))
    stroke(head,seam,.0017,binding)
  }
  mergeHeadSurfaces(head,head.children.slice(first))
  return head
}
