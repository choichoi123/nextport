import { Group } from 'three'

// Capture only the body, before the effects are attached to her hands.
export function createBladeFade(root) {
  const materials=new Map()
  const body=new Group()
  root.traverse(node=>{
    if(!node.isMesh)return
    body.add(node.clone(false)) // share geometry, materials and the skinned rig
    for(const mat of [].concat(node.material))
      materials.set(mat,{opacity:mat.opacity,transparent:mat.transparent,side:mat.side})
  })

  let opacity=1,prepared=null
  function set(value){
    if(value===opacity)return
    opacity=value
    for(const [mat,base] of materials){
      mat.opacity=base.opacity*value
      const transparent=value<1||base.transparent
      if(mat.transparent!==transparent){
        mat.transparent=transparent
        mat.needsUpdate=true
      }
    }
  }

  function prepare(renderer,camera,scene){
    if(prepared===renderer)return
    prepared=renderer
    const current=opacity
    try{
      // Three queues both sides synchronously, then polls the driver. Prepare
      // the other state on this context before its first draw, with the real
      // lights and fog. Even without parallel compile we never await a link
      // or display a warm-up frame.
      set(current<1?1:.5)
      void renderer.compileAsync(body,camera,scene).catch(()=>{})
    }catch{
      // A lost context can interrupt preparation between back and front.
      // The ordinary first draw remains the fallback.
      for(const [mat,base] of materials)mat.side=base.side
    }finally{
      set(current)
    }
  }

  return {set,prepare}
}
