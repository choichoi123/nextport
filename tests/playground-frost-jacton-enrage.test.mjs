import test from 'node:test'
import assert from 'node:assert/strict'
import { createFrost, FROST_RULES, isFrostJactonEnraged, resetFrostPracticeResources, stepFrost } from '../lib/playground-frost.mjs'

const weakened = (state,hp) => ({ ...state,rival:{...state.rival,hp} })

function rivalHits(initial,count) {
  let state=initial
  const events=[]
  while(state.now<10000 && events.length<count && state.phase==='active') {
    const next=stepFrost(state,5)
    const event=next.lastEvent
    if(event!==state.lastEvent && event?.type==='rivalHit') {
      assert.equal(state.player.hp-next.player.hp,event.damage)
      events.push(event)
    }
    state=next
  }
  assert.equal(events.length,count)
  return events
}

test('Jacton enrages only when alive and strictly below 30% of his own maximum',()=>{
  const {rival}=createFrost('reaper')
  assert.equal(FROST_RULES.jactonEnrage.hpRatio,.30)
  assert.equal(FROST_RULES.jactonEnrage.damageMultiplier,1.20)
  assert.equal(rival.kind,'jacton')
  assert.equal(rival.maxHp,1800)
  assert.equal(isFrostJactonEnraged({...rival,hp:540}),false)
  assert.equal(isFrostJactonEnraged({...rival,hp:539}),true)
  assert.equal(isFrostJactonEnraged({...rival,hp:0}),false)

  const custom=createFrost('charge',{rivalKind:'jacton',rivalMaxHp:100})
  assert.equal(isFrostJactonEnraged(weakened(custom,30).rival),false)
  assert.equal(isFrostJactonEnraged(weakened(custom,29).rival),true)
  assert.equal(isFrostJactonEnraged(resetFrostPracticeResources(weakened(custom,29)).rival),false)
  const scout=createFrost('charge',{rivalKind:'scout',rivalMaxHp:1800})
  assert.equal(isFrostJactonEnraged(weakened(scout,1).rival),false)
})

test('Jacton’s strike damage is rounded per hit without shifting timing or reactions',()=>{
  const {reaper,paradox,memento}=FROST_RULES
  for(const [drill,base] of [
    ['reaper',[reaper.thrustDamage,...reaper.slashDamage]],
    ['paradox',[paradox.slamDamage,...paradox.slashDamage]],
    ['memento',[0,memento.damage]],
  ]) {
    const round=createFrost(drill)
    const normal=rivalHits(weakened(round,540),base.length)
    const enraged=rivalHits(weakened(round,539),base.length)
    assert.deepEqual(normal.map(event=>event.damage),base,drill)
    assert.deepEqual(enraged,normal.map(event=>({...event,damage:Math.round(event.damage*1.20)})),drill)
  }
})

test('an ordinary Jacton charge gets the bonus at impact while a Scout remains at base damage',()=>{
  for(const [rivalKind,hp,expected] of [['scout',539,22],['jacton',540,22],['jacton',539,26]]) {
    const round=createFrost('charge',{rivalKind,rivalMaxHp:1800})
    const tell=stepFrost(round,300)
    assert.equal(tell.rival.mode,'tell')
    const [hit]=rivalHits(weakened(tell,hp),1)
    assert.equal(hit.damage,expected)
  }
})
