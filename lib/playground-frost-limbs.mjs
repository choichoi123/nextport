import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const radialSegments = 24
const turn = Math.PI*2

function mount(parent,x,y,z) {
  const item = new THREE.Bone()
  item.position.set(x,y,z)
  parent.add(item)
  return item
}

function attach(parent,geometry,material) {
  const item = new THREE.Mesh(geometry,material)
  item.castShadow = item.receiveShadow = true
  parent.add(item)
  return item
}

function surface(profile, project, reverseWinding=false) {
  const positions=[], uv=[], indices=[]
  const stride=radialSegments+1
  for (const [row,section] of profile.entries()) {
    for (let segment=0;segment<=radialSegments;segment++) {
      const u=segment/radialSegments, angle=(segment%radialSegments)/radialSegments*turn
      positions.push(...project(section,angle))
      uv.push(u,1-row/(profile.length-1))
      if(row===profile.length-1 || segment===radialSegments) continue
      const index=row*stride+segment
      indices.push(index,index+1,index+stride,index+1,index+stride+1,index+stride)
    }
  }
  // Close both ends. Neighboring equipment conceals the overlap at cuffs.
  for (const [row,reverse] of [[0,true],[profile.length-1,false]]) {
    const center=positions.length/3, offset=row*stride
    const [x,y,z]=project(profile[row],0), [a,b,c]=project(profile[row],Math.PI)
    positions.push((x+a)/2,(y+b)/2,(z+c)/2)
    uv.push(.5,row===0?1:0)
    for (let i=0;i<radialSegments;i++) {
      if(reverse) indices.push(center,offset+i+1,offset+i)
      else indices.push(center,offset+i,offset+i+1)
    }
  }
  const geometry=new THREE.BufferGeometry()
  if(reverseWinding) {
    for(let i=0;i<indices.length;i+=3) [indices[i+1],indices[i+2]]=[indices[i+2],indices[i+1]]
  }
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const normals=geometry.attributes.normal, blend=new THREE.Vector3(), seam=new THREE.Vector3()
  for (let row=0;row<profile.length;row++) {
    const first=row*stride, last=first+radialSegments
    blend.fromBufferAttribute(normals,first).add(seam.fromBufferAttribute(normals,last)).normalize()
    normals.setXYZ(first,blend.x,blend.y,blend.z)
    normals.setXYZ(last,blend.x,blend.y,blend.z)
  }
  return geometry
}

function fabric(profile,folds=0) {
  return surface(profile,([y,width,depth,z=0],angle)=>{
    const fullness=1+folds*(.73*Math.sin(y*54+3*angle)+.27*Math.sin(y*79-5*angle))
    return [width*fullness*Math.cos(angle),y,z+Math.sin(angle)*depth*fullness]
  })
}

function fitCloth(root,bones,geometry,material,knee,ankle) {
  const positions=geometry.attributes.position
  const indices=new Uint16Array(positions.count*4), weights=new Float32Array(positions.count*4)
  for(let i=0;i<positions.count;i++) {
    const y=positions.getY(i), p=i*4
    const lower=1-THREE.MathUtils.smoothstep(y,knee-.073,knee+.067)
    const foot=ankle===undefined?0:1-THREE.MathUtils.smoothstep(y,ankle-.052,ankle+.059)
    indices.set([0,1,ankle===undefined?0:2,0],p)
    weights.set([1-lower,lower*(1-foot),lower*foot,0],p)
  }
  geometry.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(indices,4))
  geometry.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4))
  const cloth=new THREE.SkinnedMesh(geometry,material)
  cloth.castShadow=cloth.receiveShadow=true
  // Bound limb vertices shift with every pose. The stage keeps both scouts
  // nearby, so static limb estimates could clip cloth mid-swing.
  cloth.frustumCulled=false
  root.add(cloth)
  root.updateWorldMatrix(true,true)
  cloth.bind(new THREE.Skeleton(bones))
}

function plate(points,depth,bevel) {
  const shape=new THREE.Shape()
  shape.moveTo(...points[0])
  for(const p of points.slice(1)) shape.lineTo(...p)
  shape.closePath()
  return new THREE.ExtrudeGeometry(shape,{ depth,bevelEnabled:true,bevelSize:bevel,bevelThickness:bevel,bevelSegments:1,steps:1 })
}

function pipeShape(points,radius) {
  const curve=new THREE.CatmullRomCurve3(points.map(point=>new THREE.Vector3(...point)))
  return new THREE.TubeGeometry(curve,12,radius,6)
}

function piping(parent,material,points,radius=.004) {
  attach(parent,pipeShape(points,radius),material)
}

function attachParts(parent,material,parts) {
  attach(parent,mergeGeometries(parts),material)
  for(const part of parts) part.dispose()
}

function rivets(parent,material,points,radius=.008) {
  const screws=points.map(([x,y,z,forward=1])=>new THREE.CylinderGeometry(radius,radius*.89,.007,8,1)
    .rotateX(forward*Math.PI/2).translate(x,y,z))
  attachParts(parent,material,screws)
}

function makeGlove(glove,side,colors,guarded,urban=false) {
  const palm=fabric([[.058,.055,.043,.011],[.020,.067,.048,.010],[-.023,.068,.049,.008],[-.065,.059,.045,-.004],[-.087,.044,.032,-.007]])
  const fingers=[palm]
  for(const [index,length] of [.071,.082,.076,.058].entries()) {
    const x=(index-1.5)*.027*side
    fingers.push(fabric([[0,.015,.020],[-length*.44,.016,.020,-.010],[-length*.81,.015,.017,-.022],[-length,.010,.012,-.024]])
      .rotateZ((index-1.5)*.10*side).translate(x,-.032,-.009))
  }
  fingers.push(fabric([[.016,.022,.027],[0,.024,.026],[-.042,.019,.021,-.011],[-.062,.015,.016,-.024]])
    .rotateZ(-.64*side).translate(-side*.051,-.006,-.035))
  attachParts(glove,colors.leather,fingers)
  if(urban) return
  const knuckles=plate([[-.049,-.056],[-.048,-.023],[-.031,.003],[.043,-.002],[.055,-.048],[.034,-.064]],.008,.004)
  attach(glove,knuckles.translate(0,0,.051),guarded?colors.edge:colors.shell)
  attach(glove,fabric([[.059,.056,.045,.012],[.038,.061,.048,.010]]),colors.strap)
}

function armBones(upper,side) {
  const shoulder=mount(upper,side*.333,.476,0)
  const elbow=mount(shoulder,0,-.308,0)
  const glove=mount(elbow,0,-.30,-.020)
  return { shoulder,elbow,glove }
}

function makeArm(upper,side,colors,rival) {
  const {shoulder,elbow,glove}=armBones(upper,side)
  const padded=fabric([
    [.106,.066,.085,.009],[.065,.110,.112,.010],[.018,.120,.119,.006],[-.047,.114,.112,.006],
    [-.091,.106,.102,.002],[-.163,.100,.094,-.002],[-.216,.089,.083,.003],[-.261,.080,.078,.011],
    [-.308,.073,.077,.009],[-.355,.077,.078,.003],[-.399,.085,.079,-.005],[-.451,.082,.073,-.010],
    [-.502,.070,.065,-.017],[-.556,.057,.053,-.020],[-.604,.051,.046,-.020],[-.622,.049,.044,-.020],
  ],.021)
  fitCloth(shoulder,[shoulder,elbow],padded,colors.suit,-.308)
  const guarded=rival?side===-1:side===1
  const cap=plate([[-.082,-.063],[-.087,.018],[-.056,.064],[.027,.070],[.075,.035],[.084,-.052],[.053,-.087]],.015,.009)
  cap.rotateY(side*.40).translate(side*.025,0,.090)
  attach(shoulder,cap,guarded?colors.shell:colors.leather)
  if(guarded) piping(shoulder,colors.edge,[[side*-.028,.034,.112],[side*.032,.059,.120],[side*.076,.017,.125]])

  // A taper and a wrapped edge follow the forearm rather than extending the
  // rigid guard across the moving elbow.
  const guard=plate([[-.054,-.252],[-.074,-.094],[-.035,-.060],[.028,-.061],[.07,-.095],[.052,-.209],[.030,-.262]],.016,.007)
  guard.rotateY(-side*.36).translate(side*.009,0,.060)
  attach(elbow,guard,guarded?colors.edge:colors.shell)
  attach(elbow,fabric([[-.239,.068,.065,-.012],[-.270,.061,.058,-.018],[-.277,.059,.056,-.019]]),colors.strap)
  rivets(elbow,colors.metal,[[side*.032,-.098,.087],[side*.032,-.209,.082]])
  makeGlove(glove,side,colors,guarded)
  return { shoulder,elbow,glove }
}

const soleSections=[
  [.098,.038], [.086,.070], [.049,.082], [-.024,.079], [-.085,.088],
  [-.145,.095], [-.197,.086], [-.232,.059], [-.244,.012],
]
const upperSections=[
  [.089,.038,.033], [.074,.071,.077], [.041,.077,.108], [0,.080,.119], [-.052,.083,.107],
  [-.103,.090,.073], [-.151,.091,.044], [-.191,.080,.039], [-.224,.057,.026], [-.235,.013,.011],
]

function makeBoot(boot,colors) {
  // The first section is at the heel, so the horizontal loft winds in the
  // opposite direction from the sections descending along each limb.
  const sole=surface(soleSections,([z,width],angle)=>[Math.cos(angle)*width,-.046+.017*Math.sin(angle),z],true)
  const upper=surface(upperSections,([z,width,roof],angle)=>{
    const rise=Math.sin(angle)
    return [Math.cos(angle)*width,-.030+(rise>0?roof*rise:.004*rise),z]
  },true)
  attach(boot,sole,colors.edge)
  const shaft=fabric([[.158,.058,.057,.005],[.114,.067,.070,.006],[.066,.078,.074,.005],[.015,.080,.079,.001],[-.023,.074,.076,-.012]])
  const collar=fabric([[.128,.065,.067,.005],[.111,.070,.072,.005],[.094,.072,.074,.005]])
  const toe=surface(upperSections.slice(6),([z,width,roof],angle)=>{
    const rise=Math.sin(angle)
    return [Math.cos(angle)*(width+.0018),-.029+(rise>0?(roof+.002)*rise:.002*rise),z-.002]
  },true)
  attachParts(boot,colors.leather,[upper,shaft])
  attachParts(boot,colors.shell,[toe,collar])
  const laces=[-.036,-.061,-.084].map(z=>{
    const y=.07+(z+.036)*.45
    return pipeShape([[-.03,y,z+.008],[0,y+.012,z-.004],[.028,y,z-.006]],.0035)
  })
  attachParts(boot,colors.strap,laces)
}

function legBones(waist,side) {
  const hip=mount(waist,side*.135,.018,0)
  const knee=mount(hip,0,-.438,0)
  const boot=mount(knee,0,-.420,-.010)
  return { hip,knee,boot }
}

function makeLeg(waist,side,colors,rival) {
  const {hip,knee,boot}=legBones(waist,side)
  const pants=fabric([
    [.107,.096,.099,.012],[.073,.117,.117,.010],[.021,.128,.131,.008],[-.036,.127,.134,.012],
    [-.107,.120,.131,.019],[-.174,.112,.124,.018],[-.244,.106,.110,.010],[-.310,.096,.101,.002],
    [-.366,.086,.090,-.008],[-.414,.079,.088,-.016],[-.447,.078,.086,-.017],[-.490,.081,.087,-.010],
    [-.540,.088,.090,.007],[-.591,.091,.092,.016],[-.650,.080,.083,.014],[-.711,.071,.075,.007],
    [-.771,.059,.064,.002],[-.831,.055,.059,-.004],[-.868,.053,.054,-.010],
  ],.020)
  fitCloth(hip,[hip,knee,boot],pants,colors.thigh,-.438,-.858)
  const activePocket=rival?side===-1:side===1
  const cargo=plate([[-.043,-.119],[-.039,.064],[.036,.077],[.080,.025],[.074,-.105],[.036,-.134]],.015,.007)
  cargo.rotateY(side*Math.PI*.51).rotateZ(-side*.03).translate(side*.111,-.162,.015)
  attach(hip,cargo,colors.leather)
  if(activePocket) {
    const tab=plate([[-.024,-.024],[-.018,.024],[.022,.025],[.040,.009],[.026,-.023]],.007,.004)
    tab.rotateY(side*Math.PI*.51).translate(side*.141,-.145,.037)
    attach(hip,tab,colors.strap)
  }
  const shield=plate([[-.066,-.054],[-.072,.026],[-.035,.064],[.042,.056],[.070,.013],[.054,-.082],[.020,-.107]],.017,.009)
  attach(knee,shield.translate(0,0,-.111),colors.shell)
  piping(knee,colors.edge,[[-.051,-.033,-.116],[0,-.067,-.121],[.052,-.033,-.116]],.0045)
  rivets(knee,colors.metal,[[-.040,.022,-.120,-1],[.041,.022,-.120,-1]])
  makeBoot(boot,colors)
  return { hip,knee,boot }
}

/** Build both limbs around the animation anchors used by the Frostline scene. */
export function buildFrostLimbs(upper,waist,materials,rival) {
  const sides=[-1,1]
  return {
    arms:sides.map(side=>makeArm(upper,side,materials,rival)),
    legs:sides.map(side=>makeLeg(waist,side,materials,rival)),
  }
}

function makeUrbanArm(upper,side,colors) {
  const {shoulder,elbow,glove}=armBones(upper,side)
  const sleeve=fabric([
    [.100,.052,.064,.006],[.065,.087,.090,.007],[.018,.102,.096,.006],[-.052,.098,.090,.003],
    [-.115,.092,.084,-.002],[-.178,.083,.078,-.003],[-.237,.076,.071,.003],[-.281,.070,.067,.005],
    [-.308,.067,.066,.007],[-.352,.074,.069,.002],[-.401,.078,.070,-.006],[-.466,.073,.065,-.013],
    [-.520,.063,.056,-.017],[-.549,.058,.053,-.019],[-.593,.052,.049,-.020],[-.622,.047,.043,-.020],
  ],.045)
  fitCloth(shoulder,[shoulder,elbow],sleeve,colors.suit,-.308)
  piping(shoulder,colors.edge,[[side*.054,.065,.067],[side*.080,.027,.065],[side*.086,-.033,.051],[side*.080,-.103,.048]],.003)
  attach(elbow,fabric([[-.245,.060,.055,-.018],[-.257,.060,.053,-.020],[-.291,.053,.049,-.020]]),colors.leather)
  if(side===1) {
    // Low-profile wrist instrument sits above its own forearm bone.
    const guard=plate([[-.039,-.202],[-.049,-.125],[-.031,-.075],[.025,-.074],[.050,-.111],[.032,-.206]],.009,.006)
    guard.rotateY(-.30).translate(.015,0,.060)
    attach(elbow,guard,colors.shell)
    piping(elbow,colors.lens,[[.016,-.112,.080],[.019,-.126,.081],[.026,-.137,.078]],.003)
  }
  makeGlove(glove,side,colors,false,true)
  return { shoulder,elbow,glove }
}

const shoeSections=[
  [.089,.042,.025],[.067,.070,.047],[.041,.075,.066],[.006,.078,.097],[-.040,.084,.091],
  [-.095,.085,.078],[-.139,.091,.053],[-.180,.087,.045],[-.219,.057,.030],[-.237,.017,.012],
]

function makeUrbanShoe(boot,side,colors) {
  const sole=surface(soleSections,([z,width],angle)=>[Math.cos(angle)*width,-.046+.017*Math.sin(angle),z],true)
  const midsole=surface(soleSections,([z,width],angle)=>[Math.cos(angle)*width*1.012,-.035+.012*Math.sin(angle),z],true)
  const upper=surface(shoeSections,([z,width,roof],angle)=>{
    const rise=Math.sin(angle)
    return [Math.cos(angle)*width,-.030+(rise>0?roof*rise:.004*rise),z]
  },true)
  attach(boot,sole,colors.leather)
  attach(boot,midsole,colors.edge)
  attach(boot,upper,colors.strap)
  const collar=fabric([[.070,.054,.052,.008],[.054,.061,.057,.005],[.034,.067,.067,.004]])
  attach(boot,collar,colors.shell)

  const laces=[-.022,-.044,-.066,-.088].map((z,index)=>{
    const y=.060-index*.004, skew=index%2?.008:-.008
    return pipeShape([[-.028,y-.006,z+skew],[0,y+.002,z],[.027,y-.006,z-skew]],.0028)
  })
  attachParts(boot,colors.metal,laces)
  piping(boot,colors.edge,[[side*.053,-.010,.053],[side*.075,.001,.023],[side*.084,-.010,-.060]],.0035)
}

function makeUrbanLeg(waist,side,colors) {
  const {hip,knee,boot}=legBones(waist,side)
  const pants=fabric([
    [.100,.099,.103,.012],[.064,.114,.112,.011],[.016,.119,.122,.010],[-.051,.117,.119,.012],
    [-.124,.109,.109,.016],[-.209,.099,.101,.012],[-.289,.088,.087,.004],[-.351,.081,.081,-.004],
    [-.401,.074,.079,-.012],[-.438,.073,.080,-.015],[-.493,.075,.080,-.009],[-.549,.080,.085,.003],
    [-.603,.078,.081,.014],[-.661,.072,.074,.014],[-.722,.063,.068,.007],[-.784,.056,.063,.002],
    [-.823,.054,.060,-.002],[-.850,.050,.054,-.005],
  ],.039)
  fitCloth(hip,[hip,knee,boot],pants,colors.thigh,-.438,-.858)
  piping(hip,colors.leather,[[side*.116,-.025,.018],[side*.107,-.145,.019],[side*.094,-.225,.014],[side*.085,-.286,.006]],.003)
  makeUrbanShoe(boot,side,colors)
  return { hip,knee,boot }
}

export function buildFrostUrbanLimbs(upper,waist,materials) {
  const sides=[-1,1]
  return {
    arms:sides.map(side=>makeUrbanArm(upper,side,materials)),
    legs:sides.map(side=>makeUrbanLeg(waist,side,materials)),
  }
}
