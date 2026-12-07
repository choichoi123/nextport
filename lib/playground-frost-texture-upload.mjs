import { NoColorSpace,RGBAFormat,SRGBColorSpace,UnsignedByteType } from 'three'

function canDecodeBitmap(texture) {
  const {width,height}=texture.image??{}
  return width>0&&height>0&&typeof globalThis.createImageBitmap==='function'&&
    !texture.generateMipmaps&&!texture.mipmaps.length&&!texture.isDataTexture&&!texture.isCompressedTexture&&
    texture.format===RGBAFormat&&texture.type===UnsignedByteType&&
    (texture.colorSpace===SRGBColorSpace||texture.colorSpace===NoColorSpace)
}

export function createFrostTextureUploader(renderer,{recoverySpacingMs=()=>0}={}) {
  const pending=[]
  const canvas=renderer.domElement
  let frame=null,closed=false,contextVersion=0,lastUploadAt=-Infinity

  function schedule() {
    if(frame===null&&pending.length) frame=requestAnimationFrame(submitFrame)
  }

  function submitFrame(now) {
    frame=null
    // Preserve FIFO order within each priority. Cancelled jobs need no upload budget.
    for(let index=pending.length-1;index>=0;index--) {
      if(!pending[index].valid()) pending.splice(index,1)[0].resolve(false)
    }
    const paced=now-lastUploadAt<recoverySpacingMs()
    let best=-1
    for(let index=0;index<pending.length;index++) {
      const job=pending[index]
      if((!paced||!job.upload)&&job.canSubmit()&&(best<0||job.priority>pending[best].priority)) best=index
    }
    if(best<0) {
      schedule()
      return
    }
    const [{run,resolve,reject,upload}]=pending.splice(best,1)
    if(upload) lastUploadAt=now
    try {
      run()
      resolve(true)
    } catch(error) {
      reject(error)
    }
    schedule()
  }

  function enqueue(run,valid,priority,canSubmit,upload) {
    if(!valid()) return Promise.resolve(false)
    return new Promise((resolve,reject)=>{
      pending.push({run,valid,priority,canSubmit,upload,resolve,reject})
      schedule()
    })
  }

  function cancelQueued() {
    if(frame!==null) cancelAnimationFrame(frame)
    frame=null
    for(const job of pending.splice(0)) job.resolve(false)
  }

  function onContextLost() {
    contextVersion++
    lastUploadAt=-Infinity
    cancelQueued()
  }

  canvas?.addEventListener('webglcontextlost',onContextLost)

  async function prepare(texture,stillCurrent,{preferBitmap=true,priority=0,canSubmit=()=>true,deferBitmap=false}={}) {
    const version=contextVersion
    const valid=()=>!closed&&version===contextVersion&&stillCurrent()&&!renderer.getContext().isContextLost()
    const submit=(run,upload=true)=>enqueue(run,valid,priority,canSubmit,upload)
    if(!valid()) return false

    if(preferBitmap&&canDecodeBitmap(texture)) {
      // Cold sheets can finish fetching while an opening move is playing.
      if(deferBitmap&&!canSubmit()&&(!await submit(()=>{},false)||!valid())) return false
      const {image,flipY,premultiplyAlpha}=texture
      const options={imageOrientation:flipY?'flipY':'from-image',
        premultiplyAlpha:premultiplyAlpha?'premultiply':'none',colorSpaceConversion:'none'}
      let bitmap
      try {
        // Decode one complete sheet asynchronously before taking a GPU submission slot.
        bitmap=await createImageBitmap(image,options)
      } catch {
        // The original image remains usable on browsers or sources that cannot create a bitmap.
      }
      if(bitmap) {
        try {
          return await submit(()=>{
            texture.image=bitmap
            try {
              renderer.initTexture(texture)
            } finally {
              // Retain the original source for any future context restore without re-uploading now.
              texture.image=image
            }
          })&&valid()
        } catch {
          if(!valid()) return false
          // Retry with the original source even if the renderer advanced the texture version.
          texture.needsUpdate=true
        } finally {
          bitmap.close()
        }
      }
    }

    try {
      return await submit(()=>renderer.initTexture(texture))&&valid()
    } catch {
      return false
    }
  }

  return {
    prepare,
    dispose() {
      closed=true
      cancelQueued()
      canvas?.removeEventListener('webglcontextlost',onContextLost)
    },
  }
}
