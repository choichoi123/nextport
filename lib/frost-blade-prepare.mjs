// Compile the actual objects: an instanced ice chip and a plain blade can
// share a material but still need different programs.
function hiddenEffects(scene) {
  const seen=new Set()
  const key=node=>node.material.uuid+(node.isInstancedMesh?':instanced':'')
  scene.traverseVisible(node=>{
    if(node.material)seen.add(key(node))
  })
  const pending=[]
  function include(node){
    if(!node.material||node.isSkinnedMesh||seen.has(key(node)))return
    seen.add(key(node))
    pending.push(node)
  }
  for(const name of ['Permafrost snow','Permafrost','Defrost glove','Defrost chips'])
    scene.getObjectByName(name)?.traverse(include)
  for(const node of scene.children){
    if(node.isInstancedMesh&&node.material.isMeshBasicMaterial&&node.material.vertexColors)include(node)
  }
  // Prepare the common combo before range guides and repeated FX copies.
  for(const name of ['Dry Ice','Shard first shot','Crystal sword','Crystal ribbon',
    'Reaper thrust','Reaper trail'])
    scene.getObjectByName(name)?.traverse(include)
  scene.traverse(include)
  return pending
}

function whenIdle(task){
  // Chrome can withhold idle slots even at rest. On timeout prepare()
  // still checks input/visibility and runs at most one unit of work.
  if(typeof requestIdleCallback==='function')requestIdleCallback(task,{timeout:16})
  else setTimeout(task,32)
}

// Called after the first real draw, with the final lights and fog. Allow
// one compile in flight and check for input again inside each idle slot.
export function createEffectPreparation(renderer,camera,scene,canPrepare,schedule=whenIdle){
  const pending=hiddenEffects(scene)
  const seen=new WeakSet()
  const newPrograms=()=>renderer.info?.programs?.filter(p=>!seen.has(p))??[]
  let programs=newPrograms() // include the alternate body opacity
  let ice=scene.getObjectByName('Ice shelf')?.material.iceMap
  let busy=false,disposed=false

  async function prepare(deadline){
    if(disposed||!canPrepare()){
      busy=false
      return
    }
    if(programs.length){
      // Three r187 queries shader logs and caches uniforms AND attributes
      // lazily on first use. Most body programs are cached by the first
      // draw. Don't spend a separate idle callback on each cached lookup.
      const start=performance.now()
      for(let n=0;n<4&&programs.length;n++){
        if(n&&(!canPrepare()||!(deadline?.timeRemaining()>3)||performance.now()-start>=1))break
        const program=programs.pop()
        try{
          if(program.isReady?.()===false){
            programs.unshift(program)
            break
          }
          seen.add(program)
          program.getUniforms?.()
        }catch{
          seen.add(program)
        }
      }
    }else if(ice?.image){
      try{renderer.initTexture(ice)}catch{}
      ice=null
    }else if(pending.length){
      const node=pending.shift()
      const side=node.material.side
      try{
        await renderer.compileAsync(node,camera,scene)
        if(!disposed)programs=newPrograms()
      }catch{
        // An interrupted link may leave a transparent material on one side.
        node.material.side=side
      }
    }
    busy=false
    resume()
  }
  function resume(){
    if(disposed||busy||(!programs.length&&!pending.length&&!ice?.image)||!canPrepare())return
    busy=true
    schedule(prepare)
  }
  return {resume,dispose(){disposed=true}}
}
