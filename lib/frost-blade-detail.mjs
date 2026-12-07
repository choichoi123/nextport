import { BufferAttribute, Vector3 } from 'three'

// The face and each strand are periodic grids with a separate UV seam.
// Keep the seam, tips and any bend that an extra-wide triangle would flatten.
// Portrait coordinates are in mm. Never simplify the rig or the costume.
function portraitRange(geometry) {
  const source=geometry.index?.array, points=geometry.attributes.position
  if(!source||!points||geometry.groups.length||geometry.drawRange.count!==Infinity)return null
  const reduced=new source.constructor(source.length)
  function bends(i,step){
    const p=points.array
    let distance2=0
    for(let j=3*i;j<3*i+3;j++)distance2+=(p[j]-(p[j-step*3]+p[j+step*3])*.5)**2
    return distance2>1.5**2
  }
  let offset=0, base=0, count=0
  while(offset<source.length){
    const stride=source[offset+5]-base, cols=stride-1
    if(!(cols>0))return null
    let rows=0
    // Validate each merged grid. If the artist switches topology, leave the
    // entire mesh alone rather than joining vertices of separate strands.
    do{
      for(let x=0;x<cols;x++){
        const a=base+rows*stride+x, b=a+stride
        if(source[offset++]!==a||source[offset++]!==a+1||source[offset++]!==b+1||
          source[offset++]!==a||source[offset++]!==b+1||source[offset++]!==b)return null
      }
      rows++
    }while(source[offset]===base+rows*stride)
    const skipX=new Uint8Array(stride)
    // Narrow locks keep their full cross-section, including colour highlights.
    if(cols>10)for(let x=1;x<cols;x+=2){
      skipX[x]=1
      for(let y=0;y<=rows;y++)if(bends(base+y*stride+x,1)){
        skipX[x]=0
        break
      }
    }
    let prev=base
    for(let y=1;y<=rows;y++){
      const next=base+y*stride
      if(y%2&&y<rows){
        let keep=false
        for(let x=0;x<=cols&&!keep;x++)keep=bends(next+x,stride+skipX[x])
        if(!keep)continue
      }
      let last=0
      for(let x=1;x<=cols;x++)if(!skipX[x]){
        reduced[count++]=prev+last
        reduced[count++]=prev+x
        reduced[count++]=next+x
        reduced[count++]=prev+last
        reduced[count++]=next+x
        reduced[count++]=next+last
        last=x
      }
      prev=next
    }
    base+=(rows+1)*stride
  }
  if(base!==points.count||count>=source.length)return null
  // One upload and one disposal even if the camera repeatedly crosses the
  // threshold. Only drawRange changes during play. All attributes are shared.
  const full=source.length, packed=new source.constructor(full+count)
  packed.set(source)
  packed.set(reduced.subarray(0,count),full)
  geometry.setIndex(new BufferAttribute(packed,1))
  geometry.setDrawRange(0,full)
  return compact=>geometry.setDrawRange(compact?full:0,compact?count:full)
}

export function createBladeDetail(...roots){
  const heads=roots.map(root=>{
    const head=root.getObjectByName('Face')?.parent
    const ranges=head?.children
      .filter(mesh=>mesh.name==='Face'||mesh.name==='Hair')
      .map(mesh=>portraitRange(mesh.geometry)).filter(Boolean)
    return {head,ranges,compact:false}
  }).filter(({ranges})=>ranges?.length)
  const center=new Vector3()
  return (enabled,camera,bufferHeight)=>{
    for(const item of heads){
      let compact=false
      if(enabled){
        const {head}=item
        head.localToWorld(center.set(0,100,0)).applyMatrix4(camera.matrixWorldInverse)
        const scale=head.matrixWorld.getMaxScaleOnAxis()
        const depth=-center.z-160*scale
        // Limit the error to subpixel detail. Hysteresis prevents toggling
        // every step when the camera is near the threshold.
        const pxPerMm=bufferHeight*camera.projectionMatrix.elements[5]*.5*scale
        compact=pxPerMm<depth*(item.compact?.54:.48)
      }
      if(compact===item.compact)continue
      for(const setRange of item.ranges)setRange(compact)
      item.compact=compact
    }
  }
}
