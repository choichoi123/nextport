import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Rigid wrist attachment. Model the glove around its prop in a shared
// frame (+Z through the index/thumb, -X is the back of the right hand).
// Only the wrist is animated, so no skin weights can pull the two apart.
const vec=(...v)=>new T.Vector3(...v)
const tau=Math.PI*2
const gripGlove=0x28272a, seam=0x17161c, trim=0x483630
const toWrist=new T.Matrix4().makeRotationX(Math.PI/6).setPosition(0,-86,0)

function geometry(points,faces) {
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.setIndex(faces)
  g.computeVertexNormals()
  return g
}

// Closed rings share their seam vertices; otherwise a bright vertical line
// would move around the glove with the camera.
function rings(rows,cols,point) {
  const pos=[],indices=[]
  for(let row=0;row<=rows;row++){
    for(let i=0;i<cols;i++){
      pos.push(...point(row,tau*i/cols).toArray())
      if(row){
        const a=row*cols+i,b=row*cols+(i+1)%cols
        indices.push(a-cols,b-cols,b,a-cols,b,a)
      }
    }
  }
  for(let i=1;i<cols-1;i++){
    const last=rows*cols
    indices.push(0,i+1,i,last,last+i,last+i+1)
  }
  return geometry(pos,indices)
}

function glove(add) {
  // Blend the cuff to the tilted back of the fist. A rounded proximal end
  // stays inside the coat opening even when the wrist turns.
  const palm=[
    [27,0,13,15,0], [19,0,26,32,0], [2,0,29,34,0],
    [-12,-2,27,34,.03], [-25,-7,25,35,.12], [-42,-11,25,40,.26],
    [-58,-15,23,45,.37], [-77,-20,20,45,.45], [-95,-22,18,44,.48],
    [-107,-22,14,38,.51], [-112,-20,7,30,.52],
  ]
  const dorsal=(row,a)=>{
    const [y,x,w,d,bend]=palm[row]
    const shape=v=>Math.sign(v)*Math.abs(v)**.78
    const z=d*shape(Math.sin(a))
    return vec(x+w*shape(Math.cos(a)),y-Math.sin(bend)*z,Math.cos(bend)*z)
  }
  add(rings(palm.length-1,24,dorsal),gripGlove,false)
  const piping=(points,r,color,local=true)=>
    add(new T.TubeGeometry(new T.CatmullRomCurve3(points),12,r,5),color,local)
  for(const a of [-.75,-.28,0,.28,.75]){
    const border=Math.abs(a)>.7
    piping([4,5,6,7,8].map(j=>dorsal(j,Math.PI+a)),border?1.2:1,border?seam:trim,false)
  }

  function finger(path,width) {
    const count=22
    const curve=new T.CatmullRomCurve3(path.map(v=>vec(...v)))
    const {normals,binormals}=curve.computeFrenetFrames(count,false)
    const point=(k,a)=>{
      const t=k/count
      const cap=Math.sqrt(1-.99*Math.max(0,8*t-7)**2)
      const r=width*(1.08-.19*t+.045*Math.cos(5*Math.PI*t))*cap
      return curve.getPointAt(t).addScaledVector(normals[k],r*Math.cos(a))
        .addScaledVector(binormals[k],r*Math.sin(a))
    }
    add(rings(count,12,point),gripGlove)
    for(const k of [8,14]){
      piping(Array.from({length:13},(_,j)=>point(k,j*tau/12)),.7,seam)
    }
  }
  // Each knuckle folds underneath, across and back up the inner side
  // of the fist. The thumb crosses the index and middle fingertips.
  for(const [z,r,end] of [[33,11.3,15],[10,11.4,21],[-12,10.5,18],[-32,9.5,10]]){
    finger([[-26,-6,z-3],[-20,-19,z],[-8,-17-r,z],
      [11,-14-r,z-1],[13+r,-5,z-3],[10+r,end,z-5]],r)
  }
  finger([[-9,54,-9],[-3,43,17],[14,23,43],[30,11,37],
    [35,3,24],[34,-1,9]],14.6)
}

function signalProp(leather,metal) {
  // Match the 2D signal prop's slanted point, dark spine and silver face.
  // Distinct facets catch stage lights even in a distant side view.
  const rows=[[.65,19,207],[4.5,11,217],[3,-15,248],[.3,-22,257]]
  for(const s of [-1,1]){
    const point=([x,y,z],end)=>[s*x,y,end?z:63]
    const quad=(a,b,c,d,color)=>metal(geometry([...a,...b,...c,...d],[0,1,2,0,2,3]),color)
    for(let j=1;j<rows.length;j++){
      const a=rows[j-1],b=rows[j]
      // Slightly skewed bands of brightness retain the brushed-metal
      // look from the sprite without depending on an environment map.
      const tone=[0,0x606876,0xb8c1cf,0xeef6ff][j]
      const pos=[],faces=[],shades=[.53,.8,.72,1.19,.93,1.04]
      for(let k=0;k<shades.length;k++){
        const u=k/(shades.length-1)
        for(const [x,y,z] of [a,b])pos.push(s*x,y,T.MathUtils.lerp(63,z,u))
        const i=k*2
        if(i)faces.push(i-2,i-1,i+1,i-2,i+1,i)
      }
      metal(geometry(pos,faces),tone,true,i=>shades[i>>1]*(i%2?1:.91))
      if(s===1){
        quad(point(a,true),point(b,true),[-b[0],b[1],b[2]],[-a[0],a[1],a[2]],0xdce8f5)
      }
    }
    if(s===1)for(const [x,y,z] of [rows[0],rows[3]]){
      quad([-x,y,63],[x,y,63],[x,y,z],[-x,y,z],0xe3e9ef)
    }
  }
  function barrel(add,color,z,depth,x,y) {
    const g=new T.CylinderGeometry(1,1,depth,24)
    add(g.rotateX(Math.PI/2).scale(x,y,1).translate(0,0,z),color)
  }
  barrel(leather,0x201e23,0,120,13,18)
  for(const s of [-1,1]){
    const points=Array.from({length:73},(_,i)=>{
      const a=i*tau/18
      return vec(13*Math.cos(a),18*Math.sin(a),s*(i*1.58-57))
    })
    leather(new T.TubeGeometry(new T.CatmullRomCurve3(points),96,.95,5),0x403c42)
  }
  barrel(metal,0x73757b,62,7,14,22.8)
  barrel(metal,0xb8b6af,65,2,13.8,23)
  barrel(metal,0x9b7446,-61,10,14,19)
  barrel(metal,0xd4b884,-65,2,14.7,19.3)
  for(const s of [-1,1]){
    metal(new T.SphereGeometry(1,12,8).scale(1.3,7,2.9).translate(s*13.8,0,-61),0x452719)
    metal(new T.SphereGeometry(1,12,8).scale(1.1,5.4,1.7).translate(s*14.5,0,-61),0xffb14b)
  }
}

export function makeJactonHand(){
  const root=new T.Group()
  root.name='Jacton grip'
  root.position.set(-.287,.934,.048)
  // Only two draw calls. Bake the local grip transform and palette before
  // batching, retaining separate glove and metal surface responses.
  const leather=[],metal=[]
  const collect=batch=>(g,color,local=true,shade)=>{
    if(local)g.applyMatrix4(toWrist)
    g.deleteAttribute('uv')
    const c=new T.Color(color), attr=new T.BufferAttribute(new Float32Array(3*g.attributes.position.count),3)
    for(let i=0;i<attr.count;i++){
      const m=shade?shade(i):1
      attr.setXYZ(i,c.r*m,c.g*m,c.b*m)
    }
    g.setAttribute('color',attr)
    batch.push(g)
  }
  glove(collect(leather))
  const gloveCount=leather.reduce((n,g)=>n+g.index.count,0)
  signalProp(collect(leather),collect(metal))
  for(const parts of [leather,metal]){
    const shiny=parts===metal
    const g=mergeGeometries(parts).scale(.001,.001,.001)
    const m=new T.Mesh(g,new T.MeshStandardMaterial({
      vertexColors:true,side:T.DoubleSide,roughness:shiny?.32:.54,metalness:shiny?.45:0,
    }))
    m.name=shiny?'Signal dagger':'Closed right glove'
    root.add(m)
    parts.forEach(p=>p.dispose())
  }
  const anchor=(name,z)=>{
    const mark=new T.Object3D()
    mark.name=name
    mark.position.set(0,-22,z).applyMatrix4(toWrist).multiplyScalar(.001)
    root.add(mark)
    return mark
  }
  const [right,prop]=root.children
  // The handle is batched behind the glove. Exclude it too when the
  // hands close on the lapels. Both fists then share the same buffer.
  const left=right.clone()
  left.name='Closed left glove'
  left.scale.x=-1
  left.visible=false
  function grapple(active){
    left.visible=active
    prop.visible=!active
    right.geometry.setDrawRange(0,active?gloveCount:Infinity)
  }
  return {root,left,prop,grapple,base:anchor('Signal base',66),tip:anchor('Signal tip',257)}
}
