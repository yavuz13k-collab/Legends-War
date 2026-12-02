export function selectBotCharacter(characters,selectedId,trophies=0,level=1,random=Math.random) {
  const rating=Math.max(0,Number(trophies)||0)+Math.max(1,Number(level)||1)*65;
  let pool=characters.filter(c=>c.unlockTrophies!==null?c.unlockTrophies<=rating+220:rating>=1550);
  if(pool.length<2)pool=characters.filter(c=>["mizu","brik","pyro"].includes(c.id));
  let choices=pool.filter(c=>c.id!==selectedId);
  if(!choices.length)choices=pool;
  const value=Math.max(0,Math.min(0.999999,Number(random())||0));
  return choices[Math.floor(value*choices.length)]||characters[0];
}

export function updateEnemyAI({player,bot,dt,state,getCharacter,moveFighter,doBasic,doSkill,doHeal,doSlam,advanceSuperCharge,now=()=>performance.now(),random=Math.random}) {
  const dx=player.x-bot.x,dz=player.z-bot.z;
  const absX=Math.abs(dx),absZ=Math.abs(dz);
  const preferredGap=2.15+bot.aiRank*0.45;
  let botX=0;
  if(absX>preferredGap+0.3)botX=Math.sign(dx);
  else if(absX<preferredGap-0.28)botX=-Math.sign(dx||1)*0.9;
  const botZ=Math.max(-0.72,Math.min(0.72,dz*1.35));
  moveFighter(bot,dt,{x:botX,z:botZ});
  if(absX>0.08)bot.facing=Math.sign(dx);
  player.facing=player.x<bot.x?1:-1;
  const distance=Math.hypot(player.x-bot.x,(player.z-bot.z)*0.8);
  const currentTime=now();
  bot.guard=currentTime<(bot.stunnedUntil||0)?false:
    distance<2.7&&(player.attackCd>0.25||Boolean(player.superCharge)||random()<0.035+bot.aiRank*0.055);
  if(bot.hp<bot.maxHp*0.62&&bot.healCharges>0&&bot.healCd<=0&&currentTime>(bot.stunnedUntil||0)){
    doHeal(bot);bot.guard=true;
  }
  if(currentTime<(bot.knockedDownUntil||0))return;
  if(bot.slamReadyAt===undefined)bot.slamReadyAt=currentTime+5500+random()*3500;
  if(bot.y>0.18&&bot.slamCharges>0&&currentTime>=bot.slamReadyAt){
    if(!bot.slamWindupUntil)bot.slamWindupUntil=currentTime+1450;
    if(currentTime>=bot.slamWindupUntil){doSlam?.(bot,player);bot.slamReadyAt=currentTime+9000+random()*5000;}
  }else if(bot.y<=0.001&&bot.slamCharges>0&&!bot.slamWindupUntil&&currentTime>=bot.slamReadyAt&&distance<3.2&&random()<0.008){
    bot.vy=8.1;bot.slamWindupUntil=currentTime+1450;
  }
  if(distance<1.85&&absZ<1&&Math.abs(player.y-bot.y)<1.4)doBasic(bot,player);
  bot.aiTimer=Math.max(0,bot.aiTimer-dt);
  if(bot.aiTimer<=0){
    bot.aiTimer=1.05+random()*(1.35-bot.aiRank*0.35);
    const skills=getCharacter(bot.characterId).skills;
    const ready=(bot.cooldowns||[]).map((value,index)=>({value,index,skill:skills[index]}))
      .filter(item=>item.value<=0&&item.skill?.damage>0&&distance<=item.skill.range+1.25);
    if(ready.length&&random()<0.5+bot.aiRank*0.32){
      const pick=ready[Math.floor(random()*ready.length)];doSkill(bot,player,pick.index);
    }
    if(random()<0.12)state.emoteBubbles.push({
      id:bot.id,x:bot.x,z:bot.z,
      emoji:["😎","⚡","😂","👏"][Math.floor(random()*4)],life:0,maxLife:1.7
    });
  }
  advanceSuperCharge(bot,player,dt);
}
