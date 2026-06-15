import Phaser from 'phaser';
import {
  W, H, COLS, ROWS, CELL, GAP, CW, LANEY, GATEX, SPAWNX,
  MANA_MAX, SUMMON_COST, MANA_REGEN, FRAMES, ROSTER, PLAYABLE, ENEMIES, lighten,
} from './roster.js';

export class GameScene extends Phaser.Scene {
  preload(){
    for (const k in FRAMES)
      this.load.spritesheet(k, `assets/sprite_${k}.png`, { frameWidth:FRAMES[k][0], frameHeight:FRAMES[k][1] });
  }
  create(){
    for (const k in ROSTER){ const d=ROSTER[k];
      this.anims.create({ key:k+'_idle', frames:this.anims.generateFrameNumbers(k,{start:d.idle[0],end:d.idle[1]}), frameRate:6,  repeat:-1 });
      this.anims.create({ key:k+'_atk',  frames:this.anims.generateFrameNumbers(k,{start:d.atk[0], end:d.atk[1]}),  frameRate:14, repeat:0 });
    }
    this.anims.create({ key:'dragon_idle', frames:this.anims.generateFrameNumbers('dragon',{start:0,end:3}), frameRate:5, repeat:-1 });

    this.ox=(W-(COLS*CELL+(COLS-1)*GAP))/2+CELL/2; this.oy=275;
    this.grid=[]; for(let r=0;r<ROWS;r++) this.grid.push(new Array(COLS).fill(null));
    this.enemies=[]; this.traps=[];
    this.lives=5; this.kills=0; this.maxLevel=1; this.mana=MANA_MAX; this.nextBoss=12;
    this.elapsed=0; this.spawnAcc=0; this.over=false; this.now=0;

    const lane=this.add.graphics().setDepth(0);
    lane.fillStyle(0x201d3a,0.7); lane.fillRoundedRect(GATEX-14,LANEY-30,SPAWNX-GATEX+24,64,10);
    lane.lineStyle(1,0x383563,0.8); lane.strokeRoundedRect(GATEX-14,LANEY-30,SPAWNX-GATEX+24,64,10);
    this.add.text(20,LANEY,'🏰',{fontSize:'30px'}).setOrigin(0.5).setDepth(1);
    const fr=this.add.graphics().setDepth(0); fr.lineStyle(2,0x383563,0.7);
    for(let x=20;x<W-10;x+=14) fr.lineBetween(x,184,x+7,184);

    const bg=this.add.graphics().setDepth(0);
    for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++){ const {x,y}=this.cellXY(c,r);
      bg.fillStyle(0x211f3d,1); bg.fillRoundedRect(x-CELL/2,y-CELL/2,CELL,CELL,11);
      bg.lineStyle(2,0x383563,1); bg.strokeRoundedRect(x-CELL/2,y-CELL/2,CELL,CELL,11); }

    const mx=W/2,my=505,mw=300;
    this.add.rectangle(mx,my,mw,12,0x000000,0.4).setStrokeStyle(1,0x383563).setDepth(0);
    this.manaFill=this.add.rectangle(mx-mw/2,my,mw,12,0x4aa3ff,1).setOrigin(0,0.5).setDepth(1);
    this.manaText=this.add.text(mx,my-16,'',{fontFamily:'system-ui',fontSize:'11px',color:'#9a96bf'}).setOrigin(0.5).setDepth(1);

    this.overlay=this.add.container(0,0).setDepth(1700).setVisible(false);
    this.overlay.add([ this.add.rectangle(W/2,H/2,W,H,0x14132b,0.85),
      this.add.text(W/2,H/2,'Défaite\nappuie sur Recommencer',{fontFamily:'Georgia,serif',fontSize:'23px',color:'#f5c451',align:'center',fontStyle:'bold'}).setOrigin(0.5) ]);

    this.input.on('dragstart',(p,o)=>o.setDepth(1000));
    this.input.on('drag',(p,o,dx,dy)=>{o.x=dx;o.y=dy;});
    this.input.on('dragend',(p,o)=>this.resolveDrop(o));
    this.input.keyboard.on('keydown-SPACE',()=>this.summon());
    const sb=document.getElementById('summon'); if(sb) sb.onclick=()=>this.summon();
    const rb=document.getElementById('reset');  if(rb) rb.onclick=()=>this.reset();
    this.time.addEvent({delay:2600,loop:true,callback:()=>this.blinkAll()});

    for(let i=0;i<3;i++) this.summon(true);
    this.updateStats();
  }
  cellXY(c,r){ return {x:this.ox+c*CW, y:this.oy+r*CW}; }
  emptyCells(){ const e=[]; for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++) if(!this.grid[r][c]) e.push([c,r]); return e; }
  eachUnit(fn){ for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++){ const u=this.grid[r][c]; if(u) fn(u); } }

  summon(instant){
    const free=instant===true; const e=this.emptyCells();
    if(e.length===0){ this.toast('Plateau plein — fusionne !'); return; }
    if(!free && this.mana<SUMMON_COST){ this.toast('Pas assez de mana'); return; }
    if(!free) this.mana-=SUMMON_COST;
    const [c,r]=Phaser.Utils.Array.GetRandom(e);
    this.makeUnit(c,r,Phaser.Utils.Array.GetRandom(PLAYABLE),1,!free);
  }
  makeUnit(c,r,key,level,animate){
    const def=ROSTER[key]; const [fw,fh]=FRAMES[def.sprite];
    const {x,y}=this.cellXY(c,r);
    const u=this.add.container(x,y).setDepth(1);
    const shadow=this.add.ellipse(0,17,36,11,0x000000,0.25);
    const sc=Math.min(50/fh,58/fw);
    const s=this.add.sprite(0,8,def.sprite).setScale(sc).setOrigin(0.5,0.82).play(key+'_idle');
    const lv=this.add.text(0,25,'Nv '+level,{fontFamily:'system-ui',fontSize:'11px',color:'#fff',fontStyle:'bold'}).setOrigin(0.5);
    u.add([shadow,s,lv]);
    u.key=key; u.def=def; u.sprite=s; u.lvlText=lv; u.cdLeft=def.cd;
    u.setData('col',c); u.setData('row',r); u.setData('key',key); u.setData('level',level);
    u.setSize(CELL,CELL);
    u.setInteractive(new Phaser.Geom.Rectangle(-CELL/2,-CELL/2,CELL,CELL),Phaser.Geom.Rectangle.Contains);
    this.input.setDraggable(u);
    this.grid[r][c]=u;
    if(animate){ u.setScale(0); this.tweens.add({targets:u,scale:1,duration:230,ease:'Back.Out'}); }
    return u;
  }
  attackAnim(u){
    if(!u.sprite||!u.sprite.active) return;
    this.tweens.add({targets:u.sprite,y:2,duration:80,yoyo:true,ease:'Quad.Out'});
    u.sprite.play({key:u.key+'_atk',repeat:0});
    u.sprite.once('animationcomplete',()=>{ if(u.sprite&&u.sprite.active) u.sprite.play({key:u.key+'_idle',repeat:-1}); });
  }
  resolveDrop(o){
    o.setDepth(1);
    const c=Math.round((o.x-this.ox)/CW), r=Math.round((o.y-this.oy)/CW);
    if(c<0||c>=COLS||r<0||r>=ROWS) return this.snap(o);
    const t=this.cellXY(c,r);
    if(Phaser.Math.Distance.Between(o.x,o.y,t.x,t.y)>CELL*0.7) return this.snap(o);
    const occ=this.grid[r][c];
    if(occ===o) return this.snap(o);
    if(!occ){ this.grid[o.getData('row')][o.getData('col')]=null; this.grid[r][c]=o; o.setData('col',c); o.setData('row',r);
      return void this.tweens.add({targets:o,x:t.x,y:t.y,duration:140,ease:'Quad.Out'}); }
    if(occ.getData('key')===o.getData('key') && occ.getData('level')===o.getData('level')) this.merge(o,occ);
    else this.snap(o);
  }
  snap(o){ const {x,y}=this.cellXY(o.getData('col'),o.getData('row')); this.tweens.add({targets:o,x,y,duration:160,ease:'Quad.Out'}); }
  merge(drag,tgt){
    this.grid[drag.getData('row')][drag.getData('col')]=null;
    if(drag.trap) this.killTrap(drag.trap);
    const nl=tgt.getData('level')+1;
    this.tweens.add({targets:drag,x:tgt.x,y:tgt.y,duration:120,ease:'Quad.In',onComplete:()=>{ this.tweens.killTweensOf(drag.sprite); drag.destroy(); }});
    this.time.delayedCall(120,()=>{
      tgt.setData('level',nl); tgt.lvlText.setText('Nv '+nl);
      this.tweens.add({targets:tgt,scale:{from:1,to:1.2},duration:120,yoyo:true,ease:'Quad.Out'});
      const f=this.add.circle(0,8,28,0xffffff,0.5); tgt.add(f);
      this.tweens.add({targets:f,alpha:0,scale:1.5,duration:280,onComplete:()=>f.destroy()});
      if(nl>this.maxLevel) this.maxLevel=nl; this.updateStats();
    });
  }
  addEyes(p,y,sep,size,white){ white=white||0xffffff;
    const wl=this.add.circle(-sep,y,size,white), wr=this.add.circle(sep,y,size,white);
    const pl=this.add.circle(-sep,y+1,Math.max(1.5,size*0.5),0x161616), pr=this.add.circle(sep,y+1,Math.max(1.5,size*0.5),0x161616);
    p.add([wl,wr,pl,pr]); return [wl,wr];
  }
  blinkAll(){ const l=[]; for(const e of this.enemies) if(e.alive) l.push(e);
    for(const o of l) if(o.eyes&&Math.random()<0.6) this.tweens.add({targets:o.eyes,scaleY:0.12,duration:80,yoyo:true}); }
  spawnEnemy(){ const c=Phaser.Utils.Array.GetRandom(ENEMIES); this.addEnemy(c,Math.round(c.hp*(1+this.elapsed/45)),c.speed*(1+this.elapsed/140)); }
  addEnemy(cfg,hp,speed){
    const rad=cfg.rad; const e=this.add.container(SPAWNX,LANEY).setDepth(300);
    const shadow=this.add.ellipse(0,rad-1,rad*1.9,rad*0.5,0x000000,0.22);
    const char=this.add.container(0,0); e.anim=[];
    if(cfg.kind==='bat'){ const wl=this.add.ellipse(-rad-2,-2,18,11,lighten(cfg.color,0.12)), wr=this.add.ellipse(rad+2,-2,18,11,lighten(cfg.color,0.12));
      char.add([wl,wr]); e.anim.push(wl,wr); this.tweens.add({targets:[wl,wr],scaleY:{from:1,to:0.35},duration:150,yoyo:true,repeat:-1,ease:'Sine.InOut'}); }
    const body=this.add.graphics(); body.fillStyle(cfg.color,1); body.fillCircle(0,0,rad);
    body.lineStyle(2,lighten(cfg.color,0.3),1); body.strokeCircle(0,0,rad); char.add(body);
    const eyes=this.addEyes(char,-rad*0.15,rad*0.36,Math.max(3,rad*0.22));
    const bw=42,by=-(rad+12);
    const barBg=this.add.rectangle(0,by,bw,5,0x000000,0.55).setOrigin(0.5);
    const barFill=this.add.rectangle(-bw/2,by,bw,5,0xff5252,1).setOrigin(0,0.5);
    e.add([shadow,char,barBg,barFill]);
    e.char=char; e.eyes=eyes; e.hpFill=barFill; e.hp=hp; e.maxHp=hp; e.speed=speed; e.alive=true; e.slowT=0; e.boss=false; e.rad=rad;
    this.tweens.add({targets:char,angle:{from:-5,to:5},duration:cfg.kind==='bat'?170:cfg.kind==='ogre'?520:380,yoyo:true,repeat:-1,ease:'Sine.InOut'});
    if(cfg.kind==='ogre') this.tweens.add({targets:char,scaleY:{from:1,to:0.9},duration:480,yoyo:true,repeat:-1,ease:'Sine.InOut'});
    this.enemies.push(e);
  }
  spawnBoss(){
    const hp=Math.round(420*(1+this.elapsed/30)); const rad=34;
    const e=this.add.container(SPAWNX,LANEY).setDepth(300);
    const shadow=this.add.ellipse(0,rad-2,rad*2,rad*0.5,0x000000,0.25);
    const char=this.add.container(0,0);
    const s=this.add.sprite(0,0,'dragon').setScale(Math.min(72/178,96/213)).setOrigin(0.5,0.72).play('dragon_idle');
    char.add(s); e.anim=[];
    const bw=66,by=-(rad+16);
    const barBg=this.add.rectangle(0,by,bw,6,0x000000,0.55).setOrigin(0.5);
    const barFill=this.add.rectangle(-bw/2,by,bw,6,0xf5c451,1).setOrigin(0,0.5);
    e.add([shadow,char,barBg,barFill]);
    e.char=char; e.hpFill=barFill; e.hp=hp; e.maxHp=hp; e.speed=22; e.alive=true; e.slowT=0; e.boss=true; e.rad=rad;
    this.tweens.add({targets:char,y:{from:0,to:-3},duration:600,yoyo:true,repeat:-1,ease:'Sine.InOut'});
    this.enemies.push(e); this.toast('⚔️ DRAGON !');
  }
  nearestEnemy(){ let b=null; for(const e of this.enemies){ if(!e.alive)continue; if(!b||e.x<b.x) b=e; } return b; }

  shoot(u,e){
    this.attackAnim(u);
    const p=this.add.circle(u.x,u.y-12,5,u.def.color).setDepth(500);
    this.tweens.add({targets:p,x:e.x,y:e.y,duration:200,ease:'Quad.In',onComplete:()=>{ p.destroy(); this.onHit(u,e); }});
  }
  onHit(u,e){
    if(!e.alive||e.hp<=0) return;
    const dmg=Math.round(u.def.dmg*u.getData('level'));
    this.applyDamage(e,dmg);
    const ef=u.def.effect;
    if(ef==='slow') this.slow(e,1500);
    else if(ef==='fire'){ this.aoe(e,Math.round(dmg*0.5),0xff7b29); this.burn(e,dmg); }
    else if(ef==='chain') this.chain(e,Math.round(dmg*0.6));
  }
  dropTrap(u){
    this.attackAnim(u);
    const tx=GATEX+72+u.getData('col')*14;
    if(u.trap&&u.trap.gfx.active){ u.trap.until=this.now+5000; return; }
    const g=this.add.graphics().setDepth(2);
    g.lineStyle(2,0x22d3ee,0.9); g.strokeCircle(tx,LANEY+16,30);
    g.fillStyle(0x22d3ee,0.12); g.fillCircle(tx,LANEY+16,30);
    u.trap={gfx:g,x:tx,r:34,until:this.now+5000}; this.traps.push(u.trap);
  }
  killTrap(t){ const i=this.traps.indexOf(t); if(i>=0) this.traps.splice(i,1); if(t.gfx&&t.gfx.active) t.gfx.destroy(); }
  aoe(e,splash,color){
    const ring=this.add.circle(e.x,e.y,50,color,0.3).setScale(0.2).setDepth(450);
    this.tweens.add({targets:ring,scale:1,alpha:0,duration:260,onComplete:()=>ring.destroy()});
    for(const o of this.enemies.slice()){ if(o===e||!o.alive)continue; if(Phaser.Math.Distance.Between(e.x,e.y,o.x,o.y)<=50) this.applyDamage(o,splash); }
  }
  burn(e,dmg){ e.burnEnd=this.now+2000; e.burnDps=dmg*0.5;
    if(!e.burnRing){ const r=this.add.circle(0,0,e.rad+2,0xff7b29,0).setStrokeStyle(2,0xff7b29,0.85); e.char.add(r); e.burnRing=r; } }
  chain(e,dmg){
    const hit=[e]; let from=e;
    for(let k=0;k<2;k++){ let best=null;
      for(const o of this.enemies){ if(!o.alive||hit.indexOf(o)>=0)continue;
        const d=Phaser.Math.Distance.Between(from.x,from.y,o.x,o.y); if(d<90&&(!best||d<best.d)) best={o,d}; }
      if(!best) break;
      const g=this.add.graphics().setDepth(550); g.lineStyle(2,0x9fe8ff,0.9); g.lineBetween(from.x,from.y,best.o.x,best.o.y);
      this.tweens.add({targets:g,alpha:0,duration:220,onComplete:()=>g.destroy()});
      this.applyDamage(best.o,dmg); hit.push(best.o); from=best.o;
    }
  }
  slow(e,ms){ e.slowT=Math.max(e.slowT,ms);
    if(!e.slowRing){ const s=this.add.circle(0,0,e.rad+3,0x22d3ee,0).setStrokeStyle(2,0x22d3ee,0.9); e.char.add(s); e.slowRing=s; } }
  applyDamage(e,dmg){
    e.hp-=dmg;
    const t=this.add.text(e.x,e.y-e.rad-6,'-'+dmg,{fontFamily:'system-ui',fontSize:'15px',color:'#ffd166',fontStyle:'bold'}).setOrigin(0.5).setDepth(900);
    this.tweens.add({targets:t,y:t.y-26,alpha:0,duration:600,ease:'Quad.Out',onComplete:()=>t.destroy()});
    const f=this.add.circle(0,0,e.rad,0xffffff,0.7); e.char.add(f);
    this.tweens.add({targets:f,alpha:0,duration:200,onComplete:()=>f.destroy()});
    this.tweens.add({targets:e.char,x:'+=5',duration:60,yoyo:true});
    e.hpFill.scaleX=Math.max(0,e.hp/e.maxHp);
    if(e.hp<=0) this.killEnemy(e);
  }
  cleanEnemy(e){ this.tweens.killTweensOf(e.char); if(e.anim&&e.anim.length) this.tweens.killTweensOf(e.anim); }
  killEnemy(e){
    if(!e.alive) return;
    e.alive=false; this.removeEnemy(e); this.cleanEnemy(e);
    this.tweens.add({targets:e,scaleX:0,scaleY:0,alpha:0,duration:200,ease:'Back.In',onComplete:()=>{ this.tweens.killTweensOf(e); e.destroy(); }});
    this.kills++; if(this.kills>=this.nextBoss){ this.nextBoss+=12; this.spawnBoss(); } this.updateStats();
  }
  reachGate(e){
    e.alive=false; this.removeEnemy(e); this.cleanEnemy(e);
    this.tweens.add({targets:e,alpha:0,duration:150,onComplete:()=>{ this.tweens.killTweensOf(e); e.destroy(); }});
    this.lives-=(e.boss?2:1); this.cameras.main.shake(160,0.012);
    const r=this.add.rectangle(W/2,H/2,W,H,0xff3b3b,0.32).setDepth(1500);
    this.tweens.add({targets:r,alpha:0,duration:300,onComplete:()=>r.destroy()});
    this.updateStats(); if(this.lives<=0) this.gameOver();
  }
  removeEnemy(e){ const i=this.enemies.indexOf(e); if(i>=0) this.enemies.splice(i,1); }

  update(time,delta){
    if(this.over) return;
    this.now=time; const dt=delta/1000; this.elapsed+=dt;
    this.mana=Math.min(MANA_MAX,this.mana+MANA_REGEN*dt);
    this.manaFill.scaleX=this.mana/MANA_MAX; this.manaText.setText('Mana '+Math.floor(this.mana)+'/'+MANA_MAX);
    this.spawnAcc+=delta; const interval=Math.max(850,1700-this.elapsed*14);
    if(this.spawnAcc>=interval){ this.spawnAcc=0; this.spawnEnemy(); }
    for(let i=this.traps.length-1;i>=0;i--){ const t=this.traps[i];
      if(this.now>=t.until){ t.gfx.destroy(); this.traps.splice(i,1); continue; }
      for(const e of this.enemies) if(e.alive&&Math.abs(e.x-t.x)<t.r) this.slow(e,200); }
    for(let i=this.enemies.length-1;i>=0;i--){ const e=this.enemies[i]; if(!e.alive)continue;
      if(e.burnEnd&&time<e.burnEnd){ e.hp-=e.burnDps*dt; e.hpFill.scaleX=Math.max(0,e.hp/e.maxHp); if(e.hp<=0){ this.killEnemy(e); continue; } }
      else if(e.burnRing){ e.burnRing.destroy(); e.burnRing=null; }
      let f=1; if(e.slowT>0){ e.slowT-=delta; f=0.45; if(e.slowT<=0&&e.slowRing){ e.slowRing.destroy(); e.slowRing=null; } }
      e.x-=e.speed*f*dt; if(e.x<=GATEX) this.reachGate(e); }
    this.eachUnit(u=>{ u.cdLeft-=delta;
      if(u.cdLeft<=0){
        if(u.def.behavior==='trap'){ this.dropTrap(u); u.cdLeft=u.def.cd; }
        else { const t=this.nearestEnemy(); if(t){ this.shoot(u,t); u.cdLeft=u.def.cd; } else u.cdLeft=100; }
      }});
  }
  toast(msg){ const t=this.add.text(W/2,H-14,msg,{fontFamily:'system-ui',fontSize:'14px',color:'#f5c451',fontStyle:'bold'}).setOrigin(0.5).setDepth(2000);
    this.tweens.add({targets:t,alpha:0,delay:800,duration:500,onComplete:()=>t.destroy()}); }
  updateStats(){ const el=document.getElementById('stats'); if(el) el.innerHTML=
    '<span>❤️ <b>'+Math.max(0,this.lives)+'</b></span><span>💀 <b>'+this.kills+'</b></span><span>⭐ <b>Nv '+this.maxLevel+'</b></span>'; }
  gameOver(){ this.over=true; this.overlay.setVisible(true); }
  reset(){
    this.eachUnit(u=>{ this.tweens.killTweensOf(u.sprite); if(u.trap) this.killTrap(u.trap); u.destroy(); });
    this.grid=[]; for(let r=0;r<ROWS;r++) this.grid.push(new Array(COLS).fill(null));
    for(const e of this.enemies){ this.cleanEnemy(e); e.destroy(); } this.enemies=[];
    for(const t of this.traps) if(t.gfx&&t.gfx.active) t.gfx.destroy(); this.traps=[];
    this.lives=5; this.kills=0; this.maxLevel=1; this.mana=MANA_MAX; this.nextBoss=12; this.elapsed=0; this.spawnAcc=0; this.over=false;
    this.overlay.setVisible(false); for(let i=0;i<3;i++) this.summon(true); this.updateStats();
  }
}
