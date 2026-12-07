import * as THREE from 'three'

const coat = [
  [.006,.186,.123,.127], [.082,.208,.139,.151], [.19,.235,.152,.174],
  [.30,.273,.169,.191], [.42,.309,.149,.184], [.488,.311,.127,.160],
  [.55,.248,.107,.129], [.589,.136,.085,.102], [.611,.097,.077,.088],
]
const hips = [
  [-.096,.113,.086,.091], [-.054,.197,.128,.141], [.033,.225,.139,.157],
  [.118,.213,.137,.141], [.178,.184,.115,.125],
]

// Cross-sections follow the chest, shoulder and waist separately. The front
// faces -Z and each ring has its own front and back depth.
function tailoredVolume(profile,rearLift=0) {
  const slices=24, stride=slices+1
  const positions=[], uv=[], indices=[]
  for (const [row,[y,width,front,back]] of profile.entries()) {
    for (let step=0;step<=slices;step++) {
      const angle=Math.PI+step/slices*Math.PI*2
      const cosine=Math.cos(angle)
      const lift=rearLift*(1-cosine)*.5*row/(profile.length-1)
      positions.push(Math.sin(angle)*width,y+lift,-cosine*(cosine>0?front:back))
      uv.push(step/slices,row/(profile.length-1))
      if (row<profile.length-1 && step<slices) {
        const a=row*stride+step
        indices.push(a,a+stride,a+stride+1,a,a+stride+1,a+1)
      }
    }
  }
  const geometry=new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const normals=geometry.getAttribute('normal')
  const start=new THREE.Vector3(), end=new THREE.Vector3()
  for (let row=0;row<profile.length;row++) {
    const first=row*stride,last=first+slices
    start.fromBufferAttribute(normals,first).add(end.fromBufferAttribute(normals,last)).normalize()
    normals.setXYZ(first,start.x,start.y,start.z)
    normals.setXYZ(last,start.x,start.y,start.z)
  }
  return geometry
}

function part(parent,geometry,material,x=0,y=0,z=0) {
  const mesh=new THREE.Mesh(geometry,material)
  mesh.position.set(x,y,z)
  parent.add(mesh)
  return mesh
}

function panel(parent,material,outline,x,y,z,depth=.018) {
  const shape=new THREE.Shape()
  shape.moveTo(...outline[0])
  for (const point of outline.slice(1)) shape.lineTo(...point)
  shape.closePath()
  return part(parent,new THREE.ExtrudeGeometry(shape,{
    depth,steps:1,curveSegments:1,bevelEnabled:true,bevelThickness:.006,bevelSize:.006,bevelSegments:2,
  }),material,x,y,z)
}

function piping(parent,material,points,radius=.006) {
  const path=new THREE.CatmullRomCurve3(points.map(point=>new THREE.Vector3(...point)))
  part(parent,new THREE.TubeGeometry(path,14,radius,5,false),material)
}

export function buildFrostScoutBody(waist,upper,hem,{suit,thigh,shell,edge,leather,strap,metal,lens},rival) {
  part(waist,tailoredVolume(hips),thigh)
  part(upper,tailoredVolume(coat),suit)

  const belt = [
    [.094,.208,.143,.150], [.103,.215,.150,.157], [.139,.208,.146,.153], [.147,.204,.139,.149],
  ]
  part(waist,tailoredVolume(belt),leather)
  panel(waist,metal,[[-.045,-.018],[.04,-.018],[.050,.0],[.04,.021],[-.043,.021]],0,.118,-.168,.015)
  panel(waist,leather,[[-.025,-.009],[.026,-.009],[.026,.009],[-.025,.009]],0,.118,-.174,.007)
  const pocket=panel(waist,leather,[[-.047,0],[.045,0],[.051,.104],[.025,.119],[-.046,.102]],
    rival?-.176:.176,.010,.135,.044)
  pocket.rotation.y=rival?-.30:.30
  panel(pocket,strap,[[-.045,0],[.038,0],[.037,.023],[-.035,.025]],0,.084,.043,.01)

  // A padded collar joins the upper shell to the independent animated head.
  const collar=[
    [.557,.127,.082,.092], [.577,.137,.106,.122], [.613,.125,.103,.120],
    [.656,.109,.087,.096], [.665,.096,.080,.084],
  ]
  part(upper,tailoredVolume(collar),leather)
  piping(upper,edge,[[-.095,.649,.020],[-.075,.658,.069],[0,.661,.090],[.075,.658,.069],[.095,.649,.020]],.006)
  piping(upper,metal,[[.025,.074,-.146],[.029,.224,-.168],[.017,.378,-.154],[-.008,.509,-.124]],.004)

  // Armored front panels and a shaped breathing-pack shell retain the ice
  // scout's original colors and recognizable diagonal rear strap.
  for (const side of [-1,1]) {
    const breast=panel(upper,shell,[[.028,.06],[.204,.082],[.244,.17],[.197,.224],[.062,.214],[.019,.158]],
      0,.23,-.123,.044)
    breast.scale.x=side
    breast.rotation.y=Math.PI-side*.24
    piping(upper,edge,[[side*.040,.342,-.176],[side*.135,.369,-.163],[side*.213,.401,-.117]],.0045)
    piping(upper,leather,[[side*.251,.383,.027],[side*.224,.303,.094],[side*.199,.204,.100],[side*.174,.116,.093]],.006)
  }
  panel(upper,shell,[[-.125,.00],[.125,.00],[.175,.08],[.171,.251],[.115,.324],[-.111,.324],[-.176,.265],[-.171,.078]],
    0,.122,.157,.027)
  panel(upper,leather,[[-.084,.018],[.081,.018],[.10,.087],[.103,.224],[.073,.282],[-.078,.282],[-.102,.222],[-.101,.087]],
    0,.143,.185,.022)
  panel(upper,edge,[[-.102,0],[.103,0],[.090,.025],[-.090,.025]],0,.432,.199,.014)
  panel(upper,shell,[[-.098,0],[.092,0],[.079,.025],[-.082,.025]],0,.151,.200,.016)

  const screw=new THREE.CylinderGeometry(.009,.009,.006,8)
  for (const side of [-1,1]) {
    for (const y of [.201,.397]) {
      part(upper,screw,metal,side*.137,y,.190).rotation.x=Math.PI/2
    }
    panel(upper,metal,[[-.019,0],[.016,0],[.020,.092],[.010,.102],[-.018,.096]],side*.065,.267,.208,.011)
    panel(upper,lens,[[-.006,0],[.008,0],[.009,.061],[-.006,.061]],side*.065,.289,.222,.006)
  }
  const diagonal=panel(upper,strap,[[-.023,0],[.023,0],[.023,.314],[.011,.327],[-.022,.319]],
    rival?.101:-.103,.151,.232,.008)
  diagonal.rotation.z=rival?.57:-.57
  piping(diagonal,leather,[[-.015,.019,.011],[-.015,.11,.011],[-.015,.21,.011],[-.015,.295,.011]],.0028)
  panel(diagonal,metal,[[-.026,0],[.026,0],[.026,.042],[-.026,.042]],0,.193,.011,.011)
  panel(diagonal,strap,[[-.016,0],[.016,0],[.016,.027],[-.016,.027]],0,.200,.024,.005)

  const skirt=panel(hem,suit,[[-.110,.03],[.069,.025],[.080,-.133],[.037,-.294],[-.043,-.287],[-.082,-.191]],
    0,0,.031,.021)
  skirt.rotation.z=rival?.14:-.14
  piping(skirt,edge,[[-.089,.015,.024],[-.070,-.114,.024],[-.059,-.195,.024],[-.024,-.267,.024]],.004)
  panel(skirt,strap,[[-.036,0],[.019,-.002],[.014,.018],[-.043,.019]],0,-.208,.023,.006)
}

const urbanJacket = [
  [-.039,.172,.110,.119], [-.023,.197,.126,.138], [.022,.204,.129,.142],
  [.075,.211,.132,.146], [.142,.205,.141,.150], [.212,.214,.144,.156],
  [.275,.231,.153,.162], [.352,.249,.154,.171], [.416,.286,.148,.172],
  [.459,.302,.145,.170], [.494,.311,.132,.161], [.525,.307,.118,.146],
  [.553,.282,.103,.127], [.576,.236,.092,.113], [.604,.174,.081,.098],
  [.629,.107,.073,.087],
]

const urbanHips = [
  [-.084,.119,.087,.093], [-.052,.174,.105,.127], [.022,.208,.125,.139],
  [.102,.204,.128,.134], [.167,.181,.115,.121],
]

function jacketPoint(x,y,side,offset) {
  const end=urbanJacket.findIndex(([height])=>height>=y)
  const top=urbanJacket[end<0?urbanJacket.length-1:end]
  const base=urbanJacket[Math.max(0,end<0?urbanJacket.length-2:end-1)]
  const t=base===top?0:THREE.MathUtils.clamp((y-base[0])/(top[0]-base[0]),0,1)
  const width=THREE.MathUtils.lerp(base[1],top[1],t)
  const sideIndex=side>0?3:2
  const depth=THREE.MathUtils.lerp(base[sideIndex],top[sideIndex],t)
  return [x,y,side*(depth*Math.sqrt(Math.max(0,1-(x/width)**2))+offset)]
}

// Wide tape and narrow seams both lie on the garment's curved surface.
function jacketRibbon(parent,material,points,width,side,offset=.004) {
  const path=new THREE.CatmullRomCurve3(points.map(([x,y])=>new THREE.Vector3(x,y,0)))
  const divisions=24, positions=[], uv=[], index=[]
  for(let step=0;step<=divisions;step++) {
    const time=step/divisions
    const {x,y}=path.getPoint(time)
    const tangent=path.getTangent(time)
    for(const direction of [-1,1]) {
      const halfWidth=width/2*direction
      positions.push(...jacketPoint(x-tangent.y*halfWidth,y+tangent.x*halfWidth,side,offset))
      uv.push((direction+1)/2,time)
    }
    if(step===divisions) continue
    const p=step*2
    if(side>0) index.push(p,p+2,p+3,p,p+3,p+1)
    else index.push(p,p+3,p+2,p,p+1,p+3)
  }
  const geometry=new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return part(parent,geometry,material)
}

export function buildFrostUrbanBody(waist,upper,hem,{suit,thigh,shell,edge,leather,strap,metal,lens}) {
  part(waist,tailoredVolume(urbanHips),thigh)
  part(upper,tailoredVolume(urbanJacket),suit)
  part(upper,tailoredVolume([
    [-.036,.173,.113,.121], [-.024,.199,.129,.140], [.004,.203,.130,.143], [.022,.202,.130,.143],
  ]),leather)
  // The neck warmer rises toward the hood in back and clears the jaw in front.
  part(upper,tailoredVolume([
    [.583,.151,.085,.106], [.611,.136,.082,.108],
    [.641,.112,.078,.109], [.663,.105,.075,.111], [.674,.102,.073,.115],
  ],.052),leather)

  const placket=[[.043,.018],[.037,.186],[-.022,.340],[-.064,.558]]
  jacketRibbon(upper,shell,placket,.051,-1,.006)
  jacketRibbon(upper,metal,placket,.006,-1,.010)
  jacketRibbon(upper,strap,[[-.035,.376],[-.054,.475],[-.075,.555]],.031,-1,.011)
  jacketRibbon(upper,lens,[[-.068,.520],[-.071,.546]],.013,-1,.014)

  jacketRibbon(upper,leather,[[-.169,.171],[-.155,.112],[-.132,.064]],.017,-1,.008)
  jacketRibbon(upper,leather,[[.155,.171],[.148,.102],[.136,.061]],.017,-1,.008)
  jacketRibbon(upper,shell,[[.097,.385],[.156,.408],[.209,.422]],.039,-1,.007)
  jacketRibbon(upper,edge,[[.099,.389],[.155,.411],[.199,.422]],.006,-1,.012)

  // A flat reflective stripe keeps the back readable from the play camera.
  jacketRibbon(upper,leather,[[-.221,.483],[-.102,.462],[.029,.452],[.217,.484]],.028,1,.006)
  jacketRibbon(upper,strap,[[-.221,.421],[-.113,.387],[.038,.332],[.144,.305]],.043,1,.008)
  jacketRibbon(upper,edge,[[-.209,.397],[-.101,.365],[.043,.314]],.008,1,.010)
  jacketRibbon(upper,lens,[[.165,.291],[.192,.284]],.026,1,.010)
  jacketRibbon(upper,leather,[[.004,.448],[.004,.283],[.001,.139],[-.005,.022]],.008,1)

  const loop=panel(hem,leather,[[-.011,.024],[.015,.023],[.020,-.027],[.009,-.044],[-.011,-.039]],0,-.01,-.008,.006)
  loop.rotation.y=.31
  panel(loop,edge,[[-.008,0],[.008,0],[.008,.012],[-.008,.012]],.001,-.025,.006,.004)
}
