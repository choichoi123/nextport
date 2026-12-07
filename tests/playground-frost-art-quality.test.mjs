import test from 'node:test'
import assert from 'node:assert/strict'
import { FROST_HIGH_MOTION_PACKS,frostHighAtlasSections,frostHighPoseAtlas,frostHighPoseFrame,frostHighStateAtlas,prefersFrostHighArt } from '../lib/playground-frost-art-quality.mjs'
import { FROST_ILLUSTRATION,FROST_DIRECTIONAL_SKILLS,FROST_DIRECTIONAL_SKILL_TRANSITIONS,FROST_FRONT_GRAB,
  FROST_FRONT_MOVEMENT,FROST_DIRECTIONAL_BRAKE,FROST_REACTION_ILLUSTRATION,FROST_REACTION_RECOVERY_ILLUSTRATION,
  FROST_AIRBORNE_REACTION_ILLUSTRATION,FROST_HIDDEN_ILLUSTRATION,FROST_ANGULAR_HIDDEN } from '../lib/playground-frost-illustration.mjs'
import { FROST_JACTON_REAPER,FROST_JACTON_PARADOX,FROST_JACTON_CUT_OFF,FROST_JACTON_RUN,FROST_JACTON_REACTIONS } from '../lib/playground-frost-jacton-art.mjs'

const desktop={finePointer:true,viewportWidth:1536,viewportHeight:840,screenWidth:1920,screenHeight:1080}

test('uses high art from desktop FHD and retains standard art for touches and narrow windows',()=>{
  assert.equal(prefersFrostHighArt(desktop),true)
  assert.equal(prefersFrostHighArt({...desktop,screenWidth:1536,screenHeight:864,pixelRatio:1.25}),true)
  assert.equal(prefersFrostHighArt({...desktop,screenWidth:1919}),false)
  assert.equal(prefersFrostHighArt({...desktop,screenHeight:1079}),false)
  assert.equal(prefersFrostHighArt({...desktop,viewportWidth:1920,viewportHeight:1080}),true)
  assert.equal(prefersFrostHighArt({...desktop,finePointer:false,pixelRatio:3}),false)
  assert.equal(prefersFrostHighArt({...desktop,viewportWidth:844,viewportHeight:390,pixelRatio:3}),false)
})

test('maps loaded HD rows while leaving unlisted poses and missing packs on their original coordinates',()=>{
  const tile={column:2,row:3,mirror:true}
  const frame={art:FROST_ILLUSTRATION,map:{},tile,glove:[.4,.8]}
  const art=frostHighPoseAtlas(FROST_ILLUSTRATION)
  const map={}
  const packs=new Map([[FROST_ILLUSTRATION.url,{art,map}]])
  assert.equal(art.tileWidth,480)
  assert.equal(art.tileHeight,528)
  assert.equal(art.columns,4)
  assert.equal(art.footY,FROST_ILLUSTRATION.footY)
  assert.deepEqual(frostHighPoseFrame(frame,packs),{...frame,art,map,tile:{...tile,row:1}})
  const walk={...frame,tile:{...tile,row:4}}
  assert.strictEqual(frostHighPoseFrame(walk,packs),walk)
  assert.strictEqual(frostHighPoseFrame(frame,new Map()),frame)
  assert.deepEqual(frostHighPoseAtlas(FROST_DIRECTIONAL_SKILLS).sourceRows,[0])
  assert.deepEqual(frostHighPoseAtlas(FROST_JACTON_REAPER).sourceRows,[0,1,2,3,4])
  assert.equal(frostHighPoseAtlas(FROST_JACTON_PARADOX),null)
})

test('skill packs cover all 242 remaining attack poses and keep their original anchors',()=>{
  const count=Object.values(FROST_HIGH_MOTION_PACKS).reduce((total,art)=>
    total+art.segments.reduce((sum,{count})=>sum+count,0),0)
  assert.equal(count,242)
  for(const art of Object.values(FROST_HIGH_MOTION_PACKS)) {
    assert.ok(art.columns*art.tileWidth<=3840)
    assert.ok(art.rows*art.tileHeight<=3840)
    assert.ok(art.segments.every(({offset,count})=>offset+count<=art.columns*art.rows))
  }

  const cases=[
    ['burst',FROST_DIRECTIONAL_SKILL_TRANSITIONS,{column:3,row:1,mirror:false},1,3],
    ['grab',FROST_FRONT_GRAB,{column:2,row:1,mirror:false},1,5],
    ['cutOff',FROST_JACTON_CUT_OFF,{column:2,row:2,mirror:false},2,2],
  ]
  for(const [name,source,tile,column,row] of cases) {
    const frame={art:source,map:{},tile,glove:[.4,.6]}
    const art=FROST_HIGH_MOTION_PACKS[name],map={}
    assert.deepEqual(frostHighPoseFrame(frame,new Map(),{art,map}),{...frame,art,map,tile:{...tile,column,row}})
    assert.strictEqual(frostHighPoseFrame(frame,new Map(),null),frame)
    assert.strictEqual(frostHighPoseFrame(frame,new Map(),{art:FROST_HIGH_MOTION_PACKS.paradox,map}),frame)
  }
})

test('looks up the original motion tile in its lossless HD section without changing anchors',()=>{
  const art=FROST_HIGH_MOTION_PACKS.ultimate
  const sections=frostHighAtlasSections(art).map(section=>({...section,map:{}}))
  assert.equal(sections.length,8)
  assert.ok(sections.every(part=>part.art.columns===4&&part.art.rows===1&&part.art.tileWidth===480&&part.art.tileHeight===528))
  assert.match(sections[7].art.url,/sections\/louise-motion-ultimate--3-4\.webp$/)
  const segment=art.segments.find(part=>part.source==='louise-directional-skills')
  const frame={art:FROST_DIRECTIONAL_SKILLS,tile:{column:7,row:segment.row,mirror:true},glove:[.4,.6]}
  const index=segment.offset+frame.tile.column
  const row=Math.floor(index/art.columns),column=index%art.columns
  const part=sections[row*2+Math.floor(column/4)]
  assert.deepEqual(frostHighPoseFrame(frame,null,{art,sections}),{
    ...frame,art:part.art,map:part.map,tile:{...frame.tile,row:0,column:column%4},
  })
  const pose=frostHighPoseAtlas(FROST_ILLUSTRATION)
  assert.deepEqual(frostHighAtlasSections(pose),[])
})

test('preserves pose anchors and row mapping for a split HD reaction sheet',()=>{
  const art=frostHighStateAtlas(FROST_JACTON_REACTIONS)
  const sections=frostHighAtlasSections(art).map(section=>({...section,map:{}}))
  const tile={column:2,row:3,mirror:true}
  const frame={art:FROST_JACTON_REACTIONS,tile,glove:[.25,.8]}
  const section=sections[3]
  assert.equal(section.art.footY,art.footY)
  assert.deepEqual(frostHighPoseFrame(frame,null,null,{art,sections}),{
    ...frame,art:section.art,map:section.map,tile:{...tile,row:0},
  })
})

test('state atlases cover 124 movement, reaction and hidden slots without changing pose anchors',()=>{
  const cases=[
    [FROST_ILLUSTRATION,'louise-state-base',[1,2,4,5]],
    [FROST_FRONT_MOVEMENT,'louise-state-front',[1]],
    [FROST_DIRECTIONAL_BRAKE,'louise-state-brake',[0]],
    [FROST_REACTION_ILLUSTRATION,'louise-state-reaction',[0,1,2,3]],
    [FROST_REACTION_RECOVERY_ILLUSTRATION,'louise-state-recovery',[0]],
    [FROST_AIRBORNE_REACTION_ILLUSTRATION,'louise-state-airborne',[0,1,2,3]],
    [FROST_HIDDEN_ILLUSTRATION,'louise-state-hidden',[0,1]],
    [FROST_ANGULAR_HIDDEN,'louise-state-angular-hidden',[0,1,2]],
    [FROST_JACTON_RUN,'jacton-state-run',[0,1,2,3]],
    [FROST_JACTON_REACTIONS,'jacton-state-reaction',[0,1,2,3]],
  ]
  let slots=0
  for(const [source,filename,rows] of cases) {
    const art=frostHighStateAtlas(source),map={}
    assert.ok(art.url.endsWith(`/hd/${filename}.webp`))
    assert.deepEqual(art.sourceRows,rows)
    assert.equal(art.rows,rows.length)
    assert.equal(art.columns,source.columns)
    assert.equal(art.footY,source.footY)
    assert.ok(art.columns*art.tileWidth<=3840&&art.rows*art.tileHeight<=3840)
    slots+=art.columns*art.rows
    rows.forEach((originalRow,row)=>{
      for(let column=0;column<source.columns;column++) {
        const tile={column,row:originalRow,mirror:true}
        const frame={art:source,map:{},tile,airborne:true,hands:{left:[.4,.6]}}
        assert.deepEqual(frostHighPoseFrame(frame,null,null,{art,map}),{...frame,art,map,tile:{...tile,row}})
        assert.strictEqual(frostHighPoseFrame(frame),frame)
      }
    })
  }
  assert.equal(slots,124)
  assert.equal(frostHighStateAtlas(FROST_DIRECTIONAL_SKILLS),null)

  const frame={art:FROST_ILLUSTRATION,map:{},tile:{column:0,row:3}}
  const idle={art:frostHighPoseAtlas(frame.art),map:{}}
  const state={art:frostHighStateAtlas(frame.art),map:{}}
  assert.equal(frostHighPoseFrame(frame,new Map([[frame.art.url,idle]]),null,state).map,idle.map)
})
