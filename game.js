'use strict';
const $=id=>document.getElementById(id), c=$('game'), ctx=c.getContext('2d');ctx.imageSmoothingEnabled=false;
const W=c.width,H=c.height, keys=new Set(), images=new Map();
// Temporary balance values; tune here rather than in combat logic.
const CONFIG={maxHp:150,duration:180,enemyCount:400,spawnRamp:.65,pickupRadius:20,bossSpawnRate:.3,speed:180,crit:.15,critMultiplier:1.5,ultimateCollisionRatio:.6, weapons:{
 fist:{name:"주먹",range:62,damage:18,period:0.5,damageGrowth:0.11,speedGrowth:0.05},
 bat:{name:"배트",range:95,arc:120,damage:26,period:1,damageGrowth:0.12,speedGrowth:0.03},
 frying_pan:{name:"프라이팬",range:85,arc:80,damage:14,period:1,damageGrowth:0.14,speedGrowth:0},
 hammer:{name:"망치",range:72,damage:42,period:1.4,damageGrowth:0.12,speedGrowth:0},
 fly_swatter:{name:"파리채",range:60,damage:7,period:0.3,damageGrowth:0.14,speedGrowth:0.1},
 boomerang:{name:"부메랑",range:240,damage:15,period:1.4,damageGrowth:0.13,speedGrowth:0},
 baseball:{name:"야구공",range:300,damage:36,period:1.7,damageGrowth:0.11,speedGrowth:0},
 bb:{name:"비비탄",range:290,damage:10,period:0.5,damageGrowth:0.1,speedGrowth:0.05},
 megaphone:{name:"확성기",range:150,damage:22,period:1.5,damageGrowth:0.14,speedGrowth:0.02},
 rubber_ball:{name:"고무공",range:240,damage:12,period:1.4,damageGrowth:0.08,speedGrowth:0},
 spinning_top:{name:"팽이",range:65,damage:16,period:0.8,damageGrowth:0,speedGrowth:0},
 drone:{name:"드론",range:260,damage:18,period:1,damageGrowth:0,speedGrowth:0},
 lego:{name:"레고",range:220,damage:6,period:2.5,damageGrowth:0,speedGrowth:0},
 glue:{name:"본드",range:220,damage:0,period:2.5,damageGrowth:0,speedGrowth:0}
}};
// block_consumer_weapon_growth_v2.xlsx — all increases use the level 1 base.
const limits={weapon:6,support:3};
// Percent bonuses are stored in percentage points, shield in damage units.
const supports={
 dictionary:{name:'사전',base:10,step:5,desc:n=>'보호막 내구도 '+n},
 battery:{name:'배터리',base:.2,step:.2,desc:n=>'처치당 추가 충전 +'+n+'%p'},
 pot_lid:{name:'냄비뚜껑',base:10,step:5,desc:n=>'투사체 반사 '+n+'% (보스 공격 제외)'},
 stopwatch:{name:'스톱워치',base:5,step:5,desc:n=>'공격 속도 +'+n+'%'},
 sneakers:{name:'운동화',base:3,step:3,desc:n=>'이동 속도 +'+n+'%'}
};
let supportLevels={};
function supportValue(key,lv=supportLevels[key]){
 if(!lv)return 0;
 const {base,step}=supports[key];
 return Math.round((base+step*(lv-1))*10)/10;
}
function weaponStats(k,lv){
 const base=CONFIG.weapons[k], upgrades=lv-1;
 const at24=Math.floor(lv/2), at35=Math.floor(upgrades/2);
 const speedBonus=k==='drone'?.1*at24:base.speedGrowth*upgrades;
 const w={...base,damage:base.damage*(1+base.damageGrowth*upgrades),
  period:base.period/(1+speedBonus)/(1+supportValue('stopwatch')/100)};
 switch(k){
  case 'rubber_ball': w.targets=3+at35; break;
  case 'drone': w.count=1+at35; break;
  case 'lego': w.radius=50*(1+.1*at24); w.lifetime=3+.6*at35; break;
  case 'glue': w.radius=50; w.lifetime=3+.5*at35; w.slow=.5+.05*upgrades; break;
 }
 return w;
}
let cooldowns={}, projectiles=[],zones=[];
const aliases={floor:['floor_a','floor','floor_1','floor_tile','tile_floor','floor_tile_1'],shelf:['shelf','store_shelf','rack'],fridge:['fridge','refrigerator','cooler'],counter:['counter','checkout','cash_register'],player:['player_front','player_down','player_idle_front','player'],back:['player_back','player_up'],left:['player_left'],right:['player_right'],enemy:['shouter_front','enemy_front','enemy_shout_front','shout_front','shouting_front','angry_customer_front','enemy'],drunk:['drunk_front','enemy_drunk_front','drunk'],coin:['coin_villain_front','enemy_coin_front','coin_front'],fist:['fist'],bat:['bat']};
function asset(id){return (aliases[id]||[id]).map(k=>images.get(k)).find(Boolean)}
const fixtures=[{x:38,y:48,w:96,h:82,id:'fridge'},{x:138,y:48,w:96,h:82,id:'fridge'},{x:238,y:48,w:96,h:82,id:'fridge'},{x:770,y:30,w:142,h:100,id:'counter'},...[350,452,554,656].map(x=>({x,y:38,w:96,h:92,id:'shelf'}))];
const playTop=Math.max(...fixtures.map(o=>o.y+o.h));
const base='assets/jinsang_pixel_assets_v0.2/', icons='assets/jinsang_item_icons_v0.6/';
const paths={floor_a:'tiles/floor_a.png',floor_b:'tiles/floor_b.png',shelf:'props/shelf.png',fridge:'props/fridge.png',counter:'props/counter.png',player_front:'characters/player_front.png',player_back:'characters/player_back.png',player_left:'characters/player_left.png',player_right:'characters/player_right.png',player_attack_left:'characters/player_attack_left.png',player_attack_right:'characters/player_attack_right.png',shouter_front:'characters/shouter_front.png',shouter_left:'characters/shouter_left.png',shouter_right:'characters/shouter_right.png',drunk_front:'characters/drunk_front.png',coin_front:'characters/coin_front.png',impact:'effects/impact.png'};
let ready=false;
async function loadAssets(){let entries=[['bottle','assets/enemy_motion/bottle.png'],...['enemy','drunk','coin'].map(k=>[k+'_motion','assets/enemy_motion/'+k+'_atlas.png']),...Object.entries(paths).map(([k,v])=>[k,base+v]),...[...Object.keys(CONFIG.weapons),...Object.keys(supports),'bb_pellet','sound_wave','first_aid','field_gold','field_xp','field_energy_drink','field_magnet','lego_zone','glue_zone','lego_box'].map(k=>[k,icons+k+'.png'])];let results=await Promise.all(entries.map(([k,url])=>new Promise(resolve=>{let im=new Image();im.onload=()=>{images.set(k,im);resolve(true)};im.onerror=()=>resolve(false);im.src=url})));ready=true; $('status').hidden=results.every(Boolean); if(!$('status').hidden)$('status').textContent='일부 에셋 로드 실패: 압축을 모두 해제했는지 확인하세요.';}
function xpRequired(currentLevel){
 return currentLevel===1 ? 5 : 4*currentLevel;
}
let drops=[],xp=0,level=1,gold=0,need=xpRequired(level),choosing=false,levels={},p,enemies,flying,effects,shots,time,spawned,clearing,attack,kills,paused,ended,weapon,last,bossSpawned;
function reset(){drops=[];xp=0;level=1;gold=0;need=xpRequired(level);choosing=false;levels={fist:1};supportLevels={};cooldowns={};projectiles=[];zones=[];$('choices').hidden=true;p={x:480,y:470,r:16,hp:CONFIG.maxHp,shield:0,shieldTimer:0,charge:0,inv:0,dir:'player'};enemies=[];flying=[];effects=[];shots=[];time=0;spawned=0;clearing=false;attack=0;kills=0;paused=false;ended=false;weapon='fist';bossSpawned=false;keys.clear();$('overlay').hidden=true}reset();$('restart').onclick=$('again').onclick=reset;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function blocked(x,y,r){return y-r<playTop}
const topSize=45, topRadius=72;
function topPosition(i,count){
 const angle=time*3+i*2*Math.PI/count;
 return {x:p.x+Math.cos(angle)*topRadius,y:p.y+Math.sin(angle)*topRadius};
}
function dronePositions(count){
 return Array.from({length:count},(_,i)=>{
  const angle=time*1.6+i*2*Math.PI/count;
  return {x:clamp(p.x+Math.cos(angle)*48,18,W-18),y:clamp(p.y-39+Math.sin(angle)*29,playTop+18,H-18)};
 });
}
function actorSize(type){return type==='boss'?96:64}
function move(a,dx,dy){let x=clamp(a.x+dx,a.r,W-a.r),y=clamp(a.y+dy,playTop+actorSize(a.type)-a.r,H-a.r);if(!blocked(x,a.y,a.r))a.x=x;if(!blocked(a.x,y,a.r))a.y=y}
function spawnEnemy(boss=false){
 const inset=boss?25:22, minY=playTop+actorSize(boss?'boss':'enemy')-(boss?25:15);
 let x,y;
 for(let i=0;i<30;i++){
  const edge=Math.floor(Math.random()*3);
  x=edge===0?inset:edge===1?W-inset:inset+Math.random()*(W-2*inset);
  y=edge===2?H-inset:minY+Math.random()*(H-inset-minY);
  if(dist({x,y},p)>180)break;
  if(i===29)return false;
 }
let type=boss?'boss':time>45&&Math.random()<.25?'coin':time>20&&Math.random()<.35?'drunk':'enemy';let hp={enemy:50,drunk:120,coin:70,boss:1000}[type];enemies.push({x,y,r:boss?25:15,hp,max:hp,type,bossReinforcement:bossSpawned&&!boss,speed:{enemy:80,drunk:48,coin:65,boss:65}[type],phase:"move",aim:0,nextThrow:boss?time+bossThrow.period:Infinity,normalThrows:0});return true}
const dropSizes={xp:16,gold:18,first_aid:30,magnet:30,energy_drink:30};
function dropLoot(e,rewardOnly=false){
 if(!e.bossReinforcement){
  drops.push({x:e.x,y:e.y,kind:'xp'});
  const offset=e.x>W-42?-22:22;
  if(Math.random()<.30)drops.push({x:e.x+offset,y:e.y,kind:'gold'});
 }
 if(rewardOnly)return;
 const roll=Math.random();
 const kind=roll<.05?'first_aid':roll<.06?'magnet':roll<.07?'energy_drink':null;
 if(kind)drops.push({x:e.x,y:e.y>H-44?e.y-26:e.y+26,kind});
}
function pullRewards(){
 for(const item of drops)if(item.kind==='xp'||item.kind==='gold')item.pulled=true;
}
function checkLevelUp(){
 if(choosing||xp<need)return;
 xp-=need;
 level++;
 need=xpRequired(level);
 showChoices();
}
function collectLoot(dt){
 for(const d of drops){
  const n=dist(d,p);
  if(n>CONFIG.pickupRadius){
   if(d.pulled){
    const step=Math.min(1,560*dt/n);
    d.x+=(p.x-d.x)*step;
    d.y+=(p.y-d.y)*step;
   }
   continue;
  }
  d.dead=true;
  switch(d.kind){
   case 'xp': xp++;break;
   case 'gold': gold++;break;
   case 'first_aid': p.hp=Math.min(CONFIG.maxHp,p.hp+CONFIG.maxHp*.2);break;
   case 'energy_drink': p.charge=Math.min(100,p.charge+10);break;
   case 'magnet':
    pullRewards();
    break;
  }
 }
 drops=drops.filter(d=>!d.dead);
}
function updateZones(dt){
 for(const z of zones){
  let activeTime=dt;
  if(z.flight>0){
   z.flight-=dt;
   if(z.flight>0)continue;
   activeTime=-z.flight;
   z.flight=0;
  }
  z.t-=activeTime;
  z.tick-=activeTime;
  if(z.kind==='glue'){
   const until=time+Math.min(0,z.t)+.5;
   for(const e of enemies){
    if(!e.dead&&dist(z,e)<=z.r+e.r){
     if(!(e.slowUntil>time)||z.slow>=e.slow){
      e.slow=z.slow;
      e.slowUntil=until;
     }
    }
   }
  }
  if(z.t>1e-8&&z.kind==='lego'&&z.tick<=0){
   for(const e of enemies)if(!e.dead&&dist(z,e)<z.r+e.r)hit(e,z.damage);
   z.tick+=.6;
  }
 }
 zones=zones.filter(z=>z.t>0);
}
function drawGroundZones(){
 for(const z of zones){
  if(z.flight>0)continue;
  const spread=Math.min(1,(z.lifetime-z.t)/.16);
  const radius=Math.round(z.r*(1-.65*(1-spread)**3));
  ctx.save();
  ctx.globalAlpha=Math.min(1,z.t/.25)*(z.kind==='glue'?.85:1);
  sprite(z.kind+'_zone',Math.round(z.x)-radius,Math.round(z.y)-radius,2*radius,2*radius,'#b9d8fa');
  ctx.restore();
 }
}
function drawZoneThrows(){
 for(const z of zones){
  if(z.flight<=0)continue;
  const u=1-z.flight/z.duration;
  const lift=4*u*(1-u);
  const x=z.ox+(z.x-z.ox)*u,y=z.oy+(z.y-z.oy)*u;
  ctx.save();
  ctx.fillStyle='#10202c55';
  ctx.beginPath();ctx.ellipse(x,y+14*(1-u),10-4*lift,4-2*lift,0,0,Math.PI*2);ctx.fill();
  ctx.translate(Math.round(x),Math.round(y-52*lift));
  ctx.rotate((z.x>=z.ox?1:-1)*u*Math.PI*(z.kind==='lego'?2:1));
  sprite(z.kind==='lego'?'lego_box':'glue',-18,-18,36,36,'#fff');
  ctx.restore();
 }
}
function drawLoot(){
 for(const d of drops){
  const size=dropSizes[d.kind];
  const id=d.kind==='first_aid'?d.kind:'field_'+d.kind;
  sprite(id,Math.round(d.x)-size/2,Math.round(d.y)-size/2,size,size,d.kind==='xp'?'#55d7ec':'#ffd35a');
 }
}
const meleeWeapons=new Set(['fist','bat','frying_pan','hammer','fly_swatter']);
const ultimate={damage:80,knockback:90,radius:CONFIG.weapons.bat.range*1.5,wind:.1,stop:.08,burst:.2};
let audioBus;
function tone(hz,end,duration,volume){
 if(!audioBus||audioBus.state!=='running')return;
 const osc=audioBus.createOscillator(),gain=audioBus.createGain(),t=audioBus.currentTime;
 osc.type='triangle';
 osc.frequency.setValueAtTime(hz,t);
 osc.frequency.exponentialRampToValueAtTime(end,t+duration);
 gain.gain.setValueAtTime(volume,t);
 gain.gain.exponentialRampToValueAtTime(.001,t+duration);
 osc.connect(gain).connect(audioBus.destination);
 osc.start(t);osc.stop(t+duration);
}
function startUltimate(){
 if(p.cast||p.charge<100)return;
 p.charge=0;
 p.inv=Math.max(p.inv,.5);
 p.cast={age:0,x:p.x,y:p.y};
 tone(240,960,.1,.08);
}
function advanceUltimate(dt){
 const cast=p.cast;
 if(!cast)return false;
 cast.age+=dt;
 if(cast.age<ultimate.wind)return true;
 if(!cast.struck){
  cast.struck=true;
  tone(185,34,.28,.32);
  for(const e of enemies){
   if(e.dead||dist(e,cast)>ultimate.radius)continue;
   hit(e,ultimate.damage,'ultimate');
   if(canDisplaceOrStun(e)&&!e.critImmune){
    const a=Math.atan2(e.y-cast.y,e.x-cast.x);
    move(e,ultimate.knockback*Math.cos(a),ultimate.knockback*Math.sin(a));
   }
  }
  enemies=enemies.filter(e=>!e.dead);
 }
 if(cast.age<ultimate.wind+ultimate.stop)return true;
 if(cast.age>=ultimate.wind+ultimate.stop+ultimate.burst)p.cast=null;
 return false;
}
const shopLevels={collision_damage:0};
function criticalCollisionDamage(enemy){
 return enemy.max*.5*(1+.1*shopLevels.collision_damage);
}
function hit(e,damage,source){
 if(e.dead)return;
 const direct=source==='ultimate';
 const fromUltimate=direct||source==='ultimateCollision';
 const crit=meleeWeapons.has(source)&&!e.critImmune&&Math.random()<CONFIG.crit;
 const dealt=damage*(crit?CONFIG.critMultiplier:1)*(e.type==='boss'?.9:1);
 e.hp-=dealt;
 effects.push({x:e.x,y:e.y,t:.35,text:crit?'CRITICAL!':String(Math.round(dealt)),color:crit?'#ffb329':'#fff'});
 if(e.hp>0)return;
 e.dead=true;kills++;
 if(!fromUltimate)p.charge=Math.min(100,Math.round((p.charge+1+supportValue('battery'))*10)/10);
 if(e.type==='boss'){clearStage(e);return}
 dropLoot(e);
 if(crit||(direct&&!e.critImmune)){
  const a=Math.atan2(e.y-p.y,e.x-p.x);
  flying.push({...e,vx:Math.cos(a)*540,vy:Math.sin(a)*540,t:direct?.5:.65,
   damage:direct?damage*CONFIG.ultimateCollisionRatio:criticalCollisionDamage(e),
   source:direct?'ultimateCollision':'collision',seen:new Set()});
 }
}
function drawUltimate(){
 const cast=p.cast;
 if(!cast)return;
 const charging=!cast.struck;
 const u=charging?cast.age/ultimate.wind:Math.max(0,(cast.age-ultimate.wind-ultimate.stop)/ultimate.burst);
 const radius=charging?72-55*u:ultimate.radius*(1-.83*(1-u)**3);
 ctx.save();
 ctx.translate(cast.x,cast.y);
 ctx.globalAlpha=charging?.9:1-u*u;
 ctx.fillStyle='#ffdb4938';
 ctx.beginPath();ctx.arc(0,0,radius,0,Math.PI*2);ctx.fill();
 for(let i=0;i<160;i++){
  const a=i*Math.PI/80,dx=Math.cos(a),dy=Math.sin(a);
  const dot=(r,size,color)=>{
   ctx.fillStyle=color;
   ctx.fillRect(Math.round(dx*r/3)*3-size/2,Math.round(dy*r/3)*3-size/2,size,size);
  };
  if(!charging||i%8===0)dot(radius,charging?6:10,'#ffbe20');
  if(!charging){
   dot(radius-3,6,'#fffce2');
   if(i%4===0)dot(radius*.82,4,'#ffed78');
   if(i%8===0)dot(radius+8+(i%3)*8,6,'white');
  }
 }
 ctx.restore();
}

function canDisplaceOrStun(e){return !e.dead&&e.type!=='boss'}
function stun(e,n){if(canDisplaceOrStun(e)&&(e.immune||0)<=time){e.stun=time+n;e.immune=time+n+1}}
function hurt(n){
 if(p.inv>0)return;
 const absorbed=Math.min(p.shield,n);
 p.shield-=absorbed;
 p.hp=Math.max(0,p.hp-(n-absorbed));
 p.inv=.65;
}
function finish(msg){ended=true;choosing=false;$('choices').hidden=true;$('result').textContent=msg;$('overlay').hidden=false}
function clearStage(boss){
 clearing=true;

 dropLoot(boss,true);
 for(const enemy of enemies){
  if(enemy.dead)continue;
  enemy.dead=true;
  enemy.hp=0;
  kills++;
  dropLoot(enemy,true);
 }
 pullRewards();
 shots=[];
}
function updateSpawns(){
 // Integrate a linear spawn rate while preserving the total at progress 1.
 const progress=Math.min(1,time/CONFIG.duration);
 const target=Math.ceil(CONFIG.enemyCount*progress*(1-CONFIG.spawnRamp*(1-progress)));
 while(spawned<target){
  if(!spawnEnemy())break;
  spawned++;
 }
 if(time<CONFIG.duration)return;
 if(!bossSpawned)bossSpawned=spawnEnemy(true);
 const rate=(1+CONFIG.spawnRamp)*CONFIG.enemyCount/CONFIG.duration*CONFIG.bossSpawnRate;
 const extra=Math.floor((time-CONFIG.duration)*rate);
 if(spawned<CONFIG.enemyCount+extra&&enemies.length<100&&spawnEnemy())spawned++;
}
const enemyAttacks={
 enemy:{wind:.5,active:.1,recovery:1,range:46,arc:70,damage:8},
 drunk:{wind:.8,active:.2,recovery:1.5,range:68,arc:150,damage:8},
 boss:{wind:.8,active:.2,recovery:1.5,range:86,arc:150,damage:25},
 coin:{wind:.6,active:.1,recovery:1.5,range:190}
};
const bossThrow={period:4,gap:.5,wind:1,active:.2,recovery:2,damage:20,speed:280,spread:Math.PI/12};
function throwBottles(e,aim,count){
 const half=(count-1)/2;
 for(let i=-half;i<=half;i++){
  const angle=aim+i*bossThrow.spread;
  shots.push({kind:'bottle',x:e.x,y:e.y,vx:Math.cos(angle)*bossThrow.speed,vy:Math.sin(angle)*bossThrow.speed,
   damage:bossThrow.damage,r:9,t:4,age:0});
 }
}
// nextThrow is a release deadline. Wind-up is part of the four-second interval.
function updateBossThrows(e,angle){
 const now=time+1e-9;
 const {period,wind,active,recovery,gap}=bossThrow;
 if(!e.throwAttack&&now>=e.nextThrow-wind){
  const burst=e.hp<e.max/2&&e.normalThrows===2;
  e.throwAttack={burst,aim:angle,index:0,fire:e.nextThrow};
 }
 const attack=e.throwAttack;
 if(!attack)return;
 if(!attack.done&&now>=attack.fire){
  if(attack.burst)attack.aim=angle;
  attack.index++;
  throwBottles(e,attack.aim,attack.index===5?5:3);
  attack.last=attack.fire;
  if(attack.burst&&attack.index<5){
   attack.fire+=gap;
  }else{
   attack.done=true;
   e.normalThrows=!attack.burst&&e.hp<e.max/2?e.normalThrows+1:0;
   e.nextThrow=attack.last+period;
  }
 }
 if(attack.done&&now>=attack.last+active+recovery){
  e.throwAttack=null;
  e.throwPose=null;
  return;
 }
 const striking=attack.last!=null&&now<attack.last+active;
 const phase=striking?'attack':attack.done?'recovery':'windUp';
 if(attack.burst&&phase==='windUp')attack.aim=angle;
 e.throwPose={phase,aim:attack.aim};
}
function updateEnemy(e,dt){
 if(e.dead||e.stun>time)return;
 const spec=enemyAttacks[e.type],d=dist(e,p);
 const angle=Math.atan2(p.y-e.y,p.x-e.x);
 if(e.type==='boss')updateBossThrows(e,angle);
 if(e.phase==='move'){
  e.aim=angle;
  if(e.throwPose&&e.throwPose.phase!=='recovery')return;
  if(d>spec.range){
   if(e.throwPose)return;
   const step=e.speed*dt*(time<e.slowUntil ? 1-e.slow : 1);
   move(e,Math.cos(angle)*step,Math.sin(angle)*step);
   return;
  }
  e.phase='windUp';
  e.elapsed=0;
  e.struck=false;
  return;
 }

 e.elapsed+=dt;
 const t=e.elapsed+1e-9;
 if(t<spec.wind)return;
 if(t>=spec.wind+spec.active+spec.recovery){
  e.phase='move';
  return;
 }
 if(t>=spec.wind+spec.active){
  e.phase='recovery';
  return;
 }
 e.phase='attack';
 if(e.struck)return;
 if(e.type==='coin'){
  for(const offset of [-.22,0,.22]){
   const a=e.aim+offset;
   shots.push({x:e.x,y:e.y,vx:Math.cos(a)*220,vy:Math.sin(a)*220,t:2,damage:6,r:5,age:0});
  }
  e.struck=true;
 }else if(d<=spec.range&&(!d||Math.cos(angle-e.aim)>=Math.cos(spec.arc*Math.PI/360))){
  hurt(spec.damage);
  e.struck=true;
 }
}
const poseColumn={move:0,windUp:1,attack:2,recovery:3};
function drawEnemy(e,size,fallback){
 const kind=e.type==='boss'?'drunk':e.type;
 const sheet=asset(kind+'_motion');
 if(!sheet)return sprite(fallback,e.x-size/2,e.y-size+e.r,size,size,'#b9574c');
 const pose=e.throwPose&&(e.throwPose.phase==='attack'||e.phase==='move'||e.phase==='recovery')?e.throwPose:e;
 const dx=Math.cos(pose.aim),dy=Math.sin(pose.aim);
 // The shouter sheet orders its rows differently from the other two.
 const row=kind==='enemy'
  ?(Math.abs(dx)>Math.abs(dy)?(dx<0?1:2):(dy<0?3:0))
  :(Math.abs(dx)>Math.abs(dy)?(dx<0?2:3):(dy<0?1:0));
 const scale=size/64;
 ctx.drawImage(sheet,poseColumn[pose.phase]*96,row*80,96,80,
  Math.round(e.x-48*scale),Math.round(e.y+e.r-75*scale),96*scale,80*scale);
}
function update(dt){
 if(clearing){
  enemies=[];flying=[];projectiles=[];zones=[];
  collectLoot(dt);
  checkLevelUp();
  effects.forEach(e=>e.t-=dt);
  effects=effects.filter(e=>e.t>0);
  if(!choosing&&!drops.some(d=>d.pulled))finish('편의점 의뢰 완료! · '+kills+'명 제압');
  return;
 }
 time+=dt;
 const shieldMax=supportValue('dictionary');
 if(p.shield<shieldMax){
  p.shieldTimer+=dt;
  if(p.shieldTimer>=10-1e-9){p.shield=shieldMax;p.shieldTimer=0}
 }
 const speed=CONFIG.speed*(1+supportValue('sneakers')/100);
 p.swing=Math.max(0,(p.swing||0)-dt);p.inv-=dt;let dx=Number(keys.has('d')||keys.has('arrowright'))-Number(keys.has('a')||keys.has('arrowleft')),dy=Number(keys.has('s')||keys.has('arrowdown'))-Number(keys.has('w')||keys.has('arrowup'));if(dx||dy){p.dir=Math.abs(dx)>Math.abs(dy)?dx>0?'right':'left':dy>0?'player':'back';let n=Math.hypot(dx,dy);move(p,dx/n*speed*dt,dy/n*speed*dt)}updateSpawns();
for(const e of enemies)updateEnemy(e,dt);
for(const s of shots){
 s.x+=s.vx*dt;s.y+=s.vy*dt;s.t-=dt;s.age+=dt;
 if(blocked(s.x,s.y,3)||s.t<=0){s.t=0;continue}
 if(s.reflected){
  const target=enemies.find(e=>!e.dead&&dist(s,e)<e.r+s.r);
  if(target){hit(target,s.damage);s.t=0}
 }else if(dist(s,p)<p.r+s.r){
  if(s.kind!=='bottle'&&supportLevels.pot_lid&&Math.random()<supportValue('pot_lid')/100){
   s.reflected=true;s.vx*=-1;s.vy*=-1;s.t=2;
  }else{hurt(s.damage);s.t=0}
 }
}
shots=shots.filter(s=>s.t>0);
for(const [k,lv] of Object.entries(levels)){
  cooldowns[k]=(cooldowns[k]||0)-dt;
 if(cooldowns[k]>1e-9)continue;
 const w=weaponStats(k,lv);
 const nextAttack=w.period+(cooldowns[k]>-dt ? cooldowns[k] : 0);
 if(k==='spinning_top'){
  let contact=false;
  for(let i=0;i<lv;i++){
   const o=topPosition(i,lv);
   for(const e of enemies)if(!e.dead&&dist(o,e)<topSize/2+e.r){hit(e,w.damage);contact=true}
  }
  if(contact)cooldowns[k]=nextAttack;
  continue;
 }
 if(k==='drone'){
  const assigned=new Set();
  for(const pos of dronePositions(w.count)){
   const nearby=enemies.filter(e=>!e.dead&&dist(e,pos)<w.range+e.r).sort((a,b)=>dist(a,pos)-dist(b,pos));
   const target=nearby.find(e=>!assigned.has(e))||nearby[0];
   if(!target)continue;
   assigned.add(target);
   projectiles.push({kind:'bb',...pos,target,damage:w.damage,t:2,age:0,seen:new Set(),left:1});
  }
  if(assigned.size)cooldowns[k]=nextAttack;
  continue;
 }
 let targets=enemies.filter(e=>!e.dead&&dist(e,p)<w.range+e.r).sort((a,b)=>dist(a,p)-dist(b,p));if(!targets.length)continue;
 const damage=w.damage;let target=targets[0];
 if(['bb','baseball','boomerang','rubber_ball'].includes(k)){
 const size=k==='boomerang'?Math.round(topSize*.75*1.05**(lv-1)):24;
 projectiles.push({kind:k,size,x:p.x,y:p.y-10,target,damage,t:2,age:0,seen:new Set(),left:w.targets||1,ox:p.x,oy:p.y});
 }else if(k==='lego'||k==='glue'){
  const duration=.22+dist(p,target)/1200;
  zones.push({kind:k,x:target.x,y:target.y,ox:p.x,oy:p.y-20,
   flight:duration,duration,r:w.radius,t:w.lifetime,lifetime:w.lifetime,slow:w.slow,tick:0,damage});
 }
 else {
 const dir={right:0,left:Math.PI,back:-Math.PI/2,player:Math.PI/2}[p.dir];
 if(['fist','hammer','fly_swatter'].includes(k)){
  // Candidates are already sorted by distance.
  const dx=Math.round(Math.cos(dir)),dy=Math.round(Math.sin(dir));
  const nearest=targets.find(e=>(e.x-p.x)*dx+(e.y-p.y)*dy>0);
  if(!nearest)continue;
  targets=[nearest];
  effects.push({x:nearest.x,y:nearest.y,t:.18,r:nearest.r});
 }else if(w.arc||k==='megaphone'){
  const wave=k==='megaphone';
  const halfAngle=wave?Math.acos(.55)*(.6+.1*(lv-1)):w.arc*Math.PI/360;
  targets=targets.filter(e=>Math.cos(Math.atan2(e.y-p.y,e.x-p.x)-dir)>=Math.cos(halfAngle)-1e-9);
  if(!targets.length)continue;
  effects.push({kind:wave?'sound_wave':'sweep',x:p.x,y:p.y,r:w.range,dir,halfAngle,t:wave?waveDuration:.18});
 }for(const e of targets){hit(e,damage,k);if(k==='frying_pan')stun(e,1);if(k==='hammer'&&canDisplaceOrStun(e)){let a=Math.atan2(e.y-p.y,e.x-p.x);move(e,Math.cos(a)*45,Math.sin(a)*45)}}p.swing=.18;}
 cooldowns[k]=nextAttack;
}
updateZones(dt);
for(const q of projectiles){q.t-=dt;q.age+=dt;if(q.kind==='boomerang'){let a=Math.atan2(q.target.y-q.oy,q.target.x-q.ox),u=Math.min(1,q.age/1.2),forward=Math.sin(Math.PI*u)*210,side=Math.sin(2*Math.PI*u)*55;q.x=q.ox+Math.cos(a)*forward-Math.sin(a)*side;q.y=q.oy+Math.sin(a)*forward+Math.cos(a)*side;for(const e of enemies)if(!e.dead&&!q.seen.has(e)&&dist(q,e)<e.r+q.size/2){q.seen.add(e);hit(e,q.damage)}if(u>=1)q.t=0;continue;}
 let d=dist(q,q.target),step=420*dt;
 if(q.target.dead){
  // Finish the flight at the original target's last position.
  if(d<=step)q.t=0;
  else{q.x+=(q.target.x-q.x)/d*step;q.y+=(q.target.y-q.y)/d*step;}
  continue;
 }
 if(d<=step+q.target.r){let e=q.target;hit(e,q.damage);if(q.kind==='baseball')stun(e,.5);q.seen.add(e);q.left--;if(q.left>0){q.target=enemies.filter(e=>!e.dead&&!q.seen.has(e)&&dist(q,e)<180).sort((a,b)=>dist(a,q)-dist(b,q))[0];if(!q.target)q.t=0;}else q.t=0;}else{q.x+=(q.target.x-q.x)/d*step;q.y+=(q.target.y-q.y)/d*step;}}
projectiles=projectiles.filter(q=>q.t>0);
for(const f of flying){let n=Math.max(1,Math.ceil(Math.hypot(f.vx,f.vy)*dt/8));for(let i=0;i<n;i++){f.x+=f.vx*dt/n;f.y+=f.vy*dt/n;if(blocked(f.x,f.y,10)||f.x<0||f.x>W||f.y<0||f.y>H){f.t=0;break}for(const e of enemies)if(!e.dead&&!f.seen.has(e)&&dist(f,e)<f.r+e.r){f.seen.add(e);hit(e,f.damage,f.source);if(f.source==='ultimateCollision')tone(135,55,.07,.04)}}f.t-=dt}flying=flying.filter(f=>f.t>0);enemies=enemies.filter(e=>!e.dead);collectLoot(dt);if(!clearing)checkLevelUp();effects.forEach(e=>e.t-=dt);effects=effects.filter(e=>e.t>0);if(p.hp<=0)finish('게임 오버 · '+kills+'명 제압');}
function canEquip(k){
 const support=!!supports[k];
 const owned=support?supportLevels:levels;
 if(!support&&!CONFIG.weapons[k])return false;
 return owned[k]?owned[k]<5:Object.keys(owned).length<(support?limits.support:limits.weapon);
}
function equip(k){
 if(!canEquip(k))return false;
 const owned=supports[k]?supportLevels:levels;
 owned[k]=(owned[k]||0)+1;
 if(k==='dictionary')p.shield+=supportValue(k)-supportValue(k,owned[k]-1);
 return true;
}
function itemType(k){
 if(supports[k])return '보조';
 if(meleeWeapons.has(k))return '근접';
 if(k==='spinning_top'||k==='drone')return '위성';
 if(k==='lego'||k==='glue')return '장판';
 return '원거리';
}
function showChoices(previous=[]){
 choosing=true;
 const el=$('choices');
 el.hidden=false;
 el.innerHTML='<h2>LEVEL UP · Lv.'+level+'</h2><p>장비를 선택하거나 체력을 회복하세요</p>';
 const pool=[...Object.keys(CONFIG.weapons),...Object.keys(supports)].filter(canEquip);
 const options=[];
 const fresh=pool.filter(k=>!previous.includes(k));
 const repeats=pool.filter(k=>previous.includes(k));
 for(const group of [fresh,repeats]){
  while(group.length&&options.length<3)options.push(group.splice(Math.floor(Math.random()*group.length),1)[0]);
 }
 const cards=document.createElement('div');
 cards.className='reward-cards';
 el.append(cards);
 for(const k of [...options,'first_aid']){
  const heal=k==='first_aid',type=heal?'회복':itemType(k);
  const info=supports[k]||CONFIG.weapons[k],lv=supportLevels[k]||levels[k];
  const b=document.createElement('button');
  b.dataset.type=type;
  b.dataset.key=k;
  const title=heal?'체력 회복':info.name;
  const upgrade=heal?'최대 체력의 20%':lv?'Lv.'+lv+' → '+(lv+1):'신규 획득';
  const detail=heal?'HP '+p.hp+' → '+Math.min(CONFIG.maxHp,p.hp+CONFIG.maxHp*.2):info.desc?info.desc(supportValue(k,(lv||0)+1)):'';
  b.innerHTML='<span class="category" title="'+type+'" aria-label="'+type+'">'+(heal?'+':type[0])+'</span><img alt="" src="'+icons+k+'.png"><strong>'+title+'</strong><span>'+upgrade+'</span><small>'+detail+'</small>';
  b.onclick=()=>{
   if(!choosing||!b.isConnected)return;
   if(heal)p.hp=Math.min(CONFIG.maxHp,p.hp+CONFIG.maxHp*.2);
   else if(!equip(k))return;
   choosing=false;el.hidden=true;updateLoadout();
  };
  cards.append(b);
 }
 const reroll=document.createElement('button');
 reroll.id='reroll';
 const spent=previous.length>0;
 reroll.disabled=spent||pool.length<=options.length;
 reroll.textContent=spent?'리롤 0/1':reroll.disabled?'교체 후보 없음':'↻ 리롤 1/1';
 reroll.onclick=()=>{
  if(!choosing||reroll.disabled||!reroll.isConnected)return;
  reroll.disabled=true;
  showChoices(options);
 };
 el.append(reroll);
}
function sprite(id,x,y,w,h,color){let im=asset(id);if(im)ctx.drawImage(im,x,y,w,h);else{ctx.fillStyle=color;ctx.fillRect(x,y,w,h);ctx.strokeStyle='#35464a';ctx.strokeRect(x,y,w,h)}}
const waveDuration=.4;
function drawSweep(e){
 ctx.save();
 ctx.globalAlpha=Math.min(1,e.t/.1);
 ctx.fillStyle='#ffe99738';
 ctx.strokeStyle='#fff0a0';
 ctx.lineWidth=2;
 ctx.beginPath();
 ctx.moveTo(e.x,e.y);
 ctx.arc(e.x,e.y,e.r,e.dir-e.halfAngle,e.dir+e.halfAngle);
 ctx.closePath();
 ctx.fill();
 ctx.stroke();
 ctx.restore();
}
function drawWave(e){
 const progress=1-e.t/waveDuration;
 const radius=e.r*(1-.75*(1-progress)**2);
 const wave=asset('sound_wave');
 ctx.save();
 ctx.translate(e.x,e.y);
 ctx.rotate(e.dir);
 const side=e.r*Math.tan(e.halfAngle);
 ctx.beginPath();
 ctx.moveTo(0,0);
 ctx.lineTo(e.r,-side);
 ctx.lineTo(e.r,side);
 ctx.closePath();
 ctx.clip();
 ctx.globalAlpha=Math.min(1,e.t/.16);
 if(wave)ctx.drawImage(wave,radius*.12,-radius*.835,radius*.88,radius*1.67);
 else{
  ctx.strokeStyle='#ffda36';
  ctx.lineWidth=4;
  for(const scale of [.4,.7,1]){
   ctx.beginPath();ctx.arc(0,0,radius*scale,-e.halfAngle,e.halfAngle);ctx.stroke();
  }
 }
 ctx.restore();
}
function draw(){ctx.fillStyle='#aab7ad';ctx.fillRect(0,0,W,H);for(let y=0;y<H;y+=32)for(let x=0;x<W;x+=32){if(asset('floor'))ctx.drawImage(asset((x/32+y/32)%2?'floor_a':'floor_b')||asset('floor'),x,y,32,32);else{ctx.strokeStyle='#98a69e';ctx.strokeRect(x,y,32,32)}}ctx.strokeStyle='#526c61';ctx.lineWidth=8;ctx.strokeRect(4,4,W-8,H-8);ctx.lineWidth=1;for(const o of fixtures){sprite(o.id,o.x,o.y,o.w,o.h,'#657d72');if(!asset(o.id)){ctx.fillStyle='#fff';ctx.font='14px sans-serif';ctx.fillText({shelf:'진열대',fridge:'냉장고',counter:'계산대'}[o.id],o.x+8,o.y+24)}}drawGroundZones();drawLoot();let actors=[...enemies,...flying,p].sort((a,b)=>a.y-b.y);for(const e of actors){let is=e===p,id=is?p.dir:e.type==='boss'?'drunk':e.type;if(is&&!asset(id))id='player';if(is&&p.swing>0)id=p.dir==='left'?'player_attack_left':'player_attack_right';if(!is&&e.type==='enemy')id=p.x<e.x?'shouter_left':'shouter_right';let size=actorSize(e.type);ctx.globalAlpha=is&&p.inv>0&&Math.floor(p.inv*15)%2?.45:1;if(is)sprite(id,e.x-size/2,e.y-size+e.r,size,size,'#287caa');else drawEnemy(e,size,id);ctx.globalAlpha=1;if(!is&&!e.dead){ctx.fillStyle='#30383a';ctx.fillRect(e.x-17,e.y+e.r-size-9,34,4);ctx.fillStyle='#ee795c';ctx.fillRect(e.x-17,e.y+e.r-size-9,34*e.hp/e.max,4)}}
drawZoneThrows();
if(levels.drone)for(const d of dronePositions(weaponStats('drone',levels.drone).count))sprite('drone',Math.round(d.x)-18,Math.round(d.y)-18,36,36,'#ddd');
for(const q of projectiles){
 if(q.kind==='boomerang'){
  ctx.save();
  ctx.translate(q.x,q.y);
  ctx.rotate(q.age*2*Math.PI*3);
  sprite(q.kind,-q.size/2,-q.size/2,q.size,q.size,'#ffd35a');
  ctx.restore();
 }else if(q.kind==='bb')sprite('bb_pellet',Math.round(q.x)-6,Math.round(q.y)-6,12,12,'#e0e5ff');
 else sprite(q.kind,q.x-q.size/2,q.y-q.size/2,q.size,q.size,'#ffd35a');
}
if(levels.spinning_top)for(let i=0;i<levels.spinning_top;i++){
 const o=topPosition(i,levels.spinning_top);
 sprite('spinning_top',Math.round(o.x-topSize/2),Math.round(o.y-topSize/2),topSize,topSize,'#ddd');
}
let hy=Math.max(4,p.y-57);ctx.fillStyle='#182329';ctx.fillRect(p.x-24,hy,48,7);ctx.fillStyle=p.hp>CONFIG.maxHp*.3?'#69e394':'#ff6969';ctx.fillRect(p.x-23,hy+1,46*p.hp/CONFIG.maxHp,5);ctx.strokeStyle='#fff';ctx.strokeRect(p.x-24,hy,48,7);
if(p.shield){
 ctx.strokeStyle='#80ebff';ctx.lineWidth=2;ctx.beginPath();ctx.arc(p.x,p.y-16,32,0,Math.PI*2);ctx.stroke();ctx.lineWidth=1;
 ctx.fillStyle='#80ebff';ctx.fillRect(p.x-24,hy-5,48*p.shield/supportValue('dictionary'),3);
}
for(const s of shots){
 if(s.kind==='bottle'){
  ctx.save();
  ctx.translate(Math.round(s.x),Math.round(s.y));
  ctx.rotate(s.age*6*Math.PI);
  sprite('bottle',-22,-8,44,16,'#4a974c');
  ctx.restore();
  continue;
 }
 ctx.fillStyle=s.reflected?'#89ffdf':'#e9bc4d';ctx.beginPath();ctx.arc(s.x,s.y,5,0,7);ctx.fill()}drawUltimate();for(const e of effects){if(e.kind==='sweep'){drawSweep(e);continue}if(e.kind==='sound_wave'){drawWave(e);continue}ctx.strokeStyle='#fff0a0';ctx.fillStyle=e.color||'#fff';if(e.r){ctx.beginPath();ctx.arc(e.x,e.y,e.r,0,7);ctx.stroke()}else{if(asset('impact')&&e.t>.22)ctx.drawImage(asset('impact'),e.x-24,e.y-40,48,48);ctx.font='bold 15px sans-serif';ctx.fillText(e.text,e.x-15,e.y-28-(.35-e.t)*40)}}if(paused){ctx.fillStyle='#0008';ctx.fillRect(0,0,W,H);ctx.fillStyle='#fff';ctx.font='bold 32px sans-serif';ctx.fillText('일시정지',410,300)}
 const charged=p.charge>=100;
 const meter=$('charge');
 if(charged&&!meter.classList.contains('charged'))tone(650,1100,.18,.09);
 meter.classList.toggle('charged',charged);
 meter.textContent=charged?'SPACE':Math.floor(p.charge)+'%';
 const shake=p.cast?.struck?Math.max(0,1-(p.cast.age-ultimate.wind)/.28):0;
 c.style.transform=shake?'translate('+Math.round(Math.sin(p.cast.age*161)*5*shake)+'px,'+Math.round(Math.cos(p.cast.age*128)*4*shake)+'px)':'';
$('energy').value=p.charge;
 $('phase').textContent=bossSpawned?'보스전 경과':'남은 시간';
 let t=bossSpawned?Math.floor(time-CONFIG.duration):Math.max(0,Math.ceil(CONFIG.duration-time));$('time').textContent=`${Math.floor(t/60)}:${String(t%60).padStart(2,'0')}`;$('kills').textContent=kills;
 $('level').textContent='Lv.'+level;
 $('xp').textContent=xp+' / '+need;
 $('experience').max=need;
 $('experience').value=xp;
 $('gold').textContent=gold;
 updateBossMeter();
 updateLoadout();
}
function updateBossMeter(){
 const boss=bossSpawned&&!clearing&&enemies.find(e=>e.type==='boss'&&!e.dead);
 $('bossMeter').hidden=!boss;
 if(!boss)return;
 const bar=$('bossHp');
 bar.max=boss.max;
 bar.value=boss.hp;
 $('bossPercent').textContent=Math.ceil(boss.hp*100/boss.max)+'%';
}
function updateLoadout(){
 for(const [group,owned,items] of [['weapon',levels,CONFIG.weapons],['support',supportLevels,supports]]){
  const list=$(group+'Icon'),signature=JSON.stringify(owned);
  if(list.dataset.signature===signature)continue;
  list.dataset.signature=signature;
  const entries=Object.entries(owned);
  $(group+'Count').textContent=entries.length+'/'+limits[group];
  list.innerHTML=Array.from({length:limits[group]},(_,i)=>{
   if(!entries[i])return '<li class="empty" aria-label="빈 칸"></li>';
   const [k,lv]=entries[i],label=items[k].name+' Lv.'+lv;
   return '<li title="'+label+'"><img alt="'+label+'" src="'+icons+k+'.png"><b aria-hidden="true" class="'+(lv===5?'max':'')+'">'+lv+'</b></li>';
  }).join('');
 }
}
function enableSound(){
 if(window.AudioContext&&!audioBus)audioBus=new AudioContext();
 if(audioBus?.state==='suspended')audioBus.resume();
}
addEventListener('pointerdown',enableSound);
addEventListener('keydown',e=>{enableSound();let k=e.key.toLowerCase();if([' ','arrowup','arrowdown','arrowleft','arrowright'].includes(k))e.preventDefault();keys.add(k);if(e.repeat||ended||choosing||clearing||!ready)return;if(k==='p')paused=!paused;if(k===' '&&!paused)startUltimate()});addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));addEventListener('blur',()=>{keys.clear();if(!ended&&!clearing)paused=true});function loop(now){let dt=Math.min(.033,(now-(last||now))/1000);last=now;if(ready&&!paused&&!ended&&!choosing){
 if(advanceUltimate(dt))p.inv-=dt;
 else update(dt);
}
draw();requestAnimationFrame(loop)}requestAnimationFrame(loop);loadAssets();
