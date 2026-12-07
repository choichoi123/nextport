import { rivalPractice,stepBlade } from './frost-blade-drill.mjs'
import { FROST_RULES } from './playground-frost.mjs'
import { stepGait } from './frost-blade-gait.mjs'

const {paradox,cutOff}=FROST_RULES
const skills=['paradox','reaper','memento']

// Keep the last complete attack and record live intervals after player input.
// A new drill opener can overlap the previous clip's remaining knockdown.
export function rivalRecorder(){
  let current,complete,finishing
  return {
    get clip(){return complete},
    record(before,after,control,gait,cast){
      const dodged=after.jactonCooldowns.cutOff!==before.jactonCooldowns.cutOff
      if(!rivalPractice(after)||(before.now===after.now&&!dodged))return
      const {player,rival,jactonCooldowns}=after
      const frame={before,after,control,gait,cast}
      const action=skills.find(name=>jactonCooldowns[name]!==before.jactonCooldowns[name])
      if(action){
        const rule=FROST_RULES[action],start=jactonCooldowns[action]-rule.cooldown
        if(!current||!rival.jactonStep){
          if(current && before.player.mode==='down' && before.player.launchEndsDown)
            finishing=current
          current={start,frames:[],times:[],opening:action,duration:rule.duration}
        }else{
          current.duration=Math.max(current.duration,start-current.start+rule.duration)
        }
      }
      if(finishing){
        finishing.frames.push(frame)
        if(after.now>=finishing.start+finishing.duration || after.phase!=='active'){
          finishing.duration=Math.min(finishing.duration,after.now-finishing.start)
          complete=finishing
          finishing=null
        }
      }
      if(!current)return
      const {start,frames,times}=current
      frames.push(frame)
      const event=after.lastRivalEvent
      if(event?.at>=start && event!==before.lastRivalEvent)times.push(event.at-start)
      // A late counter can start during recovery. Keep the opening miss
      // even if the dodge replaced lastRivalEvent in the same step.
      if(dodged){
        const at=jactonCooldowns.cutOff-cutOff.cooldown-start
        if(after.cutOffMissAt!=null && after.cutOffMissAt>=start)times.push(after.cutOffMissAt-start)
        times.push(at)
        current.dodge=at
        current.duration=Math.max(current.duration,at+cutOff.duration,
          cast?cast.seed.now-start+cast.seed.player.skill.duration:0)
      }
      if(current.dodge!=null){
        const onset=start+current.dodge,landing=onset+cutOff.backstep
        if(before.now<landing&&landing<=after.now&&rival.mode==='cutOff')times.push(landing-start)
        const reply=after.lastPlayerEvent
        if(reply!==before.lastPlayerEvent&&reply?.at>=onset&&reply.at<onset+cutOff.duration){
          times.push(reply.at-start)
          current.counter??=reply.at-start
        }
      }
      // Keep the actual follow-up and touchdown, including extra air time
      // from Reaper. An interrupted or missed opener never invents a link.
      if(player.launchInPlace&&player.mode==='launch'){
        current.duration=Math.max(current.duration,Math.ceil(player.modeUntil-start+paradox.landingTime))
      }
      if(player.mode==='down'&&(player.launchEndsDown||(event?.action==='memento'&&event.stage==='slam'))){
        current.duration=Math.max(current.duration,player.modeUntil-start)
      }
      const linking=rival.mode==='recover'&&rival.pending ||
        event?.action==='reaper'&&event.type==='rivalMiss'&&event.stage==='thrust'&&
        after.now<event.at+cutOff.responseWindow
      if(after.phase!=='active'||(!linking&&after.now>=start+current.duration)){
        current.duration=Math.min(current.duration,after.now-start)
        const rule=FROST_RULES[current.opening]
        if(!times.length)times.push(Math.min(rule.impact??rule.windup,current.duration))
        if(current.dodge!=null)current.times=[...new Set(times)].sort((a,b)=>a-b)
        complete=current
        current=null
      }
    },
  }
}

export function replayRival(clip,time){
  const at=clip.start+Math.min(clip.duration,Math.max(0,time))
  // A short-range grab can trigger Cut Off immediately on a zero-ms
  // input. Prefer that new pose over the frame just before the press.
  const {before,after,control,gait,cast}=clip.frames.findLast(f=>f.after.now===at) ??
    clip.frames.find(f=>f.after.now>at)
  const state=at===after.now?after:stepBlade(before,at-before.now,control)
  const seed=cast?.seed
  return {state,seed,ms:seed?at-seed.now:-1,
    gait:seed&&state.player.mode===seed.player.mode&&state.player.mode!=='defrost'?
      cast.gait:stepGait(gait,before.player,state.player,at-before.now)}
}
