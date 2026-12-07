import { MathUtils, Vector4 } from 'three'

export const louiseProfileAtlases = {
  side: '/images/playground/frost-training/louise-ice-side-effects.webp',
  other: '/images/playground/frost-training/louise-ice-opposite-effects.webp',
}
export const louiseProfileAtlasSize = { columns:6,rows:2,tileSize:256 }
export const louiseProfileTiles = {
  sword:0,burst:1,fan:2,spike:3,slide:4,cut:5,storm:6,hammer:7,defrost:8,impact:9,heldSword:10,
}

const { clamp,smoothstep }=MathUtils

export function measureLouiseEffectProfile(view,camera,x,z,yaw) {
  const dx=(camera?.position.x??x)-x,dz=(camera?.position.z??z)-z
  const distance=Math.hypot(dx,dz)
  const sin=Math.sin(yaw),cos=Math.cos(yaw)
  const fromRear=distance>.001?Math.acos(clamp((dz*cos-dx*sin)/distance,-1,1))*180/Math.PI:0
  view.other=smoothstep(fromRear,107,153)
  view.side=smoothstep(fromRear,35,76)*(1-view.other)
  view.mirrored=dx*cos+dz*sin<0
}

const profileShader = /* glsl */`
  #ifdef USE_MAP
    uniform sampler2D louiseSideAtlas;
    uniform sampler2D louiseOtherAtlas;
    uniform vec4 louiseSideUvRect;
    uniform vec4 louiseOtherUvRect;
    uniform vec4 louiseGrip;
    uniform float louiseSideWeight;
    uniform float louiseOtherWeight;
    uniform bool louiseMirrored;
    varying vec2 louiseLocalUv;

    vec2 louisePinArtwork(vec2 uv) {
      vec2 grip = louiseGrip.xy;
      vec2 pin = louiseGrip.zw;
      vec2 nearGrip = uv * pin / grip;
      vec2 farGrip = pin + ( uv - grip ) * ( vec2( 1.0 ) - pin ) / ( vec2( 1.0 ) - grip );
      return mix( nearGrip, farGrip, step( grip, uv ) );
    }

    vec4 louisePreMultiply(vec4 sampleColor) {
      return vec4( sampleColor.rgb * sampleColor.a, sampleColor.a );
    }
  #endif
`

const paintProfile = /* glsl */`
  #ifdef USE_MAP
    float originalWeight = max( 0.0, 1.0 - louiseSideWeight - louiseOtherWeight );
    vec4 result = vec4( 0.0 );
    if ( originalWeight > 0.001 ) {
      result += originalWeight * louisePreMultiply( texture2D( map, vMapUv ) );
    }
    vec2 uv = louisePinArtwork( louiseLocalUv );
    if ( louiseSideWeight > 0.001 ) {
      vec2 sideUv = vec2( louiseMirrored ? 1.0 - uv.x : uv.x, uv.y );
      result += louiseSideWeight * louisePreMultiply( texture2D( louiseSideAtlas, louiseSideUvRect.xy + sideUv * louiseSideUvRect.zw ) );
    }
    if ( louiseOtherWeight > 0.001 ) {
      result += louiseOtherWeight * louisePreMultiply( texture2D( louiseOtherAtlas, louiseOtherUvRect.xy + uv * louiseOtherUvRect.zw ) );
    }
    diffuseColor *= vec4( result.rgb / max( result.a, 0.0001 ), result.a );
  #endif
`

export function prepareLouiseEffectMaterial(object,tile,{mirror=false,pin=null}={}) {
  // The held blade occupies the spare top-right cell; the original ten keep their layout.
  const column=tile===louiseProfileTiles.heldSword?5:tile%5
  const row=tile===louiseProfileTiles.heldSword?0:Math.floor(tile/5)
  const sideUvRect=new Vector4(),otherUvRect=new Vector4()
  const pinned=Boolean(pin)
  const material=object.material
  const {x=.5,y=.5}=pinned?(object.center??{}):{}
  const grip=new Vector4(x,y,pin?.[0]??.5,pin?.[1]??.5)
  const sideAtlas={value:null},otherAtlas={value:null}
  const sideWeight={value:0},otherWeight={value:0},mirrored={value:false}
  material.userData.louiseProfiles={tile,column,row,sideAtlas,otherAtlas,sideWeight,otherWeight,mirrored,
    sideUvRect,otherUvRect,grip,mirror,pinned}
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{
      louiseSideAtlas:sideAtlas,louiseOtherAtlas:otherAtlas,louiseSideWeight:sideWeight,louiseOtherWeight:otherWeight,
      louiseMirrored:mirrored,louiseSideUvRect:{value:sideUvRect},louiseOtherUvRect:{value:otherUvRect},louiseGrip:{value:grip},
    })
    shader.vertexShader=`varying vec2 louiseLocalUv;\n${shader.vertexShader}`
      .replace('#include <uv_vertex>','#include <uv_vertex>\nlouiseLocalUv = uv;')
    shader.fragmentShader=profileShader+shader.fragmentShader.replace('#include <map_fragment>',paintProfile)
  }
  material.customProgramCacheKey=()=> 'louise-effect-profile-v2'
}

function setProfileTile(atlas,rect,texture,column,row) {
  if (atlas.value===texture) return
  atlas.value=texture
  if (!texture) return
  const {columns,rows}=louiseProfileAtlasSize
  const {width,height}=texture.image
  const edgeX=1/width,edgeY=1/height
  rect.set(column/columns+edgeX,(rows-1-row)/rows+edgeY,1/columns-2*edgeX,1/rows-2*edgeY)
}

export function bindLouiseEffectProfiles(object,side,other) {
  const details=object.material.userData.louiseProfiles
  if (!details) return
  const {column,row,sideAtlas,otherAtlas,sideUvRect,otherUvRect}=details
  setProfileTile(sideAtlas,sideUvRect,side??null,column,row)
  setProfileTile(otherAtlas,otherUvRect,other??null,column,row)
  if (!side) details.sideWeight.value=0
  if (!other) details.otherWeight.value=0
}

export function applyLouiseEffectProfile(object,view,side,other) {
  const details=object.material.userData.louiseProfiles
  if (!details) return
  bindLouiseEffectProfiles(object,side,other)
  details.sideWeight.value=side?view.side:0
  details.otherWeight.value=other?view.other:0
  details.mirrored.value=details.mirror && view.mirrored
  if (details.pinned && object.center) {
    details.grip.x=object.center.x
    details.grip.y=object.center.y
  }
}
