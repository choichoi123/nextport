const pixelBudgets=[1_450_000,1_150_000,950_000,780_000,650_000]
const initialTier=2
const windowFrames=28
const slowFrameMs=22
const riseFrameMs=18.5

// Change the raster size only after a sustained change in frame cadence.
export function createFrostRenderResolution() {
  let tier=initialTier
  let frames=0,lateFrames=0,offTargetFrames=0,fastWindows=0

  function resetSamples() {
    frames=lateFrames=offTargetFrames=fastWindows=0
  }

  return {
    pixelRatio(width,height,devicePixelRatio=1,adaptive=true) {
      const nativeRatio=Number.isFinite(devicePixelRatio)?Math.max(1,Math.min(devicePixelRatio,1.65)):1
      const area=width*height
      if(!adaptive||width<=0||height<=0||!Number.isFinite(area)) return nativeRatio
      return Math.min(nativeRatio,Math.sqrt(pixelBudgets[tier]/area))
    },
    sample(frameIntervalMs) {
      // Ignore invalid, suspended and isolated long intervals when selecting a raster tier.
      if(!(frameIntervalMs>0&&frameIntervalMs<=120)) return false
      frames++
      if(frameIntervalMs>slowFrameMs) lateFrames++
      if(frameIntervalMs>riseFrameMs) offTargetFrames++
      if(frames<windowFrames) return false

      const lower=lateFrames>=12&&tier<pixelBudgets.length-1
      fastWindows=offTargetFrames<=2?fastWindows+1:0
      const higher=fastWindows>=6&&tier>0
      frames=lateFrames=offTargetFrames=0
      if(!lower&&!higher) return false

      tier+=lower?1:-1
      fastWindows=0
      return true
    },
    resetSamples,
  }
}

export function createFrostDrawingBuffer(renderer,supportsCrop) {
  const canvas=renderer.domElement
  const originalViewBox=canvas.style.getPropertyValue('object-view-box')
  const originalFit=canvas.style.getPropertyValue('object-fit')
  let backingRatio=0,viewportWidth=0,viewportHeight=0,reusing=false,cropped=false
  let activeWidth=0,activeHeight=0

  function restoreViewBox() {
    if(!cropped) return
    canvas.style.setProperty('object-view-box',originalViewBox)
    canvas.style.setProperty('object-fit',originalFit)
    cropped=false
  }

  return {
    resize(width,height,ratio,adaptive) {
      const targetWidth=Math.max(1,Math.floor(width*ratio))
      const targetHeight=Math.max(1,Math.floor(height*ratio))
      const canCrop=adaptive&&supportsCrop
      const widthFits=targetWidth<=canvas.width,heightFits=targetHeight<=canvas.height
      const cssChanged=width!==viewportWidth||height!==viewportHeight||canCrop!==reusing
      if(!backingRatio||cssChanged||!canCrop||!widthFits||!heightFits) {
        if(!backingRatio||canvas.width!==targetWidth||canvas.height!==targetHeight) {
          renderer.setDrawingBufferSize(width,height,ratio)
          backingRatio=ratio
        }
      } else if(activeWidth===targetWidth&&activeHeight===targetHeight) return
      viewportWidth=width
      viewportHeight=height
      reusing=canCrop
      activeWidth=targetWidth
      activeHeight=targetHeight

      // Three measures its viewport and scissor in units of the backing pixel ratio.
      const right=canvas.width-targetWidth,bottom=canvas.height-targetHeight
      const shouldCrop=canCrop&&(right>0||bottom>0)
      if(shouldCrop) {
        const topAligned=[0,bottom/backingRatio,targetWidth/backingRatio,targetHeight/backingRatio]
        renderer.setViewport(...topAligned)
        renderer.setScissor(...topAligned)
        renderer.setScissorTest(true)
        canvas.style.setProperty('object-fit','fill')
        canvas.style.setProperty('object-view-box',`inset(0 ${right}px ${bottom}px 0)`)
        cropped=true
      } else {
        renderer.setViewport(0,0,targetWidth/backingRatio,targetHeight/backingRatio)
        renderer.setScissorTest(false)
        restoreViewBox()
      }
    },
    dispose:restoreViewBox,
  }
}
