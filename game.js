'use strict';
const $=id=>document.getElementById(id), c=$('game'), ctx=c.getContext('2d');ctx.imageSmoothingEnabled=false;
const W=c.width,H=c.height, keys=new Set(), images=new Map();
// Temporary balance values; tune here rather than in combat logic.
const CONFIG={maxHp:150,duration:180,enemyCount:400,spawnRamp:.65,pickupRadius:20,bossSpawnRate:.3,speed:180,crit:.25,critMultiplier:1.5,ultimateCollisionRatio:.6, weapons:{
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
 spinning_top:{name:"팽이",range:65,damage:10,period:0.8,damageGrowth:0,speedGrowth:0},
 drone:{name:"드론",range:260,damage:18,period:1,damageGrowth:0,speedGrowth:0},
 lego:{name:"레고",range:220,damage:6,period:2.5,damageGrowth:0,speedGrowth:0},
 glue:{name:"본드",range:220,damage:0,period:2.5,damageGrowth:0,speedGrowth:0}
}};
// block_consumer_weapon_growth_v5.xlsx, sections 07–08
const combos={
 sonic_knuckle:{name:'음파 너클',parts:['fist','megaphone'],damage:36,period:.4,range:72,desc:'타격한 적 뒤로 고정 피해 18의 파동'},
 mjolnir:{name:'묠니르',parts:['hammer','battery'],damage:75,period:1.7,desc:'연쇄 번개 · 최대 5명에게 추가 피해 30'},
 slime_ball:{name:'슬라임볼',parts:['rubber_ball','glue'],damage:22,period:1.2,range:240,targets:5,desc:'최대 5명에게 튕기며 감속 장판 생성'},
 reflect_top:{name:'반사 팽이',parts:['spinning_top','pot_lid'],damage:14,period:.8,count:5,desc:'팽이 5개 · 팽이만 30% 확률로 피해 50% 반사 · 본체 피해 15% 감소'},
 magic_pitch:{name:'마구',parts:['baseball','boomerang'],damage:30,period:4,range:300,speed:115,get desc(){return Number((3*multiplier('zone_duration')).toFixed(2))+'초간 전진하며 최대 6명 흡입 · 초당 피해 30'}},
 bb_drone:{name:'비비탄 드론',parts:['bb','drone'],damage:22,period:.8,count:4,desc:'드론 4대가 각각 4방향으로 동시 발사'},
 aluminum_bat:{name:'알루미늄 배트',parts:['bat','frying_pan'],damage:52,period:.8,range:105,arc:120,desc:'전방 부채꼴 범위 타격 · 1초 스턴'}
};
const consumed=new Set();
const equippedLevel=k=>levels[k]||supportLevels[k]||0;
function canCombine(key){
 return !!combos[key]&&!levels[key]&&combos[key].parts.every(k=>equippedLevel(k)===5&&!consumed.has(k));
}
function combine(key){
 if(!canCombine(key))return false;
 for(const part of combos[key].parts){
  consumed.add(part);
  delete levels[part];
  delete supportLevels[part];
  delete cooldowns[part];
 }
 levels[key]=1;registerGear(key);
 updateLoadout();
 return true;
}
function showCombos(){
 if(choosing||!ready||(ended&& !clearing))return;
 const dialog=$('combos');
 const list=$('recipes');
 list.replaceChildren();
 for(const [key,w] of Object.entries(combos)){
  const row=document.createElement('article');
  const pair=w.parts.map(k=>{
   return '<span><img src="'+icons+k+'.png" alt="">'+(supports[k]||CONFIG.weapons[k]).name+' Lv.5</span>';
  });
  row.innerHTML='<img alt="" src="'+icons+key+'.png"><div><strong>'+w.name+'</strong> <small>'+(key==='magic_pitch'?'초당 ':'')+w.damage+' 피해 · '+w.period+'초</small><div class="pair">'+pair.join(' + ')+'</div><div>'+w.desc+'</div></div>';
  if(!lab&&!discovered(key)){
   row.firstElementChild.style.visibility='hidden';
   row.querySelector('strong').textContent='???';
  }
  list.append(row);
 }
 if(!dialog.open){
  keys.clear();
  dialog.scrollTop=0;
  dialog.showModal();
 }
}
function comboStrike(k,target){
 if(k==='sonic_knuckle'){
  const dir=Math.atan2(target.y-p.y,target.x-p.x),r=110,halfAngle=Math.PI/4;
  effects.push({kind:'sound_wave',blue:true,x:target.x,y:target.y,dir,r,halfAngle,t:waveDuration});
  for(const other of enemies){
   if(other===target||other.dead||dist(other,target)>r+other.r)continue;
   if(Math.cos(Math.atan2(other.y-target.y,other.x-target.x)-dir)>=Math.cos(halfAngle))hit(other,18*multiplier('attack_power'),'echo');
  }
 }else if(k==='mjolnir'){
  const nearby=enemies.filter(e=>!e.dead&&!e.invulnerable&&e!==target&&dist(e,target)<=CONFIG.weapons.hammer.range*3)
   .sort((a,b)=>dist(a,target)-dist(b,target)).slice(0,4);
  // Keep the original damage timing and targets. Stagger only the visual links.
  let from=p,step=0;
  for(const other of [target,...nearby]){
   const delay=step++*.055;
   effects.push({kind:'bolt',x:from.x,y:from.y-20,endX:other.x,endY:other.y-20,t:boltDuration+delay});
   if(!other.dead)hit(other,30*multiplier('attack_power'),'lightning');
   from=other;
  }
 }
}
const boltDuration=.36;
function drawBolt(e){
 if(e.t>boltDuration)return;
 const dx=e.endX-e.x,dy=e.endY-e.y,length=Math.hypot(dx,dy);
 const bolt=asset('chain_lightning');
 ctx.save();
 ctx.translate(e.x,e.y);
 ctx.rotate(Math.atan2(dy,dx));
 ctx.globalAlpha=Math.min(1,e.t*7);
 const height=Math.min(132,68+length*.36);
 const width=Math.max(60,length*1.14);
 if(Math.floor(e.t*40)%2)ctx.scale(1,-1);
 if(bolt)ctx.drawImage(bolt,(length-width)/2,-height/2,width,height);
 else{
  ctx.strokeStyle='#a6efff';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(0,0);
  ctx.lineTo(length*.35,-6);ctx.lineTo(length*.6,6);ctx.lineTo(length,0);ctx.stroke();
 }
 // A bright core keeps short links visible even when enemies overlap.
 const bend=Math.min(13,length*.17);
 ctx.lineJoin='round';ctx.beginPath();ctx.moveTo(0,0);
 ctx.lineTo(length*.36,-bend);ctx.lineTo(length*.53,bend);ctx.lineTo(length,0);
 for(const [color,weight] of [['#3778ff88',10],['#54eaff',6],['#f4ffff',3]]){
  ctx.lineWidth=weight;ctx.strokeStyle=color;ctx.stroke();
 }
 const flare=e.t>.24?15:9;
 ctx.fillStyle='#61eaff';ctx.fillRect(length-flare,-3,flare*2,6);ctx.fillRect(length-3,-flare,6,flare*2);
 ctx.fillStyle='#fff';ctx.fillRect(length-5,-5,10,10);
 ctx.restore();
}
function reflectAtTop(s){
 if(!levels.reflect_top||s.reflected||s.topChecked)return;
 for(let i=0;i<combos.reflect_top.count;i++){
  if(dist(s,topPosition(i,combos.reflect_top.count))>topSize/2+s.r)continue;
  s.topChecked=true;
  if(Math.random()<.3){
   s.reflected=true;s.damage*=.5;
   s.vx*=-1;s.vy*=-1;s.t=4;
   effects.push({x:s.x,y:s.y,r:18,t:.16});
  }
  break;
 }
}
function attackSatellite(k,w){
 if(k==='reflect_top'||k==='spinning_top'){
  const count=w.count??levels[k];
  for(let i=0;i<count;i++){
   const top=topPosition(i,count);
   for(const e of enemies){
    if(e.dead||e.invulnerable||dist(top,e)>topSize/2+e.r)continue;
    // The enemy owns a separate timer for each weapon and orbiting top.
    e.topReady??={};
    const ready=e.topReady[k]??=[];
    if(ready[i]>time+1e-9)continue;
    ready[i]=time+w.period;
    hit(e,w.damage,k);
   }
  }
  return;
 }
 for(const pos of dronePositions(w.count)){
  for(const [dx,dy] of [[0,1],[1,0],[0,-1],[-1,0]]){
   projectiles.push({kind:'bb',...pos,vx:dx*420,vy:dy*420,damage:w.damage,t:1,age:0});
  }
 }
}
function advancePellet(q,dt){
 q.x+=q.vx*dt;q.y+=q.vy*dt;
 const e=enemies.find(e=>!e.dead&&!e.invulnerable&&dist(e,q)<e.r+6*multiplier('projectile_size'));
 if(e){hit(e,q.damage,'bb_drone');q.t=0}
}
function castPitch(target,damage){
 const angle=Math.atan2(target.y-p.y,target.x-p.x);
 const duration=3*multiplier('zone_duration');
 projectiles.push({kind:'magic_pitch',damage,angle,x:p.x,y:p.y,ox:p.x,oy:p.y,t:duration,duration,age:0,caught:new Map()});
}
function advancePitch(q,dt){
 const u=Math.min(1,q.age/q.duration),forward=u*q.duration*combos.magic_pitch.speed,side=Math.sin(Math.PI*u)*65;
 q.x=q.ox+Math.cos(q.angle)*forward-Math.sin(q.angle)*side;
 q.y=q.oy+Math.sin(q.angle)*forward+Math.cos(q.angle)*side;
 for(const e of enemies){
  if(e.dead||e.invulnerable||dist(e,q)>100*multiplier('projectile_size')+e.r)continue;
  if(q.caught.size>=6&&!q.caught.has(e))continue;
  if(!q.caught.has(e)){
   q.caught.set(e,q.age);
  }
  if(q.age+1e-9>=q.caught.get(e)&&q.age<q.duration){
   hit(e,q.damage,'magic_pitch');
   q.caught.set(e,q.age+1);
  }
  if(e.dead||e.invulnerable||e.type==='boss'||((e.type==='cart'||e.type==='bell')&&e.phase==='attack'))continue;
  const pull=Math.min(1,180*dt/Math.max(1,dist(e,q)));
  move(e,(q.x-e.x)*pull,(q.y-e.y)*pull);
 }
}
function drawPitch(q){
 const wind=asset('tornado');
 ctx.save();
 ctx.translate(q.x,q.y);
 const scale=multiplier('projectile_size');ctx.scale(scale,scale);
 ctx.globalAlpha=Math.min(1,q.t*5,(q.age+.05)*8);
 ctx.strokeStyle='#acf4fa';ctx.lineWidth=2;
 for(let i=0;i<3;i++){
  const a=q.age*7+i*2*Math.PI/3;
  ctx.beginPath();ctx.ellipse(0,0,94,35,0,a,a+1.2);ctx.stroke();
 }
 if(wind){
  const w=145+6*Math.sin(q.age*15);
  ctx.rotate(.07*Math.sin(q.age*11));
  ctx.drawImage(wind,-w/2,-114,w,144);
  for(let i=0;i<10;i++){
   const phase=(q.age*1.25+i/10)%1,angle=q.age*12+i*2.4;
   const x=Math.cos(angle)*(22+phase*62),y=-phase*96+Math.sin(angle)*9;
   ctx.fillStyle=i%2?'#f6ffff':'#56d9ef';ctx.fillRect(x,y,5,3);
  }
 }
 ctx.restore();
}

const lab=document.body.hasAttribute('data-combo-test') ? window.createComboLab() : null;
combos.mjolnir.range=CONFIG.weapons.hammer.range*1.2;
Object.assign(CONFIG.weapons,combos);
// block_consumer_weapon_growth_v2.xlsx — all increases use the level 1 base.
const limits={weapon:6,support:3};
// Percent bonuses are stored in percentage points, shield in damage units.
const supports={
 dictionary:{name:'사전',base:20,step:10,desc:n=>'보호막 내구도 '+n},
 battery:{name:'배터리',base:.2,step:.2,desc:n=>'처치당 추가 충전 +'+n+'%p'},
 pot_lid:{name:'냄비뚜껑',base:10,step:5,reduction:3},
 stopwatch:{name:'스톱워치',base:5,step:5,desc:n=>'근접·원거리 공격 속도 +'+n+'%'},
 sneakers:{name:'운동화',base:3,step:3,desc:n=>'이동 속도 +'+n+'%'}
};
let supportLevels={};
function supportValue(key,lv=supportLevels[key]){
 if(!lv)return 0;
 const {base,step}=supports[key];
 return Math.round((base+step*(lv-1))*10)/10;
}
const satelliteWeapons=new Set(['spinning_top','reflect_top','drone','bb_drone']);
const zoneWeapons=new Set(['lego','glue']);
function weaponStats(k,lv){
 const base=CONFIG.weapons[k], upgrades=lv-1;
 if(k==='spinning_top'||k==='reflect_top')return {...base,count:k==='spinning_top'?lv:base.count,damage:base.damage*multiplier('attack_power')};
 if(combos[k])return {...base,damage:base.damage*multiplier('attack_power'),period:base.period/attackRate(k)};
 const at24=Math.floor(lv/2), at35=Math.floor(upgrades/2);
 const speedBonus=k==='drone'?.1*at24:base.speedGrowth*upgrades;
 const w={...base,damage:base.damage*(1+base.damageGrowth*upgrades)*multiplier('attack_power'),
  period:base.period/(1+speedBonus)/attackRate(k)};
 switch(k){
  case 'rubber_ball': w.targets=3+at35; break;
  case 'drone': w.count=1+at35; break;
  case 'lego': w.radius=50*(1+.1*at24); w.lifetime=3+.6*at35; break;
  case 'glue': w.radius=50; w.lifetime=3+.5*at35; w.slow=.5+.05*upgrades; break;
 }
 if(w.radius){
  w.radius*=multiplier('zone_size');
  w.lifetime*=multiplier('zone_duration');
 }
 return w;
}
let cooldowns={}, projectiles=[],zones=[];
const aliases={floor:['floor_a','floor','floor_1','floor_tile','tile_floor','floor_tile_1'],shelf:['shelf','store_shelf','rack'],fridge:['fridge','refrigerator','cooler'],counter:['counter','checkout','cash_register'],player:['player_front','player_down','player_idle_front','player'],back:['player_back','player_up'],left:['player_left'],right:['player_right'],enemy:['shouter_front','enemy_front','enemy_shout_front','shout_front','shouting_front','angry_customer_front','enemy'],drunk:['drunk_front','enemy_drunk_front','drunk'],coin:['coin_villain_front','enemy_coin_front','coin_front'],fist:['fist'],bat:['bat']};
function asset(id){
 const names=aliases[id];
 if(!names)return images.get(id);
 for(const name of names){
  const image=images.get(name);
  if(image)return image;
 }
}
// Stage 02 · café (block_consumer_enemy_v0.8.6.xlsx)
let stage=1,spills=[],volley=null;
// The next registered stage is reached through the same intermission shop.
// Chapter 01. Enemy tuples are [HP, defense, damage]. Spawn pairs are
// cumulative thresholds for shouter and drunk, with coin as the remainder.
const storeRounds=[
 {count:400,xp:1,mid:[.60,.90],late:[.45,.75],adds:[.70,.90],rate:.8,
  enemy:[50,0,8],drunk:[120,3,8],coin:[70,0,6],
  boss:{kind:'enemy',name:'고성 진상',hp:800,defense:3,reduction:.10,speed:60}},
 {count:440,xp:1.2,mid:[.55,.90],late:[.40,.75],adds:[.45,.75],rate:1.1,
  enemy:[60,1,9],drunk:[145,4,9],coin:[85,0,7],
  boss:{kind:'drunk',name:'만취 진상',hp:1000,defense:5,reduction:.10,speed:65}},
 {count:480,xp:1.5,mid:[.50,.80],late:[.35,.65],adds:[.35,.65],rate:1.1,
  enemy:[70,2,10],drunk:[170,5,10],coin:[100,1,7],
  boss:{kind:'coin',name:'잔돈 빌런',hp:1500,defense:6,reduction:.10,speed:65}}
];
let round=1,store=storeRounds[0],bossClock=0;
const chapterRounds=n=>[storeRounds,cafeRounds,martRounds,streetRounds,hotelRounds][n-1];
const storeLabel=()=> 'STAGE '+stage+'-'+round+'  /  '+(finalRoom()?'회장실':stages[stage-1].name);
// Cumulative thresholds for shouter, hot, ice, then electric.
const cafeRounds=[
 {count:400,xp:2,rate:.8,mid:[.6,.75,.9],late:[.45,.6,.75],adds:[.6,.8,.9],
  enemy:[75,1,9],drink:[100,0,8],electric:[120,2,4],
  boss:{kind:'rage',name:'분노 빌런',hp:1100,defense:4,reduction:.05,speed:70}},
 {count:440,xp:2.4,rate:1,mid:[.55,.7,.85],late:[.4,.575,.75],adds:[.5,.65,.8],
  enemy:[90,2,10],drink:[120,1,9],electric:[145,3,4],
  boss:{kind:'electric',name:'전기 빌런',hp:1500,defense:5,reduction:.05,speed:80}},
 {count:480,xp:3,rate:1.1,mid:[.5,.65,.8],late:[.35,.525,.7],adds:[.45,.6,.75],
  enemy:[105,3,11],drink:[140,2,10],electric:[170,4,5],
  boss:{kind:'drink',name:'음료 빌런',hp:1900,defense:3,reduction:0,speed:64}}
];
const stages=[
 {name:'편의점',label:'CONVENIENCE STORE',defense:{enemy:0,drunk:3,coin:0,boss:5},bossReduction:.1},
 {name:'카페',label:'CAFE',defense:{enemy:1,hot:0,ice:0,electric:2,boss:3},bossReduction:0},
 {name:'마트',label:'MART',defense:{sample:3,cart:5,thief:0,elite_enemy:6,boss:8},bossReduction:.1},
 {name:'상점가',label:'SHOPPING STREET',defense:{},bossReduction:0},
 {name:'호텔',label:'HOTEL',defense:{},bossReduction:0}
];
// Icon order matches the five-column shop atlas.
const passives={
 attack_power:['공격력',10,'%'],max_hp:['최대 체력',10,'%'],defense:['방어력',1,''],
 attack_speed:['근접·원거리 공격 속도',1,'%'],move_speed:['이동 속도',1,'%'],
 crit_chance:['치명타 확률',5,'%p'],crit_damage:['치명타 피해량',5,'%p'],
 knockback:['치명타 넉백 거리',1,'%'],zone_size:['장판 범위',10,'%'],
 zone_duration:['공격 지속 시간',5,'%'],collision_damage:['충돌 피해 계수',5,'%p'],
 ultimate_damage:['일망타진 피해량',20,'%'],charge:['일망타진 충전량',5,'%'],
 experience:['경험치 획득량',3,'%'],income:['성과금 획득량',5,'%']
};
const items={
 attack_speed:['고카페인 에너지 음료',20,50,'근접·원거리 공격 속도 +20%'],
 attack_power:['근력 강화제',25,60,'공격력 +25%'],
 max_hp:['든든한 도시락',25,60,'최대 체력 +25%'],
 move_speed:['고성능 운동화',15,40,'이동 속도 +15%'],
 crit_chance:['집중력 강화제',20,50,'치명타 확률 +20%p'],
 charge:['고용량 배터리',50,50,'일망타진 충전량 +50%'],
 protection:['보호 장비',20,70,'받는 피해 20% 감소']
};
const profileKey='block-consumer.rewards.v1';
let saved={},saveFailed=false;
try{saved=JSON.parse(localStorage.getItem(profileKey))||{}}catch{saveFailed=true}
const ranks={},pendingItems=new Set(),activeItems=new Set();
for(const key of Object.keys(passives))ranks[key]=!lab&&Number.isInteger(saved.ranks?.[key])?Math.min(5,Math.max(0,saved.ranks[key])):0;
let remainder=Number.isInteger(saved.remainder)?Math.min(99,Math.max(0,saved.remainder)):0;
// Office collection · recruitment never changes combat stats.
const roster={
 lee:{"name":"이 대리","team":"현장 대응팀","age":26,"bio":"평범한 경력의 성실한 실무자로 주요 현장 의뢰를 맡는다.","quote":"“이번 의뢰만 끝나면 정말 퇴근할 수 있는 거죠?”","price":0,"currency":"성과금"},
 park:{"name":"박 사원","team":"현장 대응팀","age":24,"bio":"대학 졸업 직후 입사한 사회 초년생. 의욕적이며 사무소의 이상한 조직 구조에 아직 적응하지 못했다.","quote":"“대리님! 진상 퇴치 업무 매뉴얼은 어디 있습니까?”","price":1000,"currency":"성과금"},
 han:{"name":"한 인턴","team":"현장 대응팀","age":27,"bio":"부장의 고등학교 친구로 친구 추천을 받아 입사했다. 직장에서는 부장과 인턴이지만 가끔 반말이 튀어나온다.","quote":"“야, 너 사무직이라며! ...아니, 부장님!”","price":1000,"currency":"성과금"},
 kim:{"name":"김 과장","team":"현장 대응팀","age":29,"bio":"강 실장의 형사 후배. 젊은 형사였으나 공직을 그만두고 입사했다. 강 실장의 추천으로 입사했다. 사건 보고서를 쓰던 습관은 여전하다.","quote":"“선배님, 사건 보고서 작성했습니다. 아... 여기서는 실장님이죠.”","price":1500,"currency":"성과금"},
 oh:{"name":"오 차장","team":"현장 대응팀","age":41,"bio":"베테랑이지만 허물없이 지내는 성격. 격식을 신경 쓰지 않고 평소에는 느긋하지만 현장에서는 능숙하다.","quote":"“직급은 신경 쓰지 마. 밥이나 먹으러 가자. 계산은 팀장님이 하시겠지.”","price":2000,"currency":"성과금"},
 jung:{"name":"정 팀장","team":"현장 대응팀","age":46,"bio":"베테랑 아저씨. 현장 대응팀 책임자로 경험과 책임감이 풍부하고 팀원의 안전을 중시한다.","quote":"“다치지 말고 돌아오는 게 제일 중요하다. 보고서는 그다음이야.”","price":800,"currency":"복지 포인트"},
 yun:{"name":"윤 부장","team":"의뢰접수부","age":27,"bio":"젊은 여성, 사장의 조카이자 창립 멤버. 전 청소년 유도 국가대표로 전투력이 높다. 사업 초기에는 현장 업무를 담당했으나 규모가 커지면서 직급을 받고 의뢰 게시판 관리가 주 업무가 됐다. 부하 직원은 없다.","quote":"“낙하산이요? 여기 책상도 없을 때부터 일했는데요?”","price":1000,"currency":"복지 포인트"},
 kang:{"name":"강 실장","team":"현장조사실","age":32,"bio":"여성, 전직 형사. 젊은 나이에 공직을 그만두고 입사했다. 진상 동향 및 배후 조사 담당이며 김 과장의 경찰 시절 선배다. 조사실은 1인 부서다.","quote":"“수사 인력이 부족하다고? 조사실 인원이 나 하나인데 당연하지.”","price":1200,"currency":"복지 포인트"}
};
const chapterPoints=[100,150,200,250,300];
const previous=saved.collection||{};
const collection={
 points:Number.isSafeInteger(previous.points)&&previous.points>0?previous.points:0,
 owned:Object.keys(roster).filter(k=>k==='lee'||previous.owned?.includes(k)),
 selected:'lee',used:{...previous.used},counts:{...previous.counts},gear:{...previous.gear},paid:{...previous.paid}
};
if(collection.owned.includes(previous.selected))collection.selected=previous.selected;
function awardOnce(id,amount){
 if(collection.paid[id])return false;
 collection.points+=amount;collection.paid[id]=true;
 return true;
}
let recordTimer;
function recordDefeat(e){
 if(lab)return;
 const id=e.leader?'boss_'+e.leader:e.type==='elite_enemy'?'elite_enemy':
  (e.elite?'elite_':'')+(isDrink(e.type)?'drink':e.type);
 collection.counts[id]=(collection.counts[id]||0)+1;
 if(!recordTimer)recordTimer=setTimeout(()=>{recordTimer=null;saveRewards()},500);
}
function recordComboUse(k){
 if(!lab&&combos[k]&&!collection.used[k]){collection.used[k]=true;saveRewards()}
}
function registerGear(k){
 if(!lab&&!collection.gear[k]){collection.gear[k]=true;saveRewards()}
}
const staffFrames=new Map();
function staffImage(k,id='player'){
 const sheet=asset('staff_'+k);
 if(!sheet)return asset(id);
 const key=k+id;
 if(!staffFrames.has(key)){
  const tile=document.createElement('canvas');tile.width=tile.height=256;
  const g=tile.getContext('2d'),col=id==='back'||id.includes('attack')?1:0,row=id==='back'||id==='player'?0:1;
  if(id.includes('left')){g.translate(256,0);g.scale(-1,1)}
  // Match the visible height of the original player despite atlas padding.
  const scale={lee:1.2,park:1.25,han:1.26,kim:1.34,oh:1.3,jung:1.22,yun:1.18,kang:1.3}[k];
  const side=256*scale;
  g.drawImage(sheet,col*sheet.width/2,row*sheet.height/2,sheet.width/2,sheet.height/2,(256-side)/2,(256-side)/2,side,side);
  staffFrames.set(key,tile);
 }
 return staffFrames.get(key);
}

let clearBonus=0,pointBonus=0,supplyMode=false;
function saveRewards(){
 if(lab)return;
 try{
  localStorage.setItem(profileKey,JSON.stringify({gold,ranks,remainder,collection,cleared:[...clearedChapters]}));
  saveFailed=false;
 }catch{saveFailed=true}
}
function collectPay(drop){
 const amount=drop.amount||1;
 if(lab)return;
 if(!drop.amount)remainder+=amount*bonus('income');
 gold+=amount+Math.floor(remainder/100);
 remainder%=100;
 saveRewards();
}
const bonus=k=>(ranks[k]||0)*(passives[k]?.[1]||0)+(activeItems.has(k)?items[k][1]:0);
const multiplier=k=>1+bonus(k)/100;
const maxHealth=()=>CONFIG.maxHp*(100+bonus('max_hp'))/100;
const critChance=()=>(CONFIG.crit*100+bonus('crit_chance'))/100;
const collisionRate=()=>(50+bonus('collision_damage'))/100;
const ultimatePower=()=>ultimate.damage*multiplier('ultimate_damage');
const attackRate=k=>satelliteWeapons.has(k)||zoneWeapons.has(k)?1:1+(bonus('attack_speed')+supportValue('stopwatch'))/100;
function resetShop(){
 pendingItems.clear();activeItems.clear();clearBonus=0;
 if($('shop')?.open)$('shop').close();
}
function canShop(){
 return !lab&&ended&&clearing&&!choosing&&round<chapterRounds(stage).length;
}
function showShop(permanent=false){
 if(permanent?$('office').hidden:!canShop())return;
 supplyMode=permanent;
 keys.clear();
 $('shopStage').textContent=permanent?'진상퇴치반 사무실':storeLabel()+' 완료';
 $('shopTitle').textContent=permanent?'보급소':'아이템 상점';
 $('shopHint').textContent=permanent?'선택 즉시 영구 강화됩니다. 각 능력치는 최대 5단계입니다.':'아이템 효과는 다음 스테이지에서만 적용됩니다. 다음 상점에서 같은 아이템을 다시 구매할 수 있습니다. (서로 다른 아이템 최대 2개 · 환불 불가)';
 $('nextStage').hidden=permanent;
 $('nextStage').textContent='다음 스테이지';
 $('shop').classList.toggle('permanent',permanent);
 const grid=$('upgrades');
 grid.replaceChildren();
 let i=permanent?0:15;
 for(const [key,[name]] of Object.entries(permanent?passives:items)){
  const button=document.createElement('button');
  button.dataset.passive=key;
  button.innerHTML='<i aria-hidden="true"></i><strong>'+name+'</strong><span class="rank"></span><b></b><span class="price"></span>';
  button.firstChild.style.backgroundPosition=(i%5*25)+'% '+Math.floor(i/5)*25+'%';
  i++;
  button.onclick=()=>buyUpgrade(key);
  grid.append(button);
 }
 refreshShop();
 $('shop').showModal();$('shop').scrollTop=0;
}
const purchasePrice=k=>supplyMode?100+50*ranks[k]:items[k][2];
function refreshShop(message=''){
 $('balance').textContent=gold.toLocaleString('ko-KR');
 $('shopNote').textContent=saveFailed?'저장할 수 없습니다. 브라우저 저장 설정을 확인해 주세요.':message;
 $('shopStatus').textContent=supplyMode?'모든 챕터에 적용':'구매 '+pendingItems.size+' / 2 · 출발 시 기본 회복 25%';
 for(const button of $('upgrades').children){
  const k=button.dataset.passive,lv=ranks[k];
  const full=supplyMode?lv>=5:pendingItems.has(k);
  const cost=purchasePrice(k);
  button.querySelector('.rank').textContent=supplyMode?'Lv.'+lv+' / 5':full?'구매 완료':'';
  if(supplyMode){
   const [,step,unit]=passives[k],value=n=>(n?'+':'')+(n*step)+unit;
   button.querySelector('b').textContent=value(lv)+(full?'':' → '+value(lv+1));
  }else button.querySelector('b').textContent=items[k][3];
  button.querySelector('.price').textContent=full?(supplyMode?'MAX':'✓'):cost;
  button.disabled=full||gold<cost||(!supplyMode&&pendingItems.size>=2);
  button.classList.toggle('maxed',full);
 }
}
function buyUpgrade(k){
 if(!$('shop').open)return;
 const entry=(supplyMode?passives:items)[k];
 if(!entry)return;
 if(supplyMode?($('office').hidden||ranks[k]>=5):(!canShop()||pendingItems.has(k)||pendingItems.size>=2))return;
 const cost=purchasePrice(k);
 if(gold<cost)return;
 gold-=cost;
 if(supplyMode){ranks[k]++;p.hp=maxHealth()}
 else pendingItems.add(k);
 saveRewards();
 refreshShop(entry[0]+(supplyMode?' Lv.'+ranks[k]+' 강화 완료':' 구매 완료')+' · 성과금 −'+cost);
 playCue('purchase');
}

// Stage 03 · mart
const martRounds=[
 {count:450,xp:1.5,rate:1.03,elites:[30,60,90,120,150,150],
  mid:[.78,.93],late:[.67,.87],final:[.57,.82],
  sample:[115,3,10],cart:[155,5,20],thief:[95,0,12],elite_enemy:[300,6,18],
  boss:{kind:'sample',name:'시식 진상',hp:3000,defense:6,reduction:.15,speed:55,r:25}},
 {count:500,xp:1.8,rate:1.03,elites:[30,60,90,90,120,120,150,150,165],
  mid:[.75,.9],late:[.60,.85],final:[.50,.80],
  sample:[145,4,12],cart:[195,6,23],thief:[120,1,14],elite_enemy:[375,7,21],
  boss:{kind:'thief',name:'도적',hp:2500,defense:5,reduction:.05,speed:110,r:25}},
 {count:550,xp:2.25,rate:1.03,elites:[30,60,90,90,120,120,150,150,150,165,165,165],
  mid:[.70,.88],late:[.55,.80],final:[.45,.75],
  sample:[175,5,13],cart:[235,7,26],thief:[145,2,16],elite_enemy:[450,8,23],
  boss:{kind:'cart',name:'카트 빌런',hp:3500,defense:9,reduction:.20,speed:65,r:30}}
];
// Chapter 4 · 4-1 stats [HP, defense, damage]. Scale HP to the nearest 5.
const streetBase={enemy:[110,3,12],drunk:[220,6,13],coin:[130,2,9],
 drink:[145,2,11],thief:[155,2,15]};
const streetRounds=[
 {kind:'enemy',name:'고성 진상',hp:4000,defense:7,reduction:.15,speed:70},
 {kind:'thief',name:'도적',hp:3500,defense:6,reduction:.10,speed:110},
 {kind:'coin',name:'잔돈 빌런',hp:5000,defense:8,reduction:.20,speed:65}
].map((boss,i)=>{
 const stats={};
 for(const [type,[hp,def,damage]] of Object.entries(streetBase)){
  stats[type]=[5*Math.round(hp*(100+25*i)/500),def+i,Math.round(damage*(100+15*i)/100)];
 }
 return {...stats,boss,count:500+i*50,rate:1.03,xp:martRounds[i].xp,elites:martRounds[i].elites,
  eliteStats:{drunk:[400+100*i,7+i,20+3*i],drink:[300+75*i,4+i,[15,17,20][i]]}};
});
let eliteOrder=[];
const randomDrink=()=>Math.random()<.5?'hot':'ice';
function streetElites(n){
 const drunks=Math.floor(n/2)+(n%2&&Math.random()<.5?1:0);
 const order=Array.from({length:n},(_,i)=>i<drunks?'drunk':randomDrink());
 for(let i=n-1;i>0;i--){
  const j=Math.floor(Math.random()*(i+1));
  [order[i],order[j]]=[order[j],order[i]];
 }
 return order;
}
function streetType(t,r){
 if(!bossSpawned&&t<20)return 'enemy';
 const [a,b,c,d]=bossSpawned?[.4,.6,.75,.9]:t<60?[.6,.8,.88,.95]:t<135?[.4,.6,.75,.9]:[.3,.5,.68,.85];
 return r<a?'enemy':r<b?'drunk':r<c?'coin':r<d?randomDrink():'thief';
}
const martStats={
 sample:{r:15,speed:65,range:55,wind:.7,active:.2,recovery:1.3,arc:120},
 thief:{r:15,speed:100,range:46,wind:.2,active:.1,recovery:.7,hideWind:.2,arc:90},
 elite_enemy:{r:22,speed:80,range:70,wind:.7,active:.2,recovery:1.2,arc:120},
 cart:{r:20,speed:60,range:200,wind:1,distance:240,recovery:2,width:60,dash:400}
};
// 호텔 · 일반 적 [체력, 방어력, 피해량]. 미정인 보스와 엘리트는 임시 수치.
const hotelRounds=[
 {enemy:[135,4,14],drunk:[265,7,16],coin:[160,3,11],drink:[175,3,13],thief:[190,3,18],
  eliteStats:{elite_enemy:[450,8,23],drink:[450,6,20]},
  boss:{kind:'coin',name:'잔돈',hp:5000,defense:8,reduction:.2,speed:65}},
 {enemy:[170,5,16],coin:[200,4,13],maid:[195,4,17],spray:14,bell:[295,8,32],waiter:[180,3,20],
  eliteStats:{chef:[550,8,24],manager:[450,6,20]},
  boss:{kind:'captain',name:'식음 팀장',hp:5500,defense:9,reduction:.15,speed:85,tray:32,plate:24}},
 {maid:[235,5,20],spray:16,bell:[355,9,36],waiter:[220,4,22],front:[205,6,18],guard:[385,11,26],
  eliteStats:{chef:[660,9,28],manager:[540,7,23]},
  boss:{kind:'director',name:'총지배인',hp:6000,defense:10,reduction:.2,speed:0,office:26}}
].map((data,i)=>({...data,count:550+50*i,rate:i===2?0:1.03,xp:martRounds[i].xp,elites:martRounds[i].elites}));
hotelRounds.push({count:0,rate:0,elites:[],xp:0,
 boss:{kind:'chairman',name:'흑막',hp:15000,defense:10,reduction:.15,speed:80,r:30}});
const finalRoom=()=>stage===5&&round===4;
let hotelQueue=[];
function hotelGroup(counts){
 const group=[];
 for(const [type,n] of Object.entries(counts))for(let i=0;i<n;i++)group.push(type==='drink'?randomDrink():type);
 for(let i=group.length-1;i>0;i--){
  const j=Math.floor(Math.random()*(i+1));
  [group[i],group[j]]=[group[j],group[i]];
 }
 return group;
}
function prepareHotel(){
 const n=store.elites.length,a=Math.floor(n/2);
 eliteOrder=hotelGroup(round===1?{elite_enemy:a,drink:n-a}:{chef:a,manager:n-a});
 // Partition the 650 spawns by the same ramp used in updateSpawns.
 if(round===3){
  const end=t=>spawnTarget(store.count,t);
  const first=end(20),mid=end(60),late=end(135);
  hotelQueue=[...Array(first).fill('front'),
   ...hotelGroup({front:mid-first-44,waiter:18,maid:18,guard:4,bell:4}),
   ...hotelGroup({front:late-mid-194,waiter:66,maid:66,guard:31,bell:31}),
   ...hotelGroup({front:650-late-152,waiter:46,maid:46,guard:30,bell:30})];
 }else hotelQueue=round===2?hotelGroup({enemy:180,coin:120,maid:100,bell:100,waiter:100}):[];
}
const hotelMoves={
 maid:{speed:70,range:70,arc:20,wind:.5,active:.1,recovery:1},
 spray:{range:130,arc:120,wind:.8,active:.3,recovery:1.5},
 bell:martStats.cart,
 waiter:{speed:60,range:220,wind:.8,active:.1,recovery:2,shot:'plate'},
 front:{speed:90,range:46,arc:70,wind:.45,active:.1,recovery:.9},
 guard:{speed:55,r:20,range:70,arc:120,wind:.8,active:.2,recovery:1.5},
 chef:{speed:75,range:80,arc:150,wind:.7,active:.2,recovery:1.3,stun:.2},
 manager:{speed:65,range:250,wind:.8,active:.1,recovery:1.5,shot:'pen'},
 elite_enemy:martStats.elite_enemy
};
function hotelBuffs(){
 const managers=[];
 for(const e of enemies){
  e.boosted=!!e.staff;
  if(e.type==='manager'&&!e.dead&&e.hp<=e.max/2)managers.push(e);
 }
 for(const m of managers){
  const near=enemies.filter(e=>!e.dead&&!e.elite&&!e.boosted&&e.type!=='boss'&&dist(m,e)<=200);
  near.sort((a,b)=>dist(m,a)-dist(m,b));
  for(const e of near.slice(0,5))e.boosted=true;
 }
 for(const e of enemies)if(e.baseSpeed!=null)e.speed=e.baseSpeed*(e.boosted?1.2:1);
}
function hotelShot(e,kind,damage,angle=e.aim){
 const speed=kind==='plate'||kind==='cutlery'?300:260;
 shots.push({kind,x:e.x,y:e.y,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,
  age:0,t:kind==='office'?3:2,r:kind==='plate'?12:8,damage});
}
function hotelHit(damage,stun){
 if(hurt(damage)&&stun&&!(p.stunSafe>time)){
  p.stunnedUntil=time+stun;p.stunSafe=p.stunnedUntil+1;
 }
}
function callStaff(){
 for(const type of ['front','maid','bell','waiter','guard','front','maid','waiter']){
  const cap=['bell','guard'].includes(type)?1:2;
  if(enemies.filter(e=>e.staff&&!e.dead&&e.type===type).length>=cap)continue;
  if(spawnEnemy(false,type)){
   const e=enemies.at(-1);
   e.staff=e.unrewarded=e.boosted=true;e.speed=e.baseSpeed*1.2;
  }
 }
}
function hotelBoss(e,dt,d,angle){
 const director=e.leader==='director',age=time-e.spawnTime;
 if(director&&age>=(e.nextCall??5)){
  e.nextCall=(e.nextCall??5)+12;e.pattern='staff';e.phase='windUp';e.elapsed=0;e.struck=false;
 }
 if(e.phase==='move'){
  if(!director&&d>300)return followMartTarget(e,angle,d,dt,e.speed);
  e.pattern=director?'office':d<=90?'tray':'cutlery';
  e.aim=angle;e.elapsed=0;e.phase='windUp';e.struck=false;e.ticks=0;
 }
 const k=e.pattern;
 const [wind,active,recovery]=k==='staff'?[1.5,0,1]:k==='office'?[.8,.1,1.5]:k==='tray'?[.7,.2,1.3]:[.5,.9,1.5];
 e.elapsed+=dt;
 const t=e.elapsed-wind+1e-9;
 if(k==='cutlery'&&t<active){
  e.aim=angle;
  if(d>90)followMartTarget(e,angle,d,dt,e.speed*.75);
 }
 if(t<0)return;
 if(k==='cutlery'){
  if(e.ticks<3&&t>=e.ticks*.4){hotelShot(e,k,store.boss.plate,angle);e.ticks++}
 }else if(!e.struck){
  if(k==='staff')callStaff();
  else if(k==='office')for(const offset of [-1,0,1])hotelShot(e,k,store.boss.office,e.aim+offset*Math.PI/12);
  else if(t<active&&d<=90&&Math.cos(angle-e.aim)>=Math.cos(75*Math.PI/180)){
   hotelHit(store.boss.tray,.3);e.struck=true;
  }
  if(k!=='tray')e.struck=true;
 }
 e.phase=t<active?'attack':t<active+recovery?'recovery':'move';
}
const martBossMoves={
 sample:{range:240,wind:.8,active:.2,recovery:1.5},
 thief:{range:145,wind:.4,distance:210,recovery:.8,damage:25,width:70,dash:620,stealthSpeed:165},
 cart:{range:Infinity,wind:.8,distance:400,recovery:0,damage:25,width:80,dash:250,specialDash:160}
};
const streetDash={...martBossMoves.thief,damage:30};
const martSpec=e=>e.type==='bell'?martStats.cart:stage===4&&e.leader==='thief'?streetDash:e.leader?martBossMoves[e.leader]:martStats[e.type];
let eliteIndex=0;
function martType(t,r){
 if(bossSpawned)return r<.8?'sample':r<.9?'cart':'thief';
 if(t<20)return 'sample';
 const [sample,cartEnd]=t<60?store.mid:t<135?store.late:store.final;
 return r<sample?'sample':r<cartEnd?'cart':'thief';
}
function throwProducts(e){
 const aim=Math.atan2(p.y-e.y,p.x-e.x),group={hit:false};
 for(let i=-2;i<=2;i++){
  const a=aim+i*Math.PI/12;
  shots.push({kind:'product',group,x:e.x,y:e.y,vx:200*Math.cos(a),vy:200*Math.sin(a),damage:12,r:8,t:2,age:0});
 }
}
function startDash(e,angle){
 e.phase='windUp';e.elapsed=0;e.aim=angle;e.struck=false;e.bursts=0;
 e.charges=(e.charges||0)+1;
 e.special=e.leader==='cart'&&e.charges%3===0;
}
function updateCart(e,s,dt,d,angle){
 if(e.phase==='move'){
  e.aim=angle;
  if(d>s.range){
   const step=e.speed*dt*(time<e.slowUntil?1-e.slow:1);
   move(e,Math.cos(angle)*step,Math.sin(angle)*step);
  }else startDash(e,angle);
  return;
 }
 e.elapsed+=dt;
 if(e.phase==='recovery'){
  if(e.elapsed>=s.recovery)e.phase='move';
  return;
 }
 if(e.elapsed+1e-9<s.wind)return;
 e.phase='attack';
 const t=Math.max(0,e.elapsed-s.wind);
 if(e.special&&e.bursts<3&&t+1e-9>=e.bursts*.8){
  throwProducts(e);e.bursts++;
 }
 const dx=Math.cos(e.aim),dy=Math.sin(e.aim);
 const speed=e.special?s.specialDash:s.dash, duration=s.distance/speed;
 const step=speed*(Math.min(t,duration)-Math.max(0,t-dt));
 const edge=Math.min(dx>0?(W-e.r-e.x)/dx:dx<0?(e.r-e.x)/dx:Infinity,
  dy>0?(H-e.r-e.y)/dy:dy<0?(playTop+actorSize(e.type,e.elite)-e.r-e.y)/dy:Infinity);
 const travel=Math.max(0,Math.min(step,edge));
 const x=p.x-e.x,y=p.y-e.y,along=x*dx+y*dy;
 if(!e.struck&&along>=-p.r&&along<=travel+p.r&&Math.abs(x*dy-y*dx)<=s.width/2+p.r){
  hurt(e.damage??s.damage);e.struck=true;
 }
 move(e,dx*travel,dy*travel);
 if(t+1e-9>=duration||edge<=step+1e-8){
  if(e.leader==='cart')startDash(e,Math.atan2(p.y-e.y,p.x-e.x));
  else{e.phase='recovery';e.elapsed=0}
 }
}
function followMartTarget(e,angle,d,dt,speed){
 e.aim=angle;
 const step=Math.min(speed*dt*(time<e.slowUntil?1-e.slow:1),Math.max(0,d-e.r-p.r));
 move(e,Math.cos(angle)*step,Math.sin(angle)*step);
}
function updateSampleBoss(e,s,dt,d,angle){
 const mealDue=time+1e-9>=(e.nextMeal??e.spawnTime+10);
 if(e.phase==='move'||mealDue){
  e.aim=angle;
  e.fan=mealDue;
  if(!e.fan&&d>s.range)return followMartTarget(e,angle,d,dt,e.speed);
  if(e.fan)e.nextMeal=time+12;
  e.phase=e.fan?'eat':'windUp';e.elapsed=0;
  return;
 }
 e.elapsed+=dt;
 const t=e.elapsed+1e-9;
 if(e.phase==='eat'){
  if(t<1.5)return;
  const healed=Math.min(e.max-e.hp,e.max*.05);
  e.hp+=healed;
  if(healed>0)effects.push({x:e.x,y:e.y,t:.35,text:'+'+Math.round(healed),color:'#92ffbc'});
  e.phase='windUp';e.aim=angle;
 }
 const fireAt=e.fan?2:s.wind;
 if(t<fireAt)return;
 if(e.phase==='windUp'){
  const speed=e.fan?200:180,n=e.fan?2:0;
  for(let i=-n;i<=n;i++){
   const a=e.aim+i*Math.PI/9;
   shots.push({kind:'burp',x:e.x,y:e.y,vx:speed*Math.cos(a),vy:speed*Math.sin(a),
    damage:e.fan?28:24,r:18,t:2,age:0});
  }
 }
 const elapsed=t-fireAt;
 if(elapsed>=s.recovery+(e.fan?0:s.active))e.phase='move';
 else e.phase=elapsed<s.active?'attack':'recovery';
}
function enterStealth(e){
 e.phase='stealth';e.invulnerable=true;e.elapsed=0;e.slowUntil=0;
 for(const q of projectiles){
  if(q.target===e)q.target={x:e.x,y:e.y,dead:true};
 }
}
function updateThiefBoss(e,s,dt,d,angle){
 if(e.phase==='move'){
  const hide=!e.nextAction;
  if(time+1e-9<(e.actionAt??e.spawnTime+5)||(!hide&&d>s.range)){
   followMartTarget(e,angle,d,dt,e.speed);
   return;
  }
  // Delayed dashes keep their slot. Start the next cooldown only on commitment.
  e.actionAt=time+4;
  e.nextAction=((e.nextAction||0)+1)%3;
  if(hide){e.phase='vanish';e.aim=angle;e.elapsed=0}
  else startDash(e,angle);
  return;
 }
 if(e.phase==='vanish'){
  e.elapsed+=dt;
  if(e.elapsed+1e-9>=.2)enterStealth(e);
 }else if(e.phase==='stealth'){
  followMartTarget(e,angle,d,dt,s.stealthSpeed);
  e.elapsed+=dt;
  if(e.elapsed+1e-9>=2){e.invulnerable=false;e.phase='move'}
 }else updateCart(e,s,dt,d,angle);
}
function martAction(e,s,dt,d,angle){
 if(e.leader==='sample'){updateSampleBoss(e,s,dt,d,angle);return true}
 if(e.leader==='thief'){updateThiefBoss(e,s,dt,d,angle);return true}
 if(s.dash){updateCart(e,s,dt,d,angle);return true}
 if(e.type==='sample'&&!e.ate&&e.hp<=e.max/2){
  e.ate=true;e.phase='eat';e.elapsed=0;
 }
 if(e.phase==='eat'){
  e.elapsed+=dt;
  if(e.elapsed+1e-9>=1.5){
   e.hp=Math.min(e.max,e.hp+e.max*.2);
   effects.push({x:e.x,y:e.y,t:.35,text:'+'+e.max*.2,color:'#92ffbc'});
   e.phase='move';
  }
  return true;
 }
 if(e.type!=='thief')return false;
 if(e.phase==='move'&&d<=180&&time>=(e.hideReady||0)){
  e.phase='vanish';e.aim=angle;e.elapsed=0;
 }
 if(e.phase==='vanish'){
  e.elapsed+=dt;
  if(e.elapsed+1e-9>=s.hideWind){
   enterStealth(e);
  }
  return true;
 }
 if(e.phase==='stealth'){
  e.elapsed+=dt;e.aim=angle;
  const step=Math.min(e.speed*dt,Math.max(0,d-26));
  move(e,Math.cos(angle)*step,Math.sin(angle)*step);
  if(e.elapsed+1e-9>=1.5){
   e.invulnerable=false;e.hideReady=time+6;e.phase='move';
  }else return true;
 }
 return false;
}
function drawMartActor(e,size){
 const kind=e.leader||e.type,cart=kind==='cart';
 const sheet=asset('mart_'+kind);
 if(!sheet)return;
 const dx=Math.cos(e.aim),dy=Math.sin(e.aim);
 const row=Math.abs(dx)>Math.abs(dy)?((dx>0)===cart?2:3):dy<0?1:0;
 const col=({eat:1,vanish:1,stealth:0})[e.phase]??poseColumn[e.phase];
 const xs=cart?[0,340,650,1024,1373]:kind==='sample'?[0,346,636,1050,1373]:[0,342,675,1023,1373];
 const ys=[0,296,579,858,1146];
 const w=xs[col+1]-xs[col],h=ys[row+1]-ys[row],scale=size/250;
 ctx.save();
 if(e.invulnerable)ctx.globalAlpha=.25;
 ctx.drawImage(sheet,xs[col],ys[row],w,h,Math.round(e.x-w*scale/2),Math.round(e.y+e.r-(h-12)*scale),Math.round(w*scale),Math.round(h*scale));
 if(e.phase==='eat'||e.phase==='vanish'){
  ctx.fillStyle=e.phase==='eat'?'#89ffc0':'#c6bdff';
  ctx.fillRect(e.x-22,e.y+e.r-size-19,44*e.elapsed/(e.phase==='eat'?1.5:martStats.thief.hideWind),4);
 }
 ctx.restore();
}
function drawLanes(){
 for(const e of enemies){
  if(e.phase!=='windUp'||!martSpec(e)?.dash)continue;
  const s=martSpec(e),length=s.distance;
  ctx.save();ctx.beginPath();ctx.rect(0,playTop,W,H-playTop);ctx.clip();
  ctx.translate(e.x,e.y);ctx.rotate(e.aim);
  ctx.fillStyle=e.special?'#ffcd3459':'#ff473840';
  ctx.strokeStyle=e.special?'#ffe457':'#ff725e';ctx.lineWidth=2;
  ctx.fillRect(0,-s.width/2,length,s.width);ctx.strokeRect(0,-s.width/2,length,s.width);
  ctx.fillStyle=e.special?'#ffdf47aa':'#ffa08599';
  ctx.fillRect(0,-s.width/2,length*e.elapsed/s.wind,5);
  for(let i=34;i<length;i+=48){ctx.beginPath();ctx.moveTo(i,-9);ctx.lineTo(i+10,0);ctx.lineTo(i,9);ctx.stroke()}
  ctx.restore();
 }
}

const cafeStats={
 enemy:{speed:80,wind:.5,active:.1,recovery:1,range:46,arc:70,damage:9},
 drink:{speed:60,wind:1,active:.1,recovery:2.5,range:190,damage:8},
 electric:{speed:72,attackSpeedRatio:.75,wind:.7,active:2,recovery:1.5,range:80,damage:4},
 boss:{wind:.8,active:.2,recovery:1.5,range:220,damage:18}
};
const cafeSpec=type=>cafeStats[type==='hot'||type==='ice'?'drink':type];
const poolRadius=33;
const cafeFiles=['coffee_wave','hot_pool','ice_pool','coffee_workstation','order_counter','dessert_showcase','pastry_shelf','floor_a','floor_b','drink','electric'];
function selectStage(n,step=1){
 if(!lab){captionUntil=0;$('storyCaption').hidden=true}
 round=step;store=chapterRounds(n)[round-1];bossClock=0;
 previousTime=step===1?0:previousTime+time;
 stageKills=step===1?0:kills;
 stageGold=gold;clearBonus=pointBonus=0;
 stage=n;eliteIndex=0;eliteOrder=n===4?streetElites(store.elites.length):[];spills=[];volley=null;
 if(n===5&&step<4)prepareHotel();
 if(lab)return;

 const current=stages[n-1];
 $('stageName').textContent=n+'-'+round+' '+(finalRoom()?'회장실':current.name);
 $('stageLabel').textContent='CHAPTER 0'+n+'  ·  '+round+' / '+(n===5?4:3);
 document.title='진상퇴치반 | '+storeLabel();
}
function enterNextStage(){
 if(supplyMode||!canShop()||!$('shop').open)return;
 $('shop').close();
 const previousMax=maxHealth();
 for(const k of pendingItems)activeItems.add(k);
 const addedHealth=maxHealth()-previousMax;
 const entryHp=Math.min(maxHealth(),p.hp+previousMax*.25+addedHealth);
 pendingItems.clear();
 selectStage(stage,round+1);
 resetClock();
 drops=[];enemies=[];shots=[];effects=[];projectiles=[];zones=[];flying=[];cooldowns={};
 time=spawned=0;bossSpawned=clearing=choosing=ended=paused=false;
 keys.clear();$('overlay').hidden=true;
 p={x:W/2,y:470,r:16,hp:entryHp,shield:p.shield,shieldTimer:p.shieldTimer,charge:p.charge,inv:0,dir:'player'};
 if(finalRoom())scene('ST_05_04',()=>{bossSpawned=spawnEnemy(true);caption(0)},true);
}
function cafeType(seconds,roll){
 if(!bossSpawned&&seconds<20)return 'enemy';
 const [a,b,c]=bossSpawned?store.adds:seconds<60?store.mid:store.late;
 return roll<a?'enemy':roll<b?'hot':roll<c?'ice':'electric';
}
function interruptChannel(e){
 if(e.phase==='eat'||e.phase==='vanish'){e.phase='move';e.elapsed=0}
 if((e.type==='cart'||e.type==='bell')&&['windUp','attack'].includes(e.phase)){e.phase='recovery';e.elapsed=0}
 if(e.type==='electric'&&(e.phase==='attack'||e.phase==='windUp')){
  e.phase='recovery';e.elapsed=2.7;
 }
}
function inflict(kind){
 if(kind==='hot'||kind==='fire'){
  const fire=kind==='fire';
  if(!fire&&p.burnUntil>time&&p.burnDamage===3)return;
  if(!(p.burnUntil>time)||p.burnDamage!==(fire?3:2))p.burnTick=time+1;
  p.burnDamage=fire?3:2;
  p.burnUntil=time+(fire?3:2);
 }else if(kind==='ice')p.chillUntil=time+2;
}
function updateCafeHazards(){
 if(volley&&time+1e-9>=volley.land){
  for(const cup of volley.cups){
   if(dist(cup,p)<=p.r+12)hurt(12);
   if(cup.pool)spills.push({...cup,end:time+3});
   effects.push({...cup,r:18,t:.2});
  }
  volley=null;
 }
 spills=spills.filter(s=>s.end>time);
 for(const s of spills)if(dist(s,p)<=poolRadius+p.r)inflict(s.kind);
 if(p.burnTick<=p.burnUntil+1e-8&&p.burnTick<=time+1e-8){
  applyDamage(p.burnDamage);p.burnTick+=1;
 }
}
function startVolley(e){
 const cups=[];
 for(const kind of ['hot','ice']){
  for(let i=0;i<4;i++){
   let x,y;
   for(let tries=0;tries<60;tries++){
    const r=Math.sqrt(Math.random())*240,a=Math.random()*Math.PI*2;
    x=e.x+r*Math.cos(a);y=e.y+r*Math.sin(a);
    if(x>=12&&x<=W-12&&y>=playTop+12&&y<=H-12&&cups.every(c=>dist(c,{x,y})>=42))break;
   }
   cups.push({x:clamp(x,12,W-12),y:clamp(y,playTop+12,H-12),kind,pool:i<2});
  }
 }
 volley={x:e.x,y:e.y-46,cups,land:time+.5};
 e.specialUntil=time+.5;e.nextThrow+=6;e.aim=Math.atan2(p.y-e.y,p.x-e.x);
}
const eliteThrow={range:300,wind:1,active:.2,recovery:2};
const isDrink=type=>type==='hot'||type==='ice';
function leaveDrinkPool(s){
 if(s.pool&&!s.reflected)spills.push({x:s.x,y:s.y,kind:s.kind,end:time+3});
}
function fireCafeShot(e,spec){
 const wave=e.type==='boss',speed=wave?145:180;
 shots.push({kind:wave?'wave':e.type,pool:e.elite,x:e.x,y:e.y,vx:Math.cos(e.aim)*speed,vy:Math.sin(e.aim)*speed,
  aim:e.aim,damage:e.damage??spec.damage,r:wave?5:8,t:wave?2.5:2,age:0});
}
function waveTouches(s){
 const dx=p.x-s.x,dy=p.y-s.y,c=Math.cos(s.aim),v=Math.sin(s.aim);
 const side=Math.abs(dy*c-dx*v);
 return Math.hypot(dx*c+dy*v+14*(Math.min(45,side)/45)**2,Math.max(0,side-45))<=p.r+s.r;
}
const drinkColor=kind=>kind==='hot'?'#ff764a':'#53d9ff';
function disc(x,y,r,fill,line){
 ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();
 ctx.strokeStyle=line;ctx.lineWidth=2;ctx.stroke();
}
function paintCafe(ctx){
 ctx.save();
 ctx.fillStyle='#945e47';ctx.fillRect(0,0,W,H);
 for(let y=0;y<H;y+=96)for(let x=0;x<W;x+=96){
  const tile=asset(x===0||x+96===W?'cafe_floor_b':'cafe_floor_a');
  if(tile)ctx.drawImage(tile,14,18,tile.width-28,tile.height-36,x,y,96,96);
 }
 ctx.fillStyle='#633b32';ctx.fillRect(0,0,W,playTop);
 ctx.fillStyle='#dbac75';ctx.fillRect(0,playTop-5,W,5);
 const props=[['pastry_shelf',6,110,126],['coffee_workstation',118,157,120],['dessert_showcase',278,165,109],
 ['order_counter',445,155,113],['dessert_showcase',602,135,89],['pastry_shelf',740,106,122],['pastry_shelf',848,106,122],['coffee_workstation',960,188,141]];
 for(const [id,x,w,h] of props)sprite('cafe_'+id,x,playTop-h,w,h,'#996547',ctx);
 ctx.restore();
}
function drawCafeHazards(){
 ctx.save();
 for(const s of spills){
  const im=asset('cafe_'+s.kind+'_pool');
  const r=poolRadius;
  if(im)ctx.drawImage(im,s.x-r,s.y-r,2*r,2*r);
  else disc(s.x,s.y,r,drinkColor(s.kind)+'88',drinkColor(s.kind));
 }
 for(const e of enemies)if(isElectric(e)&&!e.dead&&!e.invulnerable&&['windUp','attack'].includes(e.phase)){

  if(e.pattern==='cross'){drawCross(e);continue}
  if(e.phase==='attack'){
   const a=e.elapsed*12;
   ctx.save();ctx.translate(e.x,e.y-26);ctx.rotate(a);
   if(e.type==='boss')ctx.scale(1.55,1.55);
   ctx.strokeStyle='#352b41';ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(54,0);ctx.stroke();
   ctx.fillStyle='#fff2dc';ctx.fillRect(46,-6,24,12);ctx.strokeRect(46,-6,24,12);
   ctx.fillStyle='#493850';for(let j=0;j<3;j++)ctx.fillRect(49+j*7,-2,4,4);
   ctx.restore();
  }
 }
 ctx.restore();
}
function drawCafeActor(e,size){
 const kind=isElectric(e)?'electric':'drink',sheet=asset('cafe_'+kind);
 if(!sheet)return sprite('drunk',e.x-size/2,e.y-size+e.r,size,size,'#973c37');
 const row=Math.abs(Math.cos(e.aim))>Math.abs(Math.sin(e.aim))?(Math.cos(e.aim)<0?2:3):(Math.sin(e.aim)<0?1:0);
 const col=e.specialUntil>time?2:poseColumn[e.phase],w=sheet.width/4,h=sheet.height/4;
 const height=size*1.2,width=height*w/h;
 ctx.drawImage(sheet,Math.round(col*w),Math.round(row*h),Math.floor(w),Math.floor(h),
  Math.round(e.x-width/2),Math.round(e.y+e.r-height*.93),Math.round(width),Math.round(height));
}
function drawCup(x,y,kind,reflected){
 ctx.save();ctx.translate(Math.round(x),Math.round(y));ctx.fillStyle='#291c32';ctx.fillRect(-8,-9,16,17);
 ctx.fillStyle=reflected?'#7cffb3':drinkColor(kind);ctx.fillRect(-6,-7,12,13);
 ctx.fillStyle='#fff5dc';ctx.fillRect(-9,-9,18,3);ctx.fillRect(-4,-4,3,7);ctx.fillRect(2,-14,3,6);ctx.restore();
}
function drawCafeEffects(){
 ctx.save();
 if(volley){
  const u=clamp(1-(volley.land-time)*2,0,1);
  for(const cup of volley.cups){
   const color=drinkColor(cup.kind);
   disc(cup.x,cup.y,12,color+'50',color);
   disc(cup.x,cup.y,12+14*(1-u),'transparent','#fff7d7');
   drawCup(volley.x+(cup.x-volley.x)*u,volley.y+(cup.y-volley.y)*u-80*Math.sin(u*Math.PI),cup.kind);
  }
 }
 let y=H-12;
 for(const [label,end,color] of [['화상',p.burnUntil,drinkColor('hot')],['감속',p.chillUntil,drinkColor('ice')]]){
  if(!(end>time))continue;
  ctx.fillStyle='#1d1a29e6';ctx.fillRect(12,y-17,98,24);
  ctx.fillStyle=color;ctx.font='bold 14px sans-serif';ctx.fillText(label+' '+(end-time).toFixed(1)+'초',21,y);y-=28;
 }
 ctx.restore();
}
function drawDrinkWave(s){
 ctx.save();ctx.translate(s.x,s.y);ctx.rotate(s.aim);
 const wave=asset('cafe_coffee_wave');
 if(wave){
  ctx.drawImage(wave,-32,-49,46,98);
  ctx.restore();
  return;
 }
 ctx.lineCap='round';
 ctx.beginPath();ctx.moveTo(-14,-45);ctx.quadraticCurveTo(14,0,-14,45);
 for(const [w,color] of [[14,'#53243c'],[10,'#ed984a'],[5,'#fff8d9']]){
  ctx.strokeStyle=color;ctx.lineWidth=w;ctx.stroke();
 }
 ctx.restore();
}

const shelfCount=Math.floor((W-540)/102);
const fixtures=[
 ...[38,138,238].map(x=>({x,y:48,w:96,h:82,id:'fridge'})),
 ...Array.from({length:shelfCount},(_,i)=>({x:350+i*102,y:38,w:96,h:92,id:'shelf'})),
 {x:W-190,y:30,w:142,h:100,id:'counter'}
];
const playTop=Math.max(...fixtures.map(o=>o.y+o.h));
const base='assets/chapters/01_convenience/', icons='assets/items/icons/';
const paths={floor_a:'tiles/floor_a.png',floor_b:'tiles/floor_b.png',shelf:'props/shelf.png',fridge:'props/fridge.png',counter:'props/counter.png',player_front:'characters/player_front.png',player_back:'characters/player_back.png',player_left:'characters/player_left.png',player_right:'characters/player_right.png',player_attack_left:'characters/player_attack_left.png',player_attack_right:'characters/player_attack_right.png',shouter_front:'characters/shouter_front.png',shouter_left:'characters/shouter_left.png',shouter_right:'characters/shouter_right.png',drunk_front:'characters/drunk_front.png',coin_front:'characters/coin_front.png',impact:'effects/impact.png'};
let ready=false;
// Keep oversized effects at roughly twice their display resolution.
const effectWidths={cafe_hot_pool:132,cafe_ice_pool:132,cafe_coffee_wave:196,
 blue_wave:320,chain_lightning:864,tornado:320};
function prepareSprite(key,image){
 const width=effectWidths[key];
 if(!width||width>=image.width)return image;
 const buffer=document.createElement('canvas');
 buffer.width=width;buffer.height=Math.round(image.height*width/image.width);
 const brush=buffer.getContext('2d');
 if(!brush)return image;
 brush.imageSmoothingQuality='high';
 brush.drawImage(image,0,0,buffer.width,buffer.height);
 return buffer;
}
async function loadAssets(){let entries=[['field_xp','assets/items/xp_orb.png'],...Object.keys(roster).map(k=>['staff_'+k,'assets/characters/staff/'+k+'.png']),['storyOffice','assets/ui/office.png'],['storyOwners','assets/story/story_owners.png'],['storyCast','assets/story/story_cast.png'],['storyDrink','assets/story/story_drink.png'],['storyBosses','assets/story/story_bosses.png'],...['lobby','service','staff','leaders','office','chairman'].map(k=>['hotel_'+k,'assets/chapters/05_hotel/'+k+'.png']),['streetShops','assets/chapters/04_street/street_shops.png'],['streetRoad','assets/chapters/04_street/street_road.png'],...['cart','sample','thief'].map(k=>['mart_'+k,'assets/chapters/03_mart/'+k+'.png']),...cafeFiles.map(k=>['cafe_'+k,'assets/chapters/02_cafe/'+k+'.png']),...['blue_wave','chain_lightning','tornado'].map(k=>[k,'assets/effects/'+k+'.png']),['bottle','assets/chapters/01_convenience/enemy_motion/bottle.png'],...['enemy','drunk','coin'].map(k=>[k+'_motion','assets/chapters/01_convenience/enemy_motion/'+k+'_atlas.png']),...Object.entries(paths).map(([k,v])=>[k,base+v]),...[...Object.keys(CONFIG.weapons),...Object.keys(supports),'bb_pellet','sound_wave','first_aid','field_gold','field_energy_drink','field_magnet','lego_zone','glue_zone','lego_box'].map(k=>[k,icons+k+'.png'])];
 const status=$('status');
 const pending=new Set(entries.map(([key])=>key));
 const failed=[];
 function report(){
  if(status.dataset.error)return;
  const notes=[];
  if(pending.size)notes.push('이미지 '+pending.size+'개 불러오는 중…');
  if(failed.length)notes.push('이미지 로드 실패 '+failed.length+'개 ('+failed[0]+')');
  status.hidden=!notes.length;
  status.textContent=notes.join(' · ');
 }
 // Late images replace the fallback sprites as soon as they arrive.
 const timeout=setTimeout(()=>{ready=true;report()},2000);
 await Promise.all(entries.map(([key,url])=>new Promise(resolve=>{
  const image=new Image();
  function finish(ok){
   if(ok)images.set(key,prepareSprite(key,image));
   else failed.push(url);
   pending.delete(key);
   if(ready)report();
   if(story)paintStory();
   if($('records')?.open)paintFiles();
   resolve();
  }
  image.onload=async()=>{
   // Decode before combat so the first appearance doesn't block a frame.
   if(image.decode)await image.decode().catch(()=>{});
   finish(true);
  };
  image.onerror=()=>finish(false);
  image.src=url;
 })));
 clearTimeout(timeout);
 ready=true;
 report();
}
function xpRequired(currentLevel){
 // +6 per level up to Lv.10, then +3 for the rest of the run.
 const steps=currentLevel-1;
 return 5+6*Math.min(steps,9)+3*Math.max(0,steps-9);
}
let drops=[],xp=0,level=1,gold=!lab&&Number.isSafeInteger(saved.gold)?Math.max(0,saved.gold):0,need=xpRequired(level),choosing=false,levels={},p,enemies,flying,effects,shots,time,spawned,clearing,attack,kills,paused,ended,weapon,last,bossSpawned;
let stageKills=0,stageGold=0,previousTime=0;
let loadoutDirty=true,opening=!lab,countdown=0;
// Story v1.0.0 · scene IDs match the dialogue table in the design document.
const storyLines={
 ST_01_01:[
  ["편의점 점주","저기... 여기가 진상퇴치반 맞나요?"],
  ["퇴치반","네, 어떤 일로 오셨습니까?"],
  ["편의점 점주","매일 소리를 지르고, 술에 취해서 행패를 부리는 손님들 때문에 장사를 못 하겠어요."],
  ["편의점 점주","요즘은 여러 명이 몰려와서 난리를 피우기까지 한다니까요!"],
  ["퇴치반","손님이라고 해서 뭐든 용서되는 건 아니죠."],
  ["퇴치반","걱정 마세요. 저희가 처리하겠습니다."]
 ],
 ST_01_02:[
  ["잔돈 진상","네가 요즘 우리 애들을 두들겨 패고 다닌다는 녀석이냐?"],
  ["퇴치반","우리 애들? 진상들끼리 모임이라도 만들었나?"],
  ["잔돈 진상","손님이 왕이라는 것도 몰라?!"],
  ["퇴치반","왕이면 왕답게 행동했어야지."]
 ],
 ST_02_01:[
  ["카페 점주","편의점 진상들을 해결해 주셨다는 소문을 듣고 왔어요."],
  ["카페 점주","음료가 뜨겁다고 던지고, 차갑다고 던지고... 도저히 감당이 안 돼요."],
  ["퇴치반","이번에도 단체로 몰려오는 건가요?"],
  ["카페 점주","네. 이상하게도 다들 서로 아는 사이 같더라고요."],
  ["퇴치반","아무래도 우연은 아닌 것 같군요."],
  ["퇴치반","일단 그 녀석들부터 정리하겠습니다."]
 ],
 ST_02_02:[
  ["음료 진상","편의점에서 설치고 다니던 녀석이 너구나?"],
  ["퇴치반","역시 서로 아는 사이였군."],
  ["음료 진상","네가 아무리 방해해 봤자 소용없어! 우리 뒤에 누가 있는지 알아?!"],
  ["퇴치반","글쎄. 일단 넌 아닌 것 같은데?"],
  ["음료 진상","이 자식이!!"]
 ],
 ST_03_01:[
  ["마트 점주","제발 좀 도와주세요! 매장이 완전히 난장판입니다!"],
  ["마트 점주","시식 코너를 점령하고, 카트로 사람을 밀치고, 물건까지 훔쳐 가요!"],
  ["퇴치반","최근 다른 매장에서도 비슷한 신고가 들어왔습니다."],
  ["마트 점주","그 녀석들이 누군가의 지시를 받고 움직이는 것 같았어요."],
  ["퇴치반","지시라... 이제 슬슬 꼬리가 잡히는군요."],
  ["퇴치반","이번에는 확실하게 알아내겠습니다."]
 ],
 ST_03_02:[
  ["카트 진상","이 자식! 우릴 방해하고도 무사할 줄 알아?!"],
  ["퇴치반","대체 누가 너희한테 이런 짓을 시키는 거지?"],
  ["카트 진상","회장님이 이 사실을 알면 넌 끝장이야!"],
  ["퇴치반","회장님이라... 좋은 정보를 알려줘서 고맙군."],
  ["카트 진상","아차... 아니, 이 자식이!"]
 ],
 ST_04_01:[
  ["퇴치반","네, 진상퇴치반입니다."],
  ["상인회장","큰일 났습니다! 지금 상점가 전체가 습격당하고 있어요!"],
  ["상인회장","진상들이 떼로 몰려와서 가게마다 난동을 부리고 있습니다!"],
  ["상인회장","당신들 때문에 이렇게 된 거라면서...!"],
  ["퇴치반","우리를 끌어내려고 상인들을 공격하는 건가?"],
  ["퇴치반","당장 출동하겠습니다."]
 ],
 ST_04_02:[
  ["잔돈 진상","드디어 나타났군! 이번에는 제대로 갚아주마!"],
  ["퇴치반","나한테 볼일이 있으면 직접 찾아오지 그랬어?"],
  ["잔돈 진상","회장님을 방해한 대가가 얼마나 큰지 보여주지!"],
  ["퇴치반","그 잘난 회장이라는 녀석도 곧 만나러 가마."]
 ],
 ST_05_01:[
  ["퇴치반","드디어 녀석들의 거점을 찾아냈군."],
  ["퇴치반","지금까지 진상들에게 지시를 내린 사람은 이 호텔의 회장."],
  ["퇴치반","호텔 직원들까지 동원해서 조직적으로 난동을 일으키고 있었어."],
  ["퇴치반","이제 남은 건 직접 찾아가는 것뿐이군."],
  ["퇴치반","이번 의뢰로 전부 끝낸다."]
 ],
 ST_05_02:[
  ["총지배인","고객님, 이곳은 관계자 외 출입 금지 구역입니다."],
  ["퇴치반","회장이라는 사람을 만나러 왔는데."],
  ["총지배인","회장님께서는 아무나 만나지 않으십니다."],
  ["총지배인","직원 여러분, 고객님을 정중하게 모셔 나가세요."],
  ["퇴치반","말투만 정중하고 하는 짓은 똑같군."]
 ],
 ST_05_03:[
  ["???","훌륭하군. 여기까지 찾아올 줄은 몰랐어."],
  ["???","내 직원들을 전부 쓰러뜨리다니, 제법이야."],
  ["???","나를 만나고 싶다고 했나?"],
  ["???","회장실로 올라오게. 직접 상대해 주지."],
  ["퇴치반","안 그래도 찾아가려던 참이었어."]
 ],
 ST_05_04:[
  ["회장","어서 오게. 자네가 그 유명한 진상퇴치반인가?"],
  ["퇴치반","지금까지 벌어진 일들이 전부 네 짓이었나?"],
  ["회장","그렇지. 장사하는 녀석들은 손님 앞에서 한없이 약해지거든."],
  ["회장","아무리 무리한 요구를 해도 고개를 숙이고, 잘못한 게 없어도 사과하지."],
  ["회장","나는 그 약점을 이용했을 뿐이야."],
  ["퇴치반","그래서 멀쩡한 가게들을 망가뜨린 건가?"],
  ["회장","내 말을 듣는 가게만 살아남게 하는 거지. 결국 모든 상권은 내 것이 될 테니까."],
  ["회장","그런데 자네가 나타나서 내 계획을 망쳐 놓았어."],
  ["퇴치반","손님이라는 이유로 남을 함부로 대해도 된다고 생각하는 모양인데."],
  ["퇴치반","네가 틀렸다는 걸 지금부터 알려주지."],
  ["회장","건방진 녀석! 네놈부터 처리해 주마!"],
  ["퇴치반","진상퇴치반, 마지막 진상 퇴치를 시작합니다."]
 ],
 ST_05_05:[
  ["회장","내가... 고작 이런 녀석한테..."],
  ["회장","내가 누군지 알기나 해?!"],
  ["퇴치반","알지. 오늘 마지막으로 처리한 진상."],
  ["퇴치반","의뢰 완료."]
 ],
 ST_END:[
  ["퇴치반","덕분에 한동안은 조용하겠군."],
  ["퇴치반","오늘은 좀 쉴 수 있으려나..."],
  ["???","여보세요? 거기 진상퇴치반 맞죠?"],
  ["???","여기 진상 때문에 난리가 났어요!"],
  ["퇴치반","...역시 진상은 끝이 없군."],
  ["퇴치반","네, 지금 출동합니다."]
 ],
 combat:[
  "내가 직접 상대해 주는 것을 영광으로 알아라!",
  "감히 나를 이렇게까지 몰아붙여?!",
  "내가 누군지 알고 이러는 거냐!!",
  "내... 내가 누군데..."
 ]
};
const storyBox=$('story');
let story=null,captionUntil=0;
function caption(line){
 captionUntil=time+2.4;
 $('storyCaption').textContent=storyLines.combat[line];
 $('storyCaption').hidden=false;
}
function storyRing(){
 for(const delay of [0,.12,.38,.5]){
  tone(920,950,.11,.08,'sine',delay);
  tone(1170,1190,.11,.055,'sine',delay);
 }
}
function paintStory(){
 const {id,index}=story,ending=id==='end',office=ending||id.endsWith('_01')||id==='ST_END';
 const canvas=$('sceneArt'),g=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
 g.imageSmoothingEnabled=false;
 g.fillStyle='#101826';g.fillRect(0,0,w,h);
 const back=office?asset('storyOffice'):scenery;
 if(back)g.drawImage(back,0,0,w,h);
 g.fillStyle='#080e204d';g.fillRect(0,0,w,h);
 $('storyEnd').hidden=!ending;
 $('skipScene').hidden=$('dialogue').hidden=ending;
 if(ending)return;
 const [who,line]=storyLines[id][index],hero=who==='퇴치반';
 $('speaker').textContent=who;
 $('speaker').classList.toggle('other',!hero);
 $('line').textContent=line;
 if(id==='ST_05_03')return;
 function portrait(left,key,col,columns=3){
  const im=asset(key);
  if(!im)return;
  const sw=im.width/columns,sh=im.height;
  const scale=Math.min(365/sw,332/sh),width=Math.round(sw*scale),height=Math.round(sh*scale);
  g.save();
  if(hero!==left)g.filter='brightness(48%)';
  g.translate(left?226:929,464);
  g.drawImage(im,sw*col,0,sw,sh,-Math.round(width/2),-height,width,height);
  g.restore();
 }
 portrait(true,'storyCast',0);
 if(office){
  if(stage<=3&&id!=='ST_END')portrait(false,'storyOwners',stage-1);
 }else if(stage===5)portrait(false,'storyBosses',id==='ST_05_02'?1:2);
 else if(stage===3)portrait(false,'storyBosses',0);
 else if(stage===2)portrait(false,'storyDrink',0,1);
 else portrait(false,'storyCast',1);
}
function scene(id,done,fade=false){
 story={id,index:0,done};
 keys.clear();resetClock();
 if(!id.endsWith('_01')&&id!=='ST_END'&&id!=='end')drawBackground();
 paintStory();
 storyBox.classList.remove('fadeIn');
 if(!storyBox.open)storyBox.showModal();
 if(fade){void storyBox.offsetWidth;storyBox.classList.add('fadeIn')}
 if(id==='ST_04_01')storyRing();
 if(id==='ST_05_03'){tone(630,630,.32,.1,'sine');tone(860,860,.44,.1,'sine',.22)}
 syncMusic();
}
function advanceScene(skip){
 if(!story)return;
 const {id,done}=story;
 if(!skip&&id!=='end'&&++story.index<storyLines[id].length){
  if(id==='ST_END'&&story.index===2)storyRing();
  paintStory();return;
 }
 story=null;keys.clear();resetClock();
 done();
 if(!story){storyBox.close();syncMusic()}
}
if(!lab){
 storyBox.oncancel=e=>e.preventDefault();
 storyBox.onclick=e=>{
  if(story?.id==='end'&&e.target.tagName!=='BUTTON')return;
  advanceScene(e.target===$('skipScene'));
 };
}

function showTitle(visible){
 opening=visible;
 document.body.classList.toggle('opening',visible);
 document.title=visible?'진상퇴치반':'진상퇴치반 | '+storeLabel();
 document.querySelector('main').hidden=visible;
 $('intro').hidden=!visible;
 $('chapterMap').hidden=true;
 $('office').hidden=true;
 countdown=0;
 $('countdown').hidden=true;
}
function chooseStarter(){
 if(!opening)return;
 keys.clear();
 paused=false;
 showTitle(false);
 resetClock();
 showChoices([],true);
 draw();
}
function startCountdown(){
 keys.clear();
 paused=false;
 countdown=3000;
 $('countdown').textContent='3';
 $('countdown').hidden=false;
 resetClock();
}
const chapterPins=[
 ['편의점','convenience',25.8,20.6],
 ['카페','cafe',86,20.6],
 ['마트','mart',23,64],
 ['상점가','shopping_street',85,64],
 ['호텔','hotel',54.5,30]
];
// Add a chapter here only when its enemies and bosses ship.
const releasedChapters=new Set([1,2,3,4,5]);
const clearedChapters=new Set(Array.isArray(saved.cleared)?saved.cleared:[]);
for(let n=1;n<=chapterPins.length;n++){
 try{if(localStorage.getItem('block-consumer.clear.'+n)==='yes')clearedChapters.add(n)}catch{}
}
const originalEnd=$('chapterEnd')?.querySelector('p').textContent;
function showOffice(){
 keys.clear();
 $('intro').hidden=true;
 $('chapterMap').hidden=true;
 $('office').hidden=false;
 document.title='진상퇴치반 | 사무실';
 $('dispatch').focus({preventScroll:true});
}
function showMap(){
 $('office').hidden=true;
 keys.clear();
 $('intro').hidden=true;
 $('chapterMap').hidden=false;
 document.title='진상퇴치반 | 챕터 선택';
 $('markers').replaceChildren();
 chapterPins.forEach(([name,file,x,y],i)=>{
  const n=i+1,num=String(n).padStart(2,'0');
  const pin=document.createElement('button');
  pin.className='mapPin';pin.value=n;
  pin.style.left=x+'%';pin.style.top=y+'%';
  const image='url("assets/ui/chapter_map/chapter_'+num+'_'+file+'.png")';
  const available=releasedChapters.has(n)&&!!chapterRounds(n)?.length;
  const unlocked=chapterPins.slice(0,i).every((_,j)=>clearedChapters.has(j+1));
  pin.disabled=!available||!unlocked;
  if(pin.disabled)pin.title=available?'이전 챕터를 클리어하면 열립니다.':'준비 중입니다.';
  const badge=pin.disabled?'lock':clearedChapters.has(n)?'clear':'new';
  pin.setAttribute('aria-label','챕터 '+n+' '+name+(pin.disabled?' 잠김':''));
  pin.innerHTML='<b>Chapter'+n+'</b><span>'+name+'</span><i></i><img alt="" src="assets/ui/chapter_map/icon_'+badge+'.png">';
  pin.querySelector('i').style.backgroundImage=image;
  if(!pin.disabled)pin.onclick=()=>{selectStage(n);scene('ST_0'+n+'_01',chooseStarter)};
  $('markers').append(pin);
 });
 $('markers').firstElementChild.focus({preventScroll:true});
}
if(!lab){
 $('chapterEnd').onclose=()=>finish();
 $('startGame').onclick=showOffice;
 $('dispatch').onclick=showMap;
 $('supply').onclick=()=>showShop(true);
 $('mapBack').onclick=showOffice;
 $('officeBack').onclick=()=>{showTitle(true);$('startGame').focus()};

}
function reset(chapter=1){resetShop();loadoutDirty=true;selectStage(chapter);consumed.clear();if($('combos')?.open)$('combos').close();drops=[];xp=0;level=1;need=xpRequired(level);choosing=false;levels=lab?lab.loadout():{};supportLevels={};cooldowns={};projectiles=[];zones=[];$('choices').hidden=true;p={x:W/2,y:470,r:16,hp:maxHealth(),shield:0,shieldTimer:0,charge:0,inv:0,dir:'player'};enemies=[];flying=[];effects=[];shots=[];time=0;spawned=0;clearing=false;attack=0;kills=0;paused=false;ended=false;weapon='fist';bossSpawned=false;keys.clear();$('overlay').hidden=true;if(!lab)showTitle(true)}reset();
$('again').onclick=()=>{
 if(canShop()){showShop();return}
 const complete=!lab&&clearing,retry=!lab&&!clearing;
 reset(retry?stage:1);
 if(complete)showOffice();
 else if(retry)chooseStarter();
};
if(!lab){

 $('nextStage').onclick=enterNextStage;
}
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
function actorSize(type,elite=false){return elite||type==='boss'||type==='elite_enemy'?96:type==='cart'||type==='bell'?80:64}
function move(a,dx,dy){let x=clamp(a.x+dx,a.r,W-a.r),y=clamp(a.y+dy,playTop+actorSize(a.type,a.elite)-a.r,H-a.r);if(!blocked(x,a.y,a.r))a.x=x;if(!blocked(a.x,y,a.r))a.y=y}
// Separate live enemies without changing combat hitboxes.
const crowdGap=28,crowdStride=Math.ceil(W/crowdGap)+2;
const crowdCells=Array.from({length:crowdStride*(Math.ceil(H/crowdGap)+2)},()=>[]);
const occupiedCells=[];
function separateCrowd(dt){
 const gap=crowdGap,stride=crowdStride;
 for(const bucket of occupiedCells)bucket.length=0;
 occupiedCells.length=0;
 const strength=1-Math.pow(.8,dt*60);
 for(const e of enemies){
  if(e.dead||e.invulnerable||e.type==='boss'||((e.type==='cart'||e.type==='bell')&&e.phase==='attack'))continue;
  const cell=Math.floor(e.y/gap)*stride+Math.floor(e.x/gap);
  const mobile=e.phase==='move'&&!(e.stun>time);
  for(let row=-1;row<=1;row++)for(let col=-1;col<=1;col++){
   const nearby=crowdCells[cell+row*stride+col];
   if(!nearby?.length)continue;
   for(const other of nearby){
    const free=other.phase==='move'&&!(other.stun>time);
    if(!mobile&&!free)continue;
    const dx=e.x-other.x,dy=e.y-other.y;
    if(dx*dx+dy*dy>=gap*gap)continue;
    const d=Math.hypot(dx,dy);
    const push=(gap-d)*strength*(mobile && free ? 0.5 : 1);
    const x=d?dx/d*push:push,y=d?dy/d*push:0;
    if(mobile)move(e,x,y);
    if(free)move(other,-x,-y);
   }
  }
  const bucket=crowdCells[cell];
  if(!bucket.length)occupiedCells.push(bucket);
  bucket.push(e);
 }
}
function separateBoss(){
 const boss=enemies.find(e=>e.type==='boss'&&!e.dead);
 if(!boss)return;
 // Use sprite body bounds anchored at the feet. Only move the smaller actor.
 const size=actorSize(boss.type),bottom=boss.y+boss.r;
 for(const e of enemies){
  if(e.dead||e.invulnerable||e===boss||((e.type==='cart'||e.type==='bell')&&e.phase==='attack'))continue;
  const h=actorSize(e.type,e.elite),gap=(size+h)/2;
  const left=boss.x-gap,right=boss.x+gap,above=bottom-size-e.r,below=bottom+h-e.r;
  if(e.x<=left||e.x>=right||e.y<=above||e.y>=below)continue;
  // At a wall choose the closest exit still inside the playable area.
  let x=e.x,y=e.y,best=Infinity;
  if(left>=e.r){x=left;best=e.x-left}
  if(right<=W-e.r&&right-e.x<best){x=right;best=right-e.x}
  if(above>=playTop+h-e.r&&e.y-above<best){x=e.x;y=above;best=e.y-above}
  if(below<=H-e.r&&below-e.y<best){x=e.x;y=below}
  e.x=x;e.y=y;
 }
}
function normalEnemyType(seconds,roll=Math.random()){
 if(stage===5){
  if(hotelQueue[spawned])return hotelQueue[spawned];
  if(round===2)return ['enemy','coin','maid','bell','waiter'][Math.floor(roll*5)];
  return streetType(seconds,roll);
 }
 if(stage===4)return streetType(seconds,roll);
 if(stage===3)return martType(seconds,roll);
 if(stage===2)return cafeType(seconds,roll);
 if(!bossSpawned&&seconds<20)return 'enemy';
 const [first,second]=bossSpawned?store.adds:seconds<60?store.mid:store.late;
 return roll<first?'enemy':roll<second?'drunk':'coin';
}
function spawnEnemy(boss=false,variant,elite=false){
 const type=variant||(boss?'boss':normalEnemyType(time));
 const hotel=stage===5?hotelMoves[type]:null;
 const mart=stage===3||type==='thief'?martStats[type]:hotel,r=boss?(store.boss.r??25):elite?22:(mart?.r??15);
 const inset=Math.max(22,r),minY=playTop+actorSize(type,elite)-r;
 let x,y;
 if(boss&&finalRoom()){x=W/2;y=playTop+115}
 else for(let i=0;i<30;i++){
  const edge=Math.floor(Math.random()*3);
  x=edge===0?inset:edge===1?W-inset:inset+Math.random()*(W-2*inset);
  y=edge===2?H-inset:minY+Math.random()*(H-inset-minY);
  if(dist({x,y},p)>180)break;
  if(i===29)return false;
 }
 const leader=boss?(lab?storeRounds[1]:store).boss:null;
 const unit=boss?null:elite?store.eliteStats[isDrink(type)?'drink':type]:store[isDrink(type)?'drink':type];
 const hp=leader?.hp??unit[0];
 const rules=stages[stage-1];
 enemies.push({x,y,r,hp,max:hp,type,elite,baseSpeed:hotel?.speed,
  ...(leader?.kind==='chairman'?{tier:0,turn:0,unrewarded:true}:{}),
  defense:leader?.defense??unit?.[1]??rules.defense[type]??0,damageReduction:leader?.reduction??(boss?rules.bossReduction:0),
  damage:unit?.[2],leader:leader?.kind,spawnTime:time,summons:0,
  bossReinforcement:bossSpawned&&!boss,speed:leader?leader.speed:mart?mart.speed:stage===2||isDrink(type)?cafeSpec(type).speed:{enemy:80,drunk:48,coin:65,boss:65}[type],phase:"move",aim:0,nextThrow:boss?time+(stage===2?6:bossThrow.period):Infinity,normalThrows:0});return true}
const dropSizes={xp:16,gold:18,first_aid:30,magnet:30,energy_drink:30};
function dropLoot(e,rewardOnly=false){
 if(lab||e.unrewarded)return;
 if(e.elite||e.type==='elite_enemy'){
  drops.push({x:e.x,y:e.y,kind:'xp',amount:7.5},{x:e.x+(e.x>W-42?-22:22),y:e.y,kind:'gold',amount:10});
  if(!rewardOnly){
   const roll=Math.random(),kind=roll<.1?'first_aid':roll<.15?'magnet':roll<.25?'energy_drink':null;
   if(kind)drops.push({x:e.x,y:e.y>H-44?e.y-26:e.y+26,kind});
  }
  return;
 }
 if(!e.bossReinforcement){
  drops.push({x:e.x,y:e.y,kind:'xp'});
  const offset=e.x>W-42?-22:22;
  if(Math.random()<.30)drops.push({x:e.x+offset,y:e.y,kind:'gold',amount:e.type==='boss'?1:undefined});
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
 xp=Math.round((xp-need)*1000)/1000;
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
  playCue(d.kind);
  switch(d.kind){
   case 'xp': xp=Math.round((xp+(d.amount??store.xp)*multiplier('experience'))*1000)/1000;break;
   case 'gold': collectPay(d);break;
   case 'first_aid': p.hp=Math.min(maxHealth(),p.hp+maxHealth()*.2);break;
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
    if(!e.dead&&!e.invulnerable&&dist(z,e)<=z.r+e.r){
     if(!(e.slowUntil>time)||z.slow>=e.slow){
      e.slow=z.slow;
      e.slowUntil=until;
     }
    }
   }
  }
  if(z.t>1e-8&&z.kind==='lego'&&z.tick<=0){
   for(const e of enemies)if(!e.dead&&!e.invulnerable&&dist(z,e)<z.r+e.r)hit(e,z.damage);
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
const meleeWeapons=new Set(['fist','bat','frying_pan','hammer','fly_swatter','sonic_knuckle','mjolnir','aluminum_bat']);
const ultimate={damage:80,knockback:90,radius:CONFIG.weapons.bat.range*1.5,wind:.1,stop:.08,burst:.2};
// Keep the local MP3 on an HTML audio element so file:// playback works.
const regularMusic=new Audio('sounds/bgm.mp3'),bossMusic=new Audio('sounds/boss.mp3');
let bgm=regularMusic;
for(const track of [regularMusic,bossMusic]){
 track.loop=true;
 track.volume=0;
}
const soundOptions={master:80,music:60,sfx:70,mute:false};
const soundKey='block-consumer.audio.v1';
try{
 const saved=JSON.parse(localStorage.getItem(soundKey));
 for(const key of ['master','music','sfx']){
  if(Number.isFinite(saved?.[key]))soundOptions[key]=clamp(saved[key],0,100);
 }
 soundOptions.mute=saved?.mute===true;
}catch{}
let audioBus,effectGain,effectMix,unlocked=false,voices=0,musicMode='',fadeTimer;
const masterVolume=()=>soundOptions.mute?0:soundOptions.master/100;
function syncMusic(force=false){
 if(!unlocked)return;
 syncWarning();
 const mode=paused||document.hidden?'pause':story?'choice':opening?'title':choosing||$('combos').open?'choice':
  $('shop')?.open?'shop':ended||clearing?'result':bossSpawned?'boss':'battle';
 const next=bossSpawned&&!clearing&&!ended&&!opening?bossMusic:regularMusic;
 if(!force&&mode===musicMode&&next===bgm)return;
 musicMode=mode;
 clearInterval(fadeTimer);
 const level=masterVolume();
 warningAudio.volume=level*soundOptions.sfx/100;
 if(next!==bgm){
  bgm=next;
  if(bgm===bossMusic)bgm.currentTime=0;
 }
 const other=bgm===bossMusic?regularMusic:bossMusic;
 bgm.muted=other.muted=!level||!soundOptions.music;
 if(effectGain)effectGain.gain.setTargetAtTime(level*soundOptions.sfx/100,audioBus.currentTime,.01);
 if(mode==='pause'){bgm.pause();other.pause();bgm.volume=other.volume=0;return}
 const musicGain=.4;
 const target=level*soundOptions.music/100*musicGain*({choice:.33,shop:.55,title:.65,result:.25}[mode]??1);
 const initial=bgm.volume,from=other.volume,start=performance.now();
 if(bgm.paused)bgm.play().catch(()=>{});
 fadeTimer=setInterval(()=>{
  const u=Math.min(1,(performance.now()-start)/350);
  bgm.volume=clamp(initial+(target-initial)*u,0,1);
  other.volume=from*(1-u);
  if(u===1){other.pause();clearInterval(fadeTimer)}
 },25);
}
function enableSound(){
 if(!unlocked){unlocked=true;syncMusic(true)}
 else if(bgm.paused&&!paused&&!document.hidden&&!bgm.error)syncMusic(true);
 if(window.AudioContext&&!audioBus){
  try{
   audioBus=new AudioContext();
   effectGain=audioBus.createGain();
   effectGain.gain.value=masterVolume()*soundOptions.sfx/100;
   // Boost quiet cues and soft-limit overlapping peaks before the volume sliders.
   effectMix=audioBus.createWaveShaper();
   effectMix.curve=Float32Array.from({length:4097},(_,i)=>.9*Math.tanh(5*(i/2048-1)));
   effectMix.connect(effectGain).connect(audioBus.destination);
  }catch{audioBus=null}
 }
 if(audioBus?.state==='suspended')audioBus.resume().catch(()=>{});
}
function tone(hz,end,duration,volume,type='triangle',delay=0){
 if(!effectGain||audioBus.state==='closed'||!masterVolume()||!soundOptions.sfx||voices>=12)return;
 const osc=audioBus.createOscillator(),gain=audioBus.createGain(),t=audioBus.currentTime+delay;
 osc.type=type;
 osc.frequency.setValueAtTime(hz,t);
 osc.frequency.exponentialRampToValueAtTime(end,t+duration);
 gain.gain.setValueAtTime(.0001,t);
 gain.gain.linearRampToValueAtTime(volume,t+.004);
 gain.gain.exponentialRampToValueAtTime(volume*.45,t+duration*.32);
 gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
 osc.connect(gain).connect(effectMix);
 voices++;
 osc.onended=()=>{voices--;osc.disconnect();gain.disconnect()};
 osc.start(t);osc.stop(t+duration);
}
// A short crack over a falling drum hit, mixed once and reused across strikes.
let flightNoise;
function criticalFlight(){
 if(!masterVolume()||!soundOptions.sfx||voices>=12)return;
 if(!flightNoise){
  const rate=audioBus.sampleRate;
  flightNoise=audioBus.createBuffer(1,Math.ceil(rate*.45),rate);
  const data=flightNoise.getChannelData(0);
  for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
 }
 const source=audioBus.createBufferSource(),filter=audioBus.createBiquadFilter();
 const gain=audioBus.createGain(),t=audioBus.currentTime;
 source.buffer=flightNoise;
 filter.type='bandpass';
 filter.Q.value=.85;
 filter.frequency.setValueAtTime(1800,t);
 filter.frequency.exponentialRampToValueAtTime(290,t+.4);
 gain.gain.setValueAtTime(0,t);
 gain.gain.linearRampToValueAtTime(.23,t+.085);
 gain.gain.exponentialRampToValueAtTime(.001,t+.42);
 source.connect(filter).connect(gain).connect(effectMix);
 voices++;
 source.onended=()=>{voices--;source.disconnect();filter.disconnect();gain.disconnect()};
 source.start(t);
}
let criticalBuffer;
function criticalImpact(){
 if(!masterVolume()||!soundOptions.sfx||voices>=12)return;
 if(!criticalBuffer){
  const rate=audioBus.sampleRate;
  criticalBuffer=audioBus.createBuffer(1,Math.ceil(rate*.27),rate);
  const data=criticalBuffer.getChannelData(0);
  let low=0,mid=0;
  for(let i=0;i<data.length;i++){
   const t=i/rate,noise=Math.random()*2-1;
   mid+=.35*(noise-mid);
   low+=.08*(noise-low);
   const phase=2*Math.PI*(62*t+3.8*(1-Math.exp(-65*t)));
   const thump=.18*Math.sin(phase)*Math.exp(-20*t);
   const crack=.42*(mid-low)*Math.exp(-65*t);
   const crunch=.36*low*Math.exp(-24*t);
   data[i]=(thump+crack+crunch)*Math.min(1,t*1200,(data.length-i)/200);
  }
 }
 const source=audioBus.createBufferSource();
 source.buffer=criticalBuffer;
 source.playbackRate.value=.94+Math.random()*.12;
 source.connect(effectMix);
 voices++;
 source.onended=()=>{voices--;source.disconnect()};
 source.start();
}
// Per-cue cooldown (ms), loudness, waveform, notes or frequency sweeps.
const cues={
 click:[55,.07,'triangle',510],
 select:[70,.12,'triangle',523,784],
 reroll:[100,.1,'triangle',659,494,740],
 purchase:[90,.12,'triangle',784,988,1319],
 hit:[85,.10,'triangle',[240,60]],
 crit:[140],
 flight:[150],
 defeat:[140,.075,'triangle',[330,80]],
 hurt:[140,.09,'sawtooth',[230,70],[155,50]],
 shield:[130,.09,'sine',880,1175],
 xp:[100,.055,'sine',[840,1210]],
 gold:[120,.07,'triangle',988,1319],
 first_aid:[160,.1,'sine',523,659,784],
 magnet:[170,.09,'triangle',[280,1200]],
 energy_drink:[150,.09,'triangle',440,880,1320],
 level:[200,.15,'triangle',523,659,784,1047],
 combo:[250,.14,'triangle',392,523,659,784,1047,1319],
 clear:[400,.16,'triangle',523,659,784,1047,784,1047],
 over:[400,.15,'triangle',392,330,294,196]
};
const cueTimes=new Map();
// The fourth pulse starts near 2.15s. Keep the original cadence and leave a short gap before the boss.
const warningEnd=2.1;
const warningAudio=new Audio('sounds/warning.mp3#t=0,'+warningEnd);
warningAudio.preload='auto';
let warningActive=false;
function syncWarning(){
 const elapsed=time-stageDuration();
 const active=!lab&&!bossSpawned&&!ended&&elapsed>=0&&elapsed<warningEnd;
 if(!active||!playing()){
  if(warningActive)warningAudio.pause();
  warningActive=false;
  return;
 }
 if(!warningActive){
  warningActive=true;
  warningAudio.currentTime=elapsed;
  warningAudio.play().catch(()=>{});
 }
}
function playCue(name){
 const cue=cues[name];
 if(!cue||!effectGain||document.hidden)return;
 const now=performance.now();
 if(now<(cueTimes.get(name)||0))return;
 cueTimes.set(name,now+cue[0]);
 if(name==='crit')return criticalImpact();
 if(name==='flight')return criticalFlight();
 const important=['level','clear','over','combo'].includes(name);
 if(!important&&voices>=6)return;
 const beat=important?.12:.065;
 for(let i=3;i<cue.length;i++){
  const note=cue[i], [a,b]=Array.isArray(note)?note:[note,note];
  tone(a,b,beat*1.9,cue[1],cue[2],(i-3)*beat);
 }
}
function startUltimate(){
 if(p.stunnedUntil>time||p.cast||p.charge<100)return;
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
   if(e.dead||e.invulnerable||dist(e,cast)>ultimate.radius)continue;
   hit(e,ultimatePower(),'ultimate');
   if(canDisplaceOrStun(e)&&!e.critImmune){
    const a=Math.atan2(e.y-cast.y,e.x-cast.x);
    interruptChannel(e);
    move(e,ultimate.knockback*Math.cos(a),ultimate.knockback*Math.sin(a));
   }
  }
  enemies=enemies.filter(e=>!e.dead);
  separateBoss();
 }
 if(cast.age<ultimate.wind+ultimate.stop)return true;
 if(cast.age>=ultimate.wind+ultimate.stop+ultimate.burst)p.cast=null;
 return false;
}

function criticalCollisionDamage(enemy){
 return enemy.max*collisionRate();
}
// Apply the damage floor before percentage reduction, once per hit or tick.
const bypassDefense=new Set(['reflection','collision','ultimate','ultimateCollision']);
const minimumDamageRatio=.2;
function enemyDamage(e,damage,source,crit=false){
 if(e.invulnerable)return 0;
 const raw=damage*(crit?CONFIG.critMultiplier+bonus('crit_damage')/100:1);
 const afterDefense=bypassDefense.has(source)?raw:Math.max(raw-e.defense,raw*minimumDamageRatio);
 return afterDefense*(1-e.damageReduction);
}
function hit(e,damage,source){
 if(e.dead)return;
 const direct=source==='ultimate';
 const fromUltimate=direct||source==='ultimateCollision';
 const crit=meleeWeapons.has(source)&&!e.critImmune&&Math.random()<critChance();
 const dealt=enemyDamage(e,damage,source,crit);
 if(dealt<=0)return;
 e.hp-=dealt;
 playCue(crit?'crit':e.hp<=1e-9?'defeat':'hit');
 effects.push({x:e.x,y:e.y,t:.35,text:crit?'CRITICAL!':String(Math.round(dealt)),color:crit?'#ffb329':'#fff'});
 if(e.hp>1e-9)return;
 e.dead=true;kills++;recordDefeat(e);
 if(!fromUltimate&&!e.unrewarded)p.charge=Math.min(100,Math.round((p.charge+multiplier('charge')+supportValue('battery'))*100)/100);
 if(e.type==='boss'){clearStage(e);return}
 dropLoot(e);
 if(crit||(direct&&!e.critImmune)){
  if(crit)playCue('flight');
  const a=Math.atan2(e.y-p.y,e.x-p.x);
  flying.push({...e,vx:Math.cos(a)*540,vy:Math.sin(a)*540,t:direct?.5:.65*multiplier('knockback'),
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

function canDisplaceOrStun(e){return !e.dead&&!e.invulnerable&&e.type!=='boss'}
function stun(e,n){if(canDisplaceOrStun(e)&&(e.immune||0)<=time){interruptChannel(e);e.stun=time+n;e.immune=time+n+1}}
function hurt(n){
 if(lab?.invincible())return;
 if(p.inv>0)return;
 applyDamage(n);
 p.inv=.65;
 return true;
}
function applyDamage(n){
 const lidLevel=levels.reflect_top?5:(supportLevels.pot_lid||0);
 n=Math.max(1,n-bonus('defense'))*(1-bonus('protection')/100)*(1-lidLevel*supports.pot_lid.reduction/100);
 const absorbed=Math.min(p.shield,n);
 p.feedback={at:time,absorbed,loss:Math.min(p.hp,n-absorbed)};
 playCue(n>absorbed?'hurt':'shield');
 p.shield-=absorbed;
 p.hp=Math.max(0,p.hp-(n-absorbed));
}
function formatTime(seconds){
 const t=Math.floor(seconds);
 return Math.floor(t/60)+':'+String(t%60).padStart(2,'0');
}
function finish(){
 activeItems.clear();p.hp=Math.min(p.hp,maxHealth());
 playCue(clearing?'clear':'over');
 ended=true;choosing=false;keys.clear();
 $('choices').hidden=true;
 $('overlay').hidden=false;
 $('result').textContent=clearing?(round===chapterRounds(stage).length?'챕터 '+stage+' 클리어':'스테이지 클리어'):'게임 오버';
 if(lab)return;
 if(pointBonus)$('result').textContent+=' · 복지 포인트 +'+pointBonus;
 $('overlay').classList.toggle('lost',!clearing);
 $('resultStage').textContent=storeLabel();
 $('resultStats').innerHTML=[
  ['전투 시간',formatTime(time),'누적 '+formatTime(previousTime+time)],
  ['적 제압',(kills-stageKills)+'명','누적 '+kills+'명'],
  ['획득 성과금','+'+(gold-stageGold),(clearBonus?'보상 +'+clearBonus+' 포함 · ':'')+'보유 '+gold]
 ].map(([title,value,total])=>'<div><dt>'+title+'</dt><dd>'+value+'</dd><dd>'+total+'</dd></div>').join('');
 $('resultLevel').textContent='Lv.'+level+'   ·   HP '+Math.min(Math.ceil(p.hp),maxHealth())+' / '+maxHealth();
 $('resultItems').innerHTML=Object.entries({...levels,...supportLevels}).map(([k,lv])=>{
  const name=(supports[k]||CONFIG.weapons[k]).name;
  return '<li title="'+name+'"><img src="'+icons+k+'.png" alt="'+name+'"><b>'+(combos[k]?'★':lv)+'</b></li>';
 }).join('');
 $('again').textContent=canShop()?'아이템 상점':clearing?'확인':'다시 도전';
 $('again').focus({preventScroll:true});
}
function clearStage(boss){
 if(finalRoom())caption(3);
 volley=null;spills=[];
 clearing=true;

 dropLoot(boss,true);
 for(const enemy of enemies){
  if(enemy.dead)continue;
  enemy.dead=true;
  enemy.hp=0;
  kills++;recordDefeat(enemy);
  dropLoot(enemy,true);
 }
 pullRewards();
 shots=[];
}
function stageDuration(){return CONFIG.duration}
const bossDelay=3;
function spawnTarget(count,seconds){
 const progress=Math.min(1,seconds/stageDuration());
 return Math.ceil(count*progress*(1-CONFIG.spawnRamp*(1-progress)));
}
function updateSpawns(dt=0){
 const count=store.count;
 if(lab)return lab.populate();
 if(finalRoom())return finalSupplies(dt);
 while(store.elites&&time+1e-9>=store.elites[eliteIndex]){
  if(!spawnEnemy(false,stage>=4?eliteOrder[eliteIndex]:'elite_enemy',stage>=4))return;
  eliteIndex++;
 }
 // Integrate a linear spawn rate while preserving the total at progress 1.
 const target=spawnTarget(count,time);
 while(spawned<target){
  if(!spawnEnemy())break;
  spawned++;
 }
 const elapsed=time-stageDuration();
 if(elapsed<0)return;
 if(elapsed<bossDelay)return;
 if(!bossSpawned){
  bossSpawned=spawnEnemy(true);
  if(bossSpawned&&round===3){
   scene('ST_0'+stage+'_02',()=>{});
   return;
  }
 }
 if(!bossSpawned)return;
 if(stage===1||stage>=4){
  if(enemies.some(e=>e.type==='boss'&&e.pattern==='summon'))return;
  bossClock+=dt;
 }
 const rate=store.rate;
 const extra=Math.floor((stage===1||stage>=4?bossClock:elapsed-bossDelay)*rate);
 if(spawned<count+extra&&enemies.length<100&&spawnEnemy())spawned++;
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
  const burst=e.normalThrows===2;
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
   e.normalThrows=attack.burst?0:e.normalThrows+1;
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
function reinforcementWhistle(){
 if(!effectGain||audioBus.state==='closed'||document.hidden||!masterVolume()||!soundOptions.sfx)return;
 // Two detuned tones give the whistle a flutter. Short call, then long call.
 for(const [delay,length] of [[0,.14],[.21,.32]]){
  const t=audioBus.currentTime+delay;
  const gain=audioBus.createGain();
  gain.gain.setValueAtTime(0,t);
  gain.gain.linearRampToValueAtTime(.038,t+.012);
  gain.gain.linearRampToValueAtTime(.029,t+length-.035);
  gain.gain.linearRampToValueAtTime(0,t+length);
  gain.connect(effectMix);
  for(const hz of [2190,2228]){
   const osc=audioBus.createOscillator();
   osc.frequency.setValueAtTime(hz*.83,t);
   osc.frequency.exponentialRampToValueAtTime(hz,t+.025);
   osc.frequency.linearRampToValueAtTime(hz*1.02,t+length-.04);
   osc.frequency.linearRampToValueAtTime(hz*.9,t+length);
   osc.connect(gain);
   osc.start(t);osc.stop(t+length);
  }
 }
}
const storePatterns={
 melee:{range:110,arc:120,fullDamageRatio:.5,wind:.55,active:.2,recovery:1.5,damage:18},
 shout:{range:180,arc:120,wind:1,active:.3,recovery:1,damage:22},
 toss:{range:250,wind:.8,active:.2,recovery:1.5,damage:20},
 spray:{wind:1,active:0,recovery:1,damage:18},
 summon:{wind:1.5,active:0,recovery:1}
};
function callReinforcements(e){
 const wave=stage>=4
  ?[['enemy',4+2*e.summons],['drunk',2+2*e.summons],['coin',2+2*e.summons],['drink',2+2*e.summons],['thief',2]]
  :[['enemy',4],['drunk',2]];
 e.summons++;
 for(const [type,count] of wave){
  for(let j=0;j<count;j++){
   if(spawnEnemy(false,type==='drink'?randomDrink():type))enemies.at(-1).unrewarded=true;
  }
 }
}
const ragePatterns={
 melee:{range:75,arc:120,wind:1,active:.2,recovery:1.5,damage:18},
 shout:{...storePatterns.shout,wind:1.2},
 fire:{wind:1.2,active:.2,recovery:1.5,damage:20}
};
const streetPatterns={
 ...storePatterns,melee:{...storePatterns.melee,damage:25},shout:{...ragePatterns.shout,damage:30},
 fire:{...ragePatterns.fire,range:300,damage:25},toss:{...storePatterns.toss,damage:30},
 spray:{...storePatterns.spray,damage:25}
};
function updateStoreLeader(e,dt,d,angle){
 const rage=e.leader==='rage',shouter=rage||e.leader==='enemy';
 const patterns=stage>=4?streetPatterns:rage?ragePatterns:storePatterns;
 if(e.phase==='move'){
  e.aim=angle;
  const age=time-e.spawnTime;
  if(stage===4&&shouter){
   if(d>patterns.fire.range)return followMartTarget(e,angle,d,dt,e.speed);
   e.pattern=d<=patterns.melee.range?'melee':d<=patterns.shout.range?'shout':'fire';
  }else if(rage&&age+1e-9>=(e.nextFire??5)){
   e.pattern='fire';e.nextFire=age+8;
  }else if(!shouter&&e.hp<=e.max*[.7,.3][e.summons]){
   e.pattern='summon';
   reinforcementWhistle();
  }
  else if(age+1e-9>=(e.nextSpecial??(shouter?5:6))){
   e.pattern=shouter?'shout':'spray';
   e.nextSpecial=age+(rage?7:shouter?6.5:8);
  }else{
   const basic=shouter?'melee':'toss';
   if(d>patterns[basic].range){
    const step=e.speed*dt*(time<e.slowUntil?1-e.slow:1);
    move(e,Math.cos(angle)*step,Math.sin(angle)*step);
    return;
   }
   e.pattern=basic;
  }
  e.phase='windUp';e.elapsed=0;e.struck=false;
  return;
 }
 const spec=patterns[e.pattern];
 e.elapsed+=dt;
 const t=e.elapsed+1e-9-spec.wind;
 if(t<0)return;
 if(!e.struck){
  if(e.pattern==='fire'){
   for(const offset of [-1,0,1]){
    const a=e.aim+offset*Math.PI/9;
    shots.push({kind:'fire',x:e.x,y:e.y,vx:200*Math.cos(a),vy:200*Math.sin(a),r:12,t:3,age:0,damage:spec.damage});
   }
   e.struck=true;
  }else if(shouter){
   const facing=d?Math.cos(angle-e.aim):1;
   if(t<spec.active&&d<=spec.range&&facing>=Math.cos(spec.arc*Math.PI/360)){
    const distant=spec.fullDamageRatio&&d>spec.range*spec.fullDamageRatio;
    hurt(distant?spec.damage*.7:spec.damage);e.struck=true;
   }
  }else{
   if(e.pattern==='summon')callReinforcements(e);
   else{
    const spray=e.pattern==='spray',speed=spray?220:260;
    for(let i=0;i<(spray?12:3);i++){
     const a=e.aim+(spray?i*Math.PI/6:(i-1)*Math.PI/12);
     shots.push({kind:'bossCoin',x:e.x,y:e.y,vx:Math.cos(a)*speed,vy:Math.sin(a)*speed,
      damage:spec.damage,r:6,age:0,t:3});
    }
   }
   e.struck=true;
  }
 }
 if(t>=spec.active+spec.recovery){e.phase='move';e.pattern=null}
 else e.phase=t<spec.active?'attack':'recovery';
}
let shoutWave;
function drawShout(e){
 const source=asset('blue_wave');
 if(!source)return;
 if(!shoutWave){
  shoutWave=document.createElement('canvas');
  shoutWave.width=source.width;shoutWave.height=source.height;
  const brush=shoutWave.getContext('2d');
  brush.filter='url(#enemyWaveTint)';
  brush.drawImage(source,0,0);
 }
 const spec=stage===4?streetPatterns.shout:e.leader==='rage'?ragePatterns.shout:storePatterns.shout,casting=e.phase==='windUp';
 const t=clamp(casting?e.elapsed/spec.wind:(e.elapsed-spec.wind)/spec.active,0,1);
 const radius=spec.range*(casting?.65+.24*t:.89+.11*Math.min(1,t*3));
 ctx.translate(e.x,e.y);ctx.rotate(e.aim);
 ctx.globalAlpha=casting?.28+.46*t:Math.min(1,(1-t)*3);
 ctx.imageSmoothingEnabled=false;
 ctx.drawImage(shoutWave,0,7,292,282,0,-radius*.87,radius,radius*1.74);
}
function drawStoreWarning(){
 const e=enemies.find(e=>e.pattern==='shout'&&!e.dead&&(e.phase==='windUp'||e.phase==='attack'));
 if(!e)return;
 ctx.save();
 drawShout(e);
 ctx.restore();
}
const isElectric=e=>e.type==='electric'||e.leader==='electric';
const spinSpec={wind:.8,active:4,recovery:1.5,range:110,damage:6,attackSpeed:70};
const crossWind=.5,crossPulse=crossWind+.3;
const crossLength=300,crossWidth=50;
function updateCross(e,dt){
 if(e.pattern!=='cross'){
  if(e.phase!=='move'||time+1e-9<(e.nextCross??e.spawnTime+5))return false;
  e.nextCross=time+5;
  e.pattern='cross';e.elapsed=0;e.lastPulse=-1;
 }
 e.elapsed+=dt;
 const t=e.elapsed+1e-9;
 if(t>=2*crossPulse+1){e.pattern=null;e.phase='move';return true}
 if(t>=2*crossPulse){e.phase='recovery';return true}
 const pulse=Math.floor(t/crossPulse);
 e.crossAngle=pulse*Math.PI/4;
 e.phase=t-pulse*crossPulse<crossWind?'windUp':'attack';
 if(e.phase==='attack'&&e.lastPulse!==pulse){
  const dx=p.x-e.x,dy=p.y-e.y,c=Math.cos(e.crossAngle),s=Math.sin(e.crossAngle);
  const x=Math.abs(dx*c+dy*s),y=Math.abs(dy*c-dx*s);
  if(Math.max(x,y)<=crossLength&&Math.min(x,y)<=crossWidth/2&&hurt(22))e.lastPulse=pulse;
 }
 return true;
}
function drawCross(e){
 const active=e.phase==='attack';
 ctx.save();ctx.translate(e.x,e.y);ctx.rotate(e.crossAngle);
 for(let i=0;i<2;i++){
  ctx.rotate(Math.PI/2);
  ctx.fillStyle=active?'#7aeaffbb':'#ff393948';
  ctx.strokeStyle=active?'#f0ffff':'#ff8f72';ctx.lineWidth=2;
  ctx.fillRect(-crossLength,-crossWidth/2,crossLength*2,crossWidth);
  ctx.strokeRect(-crossLength,-crossWidth/2,crossLength*2,crossWidth);
  if(active){
   ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(-crossLength,0);
   for(let x=-crossLength+15;x<=crossLength;x+=15)ctx.lineTo(x,Math.sin(x*1.6+time*40)*12);
   ctx.stroke();
  }
 }
 ctx.restore();
}
// 5-4 · 회장실. All attack telegraphs use the same geometry as the hit tests.
const finalMoves={
 cane:{wind:.6,active:.2,recovery:1,damage:35,range:100,arc:150},
 pulse:{wind:.8,active:0,recovery:1.2,damage:30,range:350,width:120,speed:250,life:2},
 rush:{wind:.5,active:.5,recovery:1.5,damage:35,width:60,speed:500},
 blast:{wind:1,active:.2,recovery:1.5,damage:40,range:65},
 nova:{wind:1.2,active:.3,recovery:2,damage:45,range:180}
};
const finalCycles=[['cane','pulse'],['rush','cane','blast','pulse'],['nova','rush','blast','cane','pulse']];
function finalSupplies(dt){
 p.charge=Math.min(100,p.charge+dt*(1+supportValue('battery'))*multiplier('charge'));
 if(p.charge>100-1e-8)p.charge=100;
 while(time+1e-9>=(spawned+1)*50){
  spawned++;
  drops.push({kind:Math.random()<.7?'first_aid':'energy_drink',x:35+Math.random()*(W-70),
   y:playTop+65+Math.random()*(H-playTop-100)});
 }
}
function blastSites(){
 const points=[{x:p.x,y:p.y}];
 // Keep one player-targeted blast and four separated zones, with room to dodge.
 const candidates=[];
 for(let x=90;x<W-65;x+=160)for(let y=playTop+85;y<H-65;y+=150){
  const spot={x:x+Math.random()*24-12,y:y+Math.random()*16-8};
  if(dist(spot,p)>155)candidates.push(spot);
 }
 while(points.length<5)points.push(candidates.splice(Math.floor(Math.random()*candidates.length),1)[0]);
 return points;
}
function armFinal(e,key,angle){
 e.pattern=key;e.aim=angle;e.elapsed=0;e.struck=false;e.phase='windUp';
 if(key==='blast')e.sites=blastSites();
}
function finalBoss(e,dt,d,angle){
 const tier=e.hp<=e.max*.3?2:e.hp<=e.max*.7?1:0;
 if(tier!==e.tier){
  caption(tier);
  e.tier=tier;e.speed=[80,95,110][tier];e.turn=0;e.pursuit=0;
  e.phase='transition';e.elapsed=0;e.pattern=null;
 }
 if(e.phase==='transition'){
  e.elapsed+=dt;
  if(e.elapsed+1e-9>=1.5)e.phase='move';
  return;
 }
 if(e.phase==='move'){
  const cycle=finalCycles[tier];
  let key=cycle[e.turn%cycle.length];
  if(key==='cane'&&d>finalMoves.cane.range){
   e.pursuit=(e.pursuit||0)+dt;
   if(e.pursuit<1.5)return followMartTarget(e,angle,d,dt,e.speed);
   key='pulse';
  }
  if(key==='pulse'&&d>finalMoves.pulse.range)return followMartTarget(e,angle,d,dt,e.speed);
  if(key==='nova'&&d>finalMoves.nova.range){
   e.pursuit=(e.pursuit||0)+dt;
   if(e.pursuit<1.2)return followMartTarget(e,angle,d,dt,e.speed);
   key='blast';
  }
  e.pursuit=0;e.turn++;e.rushes=0;armFinal(e,key,angle);
 }
 const k=e.pattern,s=finalMoves[k],dx=Math.cos(e.aim),dy=Math.sin(e.aim);
 e.elapsed+=dt;
 const t=e.elapsed-s.wind+1e-9;
 if(t<0)return;
 if(k==='pulse'&&!e.struck){
  shots.push({kind:'canePulse',x:e.x,y:e.y,angle:e.aim,vx:dx*s.speed,vy:dy*s.speed,t:s.life,age:0,damage:s.damage});
  e.struck=true;
 }
 if(t<s.active||(k==='rush'&&t-dt<s.active-1e-9)){
  e.phase='attack';
  let touches=false;
  if(k==='rush'){
   const step=s.speed*(Math.min(t,s.active)-Math.max(0,t-dt));
   const x=p.x-e.x,y=p.y-e.y,along=x*dx+y*dy;
   touches=along>=-p.r&&along<=step+p.r&&Math.abs(x*dy-y*dx)<=s.width/2+p.r;
   move(e,dx*step,dy*step);
  }else if(k==='blast')touches=e.sites.some(point=>dist(point,p)<=s.range);
  else touches=d<=s.range&&(k==='nova'||Math.cos(angle-e.aim)>=Math.cos(s.arc*Math.PI/360));
  if(touches&&!e.struck){hurt(s.damage);e.struck=true}
  if(t<s.active)return;
 }
 if(k==='rush'&&e.rushes<2){
  e.rushes++;armFinal(e,k,Math.atan2(p.y-e.y,p.x-e.x));return;
 }
 e.phase=t>=s.active+s.recovery*(1-tier*.1)?'move':'recovery';
}
function drawFinalWarning(e){
 if(!e||e.dead)return;
 const s=finalMoves[e.pattern],active=e.phase==='attack';
 ctx.save();ctx.beginPath();ctx.rect(0,playTop,W,H-playTop);ctx.clip();
 if(e.phase==='transition'){
  for(let i=0;i<3;i++){
   ctx.strokeStyle='#ffd764';ctx.lineWidth=3;ctx.beginPath();
   ctx.arc(e.x,e.y,((e.elapsed*2+i/3)%1)*96,0,2*Math.PI);ctx.stroke();
  }
 }else if(s&&(active||e.phase==='windUp')){
  const u=Math.min(1,e.elapsed/s.wind);
  ctx.strokeStyle=active?'#fff1a0':'#ff795a';ctx.lineWidth=3;
  ctx.fillStyle=active?'#ff582f99':'rgba(255,47,55,'+(.14+.24*u)+')';
  if(s.width){
   ctx.translate(e.x,e.y);ctx.rotate(e.aim);
   const length=s.speed*(s.life||s.active);
   ctx.fillRect(0,-s.width/2,length,s.width);ctx.strokeRect(0,-s.width/2,length,s.width);
   ctx.fillStyle='#ffbd63';ctx.fillRect(0,-2,length*u,4);
  }else for(const spot of e.pattern==='blast'?e.sites:[e]){
   const half=s.arc?s.arc*Math.PI/360:Math.PI;
   ctx.beginPath();
   if(s.arc)ctx.moveTo(spot.x,spot.y);
   ctx.arc(spot.x,spot.y,s.range,e.aim-half,e.aim+half);ctx.closePath();ctx.fill();ctx.stroke();
   ctx.beginPath();ctx.arc(spot.x,spot.y,s.range*(active?.65:u),e.aim-half,e.aim+half);ctx.stroke();
   if(active&&e.pattern==='blast'){
    ctx.fillStyle='#ffe58d';
    for(let i=0;i<12;i++)ctx.fillRect(spot.x+Math.cos(i*2.4)*i*4,spot.y-i*8,6,12);
    ctx.fillStyle='#ff582f99';
   }
  }
 }
 ctx.restore();
}
function drawCanePulse(s){
 ctx.save();ctx.translate(s.x,s.y);ctx.rotate(s.angle);
 const half=finalMoves.pulse.width/2;
 for(let i=0;i<3;i++){
  ctx.strokeStyle=['#b4244f','#ff6336','#fff0a8'][i];ctx.lineWidth=9-2*i;
  ctx.beginPath();ctx.moveTo(-18-i*8,-half);ctx.lineTo(5-i*8,0);ctx.lineTo(-18-i*8,half);ctx.stroke();
 }
 ctx.restore();
}
function updateEnemy(e,dt){
 if(e.dead||e.stun>time)return;
 const d=dist(e,p),angle=Math.atan2(p.y-e.y,p.x-e.x);
 if(e.leader==='chairman')return finalBoss(e,dt,d,angle);
 if(e.leader==='captain'||e.leader==='director')return hotelBoss(e,dt,d,angle);
 if(e.type==='bell')return updateCart(e,martStats.cart,dt,d,angle);
 if(e.type==='maid'&&e.phase==='move')e.spray=d>70;
 const martActor=stage===3||e.type==='thief'||e.leader==='thief';
 let spec=enemyAttacks[e.type];
 if(martActor){
  spec=martSpec(e);
  if(martAction(e,spec,dt,d,angle))return;
 }else if(stage===2)spec=e.leader==='electric'?spinSpec:cafeSpec(e.type);
 else if(isDrink(e.type))spec=cafeStats.drink;
 else if(hotelMoves[e.type])spec=e.spray?hotelMoves.spray:hotelMoves[e.type];
 if(e.elite&&e.type==='drunk'){
  if(e.phase==='move')e.throwBottle=d>=180&&d<=300;
  if(e.throwBottle)spec=eliteThrow;
 }
 if(e.type==='boss'){
  if(['rage','enemy','coin'].includes(e.leader))return updateStoreLeader(e,dt,d,angle);
  if(stage===1)updateBossThrows(e,angle);
  else if(e.leader==='electric'){if(updateCross(e,dt))return}
  else{
   if(e.specialUntil>time)return;
   if(e.phase==='move'&&time+1e-9>=e.nextThrow){startVolley(e);return}
  }
 }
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
  e.struck=false;e.ticks=0;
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
 if(isElectric(e)){
  e.aim=angle;
  const speed=(spec.attackSpeed??e.speed*spec.attackSpeedRatio)*(time<e.slowUntil?1-e.slow:1);
  const step=Math.min(speed*dt,Math.max(0,d-e.r-p.r));
  move(e,Math.cos(angle)*step,Math.sin(angle)*step);
  if(t>=spec.wind+e.ticks*.5){
   e.ticks++;
   if(dist(e,p)<=spec.range)applyDamage(e.damage??spec.damage);
  }
  return;
 }
 if(spec.shot){hotelShot(e,spec.shot,e.damage);e.struck=true;return}
 if(e.throwBottle){
  shots.push({kind:'eliteBottle',x:e.x,y:e.y,vx:280*Math.cos(e.aim),vy:280*Math.sin(e.aim),damage:e.damage,r:9,t:2,age:0});
  e.struck=true;return;
 }
 if(isDrink(e.type)||e.leader==='drink'){
  fireCafeShot(e,spec);e.struck=true;return;
 }
 if(e.type==='coin'){
  for(const offset of [-.22,0,.22]){
   const a=e.aim+offset;
   shots.push({x:e.x,y:e.y,vx:Math.cos(a)*220,vy:Math.sin(a)*220,t:2,damage:e.damage,r:5,age:0});
  }
  e.struck=true;
 }else if(d<=spec.range&&(!d||Math.cos(angle-e.aim)>=Math.cos(spec.arc*Math.PI/360))){
  hotelHit(e.spray?store.spray:e.damage??spec.damage,spec.stun);
  e.struck=true;
 }
}
const poseColumn={move:0,windUp:1,attack:2,recovery:3};
// Atlas frame boundaries in a normalized 320 × 320 grid.
const hotelFrames={
 maid:['service',0,107,95,202],bell:['service',107,210,94,198],waiter:['service',210,320,89,199],
 front:['staff',0,107,107,213],guard:['staff',107,207,95,199],chef:['staff',207,320,100,201],
 manager:['leaders',0,107,103,208],captain:['leaders',107,210,93,198],director:['leaders',210,320,92,198]
};
function drawHotelActor(e,size,frame){
 const [id,top,bottom,a,b]=frame,im=asset('hotel_'+id);
 if(!im)return disc(e.x,e.y,e.r,'#a85c44','#342036');
 const col=e.phase==='windUp'?1:e.phase==='attack'?2:0;
 const x=[0,a,b,320],w=x[col+1]-x[col],h=bottom-top;
 ctx.save();ctx.translate(Math.round(e.x),Math.round(e.y+e.r));
 if(Math.cos(e.aim)<0)ctx.scale(-1,1);
 const width=Math.round(size*w/h);
 ctx.drawImage(im,x[col]*im.width/320,top*im.height/320,w*im.width/320,h*im.height/320,
  -Math.round(width/2),-size,width,size);
 if(e.boosted){
  ctx.fillStyle='#ffdb63';ctx.fillRect(-6,-size-15,12,3);ctx.fillRect(-2,-size-19,4,11);
 }
 ctx.restore();
 if(e.spray&&col===2){
  ctx.save();ctx.translate(e.x,e.y-10);ctx.rotate(e.aim);ctx.fillStyle='#96eaff';
  for(let i=0;i<32;i++){
   const a=Math.sin(i*2.4)*.97,r=30+(i*17+Math.floor(time*120))%97;
   ctx.fillRect(Math.cos(a)*r,Math.sin(a)*r,4,4);
  }
  ctx.restore();
 }
}
function drawHotelShot(s){
 ctx.save();ctx.translate(s.x,s.y);ctx.rotate(s.age*10);
 if(s.kind==='plate'){
  disc(0,0,12,'#fff7d6','#543455');disc(0,0,8,'#ddedff','#497fa2');
  ctx.fillStyle='#e59745';ctx.fillRect(3,-9,4,4);
 }else if(s.kind==='office'){
  ctx.fillStyle='#663648';ctx.fillRect(-9,-11,18,22);ctx.fillStyle='#fff4cf';ctx.fillRect(-7,-9,14,18);
  ctx.fillStyle='#bc4d46';ctx.fillRect(-5,-6,10,3);ctx.fillRect(-5,0,8,2);
 }else{
  ctx.fillStyle='#361b36';ctx.fillRect(-4,-12,8,24);ctx.fillStyle=s.kind==='pen'?'#ffbd4e':'#e6f7ff';ctx.fillRect(-2,-11,4,22);
  if(s.kind==='cutlery')for(const x of [-6,4])ctx.fillRect(x,-11,2,9);
 }
 ctx.restore();
}
function drawEnemy(e,size,fallback){
 if(e.leader==='chairman'){
  const sheet=asset('hotel_chairman');
  if(!sheet)return sprite('drunk',e.x-size/2,e.y-size+e.r,size,size,'#963846');
  const slam=e.pattern==='nova'||e.pattern==='blast';
  const pose=e.phase==='transition'?3:e.phase==='windUp'?1:
   e.phase==='attack'||(e.phase==='recovery'&&e.pattern==='pulse'&&e.elapsed<1.05)?(slam?3:2):0;
  const w=sheet.width/2,h=sheet.height/2;
  ctx.save();ctx.translate(Math.round(e.x),Math.round(e.y+e.r));
  if(Math.cos(e.aim)<0)ctx.scale(-1,1);
  ctx.drawImage(sheet,pose%2*w,Math.floor(pose/2)*h,w,h,-size/2,-size,size,size);
  ctx.restore();return;
 }
 const frame=hotelFrames[e.leader||e.type];
 if(frame)return drawHotelActor(e,size,frame);
 if((stage===3&&e.type!=='elite_enemy')||e.type==='thief'||e.leader==='thief')return drawMartActor(e,size);
 if(isDrink(e.type)||isElectric(e)||e.leader==='drink')return drawCafeActor(e,size);
 const kind=e.type==='elite_enemy'?'enemy':e.type==='boss'?(e.leader==='rage'?'enemy':e.leader||'drunk'):e.type;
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
 if(story)return;
 if(!lab&&captionUntil&&time>=captionUntil){
  $('storyCaption').hidden=true;captionUntil=0;
 }
 if(clearing){
  if(finalRoom()&&captionUntil){
   // Keep the last caption visible without adding time to the battle result.
   captionUntil=Math.max(time,captionUntil-dt);
   return;
  }
  enemies=[];flying=[];projectiles=[];zones=[];
  collectLoot(dt);
  checkLevelUp();
  effects.forEach(e=>e.t-=dt);
  effects=effects.filter(e=>e.t>0);
  if(!choosing&&!drops.some(d=>d.pulled)){
   if(!lab&&round===chapterRounds(stage).length){
    const firstClear=!clearedChapters.has(stage);
    clearBonus=[150,200,250,300,350][stage-1]*(firstClear?1:.5);
    gold+=clearBonus;
    clearedChapters.add(stage);
    const points=pointBonus=firstClear&&awardOnce('chapter'+stage,chapterPoints[stage-1])?chapterPoints[stage-1]:0;
    saveRewards();
    $('clearPay').textContent=(firstClear?'최초':'반복')+' 클리어 성과금 +'+clearBonus+(points?' · 복지 포인트 +'+points:'');
    const end=$('chapterEnd'),locationName=stages[stage-1].name;
    end.querySelector('small').textContent='CHAPTER '+stage+'　/　'+locationName;
    $('endTitle').textContent=locationName+' 의뢰 완료';
    end.querySelector('p').textContent=finalRoom()?'흑막을 제압했다. 로비에 모여 있던 직원들이 하나둘 일터로 돌아간다. 진상퇴치반의 마지막 의뢰가 끝났다.':stage===1?originalEnd:stage===4?'잔돈 빌런과 몰려든 진상들을 모두 제압했다. 상점가에 다시 활기가 돌아왔다.':stage===3?'카트 빌런을 제압했다. 손님들이 다시 마트 통로를 오갈 수 있게 됐다.':'마지막 음료 빌런까지 제압했다. 카페에 다시 커피 향이 가득하다.';
    try{localStorage.setItem('block-consumer.clear.'+stage,'yes')}catch{}
    ended=true;
    if(finalRoom()){
     scene('ST_05_05',()=>scene('ST_END',()=>scene('end',finish),true));
    }else $('chapterEnd').showModal();
   }else if(!lab&&stage===5&&round===3){
    finish();$('overlay').hidden=true;
    scene('ST_05_03',()=>showShop());
   }else finish();
  }
  return;
 }
 time+=dt;
 const shieldMax=supportValue('dictionary');
 if(p.shield<shieldMax){
  p.shieldTimer+=dt;
  if(p.shieldTimer>=10-1e-9){p.shield=shieldMax;p.shieldTimer=0}
 }
 if(stage===2||stage>=4)updateCafeHazards();
 const speed=(p.stunnedUntil>time?0:CONFIG.speed)*(p.chillUntil>time?0.8:1)*(1+(bonus('move_speed')+supportValue('sneakers'))/100);
 p.swing=Math.max(0,(p.swing||0)-dt);p.inv-=dt;let dx=Number(keys.has('d')||keys.has('arrowright'))-Number(keys.has('a')||keys.has('arrowleft')),dy=Number(keys.has('s')||keys.has('arrowdown'))-Number(keys.has('w')||keys.has('arrowup'));if(dx||dy){p.dir=Math.abs(dx)>Math.abs(dy)?dx>0?'right':'left':dy>0?'player':'back';let n=Math.hypot(dx,dy);move(p,dx/n*speed*dt,dy/n*speed*dt)}updateSpawns(dt);
if(story)return;
if(stage===5)hotelBuffs();
for(const e of enemies)updateEnemy(e,dt);
separateCrowd(dt);
separateBoss();
for(const s of shots){
 s.x+=s.vx*dt;s.y+=s.vy*dt;s.t-=dt;s.age+=dt;
 if(blocked(s.x,s.y,3)||s.t<=0){if(s.t<=0)leaveDrinkPool(s);s.t=0;continue}
 if(s.kind==='canePulse'){
  const dx=p.x-s.x,dy=p.y-s.y,c=Math.cos(s.angle),sn=Math.sin(s.angle);
  if(Math.abs(dx*c+dy*sn)<=p.r+8&&Math.abs(dy*c-dx*sn)<=finalMoves.pulse.width/2+p.r){hurt(s.damage);s.t=0}
  continue;
 }
 if(s.kind==='fire'){
  if(dist(s,p)<p.r+s.r){if(hurt(s.damage))inflict('fire');s.t=0}
  continue;
 }
 if(s.kind==='burp'){
  if(dist(s,p)<p.r+s.r){hurt(s.damage);s.t=0}
  continue;
 }
 if(s.kind==='product'){
  if(dist(s,p)<p.r+s.r){
   if(!s.group.hit){hurt(s.damage);s.group.hit=true}
   s.t=0;
  }
  continue;
 }
 if(s.kind==='wave'){
  if(waveTouches(s)){hurt(s.damage);s.t=0}
  continue;
 }
 if(levels.reflect_top)reflectAtTop(s);
 if(s.reflected){
  const target=enemies.find(e=>!e.dead&&!e.invulnerable&&dist(s,e)<e.r+s.r);
  if(target){hit(target,s.damage,'reflection');s.t=0}
 }else if(dist(s,p)<p.r+s.r){
  if(s.kind!=='bottle'&&s.kind!=='bossCoin'&&!levels.reflect_top&&supportLevels.pot_lid&&Math.random()<supportValue('pot_lid')/100){
   s.reflected=true;s.damage*=.5;s.vx*=-1;s.vy*=-1;s.t=2;
  }else{if(hurt(s.damage)&&isDrink(s.kind))inflict(s.kind);leaveDrinkPool(s);s.t=0}
 }
}
shots=shots.filter(s=>s.t>0);
for(const [k,lv] of Object.entries(levels)){
 if(k==='spinning_top'||k==='reflect_top'){
  attackSatellite(k,weaponStats(k,lv));
  recordComboUse(k);
  continue;
 }
 if(p.stunnedUntil>time&&k!=='drone'&&k!=='bb_drone')continue;
 cooldowns[k]=(cooldowns[k]||0)-dt;
 if(cooldowns[k]>1e-9)continue;
 const w=weaponStats(k,lv);
 const nextAttack=w.period+(cooldowns[k]>-dt ? cooldowns[k] : 0);
 if(k==='bb_drone'){
  attackSatellite(k,w);
  recordComboUse(k);
  cooldowns[k]=nextAttack;
  continue;
 }
 if(k==='drone'){
  const assigned=new Set();
  for(const pos of dronePositions(w.count)){
   const nearby=enemies.filter(e=>!e.dead&&!e.invulnerable&&dist(e,pos)<w.range+e.r).sort((a,b)=>dist(a,pos)-dist(b,pos));
   const target=nearby.find(e=>!assigned.has(e))||nearby[0];
   if(!target)continue;
   assigned.add(target);
   projectiles.push({kind:'bb',...pos,target,damage:w.damage,t:2,age:0,seen:new Set(),left:1});
  }
  if(assigned.size)cooldowns[k]=nextAttack;
  continue;
 }
 let targets=enemies.filter(e=>!e.dead&&!e.invulnerable&&dist(e,p)<w.range+e.r).sort((a,b)=>dist(a,p)-dist(b,p));if(!targets.length)continue;
 const damage=w.damage;let target=targets[0];
 if(k==='magic_pitch')castPitch(target,damage);
 else if(['bb','baseball','boomerang','rubber_ball','slime_ball'].includes(k)){
 const size=(k==='boomerang'?Math.round(40*1.1**(lv-1)):24)*multiplier('projectile_size');
 projectiles.push({kind:k,size,x:p.x,y:p.y-10,target,damage,t:2,age:0,seen:new Set(),left:w.targets||1,ox:p.x,oy:p.y});
 }else if(k==='lego'||k==='glue'){
  const duration=.22+dist(p,target)/1200;
  zones.push({kind:k,x:target.x,y:target.y,ox:p.x,oy:p.y-20,
   flight:duration,duration,r:w.radius,t:w.lifetime,lifetime:w.lifetime,slow:w.slow,tick:0,damage});
 }
 else {
 const dir=facingAngle();
 if(['fist','hammer','fly_swatter','mjolnir','sonic_knuckle'].includes(k)){
  // Candidates are already sorted by distance.
  const dx=Math.round(Math.cos(dir)),dy=Math.round(Math.sin(dir));
  const nearest=targets.find(e=>(e.x-p.x)*dx+(e.y-p.y)*dy>0);
  if(!nearest)continue;
  targets=[nearest];
  if(rangeToggle.checked)effects.push({x:nearest.x,y:nearest.y,t:.18,r:nearest.r});
 }else if(w.arc||k==='megaphone'){
  const wave=k==='megaphone';
  const halfAngle=weaponHalfAngle(k,w,lv);
  targets=targets.filter(e=>Math.cos(Math.atan2(e.y-p.y,e.x-p.x)-dir)>=Math.cos(halfAngle)-1e-9);
  if(!targets.length)continue;
  effects.push({kind:wave?'sound_wave':'sweep',x:p.x,y:p.y,r:w.range,dir,halfAngle,t:wave?waveDuration:.18});
 }for(const e of targets){hit(e,damage,k);if(combos[k])comboStrike(k,e);if(k==='frying_pan'||k==='aluminum_bat')stun(e,1);if(k==='hammer'&&canDisplaceOrStun(e)){let a=Math.atan2(e.y-p.y,e.x-p.x);interruptChannel(e);move(e,Math.cos(a)*45,Math.sin(a)*45)}}p.swing=.18;}
 recordComboUse(k);
 cooldowns[k]=nextAttack;
}
updateZones(dt);
for(const q of projectiles){q.t-=dt;q.age+=dt;
 if(q.kind==='magic_pitch'){advancePitch(q,dt);continue}
 if(q.vx!==undefined){advancePellet(q,dt);continue}
 if(q.kind==='boomerang'){let a=Math.atan2(q.target.y-q.oy,q.target.x-q.ox),u=Math.min(1,q.age/1.2),forward=Math.sin(Math.PI*u)*210,side=Math.sin(2*Math.PI*u)*55;q.x=q.ox+Math.cos(a)*forward-Math.sin(a)*side;q.y=q.oy+Math.sin(a)*forward+Math.cos(a)*side;for(const e of enemies)if(!e.dead&&!e.invulnerable&&!q.seen.has(e)&&dist(q,e)<e.r+q.size/2){q.seen.add(e);hit(e,q.damage)}if(u>=1)q.t=0;continue;}
 let d=dist(q,q.target),step=420*dt;
 if(q.target.dead||q.target.invulnerable){
  // Finish the flight at the original target's last position.
  if(d<=step)q.t=0;
  else{q.x+=(q.target.x-q.x)/d*step;q.y+=(q.target.y-q.y)/d*step;}
  continue;
 }
 const extraRadius=(q.kind==='bb'?6:12)*(multiplier('projectile_size')-1);
 if(d<=step+q.target.r+extraRadius){let e=q.target;hit(e,q.damage);
 if(q.kind==='slime_ball'){
  const lifetime=2*multiplier('zone_duration');
  zones.push({kind:'glue',x:e.x,y:e.y,r:40*multiplier('zone_size'),t:lifetime,lifetime,slow:.5,flight:0,tick:0,damage:0});
 }
 if(q.kind==='baseball')stun(e,.5);q.seen.add(e);q.left--;if(q.left>0){q.target=enemies.filter(e=>!e.dead&&!e.invulnerable&&!q.seen.has(e)&&dist(q,e)<180).sort((a,b)=>dist(a,q)-dist(b,q))[0];if(!q.target)q.t=0;}else q.t=0;}else{q.x+=(q.target.x-q.x)/d*step;q.y+=(q.target.y-q.y)/d*step;}}
projectiles=projectiles.filter(q=>q.t>0);
if(bossSpawned)separateBoss();
for(const f of flying){let n=Math.max(1,Math.ceil(Math.hypot(f.vx,f.vy)*dt/8));for(let i=0;i<n;i++){f.x+=f.vx*dt/n;f.y+=f.vy*dt/n;if(blocked(f.x,f.y,10)||f.x<0||f.x>W||f.y<0||f.y>H){f.t=0;break}for(const e of enemies)if(!e.dead&&!e.invulnerable&&!f.seen.has(e)&&dist(f,e)<f.r+e.r){f.seen.add(e);hit(e,f.damage,f.source);if(f.source==='ultimateCollision')tone(135,55,.07,.04)}}f.t-=dt}flying=flying.filter(f=>f.t>0);enemies=enemies.filter(e=>!e.dead);collectLoot(dt);if(!clearing)checkLevelUp();effects.forEach(e=>e.t-=dt);effects=effects.filter(e=>e.t>0);if(p.hp<=0)finish();}
function canEquip(k){
 if(combos[k]||consumed.has(k))return false;
 const support=!!supports[k];
 const owned=support?supportLevels:levels;
 if(!support&&!CONFIG.weapons[k])return false;
 return owned[k]?owned[k]<5:Object.keys(owned).length<(support?limits.support:limits.weapon);
}
function equip(k){
 if(!canEquip(k))return false;
 const owned=supports[k]?supportLevels:levels;
 owned[k]=(owned[k]||0)+1;registerGear(k);
 if(k==='dictionary')p.shield+=supportValue(k)-supportValue(k,owned[k]-1);
 return true;
}
function itemType(k){
 if(supports[k])return '보조';
 if(meleeWeapons.has(k))return '근접';
 if(satelliteWeapons.has(k))return '위성';
 if(zoneWeapons.has(k))return '장판';
 return '원거리';
}
function rewardDetail(k,lv=0){
 const fmt=n=>Number(n.toFixed(2));
 if(k==='first_aid')return 'HP '+fmt(p.hp)+' → '+fmt(Math.min(maxHealth(),p.hp+maxHealth()*.2))+'<br>최대 체력 '+maxHealth();
 if(combos[k])return combos[k].desc;
 if(k==='pot_lid'){
  const change=f=>(lv?f(lv)+' → ':'')+f(lv+1)+'%';
  return '피해 감소 '+change(n=>supports.pot_lid.reduction*n)+'<br>일반탄 반사 '+change(n=>supportValue(k,n))+'<br>반사 피해 50% 고정';
 }
 if(supports[k]){
  const next=supports[k].desc(supportValue(k,lv+1));
  return lv?next.replace(String(supportValue(k,lv+1)),supportValue(k,lv)+' → '+supportValue(k,lv+1)):next;
 }
 const next=weaponStats(k,lv+1),old=lv&&weaponStats(k,lv);
 const lines=[];
 function stat(label,value,unit=''){
  const a=old&&fmt(value(old,lv)),b=fmt(value(next,lv+1));
  lines.push(label+' '+(old&&a!==b?a+' → ':'')+b+unit);
 }
 if(next.damage)stat('공격력',w=>w.damage);
 if(k==='spinning_top')stat('팽이',(_,n)=>n,'개');
 else if(k==='glue')stat('감속',w=>w.slow*100,'%');
 else if(k!=='lego')stat('간격',w=>w.period,'초');
 if(next.radius){
  stat('지름',w=>w.radius*2);
  stat('지속',w=>w.lifetime,'초');
 }
 if(k==='drone')stat('드론',w=>w.count,'대');
 if(k==='rubber_ball')stat('최대 대상',w=>w.targets,'명');
 return lines.join('<br>');
}
function showChoices(previous=[],starter=false){
 if(!starter&&!previous.length)playCue('level');
 choosing=true;
 const el=$('choices');
 el.hidden=false;
 el.innerHTML=starter?'<h2>시작 무기 선택</h2><p>무기 하나를 선택하면 3초 후 전투가 시작됩니다.</p>':'<h2>LEVEL UP · Lv.'+level+'</h2><p>장비를 선택하거나 체력을 회복하세요</p>';
 const pool=starter
  ?Object.keys(CONFIG.weapons).filter(k=>!combos[k]&&['근접','원거리'].includes(itemType(k)))
  :[...Object.keys(CONFIG.weapons),...Object.keys(supports)].filter(canEquip);
 const eligible=starter?[]:Object.keys(combos).filter(canCombine);
 const alternatives=eligible.filter(k=>!previous.includes(k));
 const recipes=alternatives.length?alternatives:eligible;
 const options=recipes.length?[recipes[Math.floor(Math.random()*recipes.length)]]:[];
 const fresh=pool.filter(k=>!previous.includes(k));
 const repeats=pool.filter(k=>previous.includes(k));
 for(const group of [fresh,repeats]){
  while(group.length&&options.length<(starter?4:3))options.push(group.splice(Math.floor(Math.random()*group.length),1)[0]);
 }
 const cards=document.createElement('div');
 cards.className='reward-cards';
 el.append(cards);
 for(const k of starter?options:[...options,'first_aid']){
  const heal=k==='first_aid',type=heal?'회복':combos[k]?'조합':itemType(k);
  const info=supports[k]||CONFIG.weapons[k],lv=supportLevels[k]||levels[k];
  const b=document.createElement('button');
  b.dataset.type=type;
  b.dataset.key=k;
  const unknownCombo=combos[k]&&!lab&&!discovered(k);
  const title=heal?'체력 회복':unknownCombo?'미확인 조합':info.name;
  const upgrade=starter?'Lv.1':combos[k]?info.parts.map(part=>(supports[part]||CONFIG.weapons[part]).name).join(' + ')+' 소모':heal?'최대 체력의 20%':lv?'Lv.'+lv+' → '+(lv+1):'신규 획득';
  const detail=rewardDetail(k,lv);
  b.innerHTML='<span class="category" title="'+type+'" aria-label="'+type+'">'+(heal?'+':combos[k]?'조합':type[0])+'</span><img alt="" src="'+icons+k+'.png"><strong>'+title+'</strong><span>'+upgrade+'</span><small>'+detail+'</small>';
  b.tabIndex=-1;
  b.onclick=event=>{
   if(event.detail===0||!choosing||!b.isConnected)return;
   if(heal)p.hp=Math.min(maxHealth(),p.hp+maxHealth()*.2);
   else if(combos[k]?!combine(k):!equip(k))return;
   playCue(heal?'first_aid':combos[k]?'combo':'select');
   choosing=false;el.hidden=true;
   if(starter)startCountdown();
   updateLoadout();
  };
  b.querySelector('.category').textContent=type;

  cards.append(b);
 }
 const reroll=document.createElement('button');
 reroll.id='reroll';
 const spent=previous.length>0;
 reroll.disabled=spent||![...pool,...eligible].some(k=>!options.includes(k));
 reroll.textContent=spent?'리롤 0/1':reroll.disabled?'교체 후보 없음':'↻ 리롤 1/1';
 reroll.onclick=()=>{
  if(!choosing||reroll.disabled||!reroll.isConnected)return;
  reroll.disabled=true;
  playCue('reroll');
  showChoices(options,starter);
 };
 el.append(reroll);
 reroll.textContent+='  ·  R';

}
function sprite(id,x,y,w,h,color,target=ctx){
 const im=asset(id);
 if(im)target.drawImage(im,x,y,w,h);
 else{
  target.fillStyle=color;target.fillRect(x,y,w,h);
  target.strokeStyle='#35464a';target.strokeRect(x,y,w,h);
 }
}
const waveDuration=.4;
function facingAngle(){
 return {right:0,left:Math.PI,back:-Math.PI/2,player:Math.PI/2}[p.dir];
}
function weaponHalfAngle(k,w,lv){
 return k==='megaphone'?Math.acos(.55)*(.6+.1*(lv-1)):(w.arc||180)*Math.PI/360;
}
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
 const wave=asset(e.blue?'blue_wave':'sound_wave');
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
 if(wave&&e.blue)ctx.drawImage(wave,radius*.19,-radius*.69,radius*.92,radius*1.38);
 else if(wave)ctx.drawImage(wave,radius*.12,-radius*.835,radius*.88,radius*1.67);
 else{
  ctx.strokeStyle=e.blue?'#329cff':'#ffda36';
  ctx.lineWidth=4;
  for(const scale of [.4,.7,1]){
   ctx.beginPath();ctx.arc(0,0,radius*scale,-e.halfAngle,e.halfAngle);ctx.stroke();
  }
 }
 ctx.restore();
}
const tintCanvas=document.createElement('canvas');
tintCanvas.width=tintCanvas.height=64;
const tint=tintCanvas.getContext('2d');
tint.imageSmoothingEnabled=false;
function drawHitFeedback(){
 const hit=p.feedback;
 if(!hit)return;
 const age=time-hit.at;
 if(age>=.48){p.feedback=null;return}
 ctx.save();
 const color=hit.loss?'#ff574e':'#5cdcff';
 ctx.globalAlpha=Math.max(0,1-age/.28);
 ctx.strokeStyle=color;ctx.lineWidth=8;ctx.strokeRect(0,0,W,H);
 const x=p.x,y=p.y-16;
 ctx.lineWidth=3;
 for(let i=0;i<8;i++){
  const a=i*Math.PI/4+.2,r=19+age*85;
  ctx.beginPath();ctx.moveTo(x+r*Math.cos(a),y+r*Math.sin(a));
  ctx.lineTo(x+(r+8)*Math.cos(a),y+(r+8)*Math.sin(a));ctx.stroke();
 }
 ctx.globalAlpha=Math.min(1,(.48-age)*6);
 ctx.font='bold 17px system-ui';ctx.textAlign='center';ctx.lineWidth=4;ctx.strokeStyle='#231d29';
 const label=(value,y,color)=>{ctx.fillStyle=color;ctx.strokeText(value,tx,y);ctx.fillText(value,tx,y)};
 const tx=clamp(x,75,W-75),ty=y-66-age*48;
 if(hit.loss)label('−'+Number(hit.loss.toFixed(2)),ty,'#ff9485');
 if(hit.absorbed)label('보호막 −'+hit.absorbed,ty-(hit.loss?21:0),'#8beaff');
 ctx.restore();
}
function drawPlayer(id,x,y,size){
 const flash=p.feedback&&time-p.feedback.at<.12;
 const red=p.burnUntil>time&&Math.floor(time*6)%2===0;
 const blue=p.chillUntil>time;
 const im=staffImage(collection.selected,id);
 if(!im)return sprite(id,x,y,size,size,'#287caa');
 if(!flash&&!red&&!blue)return ctx.drawImage(im,x,y,size,size);
 tint.clearRect(0,0,size,size);
 tint.drawImage(im,0,0,size,size);
 tint.globalCompositeOperation='source-atop';
 tint.fillStyle=flash?(p.feedback.loss?'#ff6555cc':'#74e6ffcc'):red?'rgba(255,40,12,.63)':'rgba(10,130,255,.60)';
 tint.fillRect(0,0,size,size);
 tint.globalCompositeOperation='source-over';
 ctx.drawImage(tintCanvas,x,y);
}
function paintStreet(g){
 const shops=images.get('streetShops'),road=images.get('streetRoad');
 g.fillStyle='#47495c';g.fillRect(0,0,W,H);
 if(shops)g.drawImage(shops,0,0,W,playTop);
 if(!road)return;
 const h=H-playTop;
 g.drawImage(road,0,playTop,W,h);
 // Extend the sidewalk around both side spawn strips using the same paving texture.
 const strip=70;
 for(const x of [0,W-strip]){
  g.save();
  g.translate(x===0?0:W,x===0?H:playTop);
  g.rotate(x===0?-Math.PI/2:Math.PI/2);
  g.drawImage(road,0,0,road.width*h/W,road.height*strip/h,0,0,h,strip);
  g.fillStyle='#666175';g.fillRect(0,strip-3,h,3);
  g.restore();
 }
}
function paintMart(ctx){
 ctx.fillStyle='#d4d9de';ctx.fillRect(0,0,W,H);
 for(let y=playTop;y<H;y+=48)for(let x=0;x<W;x+=48){
  ctx.fillStyle=((x+y-playTop)/48)%2?'#ffffff':'#f8f9fa';
  ctx.fillRect(x+1,y+1,47,47);
 }
 ctx.fillStyle='#749e94';
 for(const x of [12,W-20])ctx.fillRect(x,playTop,8,H-playTop);
 ctx.fillStyle='#28434b';ctx.fillRect(0,0,W,playTop);
 ctx.fillStyle='#177d71';ctx.fillRect(0,20,W,35);
 ctx.fillStyle='#f9bf51';ctx.fillRect(0,52,W,4);
 ctx.font='bold 16px monospace';ctx.textAlign='center';
 const bay=W/12;
 ctx.fillStyle='#fff2c3';ctx.fillText('★  MART  ★',W/2,48);
 for(let i=0;i<12;i++){
  if(i!==5&&i!==6)ctx.fillText(String(i<5?i+1:i-1).padStart(2,'0'),(i+.5)*bay,48);
  sprite(i<2||i>=10?'fridge':'shelf',Math.round(i*bay),57,Math.ceil(bay),73,'#516865',ctx);
 }
}
function paintStore(ctx){
 ctx.fillStyle='#aab7ad';ctx.fillRect(0,0,W,H);for(let y=0;y<H;y+=32)for(let x=0;x<W;x+=32){if(asset('floor'))ctx.drawImage(asset((x/32+y/32)%2?'floor_a':'floor_b')||asset('floor'),x,y,32,32);else{ctx.strokeStyle='#98a69e';ctx.strokeRect(x,y,32,32)}}ctx.strokeStyle='#526c61';ctx.lineWidth=8;ctx.strokeRect(4,4,W-8,H-8);ctx.lineWidth=1;for(const o of fixtures){sprite(o.id,o.x,o.y,o.w,o.h,'#657d72',ctx);if(!asset(o.id)){ctx.fillStyle='#fff';ctx.font='14px sans-serif';ctx.fillText({shelf:'진열대',fridge:'냉장고',counter:'계산대'}[o.id],o.x+8,o.y+24)}}
}
const scenery=document.createElement('canvas');
scenery.width=W;scenery.height=H;
scenery.className='scenery';
scenery.setAttribute('aria-hidden','true');
c.before(scenery);
const sceneryCtx=scenery.getContext('2d');
sceneryCtx.imageSmoothingEnabled=false;
let paintedStage=0,paintedImages=-1;
function drawBackground(){
 // An asset may complete after the loading timeout.
 const backdrop=finalRoom()?'office':stage;
 if(paintedStage!==backdrop||paintedImages!==images.size){
  if(stage===5)sprite(finalRoom()?'hotel_office':'hotel_lobby',0,0,W,H,'#765248',sceneryCtx);
  else if(stage===4)paintStreet(sceneryCtx);
  else if(stage===3)paintMart(sceneryCtx);
  else if(stage===2)paintCafe(sceneryCtx);
  else paintStore(sceneryCtx);
  paintedStage=backdrop;paintedImages=images.size;
 }
 ctx.clearRect(0,0,W,H);
}
function drawBossTag(){
 const boss=enemies.find(e=>e.type==='boss'&&!e.dead);
 if(!boss)return;
 const x=clamp(Math.round(boss.x),33,W-33),y=Math.round(boss.y+boss.r-actorSize('boss')-23);
 ctx.save();ctx.font='900 18px Arial';ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.lineJoin='round';ctx.lineWidth=4;ctx.strokeStyle='#290d20';ctx.strokeText('BOSS',x,y);
 ctx.fillStyle='#ff4545';ctx.fillText('BOSS',x,y);ctx.restore();
}
function draw(){
 drawBackground();
 if(stage===2||stage>=4)drawCafeHazards();
 if(stage>=3)drawLanes();
 if(finalRoom())drawFinalWarning(enemies[0]);
 else if(bossSpawned)drawStoreWarning();
 drawGroundZones();drawLoot();let actors=[...enemies,...flying,p].sort((a,b)=>a.y-b.y);for(const e of actors){let is=e===p,id=is?p.dir:e.type==='boss'?'drunk':e.type;if(is&&!asset(id))id='player';if(is&&p.swing>0)id=p.dir==='left'?'player_attack_left':'player_attack_right';if(!is&&e.type==='enemy')id=p.x<e.x?'shouter_left':'shouter_right';let size=actorSize(e.type,e.elite);ctx.globalAlpha=is&&p.inv>0&&Math.floor(p.inv*15)%2?.45:1;if(is&&p.feedback&&time-p.feedback.at<.12)ctx.globalAlpha=1;if(is)drawPlayer(id,e.x-size/2,e.y-size+e.r,size);else drawEnemy(e,size,id);ctx.globalAlpha=1;if(!is&&!e.dead&&!e.invulnerable){ctx.fillStyle='#30383a';ctx.fillRect(e.x-17,e.y+e.r-size-9,34,4);ctx.fillStyle='#ee795c';ctx.fillRect(e.x-17,e.y+e.r-size-9,34*e.hp/e.max,4)}}
drawZoneThrows();
if(levels.reflect_top)for(let i=0;i<combos.reflect_top.count;i++){
 const pos=topPosition(i,combos.reflect_top.count);
 sprite('reflect_top',pos.x-topSize/2,pos.y-topSize/2,topSize,topSize,'#ffb');
}
if(levels.bb_drone)for(const d of dronePositions(combos.bb_drone.count))sprite('bb_drone',d.x-20,d.y-20,40,40,'#ddd');
if(levels.drone)for(const d of dronePositions(weaponStats('drone',levels.drone).count))sprite('drone',Math.round(d.x)-18,Math.round(d.y)-18,36,36,'#ddd');
for(const q of projectiles){
 if(q.kind==='magic_pitch'){drawPitch(q);continue}
 if(q.kind==='boomerang'){
  ctx.save();
  ctx.translate(q.x,q.y);
  ctx.rotate(q.age*2*Math.PI*3);
  sprite(q.kind,-q.size/2,-q.size/2,q.size,q.size,'#ffd35a');
  ctx.restore();
 }else if(q.kind==='bb'){
  const radius=6*multiplier('projectile_size');
  sprite('bb_pellet',Math.round(q.x)-radius,Math.round(q.y)-radius,radius*2,radius*2,'#e0e5ff');
 }
 else sprite(q.kind,q.x-q.size/2,q.y-q.size/2,q.size,q.size,'#ffd35a');
}
if(levels.spinning_top)for(let i=0;i<levels.spinning_top;i++){
 const o=topPosition(i,levels.spinning_top);
 sprite('spinning_top',Math.round(o.x-topSize/2),Math.round(o.y-topSize/2),topSize,topSize,'#ddd');
}
let hy=Math.max(4,p.y-57);ctx.fillStyle='#182329';ctx.fillRect(p.x-24,hy,48,7);ctx.fillStyle=p.hp>maxHealth()*.3?'#69e394':'#ff6969';ctx.fillRect(p.x-23,hy+1,46*p.hp/maxHealth(),5);ctx.strokeStyle='#fff';ctx.strokeRect(p.x-24,hy,48,7);
if(p.shield){
 ctx.strokeStyle='#80ebff';ctx.lineWidth=2;ctx.beginPath();ctx.arc(p.x,p.y-16,32,0,Math.PI*2);ctx.stroke();ctx.lineWidth=1;
 ctx.fillStyle='#80ebff';ctx.fillRect(p.x-24,hy-5,48*p.shield/supportValue('dictionary'),3);
}
if(p.stunnedUntil>time){
 ctx.fillStyle='#ffdb54';ctx.font='bold 18px sans-serif';ctx.fillText('✦ ✦',p.x-15,p.y-62);
}
for(const s of shots){
 if(s.kind==='canePulse'){drawCanePulse(s);continue}
 if(['plate','pen','cutlery','office'].includes(s.kind)){drawHotelShot(s);continue}
 if(s.kind==='burp'){
  ctx.save();ctx.translate(Math.round(s.x),Math.round(s.y));ctx.rotate(Math.atan2(s.vy,s.vx));
  const drift=Math.round(3*Math.sin(s.age*16));
  disc(-21,drift,5,'#8da82c','#4e5220');
  disc(-11,-4,9,'#bed640','#4e5220');
  disc(1,1,16,'#d2ee58','#4b481b');
  disc(6,-4,10,'#efff8d','#a7c43b');
  ctx.fillStyle='#fffccd';ctx.fillRect(7,-10,5,5);
  ctx.restore();continue;
 }
 if(s.kind==='product'){
  ctx.save();ctx.translate(s.x,s.y);ctx.rotate(s.age*7);
  // Red snack packets stay distinct from collectible drinks.
  ctx.fillStyle='#49233b';ctx.fillRect(-9,-11,18,22);
  ctx.fillStyle='#ed4942';ctx.fillRect(-7,-9,14,18);
  ctx.fillStyle='#ffda61';ctx.fillRect(-7,-8,14,2);ctx.fillRect(-7,6,14,2);
  ctx.fillRect(-4,-3,8,6);ctx.fillStyle='#fffae2';ctx.fillRect(-2,-3,4,3);
  ctx.restore();continue;
 }
 if(s.kind==='fire'){
  ctx.save();ctx.translate(s.x,s.y);ctx.rotate(Math.atan2(s.vy,s.vx));
  ctx.fillStyle='#d63521';ctx.fillRect(-24,-4,24,8);ctx.fillRect(-17,-8,16,16);
  disc(0,0,11,'#ff8821','#a12424');disc(2,0,6,'#fffac4','#ffcf39');
  ctx.restore();continue;
 }
 if(s.kind==='wave'){drawDrinkWave(s);continue}
 if(s.kind==='hot'||s.kind==='ice'){drawCup(s.x,s.y,s.kind,s.reflected);continue}
 if(s.kind==='bottle'||s.kind==='eliteBottle'){
  ctx.save();
  ctx.translate(Math.round(s.x),Math.round(s.y));
  ctx.rotate(s.age*6*Math.PI);
  sprite('bottle',-22,-8,44,16,'#4a974c');
  ctx.restore();
  continue;
 }
 ctx.fillStyle=s.reflected?'#89ffdf':'#e9bc4d';ctx.beginPath();ctx.arc(s.x,s.y,s.r,0,7);ctx.fill()}if(stage===2||stage>=4)drawCafeEffects();drawUltimate();for(const e of effects){if(e.kind==='bolt'){drawBolt(e);continue}if(e.kind==='sweep'){if(rangeToggle.checked)drawSweep(e);continue}if(e.kind==='sound_wave'){drawWave(e);continue}ctx.strokeStyle='#fff0a0';ctx.fillStyle=e.color||'#fff';if(e.r){ctx.beginPath();ctx.arc(e.x,e.y,e.r,0,7);ctx.stroke()}else{if(asset('impact')&&e.t>.22)ctx.drawImage(asset('impact'),e.x-24,e.y-40,48,48);ctx.font='bold 15px sans-serif';ctx.fillText(e.text,e.x-15,e.y-28-(.35-e.t)*40)}}drawHitFeedback();
if(bossSpawned&&!clearing)drawBossTag();
 const charged=p.charge>=100;
 const meter=$('charge');
 if(charged&&!meter.classList.contains('charged'))tone(650,1100,.18,.09);
 meter.classList.toggle('charged',charged);
 setText('charge',charged?'SPACE':Math.floor(p.charge)+'%');
 const shake=p.cast?.struck?Math.max(0,1-(p.cast.age-ultimate.wind)/.28):0;
 if(shake||c.style.transform)c.style.transform=scenery.style.transform=shake?'translate('+Math.round(Math.sin(p.cast.age*161)*5*shake)+'px,'+Math.round(Math.cos(p.cast.age*128)*4*shake)+'px)':'';
 const energy=$('energy');
 if(energy.value!==p.charge)energy.value=p.charge;
 if(lab)lab.hud();
 else{
  const elapsed=time-stageDuration();
  const warning=elapsed>=0&&!bossSpawned&&!ended;
  const banner=$('bossWarning');
  if(banner.hidden===warning)banner.hidden=!warning;
  if(warning){
   // Match the three pulses in warning.mp3, then hold until the boss arrives.
   banner.classList.toggle('dim',elapsed<.19||(elapsed>=.61&&elapsed<.84)||(elapsed>=1.26&&elapsed<1.5));
  }
  setText('phase',bossSpawned?'보스전 경과':warning?'보스 등장 전':'남은 시간');
  const remaining=stageDuration()+(warning||bossSpawned?bossDelay:0)-time;
  const t=finalRoom()?Math.floor(time):bossSpawned?Math.floor(-remaining):Math.max(0,Math.ceil(remaining));
  setText('time',Math.floor(t/60)+':'+String(t%60).padStart(2,'0'));
  setText('kills',kills);
  setText('level','Lv.'+level);
  setText('xp',xp+' / '+need);
  const progress=$('experience');
  if(progress.max!==need)progress.max=need;
  if(progress.value!==xp)progress.value=xp;
  setText('gold',gold);
 }
 updateBossMeter();
 updateLoadout(false);
}
function setText(id,value){
 const node=$(id),text=String(value);
 if(node.textContent!==text)node.textContent=text;
}
function updateBossMeter(){
 const boss=bossSpawned&&!clearing&&enemies.find(e=>e.type==='boss'&&!e.dead);
 const meter=$('bossMeter');
 if(meter.hidden!==!boss)meter.hidden=!boss;
 if(!boss)return;
 if(boss.leader&&!lab){
  const label=meter.querySelector('b'),name='BOSS · '+store.boss.name+(finalRoom()?'  '+['Ⅰ','Ⅱ','Ⅲ'][boss.tier]:'');
  if(label.textContent!==name)label.textContent=name;
 }
 const bar=$('bossHp');
 if(bar.max!==boss.max)bar.max=boss.max;
 if(bar.value!==boss.hp)bar.value=boss.hp;
 setText('bossPercent',Math.ceil(boss.hp*100/boss.max)+'%');
}
function updateLoadout(force=true){
 if(lab)return;
 const button=$('craft');
 if(!lab)$('pauseButton').disabled=choosing||ended||clearing||!ready;
 const disabled=choosing||!ready||(ended&&!clearing);
 if(button.disabled!==disabled)button.disabled=disabled;
 if(!force&&!loadoutDirty)return;
 loadoutDirty=false;

 for(const [group,owned,items] of [['weapon',levels,CONFIG.weapons],['support',supportLevels,supports]]){
  const list=$(group+'Icon'),signature=JSON.stringify(owned);
  if(list.dataset.signature===signature)continue;
  list.dataset.signature=signature;
  const entries=Object.entries(owned);
  $(group+'Count').textContent=entries.length+'/'+limits[group];
  list.innerHTML=Array.from({length:limits[group]},(_,i)=>{
   if(!entries[i])return '<li class="empty" aria-label="빈 칸"></li>';
   const [k,lv]=entries[i],label=items[k].name+(combos[k]?' ★':' Lv.'+lv);
   return '<li title="'+label+'"><img alt="'+label+'" src="'+icons+k+'.png"><b aria-hidden="true" class="'+(lv===5||combos[k]?'max':'')+'">'+(combos[k]?'★':lv)+'</b></li>';
  }).join('');
 }
}
addEventListener('pointerdown',enableSound);
addEventListener('keydown',enableSound,{capture:true});
document.addEventListener('visibilitychange',()=>syncMusic());
document.addEventListener('click',event=>{
 const button=event.target.closest('button');
 if(button&&!button.closest('#choices,#upgrades'))playCue('click');
});
const pauseMenu=document.createElement('dialog');
pauseMenu.id='pauseMenu';
pauseMenu.setAttribute('aria-labelledby','pauseTitle');
pauseMenu.innerHTML='<small id="pauseStage"></small><h2 id="pauseTitle">일시정지</h2><p id="pauseStats"></p>'+
 '<button id="resume" autofocus>계속하기 <kbd>Esc</kbd></button>'+
 (lab?'':'<button id="craft">조합 무기 안내</button>')+
 '<button id="retry">다시 시작</button>'+
 (lab?'':'<button id="toTitle">시작 화면으로</button>')+
 '<small id="pauseHint">계속하기 외의 선택은 현재 진행을 초기화합니다.</small>';
document.body.append(pauseMenu);
if(!lab)$('craft').onclick=showCombos;
const soundPanel=document.createElement('fieldset');
soundPanel.id='soundPanel';
soundPanel.innerHTML='<legend>사운드 설정</legend>';
for(const [key,label] of Object.entries({master:'전체 음량',music:'배경 음악',sfx:'효과음',mute:'전체 음소거'})){
 const row=document.createElement('label'),input=document.createElement('input');
 input.id='audio-'+key;
 input.type=key==='mute'?'checkbox':'range';
 const value=document.createElement('output');
 if(key==='mute'){
  input.checked=soundOptions.mute;
  row.append(input,label);
 }else{
  input.min=0;input.max=100;input.value=soundOptions[key];
  value.textContent=input.value+'%';
  value.htmlFor.add(input.id);
  row.append(label,input,value);
 }
 input.oninput=()=>{
  soundOptions[key]=key==='mute'?input.checked:input.valueAsNumber;
  value.textContent=input.value+'%';
  syncMusic(true);
  try{localStorage.setItem(soundKey,JSON.stringify(soundOptions))}catch{}
 };
 if(key!=='music')input.onchange=()=>playCue('select');
 soundPanel.append(row);
}
const rangeOption=document.createElement('label');
rangeOption.id='rangeOption';
rangeOption.innerHTML='<input type="checkbox" id="showRanges"> 플레이어 공격 범위 표시';
$('pauseHint').before(rangeOption,soundPanel);
const rangeToggle=$('showRanges');
try{rangeToggle.checked=localStorage.getItem('block-consumer.ranges')==='on'}catch{}
rangeToggle.onchange=()=>{
 try{localStorage.setItem('block-consumer.ranges',rangeToggle.checked?'on':'off')}catch{}
};

function configureMenu(title){
 pauseMenu.classList.toggle('titleOptions',title);
 $('pauseTitle').textContent=title?'옵션':'일시정지';
 $('resume').innerHTML=title?'닫기 <kbd>Esc</kbd>':'계속하기 <kbd>Esc</kbd>';
}
if(!lab)$('titleOptions').onclick=()=>{
 configureMenu(true);
 pauseMenu.showModal();
};
function pauseBattle(){
 if(story||opening||paused||ended||clearing||choosing||$('combos').open||!ready)return;
 configureMenu(false);
 paused=true;keys.clear();resetClock();
 $('pauseStage').textContent=lab?'조합 무기 테스트':storeLabel();
 $('pauseStats').textContent='Lv.'+level+'　·　HP '+Math.min(Math.ceil(p.hp),maxHealth())+' / '+maxHealth()+'　·　'+kills+'명 제압';
 pauseMenu.showModal();syncMusic();
}
function resumeBattle(){
 pauseMenu.close();paused=false;keys.clear();resetClock();syncMusic();
}
pauseMenu.oncancel=e=>{e.preventDefault();resumeBattle()};
$('resume').onclick=resumeBattle;
$('retry').onclick=()=>{resumeBattle();reset(stage);if(!lab)chooseStarter()};
if(!lab){
 $('toTitle').onclick=()=>{resumeBattle();reset()};
 $('pauseButton').onclick=pauseBattle;
}
addEventListener('keydown',e=>{
 if($('records')?.open||$('order')?.open)return;
 if(story){if(e.code==='Space'||e.code==='Enter')e.preventDefault();return}
 if($('shop')?.open||$('chapterEnd')?.open)return;
 if(opening){
  if(!pauseMenu.open&&e.code==='Escape'){
   if(!$('chapterMap').hidden)$('mapBack').click();
   else if(!$('office').hidden)$('officeBack').click();
  }
  if(e.repeat)e.preventDefault();
  return;
 }
 if(e.code==='F2'){
  e.preventDefault();
  if(!e.repeat)toggleFrameStats();
  return;
 }
 const k=inputKey(e);

 if(!$('combos').open&&(e.code==='Escape'||e.code==='KeyP')){
  e.preventDefault();
  if(!e.repeat)paused?resumeBattle():pauseBattle();
  return;
 }
 if(paused)return;
 if(choosing){
  if(e.key==='Enter'||e.code==='Space')e.preventDefault();
  if(!e.repeat&&e.code==='KeyR')$('reroll')?.click();
  return;
 }
 if(lab&&lab.shortcut(e))return;

 if($('combos').open)return;
 if(choosing)return;
 if([' ','arrowup','arrowdown','arrowleft','arrowright'].includes(k))e.preventDefault();keys.add(k);if(e.repeat||ended||choosing||clearing||!ready)return;if(k===' '&&!paused&&!countdown)startUltimate()});addEventListener('keyup',e=>keys.delete(inputKey(e)));addEventListener('blur',()=>{resetClock();keys.clear();pauseBattle()});
const movementKeys={KeyW:'w',KeyA:'a',KeyS:'s',KeyD:'d'};
function inputKey(e){return movementKeys[e.code]||e.key.toLowerCase()}

const stats=document.createElement('div');
stats.className='frame-stats';
stats.hidden=true;
c.after(stats);
let sampleStart=0,frames=0,peakGap=0,peakWork=0;
let worst=null,previousWork=0,previousDraw=0,lastSignal=0,backupFrames=0;
function toggleFrameStats(){
 stats.hidden=!stats.hidden;
 sampleStart=frames=peakGap=peakWork=0;
 stats.textContent='FPS 측정 중…';
}
function playing(){return !story&&!opening&&!countdown&&ready&&!paused&&!ended&&!choosing&&!document.hidden&&!$('combos').open}
function sampleFrame(now,gap,work){
 if(!sampleStart)sampleStart=now;
 frames++;
 peakGap=Math.max(peakGap,gap);
 peakWork=Math.max(peakWork,work);
 if(now-sampleStart<1000)return;
 const fps=Math.round(frames*1000/(now-sampleStart));
 let text=fps+' FPS · 최대 간격 '+Math.round(peakGap)+' ms · 처리 '+peakWork.toFixed(1)+' ms';
 if(worst){
  text+='\n최장 지연 '+Math.round(worst.gap)+' ms · 보조 갱신 '+worst.backups+'회';
  text+='\n직전 연산 '+worst.update.toFixed(1)+' ms · 그리기 '+worst.draw.toFixed(1)+' ms';
 }
 stats.textContent=text;
 sampleStart=now;frames=peakGap=peakWork=0;
}
let wasPlaying=false;
function runFrame(now,backup){
 syncMusic();
 const gap=last?Math.max(0,now-last):0;
 last=now;
 if(countdown&&ready&&!paused&&!document.hidden&&!$('combos').open){
  countdown=Math.max(0,countdown-gap);
  if(countdown)setText('countdown',Math.ceil(countdown/1000));
  else $('countdown').hidden=true;
 }
 const active=playing();
 if(active&&wasPlaying){
  // Discard long freezes rather than replaying stale movement and attacks.
  const elapsed=(gap>150?1000/60:Math.min(gap,100))/1000;
  const steps=Math.ceil(elapsed/.018);
  for(let i=0;i<steps&&playing();i++){
   const dt=elapsed/steps;
   if(advanceUltimate(dt))p.inv-=dt;
   else update(dt);
  }
 }
 wasPlaying=active&&playing();
 const beforeDraw=performance.now();
 draw();
 const done=performance.now();
 if(!backup){
  previousWork=beforeDraw-now;
  previousDraw=done-beforeDraw;
 }
 if(!stats.hidden)sampleFrame(now,gap,done-now);
}
function loop(){
 if(opening){requestAnimationFrame(loop);return}
 const now=performance.now();
 const signalGap=now-lastSignal;
 if(lastSignal&&wasPlaying&&playing()&&signalGap>=80&&(!worst||signalGap>worst.gap)){
  worst={gap:signalGap,backups:backupFrames,update:previousWork,draw:previousDraw};
 }
 lastSignal=now;
 // A timer may just have rendered this frame.
 if(!backupFrames||now-last>=5)runFrame(now,false);
 backupFrames=0;
 requestAnimationFrame(loop);
}
function resetClock(){
 last=lastSignal=backupFrames=0;
 wasPlaying=false;
 sampleStart=frames=peakGap=peakWork=0;
}
document.addEventListener('visibilitychange',resetClock);
for(const id of ['retry','again'])$(id).addEventListener('click',()=>{worst=null;resetClock()});
// Only bridge a missing animation callback while the tab can still run timers.
setInterval(()=>{
 if(!lastSignal||!wasPlaying||!playing())return;
 const now=performance.now();
 if(now-lastSignal<50||now-last<14)return;
 backupFrames++;
 runFrame(now,true);
},17);
// Build each dossier from the live stage data so balance patches carry over.
const subjects={
 enemy:['고성 진상','가까이 붙어 전방에 고함을 지릅니다.'],drunk:['만취 진상','술병을 넓게 휘두릅니다. 엘리트는 중거리에서 술병도 던집니다.'],
 coin:['잔돈 빌런','동전 3개를 부채꼴로 던집니다.'],drink:['음료 빌런','뜨거운 음료는 화상, 차가운 음료는 감속을 유발합니다. 엘리트의 음료는 장판을 남깁니다.'],
 electric:['전기 빌런','느리게 따라오며 전류로 연속 공격합니다.'],sample:['시식 진상','체력이 절반 이하가 되면 한 번 음식을 먹고 회복을 시도합니다.'],
 cart:['카트 빌런','방향을 고정한 뒤 카트를 밀며 돌진합니다.'],thief:['도적','은신 중에는 피해를 받지 않습니다. 접근 후 기습합니다.'],
 maid:['메이드','근접 시 밀대, 중거리에서는 분무기로 공격합니다.'],bell:['벨맨','짐카트를 밀며 직선으로 돌진합니다.'],
 waiter:['식음','회전하는 접시를 던집니다. 반사할 수 있습니다.'],front:['프론트','빠르게 접근해 정면을 공격합니다.'],
 guard:['보안','높은 방어력을 앞세워 전방을 넓게 공격합니다.'],chef:['요리사','쟁반에 맞으면 0.2초간 기절합니다.'],
 manager:['지배인','체력 절반 이하에서 가까운 직원 5명까지 이동 속도를 20% 높입니다.']
};
const chiefNotes={
 enemy:'근접 공격은 55px 이내 100%, 55px 초과 110px 이내 70% 피해. 별도로 고함 사용',rage:'근접 공격, 고함, 화염 발사',coin:'동전 투척과 전방위 살포. 체력 70%와 30%에 호루라기로 증원 호출',
 drunk:'술병 휘두르기와 투척. 두 번 투척 후 연속 투척',electric:'회전 전격과 교차 전격',drink:'커피 파동과 뜨거운 커피·아이스 커피 장판',
 sample:'음식 섭취와 트림 공격',thief:'은신 중 이동 속도 165. 은신 후 연속 돌진',cart:'연속 돌진과 상품 투척',captain:'쟁반으로 0.3초 기절, 식기 3회 재조준 투척',
 director:'제자리에서 사무용품 투척, 강화 직원 최대 8명 유지',chairman:'체력 70%에 3연속 돌진과 바닥 폭발, 30%에 전방위 충격파 추가. 이동 속도 80 → 95 → 110'
};
const dossiers={};
for(let n=1;n<=5;n++)chapterRounds(n).forEach((r,i)=>{
 function add(id,key,name,stats,speed,desc){
  const entry=dossiers[id]??={key,name,places:[]};
  entry.places.push({place:n+'-'+(i+1)+' '+(n===5&&i===3?'회장실':stages[n-1].name),stats,speed,desc});
 }
 for(const [key,[name,info]] of Object.entries(subjects)){
  const speed=hotelMoves[key]?.speed??martStats[key]?.speed??cafeStats[key]?.speed??(key==='drunk'?48:65);
  if(r[key])add(key,key,name,r[key],speed,info+(key==='maid'?' 분무기 피해 '+r.spray:''));
  const elite=r.eliteStats?.[key==='enemy'?'elite_enemy':key]??(key==='enemy'?r.elite_enemy:null);
  if(elite)add('elite_'+key,key,name+' 엘리트',elite,speed,info);
 }
 const b=r.boss,k=b.kind;
 const dmg={enemy:n===4?'25 / 30 / 25':'18 / 22',rage:'18 / 22 / 20',drunk:'25 / 20',coin:n>=4?'30 / 25':'20 / 18',electric:'6 / 22',drink:'18 / 12',sample:'24 / 28',cart:'25 / 12',thief:n===4?30:25,captain:'32 / 24',director:26,chairman:'35 / 30 / 35 / 40 / 45'};
 add('boss_'+k,k,b.name,[b.hp,b.defense,dmg[k]],b.speed,chiefNotes[k]+(n===4&&k==='enemy'?', 원거리 화염 발사':'')+' · 피해 감소 '+Math.round(b.reduction*100)+'% · 넉백과 기절 면역');
});
const tabs={
 people:['직원',Object.keys(roster)],
 foes:['일반·엘리트',Object.keys(dossiers).filter(k=>!k.startsWith('boss_'))],
 bosses:['보스',Object.keys(dossiers).filter(k=>k.startsWith('boss_'))],
 weapons:['일반 무기',Object.keys(CONFIG.weapons).filter(k=>!combos[k])],
 extras:['보조',Object.keys(supports)],recipes:['조합',Object.keys(combos)]
};
function discovered(k){
 return roster[k]?collection.owned.includes(k):dossiers[k]?!!collection.counts[k]:!!collection.gear[k];
}
const progressOf=t=>tabs[t][1].filter(discovered).length;
function achievements(){
 const count=Object.values(collection.counts).reduce((a,b)=>a+b,0);
 const upgrades=Object.values(ranks).reduce((a,b)=>a+b,0);
 const rows=[
 ['firstCombo','첫 조합 무기 획득',progressOf('recipes'),1,50],
 ['allCombo','모든 조합 무기 사용',tabs.recipes[1].filter(k=>collection.used[k]).length,tabs.recipes[1].length,100],
 ['kills10','진상 1만 명 제압',count,10000,100],['kills50','진상 5만 명 제압',count,50000,200],
 ['training','영구 강화 25회',upgrades,25,100],['trained','영구 강화 완료',upgrades,Object.keys(ranks).length*5,200],
 ['half','일반 무기 도감 50%',progressOf('weapons'),7,50]
 ];
 for(const [key,pay] of Object.entries({weapons:100,extras:100,recipes:200,foes:150,bosses:200})){
  rows.push([key,tabs[key][0]+' 도감 100%',progressOf(key),tabs[key][1].length,pay]);
 }
 return rows;
}
function avatar(canvas,k){
 const g=canvas.getContext('2d'),s=canvas.width;
 g.imageSmoothingEnabled=false;
 if(!roster[k]&&!discovered(k)){
  g.fillStyle='#8194ae';g.textAlign='center';g.font='bold '+s*.6+'px sans-serif';g.fillText('?',s/2,s*.73);return;
 }
 let im=roster[k]?staffImage(k):asset(k),x=0,y=0,w=1,h=1;
 if(dossiers[k]){
  let t=dossiers[k].key;
  if(t==='rage')t='enemy';
  if(hotelFrames[t]){
   const [file,top,bottom,right]=hotelFrames[t];im=asset('hotel_'+file);y=top/320;w=right/320;h=(bottom-top)/320;
  }else if(t==='chairman'){im=asset('hotel_chairman');w=h=.5}
  else{
   im=asset(['sample','cart','thief'].includes(t)?'mart_'+t:['drink','electric'].includes(t)?'cafe_'+t:t+'_motion');w=h=.25;
  }
 }
 if(im)g.drawImage(im,x*im.width,y*im.height,w*im.width,h*im.height,0,0,s,s);
}
const gearNotes={fist:'전방 단일 타격',bat:'전방 부채꼴 광역 공격',hammer:'단일 타격과 넉백',frying_pan:'전방 80도 광역 공격과 기절',fly_swatter:'빠른 전방 단일 타격',
 boomerang:'관통 왕복 · 같은 적은 1회만 타격',bb:'직선 투사체',baseball:'공에 맞은 적 기절',megaphone:'전방에 적이 있을 때 음파 발사',rubber_ball:'적 사이를 튕기는 투사체',drone:'주변 적을 자동 조준해 비비탄 발사',spinning_top:'개체와 대상별로 0.8초마다 타격',lego:'장판에서 0.6초마다 피해',glue:'장판 이탈 후 0.5초까지 감속'};
function gearPage(k){
 const combo=combos[k],support=supports[k];
 const pair=key=>combos[key].parts.map(part=>(supports[part]||CONFIG.weapons[part]).name+' Lv.5').join(' + ');
 if(!discovered(k))return combo?'조합 성공 후 공개됩니다.<p>'+pair(k)+'</p>':'처음 획득하면 상세 기록이 열립니다.';
 const w=CONFIG.weapons[k];
 let html='<p>'+(combo?'조합 · ':'')+itemType(k)+' · 치명타 '+(meleeWeapons.has(k)?'적용':'미적용')+'</p>';
 if(combo)return html+pair(k)+'<p>'+combo.desc+'</p>공격력 '+w.damage+' · 간격 '+w.period+'초';
 html+='<p>'+(gearNotes[k]||support?.name||'')+'</p>';
 for(let i=1;i<=5;i++){
  const stat=support?null:weaponStats(k,i);
  const label=support?k==='pot_lid'?'반사 '+supportValue(k,i)+'% · 반사 피해 50% · 피해 감소 '+i*3+'%':support.desc(supportValue(k,i)):
   [stat.damage?'피해 '+Number(stat.damage.toFixed(2)):'','간격 '+Number(stat.period.toFixed(3))+'초',stat.count?stat.count+'개':'',stat.radius?'지름 '+Math.round(stat.radius*2)+' · '+Number(stat.lifetime.toFixed(2))+'초':'',stat.slow?'감속 '+Math.round(stat.slow*100)+'%':'',stat.targets?stat.targets+'명':'',k==='boomerang'?'크기 '+Math.round(40*1.1**(i-1)):''].filter(Boolean).join(' · ');
  html+='<div class="levelLine"><b>Lv.'+i+'</b> '+label+'</div>';
 }
 if(w)html+='<p>현재 영구 강화 반영</p>';
 for(const key of Object.keys(combos))if(combos[key].parts.includes(k))html+='<p>'+pair(key)+' → '+(discovered(key)?combos[key].name:'???')+'</p>';
 return html;
}
function currencyIcon(currency){
 const src=currency==='성과금'?'assets/items/icons/field_gold.png':'assets/ui/shop/welfare_card.png';
 return '<img class="currencyIcon" src="'+src+'" alt="'+currency+'">';
}
let deskShop=false,tab='people',currentFile='lee';
const fmtFunds=n=>n.toLocaleString('ko-KR');
function deskMessage(msg){
 $('deskNote').textContent=saveFailed?'저장할 수 없습니다. 브라우저 저장소를 확인해 주세요.':msg;
}
function openRecords(shop){
 deskShop=shop;tab='people';currentFile=collection.selected;
 $('records').showModal();paintFiles();
 $('files').querySelector('.chosen')?.scrollIntoView({block:'nearest',inline:'nearest'});
}
function paintFiles(message=''){
 const panel=$('records'),list=$('files'),view=$('fileView');
 if(!panel.open)return;
 const total=Object.values(tabs).flatMap(([,ids])=>ids);
 $('deskTitle').textContent=deskShop?'캐릭터 상점':'도감 · '+Math.floor(100*total.filter(discovered).length/total.length)+'%';
 $('funds').hidden=!deskShop;
 if(deskShop)$('funds').innerHTML=['성과금','복지 포인트'].map((label,i)=>
  '<span class="balanceChip">'+currencyIcon(label)+'<small aria-hidden="true">'+label+'</small><strong>'+fmtFunds(i?collection.points:gold)+'</strong></span>').join('');
 $('topUp').hidden=!deskShop;
 const categories=deskShop?{people:['직원 영입'],charge:['모의 충전']}:{...tabs,awards:['실적 보상']};
 const buttons=$('deskTabs');buttons.replaceChildren();
 for(const [key,[label,ids]] of Object.entries(categories)){
  const b=document.createElement('button');
  b.textContent=label+(ids?' '+progressOf(key)+'/'+ids.length:'');
  b.classList.toggle('chosen',key===tab);
  b.onclick=()=>{tab=key;currentFile=key==='people'?collection.selected:ids?.[0];list.scrollTop=0;paintFiles()};
  buttons.append(b);
 }
 const wide=tab==='charge'||tab==='awards';
 panel.classList.toggle('wide',wide);
 const scroll=list.scrollTop;
 list.replaceChildren();view.replaceChildren();view.scrollTop=0;
 deskMessage(message||(deskShop?'모든 직원의 능력치와 판정은 동일합니다.':'업무 자료실 · 직원 영입, 장비 획득, 조합 성공과 적 제압으로 기록을 수집하세요.'));
 if(tab==='charge'){
  list.innerHTML='<h3>복지 포인트 모의 충전</h3><p>포트폴리오용 체험 기능입니다. 실제 결제 없이 이 브라우저의 게임에만 반영됩니다.</p>';
  for(const n of [100,500,1000]){
   const b=document.createElement('button');b.textContent='◆ '+fmtFunds(n)+' 포인트 충전';
   b.onclick=()=>confirmOrder('모의 충전',fmtFunds(n)+' 복지 포인트를 무료로 충전할까요?',()=>{
    collection.points+=n;return '복지 포인트 +'+fmtFunds(n);
   });list.append(b);
  }
  return;
 }
 if(tab==='awards'){
  for(const [key,title,count,goal,n] of achievements()){
   const b=document.createElement('button'),paid=collection.paid[key];
   b.disabled=!!paid||count<goal;
   b.innerHTML='<strong>'+title+'</strong> '+fmtFunds(Math.min(goal,count))+' / '+fmtFunds(goal)+' <b>◆ '+n+' · '+(paid?'수령 완료':count>=goal?'받기':'진행 중')+'</b>';
   b.onclick=()=>{if(count>=goal&&awardOnce(key,n)){saveRewards();paintFiles('복지 포인트 +'+n);playCue('purchase')}};
   list.append(b);
  }
  list.scrollTop=scroll;return;
 }
 for(const k of tabs[tab][1]){
  const owned=discovered(k),person=roster[k],file=dossiers[k];
  const name=person?.name||file?.name||(combos[k]&&!owned?'???':(supports[k]||CONFIG.weapons[k]).name);
  const state=person&&k===collection.selected?'선택됨':owned?(person?'보유':'등록'):deskShop?currencyIcon(person.currency)+' '+fmtFunds(person.price):'미해금';
  const b=document.createElement('button');b.dataset.entry=k;
  b.classList.toggle('chosen',currentFile===k);
  b.innerHTML='<canvas width="120" height="120"></canvas><strong>'+name+'</strong><span>'+state+'</span>';
  avatar(b.firstChild,k);b.onclick=()=>{currentFile=k;paintFiles()};list.append(b);
  if(k!==currentFile)continue;
  view.innerHTML='<div class="fileHeader"><canvas width="240" height="240"></canvas><div><small>'+(person?person.team:file?'진상 관리 기록':'장비 관리 기록')+'</small><h3>'+name+'</h3></div></div><div class="fileInfo"></div>';
  avatar(view.querySelector('canvas'),k);
  const info=view.lastChild;
  if(person){
   if(owned)info.innerHTML='<strong>인사 기록 · '+person.age+'세</strong><p>'+person.bio+'</p><blockquote>'+person.quote+'</blockquote>';
   else info.innerHTML='<strong>열람 권한 없음</strong><p>영입하면 경력과 대표 대사가 공개됩니다.</p>';
   const action=document.createElement('button');action.className='deskAction';
   if(owned){
    action.disabled=k===collection.selected;
    action.textContent=action.disabled?'출동 인원으로 선택됨':'출동 인원으로 선택';
    action.onclick=()=>{if(!discovered(k))return;collection.selected=k;saveRewards();paintFiles(name+' 출동 준비 완료')};
   }else if(deskShop){
    const cash=person.currency==='성과금',balance=()=>cash?gold:collection.points;
    action.innerHTML=currencyIcon(person.currency)+' '+person.currency+' '+fmtFunds(person.price)+' · 영입';
    action.onclick=()=>{
     if(discovered(k))return;
     if(balance()<person.price)return deskMessage(person.currency+' 부족 · '+fmtFunds(person.price-balance())+' 더 필요합니다.');
     confirmOrder(name+' 영입',person.currency+' '+fmtFunds(person.price)+'을 사용합니다. 구매 후 잔액 '+fmtFunds(balance()-person.price),()=>{
      if(discovered(k)||balance()<person.price)return '구매 조건을 다시 확인해 주세요.';
      if(cash)gold-=person.price;else collection.points-=person.price;
      collection.owned.push(k);return name+' 영입 완료 · 인사 기록이 열렸습니다.';
     });
    };
   }else{action.textContent='상점에서 보기';action.onclick=()=>{deskShop=true;paintFiles()} }
   view.append(action);
  }else if(file){
   if(!owned){info.textContent='처음 제압하면 관리 기록이 열립니다.';continue}
   const select=document.createElement('select');select.setAttribute('aria-label','출몰 스테이지');
   file.places.forEach(({place},i)=>select.add(new Option(place,i)));
   const detail=document.createElement('div');info.append(select,detail);
   select.onchange=()=>{
    const {stats:[hp,def,dmg],speed,desc}=file.places[+select.value];
    detail.innerHTML='<p>체력 '+hp+'　방어력 '+def+'　이동속도 '+speed+'</p><p>공격력 '+dmg+'</p><p>'+desc+'</p><strong>누적 제압 '+fmtFunds(collection.counts[k])+'회</strong>';
   };select.onchange();
  }else info.innerHTML=gearPage(k);
 }
 list.scrollTop=scroll;
}
function confirmOrder(title,description,commit){
 $('orderTitle').textContent=title;$('orderText').textContent=description;
 $('approveOrder').onclick=()=>{
  if(!$('order').open)return;
  $('order').close();const message=commit();saveRewards();paintFiles(message);playCue('purchase');
 };
 $('order').showModal();
}
if(!lab){
 $('recruit').onclick=()=>openRecords(true);
 $('codex').onclick=()=>openRecords(false);
 $('deskClose').onclick=()=>$('records').close();
 $('cancelOrder').onclick=()=>$('order').close();
 $('topUp').onclick=()=>{tab='charge';paintFiles()};
 let retro=0;
 chapterPoints.forEach((n,i)=>{if(clearedChapters.has(i+1)&&awardOnce('chapter'+(i+1),n))retro+=n});
 if(retro)saveRewards();
 addEventListener('pagehide',()=>{if(recordTimer)saveRewards()});
}
requestAnimationFrame(loop);
loadAssets();
