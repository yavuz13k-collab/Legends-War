import { GAME_CONFIG } from "./config.js";

export function createFighter(id, character, x, z, name, random = Math.random) {
  return {
    id,name,characterId:character.id,x,z,y:0,vy:0,
    hp:character.hp,maxHp:character.hp,cooldowns:[0,0,0,0],
    healCharges:GAME_CONFIG.healCharges,attackCd:0,healCd:0,
    shieldUntil:0,slowUntil:0,guard:false,facing:x<0?1:-1,
    attackAnim:0,hitFlash:0,knockback:0,stunnedUntil:0,
    flightTilt:0,flightPhase:random()*Math.PI*2,moving:false,
    superCharge:null,aiTimer:1.1,powerScale:1,aiRank:0.5,slamCharges:2,knockedDownUntil:0,headWobbleUntil:0
  };
}

export function readMovementInput(state) {
  const keys=state?.keys instanceof Set?state.keys:new Set();
  const stick=state?.stick&&typeof state.stick==="object"?state.stick:{x:0,z:0};
  let x=(keys.has("d")||keys.has("arrowright")?1:0)-(keys.has("a")||keys.has("arrowleft")?1:0);
  let z=(keys.has("s")||keys.has("arrowdown")?1:0)-(keys.has("w")||keys.has("arrowup")?1:0);
  x+=Number.isFinite(stick.x)?stick.x:0;
  z+=Number.isFinite(stick.z)?stick.z:0;
  const length=Math.hypot(x,z);
  const deadZone=0.09;
  if(length<=deadZone)return {x:0,z:0};
  const strength=Math.min(1,(length-deadZone)/(1-deadZone));
  return {x:x/length*strength,z:z/length*strength};
}

export function moveFighter(player,dt,move,getCharacter,now=performance.now()) {
  const character=getCharacter(player.characterId);
  const stunned=now<(player.stunnedUntil||0);
  const slow=player.slowUntil>now?0.55:1;
  const speed=character.speed||3.2;
  if(stunned)move={x:0,z:0};
  player.moving=Math.hypot(move.x,move.z)>0.08;
  player.x=Math.max(-4.4,Math.min(4.4,player.x+move.x*speed*dt*slow));
  player.z=Math.max(-0.85,Math.min(0.85,player.z+move.z*speed*dt*0.48));
  if(Math.abs(move.x)>0.05)player.facing=Math.sign(move.x);
  if(character.flight)player.flightTilt+=(Math.max(-0.24,Math.min(0.24,move.x*0.22+move.z*0.07))-player.flightTilt)*Math.min(1,dt*7);
  else player.flightTilt*=Math.max(0,1-dt*5);
  player.y=Math.max(0,player.y+player.vy*dt);
  player.vy=player.y<=0?0:player.vy-15.5*dt;
  player.knockback*=Math.max(0,1-dt*2.7);
  player.x=Math.max(-4.4,Math.min(4.4,player.x+player.knockback*dt));
  player.attackCd=Math.max(0,player.attackCd-dt);
  player.healCd=Math.max(0,player.healCd-dt);
  player.cooldowns=(player.cooldowns||[]).map(v=>Math.max(0,v-dt));
  player.attackAnim=Math.max(0,(player.attackAnim||0)-dt);
  player.hitFlash=Math.max(0,(player.hitFlash||0)-dt);
}
