import { ACESFilmicToneMapping, WebGLRenderer } from 'three'

const preference='nextport:frost-blade:graphics'

function destroy(renderer){
  renderer.domElement.remove()
  renderer.dispose()
  renderer.forceContextLoss()
}

// The default framebuffer's MSAA is fixed when WebGL creates the context.
// Keep the input surface, scene and simulation alive and replace only its
// canvas. Verify the new context before releasing any previous resources.
export function createBladeGraphics(surface,releaseResources,Renderer=WebGLRenderer){
  const view=surface.ownerDocument.defaultView
  let renderer,quality,error=false
  function use(choice){
    const antialias=choice==='quality'
    const next=new Renderer({antialias})
    const actual=next.getContext().getContextAttributes()
    if(!actual||actual.antialias!==antialias){
      destroy(next)
      throw new Error('MSAA setting unavailable')
    }
    next.toneMapping=ACESFilmicToneMapping
    next.domElement.setAttribute('aria-hidden','true')
    if(renderer){
      releaseResources()
      destroy(renderer)
    }
    surface.appendChild(next.domElement)
    renderer=next
    quality=choice
  }

  let preferred
  try{preferred=view.localStorage.getItem(preference)}catch{}
  if(preferred==='quality'){
    try{use(preferred)}catch{error=true}
  }
  if(!renderer)use('performance')

  return {
    get renderer(){return renderer},
    get quality(){return quality},
    get error(){return error},
    select(choice){
      if((choice!=='performance'&&choice!=='quality')||choice===quality)return false
      try{use(choice)}catch{error=true;return false}
      error=false
      try{view.localStorage.setItem(preference,choice)}catch{}
      return true
    },
    dispose(){
      releaseResources()
      destroy(renderer)
    },
  }
}
