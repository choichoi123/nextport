import { actions, canCut, fallsThroughRecovery } from './frost-blade-drill.mjs'
import { canStartFrostSkill } from './playground-frost.mjs'

const recoveryWindow = 140
const aimed = (action,point) => ({action,point:point && {...point}})

// One attack, in simulation milliseconds. At a ledge, a wheel tick
// during recovery can precede that attack, never shorten the cast.
export function createBladeBuffer() {
  let pending = null, airPress = null
  function accepts(state,action) {
    const {mode,modeUntil,y} = state.player
    const remaining = modeUntil-state.now
    if (state.phase!=='active' || state.rival.hp<=0 ||
      !(actions.includes(mode) || mode==='slideCut') ||
      remaining<=0 || remaining>recoveryWindow) return false
    if (action==='defrost')
      return !pending?.wheel && (y>0 || mode==='slide' && state.slidePath.landHeight>0)
    return !pending?.action && actions.includes(action) &&
      !(action==='light' && canCut(state)) && state.cooldowns[action]<=modeUntil &&
      (pending?.wheel===true || !fallsThroughRecovery(state))
  }
  return {
    accepts,
    get action() { return pending?.action },
    clear() { pending = airPress = null },
    // The 2D arena processes wheel-up first within a frame. A blocked
    // click/key arriving just before the wheel must keep its original aim.
    // With no wheel it expires at the very next step, even on touchdown.
    afterWheel(state) { return airPress?.state===state ? airPress.input : null },
    queue(state,action,point) {
      if (!accepts(state,action)) {
        const {mode,drop}=state.player
        if (!airPress && !pending?.action && state.phase==='active' && state.rival.hp>0 && actions.includes(action)) {
          const falling=mode==='landing' || mode==='ready' && drop && !drop.defrost
          // Account for a cast ending mid-fall as well. The same-frame
          // wheel can unlock its follow-up only at the recovery boundary.
          if (falling ? state.cooldowns[action]<=state.now
            : accepts(state,'defrost') && state.cooldowns[action]<=state.player.modeUntil)
            airPress={state,input:aimed(action,point)}
        }
        return false
      }
      pending ??= {mode:state.player.mode,at:state.player.modeUntil}
      if (action==='defrost') {
        pending.wheel=true
        if (airPress?.state===state && accepts(state,airPress.input.action))
          Object.assign(pending,airPress.input)
        airPress=null
      } else Object.assign(pending,aimed(action,point))
      return true
    },
    advance(state,dt,step,cast) {
      airPress = null
      if (pending && (state.phase!=='active' || state.player.mode!==pending.mode ||
        state.player.modeUntil!==pending.at || state.now>pending.at)) pending = null
      if (!pending || state.now+dt<pending.at) return step(dt)
      const {at,action,point,wheel} = pending
      pending = null
      // Split a long frame at recovery. Preserve the outgoing motion and
      // hit events, then apply the rest of the frame to the new cast.
      const elapsed = at-state.now
      let ready = step(elapsed)
      if (ready.phase==='active' && ready.player.mode==='ready' && ready.rival.hp>0) {
        if (wheel) ready=cast('defrost')
        if (action && canStartFrostSkill(ready,action)) cast(action,point)
      }
      if (dt>elapsed) step(dt-elapsed)
    },
  }
}
