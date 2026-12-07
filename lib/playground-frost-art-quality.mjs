import { isLargeFrostAtlas } from './playground-frost-opening-upload.mjs'

const artRoot='/images/playground/frost-training/'
const highRoot=`${artRoot}hd/`
const sectionColumns=4

export const FROST_HIGH_POSE_ROWS=Object.freeze({
  'louise-atlas':[0,3],
  'louise-directional-run':[0],
  'louise-front-movement':[0],
  'louise-skills':[0],
  'louise-skill-inbetweens':[0],
  'louise-directional-skills':[0],
  'louise-directional-skill-inbetweens':[0],
  'louise-front-skills':[0],
  'jacton-hold-atlas':[0,1],
  'jacton-reaper-atlas':[0,1,2,3,4],
})

const highStateRows={
  'louise-atlas':['louise-state-base',[1,2,4,5]],
  'louise-front-movement':['louise-state-front',[1]],
  'louise-directional-brake':['louise-state-brake'],
  'louise-reactions':['louise-state-reaction'],
  'louise-down-recovery':['louise-state-recovery'],
  'louise-airborne-reaction':['louise-state-airborne'],
  'louise-defrost-landing':['louise-state-hidden'],
  'louise-angular-hidden':['louise-state-angular-hidden'],
  'jacton-run-atlas':['jacton-state-run'],
  'jacton-reaction-atlas':['jacton-state-reaction'],
}

function motionPack(character,name,columns,frames) {
  let next=0
  const segments=frames.map(([source,row,count])=>{
    const offset=next
    next+=count
    return {source,row,count,offset}
  })
  return {url:`${artRoot}hd/${character}-motion-${name}.webp`,tileWidth:480,tileHeight:528,
    columns,rows:Math.ceil(next/columns),segments}
}

const louiseSkillSources=[['louise-skills',8],['louise-skill-inbetweens',6],
  ['louise-directional-skills',8],['louise-directional-skill-inbetweens',6],['louise-front-skills',4]]

function louiseMotion(name,row) {
  return motionPack('louise',name,8,louiseSkillSources.map(([source,count])=>[source,row,count]))
}

function jactonMotion(name,source,rows) {
  return motionPack('jacton',name,4,Array.from({length:rows},(_,row)=>[source,row,4]))
}

export const FROST_HIGH_MOTION_PACKS=Object.freeze({
  burst:louiseMotion('burst',1),
  freeze:louiseMotion('freeze',2),
  spike:louiseMotion('spike',3),
  slide:louiseMotion('slide',4),
  ultimate:louiseMotion('ultimate',5),
  grab:motionPack('louise','grab',8,[
    ['louise-grab',0,6],['louise-grab-inbetweens',0,6],
    ['louise-directional-grab',0,6],['louise-directional-grab',1,6],
    ['louise-directional-grab-inbetweens',0,6],['louise-directional-grab-inbetweens',1,6],
    ['louise-front-grab',0,3],['louise-front-grab',1,3],
  ]),
  paradox:jactonMotion('paradox','jacton-paradox-atlas',3),
  memento:jactonMotion('memento','jacton-memento-atlas',4),
  cutOff:jactonMotion('cutOff','jacton-cutoff-atlas',3),
})

function preparationPacks(actor,...keys) {
  return Object.freeze(keys.map(key=>Object.freeze({actor,key})))
}

const noPreparation=Object.freeze([])
const playerPreparation=Object.freeze({
  charge:preparationPacks('playerMotion','ultimate','freeze'),
  height:preparationPacks('playerMotion','slide','ultimate'),
  approach:preparationPacks('playerMotion','spike','slide'),
  wall:preparationPacks('playerMotion','spike','grab'),
})
const jactonPreparation=Object.freeze({
  reaper:preparationPacks('jactonMotion','cutOff'),
  paradox:preparationPacks('jactonMotion','paradox'),
  memento:preparationPacks('jactonMotion','memento'),
  reaperParadoxReaperMemento:preparationPacks('jactonMotion','paradox','memento'),
  reaperMementoParadoxReaper:preparationPacks('jactonMotion','memento','paradox'),
})

export function frostPreparationMotionPlan(drill,pattern) {
  if(Object.hasOwn(playerPreparation,drill)) return playerPreparation[drill]
  if(drill==='paradox'&&pattern==='stationaryReaper') return noPreparation
  if(drill==='memento'&&(pattern==='reaperParadoxReaperMemento'||pattern==='reaperMementoParadoxReaper')) {
    return jactonPreparation[pattern]
  }
  if(drill==='reaper'||drill==='paradox'||drill==='memento') return jactonPreparation[drill]
  return noPreparation
}

export function prefersFrostHighArt({finePointer,viewportWidth,viewportHeight,screenWidth,screenHeight,pixelRatio=1}) {
  if(!finePointer||viewportWidth<1024) return false
  const fullHD=(width,height)=>Math.round(width*pixelRatio)>=1920&&Math.round(height*pixelRatio)>=1080
  return fullHD(screenWidth,screenHeight)||fullHD(viewportWidth,viewportHeight)
}

export function frostHighPoseAtlas(art) {
  const name=art.url.slice(artRoot.length,-'.webp'.length)
  const sourceRows=FROST_HIGH_POSE_ROWS[name]
  return sourceRows?{...art,url:`${artRoot}hd/${name}.webp`,tileWidth:480,tileHeight:528,rows:sourceRows.length,sourceRows}:null
}

export function frostHighStateAtlas(art) {
  const name=art.url.slice(artRoot.length,-'.webp'.length)
  const state=highStateRows[name]
  if(!state) return null
  const [filename,sourceRows=Array.from({length:art.rows},(_,row)=>row)]=state
  return {...art,url:`${artRoot}hd/${filename}.webp`,tileWidth:480,tileHeight:528,rows:sourceRows.length,sourceRows}
}

export function frostHighAtlasSections(art) {
  if(!isLargeFrostAtlas(art)) return []
  const stem=art.url.slice(highRoot.length,-'.webp'.length)
  const sections=[]
  for(let row=0;row<art.rows;row++) {
    for(let column=0;column<art.columns;column+=sectionColumns) {
      const columns=Math.min(sectionColumns,art.columns-column)
      sections.push({row,column,art:{...art,columns,rows:1,url:`${highRoot}sections/${stem}--${row}-${column}.webp`}})
    }
  }
  return sections
}

function atlasFrame(frame,pack,column,row) {
  const section=pack.sections?.find(part=>part.row===row&&column>=part.column&&column<part.column+part.art.columns)
  if(section) return {...frame,art:section.art,map:section.map,tile:{...frame.tile,column:column-section.column,row:0}}
  return {...frame,art:pack.art,map:pack.map,tile:{...frame.tile,column,row}}
}

export function frostHighPoseFrame(frame,packs,motionPack,statePack) {
  if(motionPack) {
    const source=frame.art.url.slice(artRoot.length,-'.webp'.length)
    const segment=motionPack.art.segments.find(entry=>entry.source===source&&entry.row===frame.tile.row)
    if(segment&&frame.tile.column<segment.count) {
      const {art}=motionPack
      const index=segment.offset+frame.tile.column
      return atlasFrame(frame,motionPack,index%art.columns,Math.floor(index/art.columns))
    }
  }
  const pack=statePack?.art.sourceRows.includes(frame.tile.row)?statePack:packs?.get(frame.art.url)
  if(!pack) return frame
  const row=pack.art.sourceRows.indexOf(frame.tile.row)
  return row<0?frame:atlasFrame(frame,pack,frame.tile.column,row)
}
