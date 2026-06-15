import Phaser from 'phaser';
import {
  W, H, COLS, ROWS, CELL, GAP, CW, LANEY, GATEX, SPAWNX,
  MANA_MAX, SUMMON_COST, MANA_REGEN, FRAMES, ROSTER, PLAYABLE, ENEMIES, lighten,
} from './roster.js';

// Layout
const HUD_H   = 100;  // top HUD height
const LANE_B  = 193;  // lane area bottom
const GRID_OY = 221;  // center Y of grid row 0
const BOT_Y   = 448;  // bottom HUD top

export class GameScene extends Phaser.Scene {

  // ── Lifecycle ──────────────────────────────────────────────────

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

    this.ox = (W-(COLS*CELL+(COLS-1)*GAP))/2 + CELL/2;
    this.oy = GRID_OY;

    this._initState();
    this._buildBg();
    this._buildTopHud();
    this._buildLane();
    this._buildGrid();
    this._buildBotHud();
    this._buildOverlay();

    this.input.on('dragstart', (_p,o)=>o.setDepth(1000));
    this.input.on('drag',      (_p,o,dx,dy)=>{ o.x=dx; o.y=dy; });
    this.input.on('dragend',   (_p,o)=>this.resolveDrop(o));
    this.input.keyboard.on('keydown-SPACE', ()=>this.summon());
    this.time.addEvent({ delay:2600, loop:true, callback:()=>this.blinkAll() });

    this._startWave();
    for(let i=0;i<3;i++) this.summon(true);
    this._redrawHud();
  }

  _initState(){
    this.grid=[]; for(let r=0;r<ROWS;r++) this.grid.push(new Array(COLS).fill(null));
    this.enemies=[]; this.traps=[];
    this.castleHp=20; this.castleMaxHp=20;
    this.kills=0; this.maxLevel=1; this.mana=MANA_MAX;
    this.wave=0; this.waveLeft=0; this.waveTotal=0;
    this.waveBreak=false; this.waveBreakT=0;
    this.elapsed=0; this.spawnAcc=0; this.over=false; this.now=0;
  }

  // ── Static UI builders ─────────────────────────────────────────

  _buildBg(){
    this.add.rectangle(W/2, H/2, W, H, 0x080716).setDepth(0);
  }

  _buildTopHud(){
    const g = this.add.graphics().setDepth(10);
    // Panel
    g.fillGradientStyle(0x1a1640, 0x1a1640, 0x0e0c24, 0x0e0c24, 1);
    g.fillRect(0, 0, W, HUD_H);
    g.lineStyle(1, 0x3d3570, 0.9); g.lineBetween(0, HUD_H, W, HUD_H);

    // ── Castle section (left) ──
    this.add.text(30, 30, '🏰', {fontSize:'26px'}).setOrigin(0.5).setDepth(11);

    const hpW = 88, hpX = 58, hpY = 26;
    // HP bar background
    this.add.rectangle(hpX+hpW/2, hpY, hpW, 10, 0x0a0820)
      .setStrokeStyle(1, 0x3d3570, 1).setDepth(11);
    // HP bar fill
    this.castleHpFill = this.add.rectangle(hpX, hpY, hpW, 10, 0x22c55e)
      .setOrigin(0, 0.5).setDepth(12);
    // HP text
    this.castleHpText = this.add.text(hpX+hpW/2, hpY-13, '20/20',
      {fontFamily:'system-ui', fontSize:'9px', color:'#86efac'}).setOrigin(0.5).setDepth(12);

    // Lives dots
    this.livesDots = [];
    for(let i=0;i<5;i++){
      const dot = this.add.circle(hpX+8+i*16, hpY+14, 5, 0xef4444).setDepth(12);
      dot.setStrokeStyle(1, 0xfca5a5, 0.6);
      this.livesDots.push(dot);
    }

    // ── Wave section (center) ──
    this.waveLabel = this.add.text(W/2, 24, 'VAGUE 1',
      { fontFamily:'Georgia,serif', fontSize:'21px', color:'#f5c451', fontStyle:'bold',
        stroke:'#6b3e00', strokeThickness:4 }).setOrigin(0.5).setDepth(11);

    this.waveSubLabel = this.add.text(W/2, 50, '',
      {fontFamily:'system-ui', fontSize:'11px', color:'#8b7fd4'}).setOrigin(0.5).setDepth(11);

    // Wave progress bar
    this.add.rectangle(W/2, 72, 200, 6, 0x100d28)
      .setStrokeStyle(1, 0x3d3570, 0.6).setDepth(11);
    this.waveProg = this.add.rectangle(W/2-100, 72, 200, 6, 0x7c3aed)
      .setOrigin(0, 0.5).setDepth(12);
    this.waveProg.scaleX = 0;

    // ── Stats (right) ──
    this.killLabel = this.add.text(W-14, 20, '💀  0',
      {fontFamily:'system-ui', fontSize:'12px', color:'#f87171', fontStyle:'bold'})
      .setOrigin(1, 0.5).setDepth(11);
    this.bossCountdown = this.add.text(W-14, 42, '',
      {fontFamily:'system-ui', fontSize:'10px', color:'#c084fc'})
      .setOrigin(1, 0.5).setDepth(11);
    this.lvlLabel = this.add.text(W-14, 62, '⭐ Nv 1',
      {fontFamily:'system-ui', fontSize:'10px', color:'#fbbf24'})
      .setOrigin(1, 0.5).setDepth(11);
  }

  _buildLane(){
    const laneTop = HUD_H + 2;
    const g = this.add.graphics().setDepth(9);

    // Lane background
    g.fillStyle(0x0c0a20, 1); g.fillRect(0, laneTop, W, LANE_B - laneTop);

    // Path strip
    const pathTop = LANEY - 30, pathH = 60;
    g.fillStyle(0x161430, 1); g.fillRoundedRect(GATEX-6, pathTop, SPAWNX-GATEX+12, pathH, 8);
    g.lineStyle(1, 0x2a2660, 0.9); g.strokeRoundedRect(GATEX-6, pathTop, SPAWNX-GATEX+12, pathH, 8);

    // Dashed midline
    g.lineStyle(1, 0x2a2660, 0.5);
    for(let x=GATEX+12; x<SPAWNX-12; x+=20) g.lineBetween(x, LANEY, x+11, LANEY);

    // Dividers
    g.lineStyle(1, 0x221e48, 0.5); g.lineBetween(0, laneTop, W, laneTop);
    g.lineStyle(1, 0x221e48, 0.5); g.lineBetween(0, LANE_B, W, LANE_B);

    // Castle icon
    this.add.text(GATEX, LANEY, '🏯', {fontSize:'32px'}).setOrigin(0.5).setDepth(11);

    // Portal (right)
    const pg = this.add.graphics().setDepth(10);
    pg.fillStyle(0x4c1d95, 0.55); pg.fillCircle(SPAWNX+2, LANEY, 20);
    pg.lineStyle(2, 0x7c3aed, 0.9); pg.strokeCircle(SPAWNX+2, LANEY, 20);
    this.portalGlow = this.add.circle(SPAWNX+2, LANEY, 20, 0x7c3aed, 0).setDepth(10);
    this.add.text(SPAWNX+2, LANEY, '👾', {fontSize:'14px'}).setOrigin(0.5).setDepth(11);
  }

  _buildGrid(){
    const g = this.add.graphics().setDepth(9);

    // Outer panel
    const gL = this.ox - CELL/2 - 8;
    const gT = this.oy - CELL/2 - 8;
    const gW = COLS * CW - GAP + 16;
    const gH = ROWS * CW - GAP + 16;
    g.fillStyle(0x0c0a20, 1); g.fillRoundedRect(gL, gT, gW, gH, 12);
    g.lineStyle(2, 0x3d3570, 0.4); g.strokeRoundedRect(gL, gT, gW, gH, 12);

    // Cells
    for(let r=0;r<ROWS;r++) for(let c=0;c<COLS;c++){
      const {x,y} = this.cellXY(c,r);
      // Cell fill
      g.fillStyle(0x18163a, 1); g.fillRoundedRect(x-CELL/2, y-CELL/2, CELL, CELL, 9);
      // Top shimmer
      g.fillStyle(0x28245a, 0.35); g.fillRoundedRect(x-CELL/2+2, y-CELL/2+2, CELL-4, 10, 6);
      // Border
      g.lineStyle(1.5, 0x2f2b5c, 1); g.strokeRoundedRect(x-CELL/2, y-CELL/2, CELL, CELL, 9);
    }
  }

  _buildBotHud(){
    const g = this.add.graphics().setDepth(10);
    g.fillGradientStyle(0x0e0c24, 0x0e0c24, 0x080716, 0x080716, 1);
    g.fillRect(0, BOT_Y, W, H - BOT_Y);
    g.lineStyle(1, 0x3d3570, 0.8); g.lineBetween(0, BOT_Y, W, BOT_Y);

    // ── Mana orbs ──
    this.add.text(W/2, BOT_Y+14, 'MANA',
      {fontFamily:'system-ui', fontSize:'9px', color:'#3d3570', letterSpacing:3})
      .setOrigin(0.5).setDepth(11);

    this.manaOrbs = [];
    const orbR=8, orbSp=26, totalW=(MANA_MAX-1)*orbSp;
    const startX = (W-totalW)/2;
    for(let i=0;i<MANA_MAX;i++){
      const ox=startX+i*orbSp, oy=BOT_Y+38;
      // outer ring
      const ring = this.add.circle(ox, oy, orbR+2, 0x1e1b40).setDepth(11);
      ring.setStrokeStyle(1.5, 0x3730a3, 0.6);
      // fill gem
      const orb = this.add.circle(ox, oy, orbR, 0x3b82f6).setDepth(12);
      this.manaOrbs.push(orb);
    }
    this.manaText = this.add.text(W/2, BOT_Y+58, '10 / 10',
      {fontFamily:'system-ui', fontSize:'10px', color:'#4f46e5'}).setOrigin(0.5).setDepth(11);

    // ── Summon button ──
    const btnCX=W/2, btnCY=BOT_Y+118, btnW=234, btnH=56;
    const btnG = this.add.graphics().setDepth(11);
    // shadow
    btnG.fillStyle(0x000000, 0.4);
    btnG.fillRoundedRect(btnCX-btnW/2+4, btnCY-btnH/2+6, btnW, btnH, 14);
    // button body (amber gold)
    btnG.fillStyle(0xb45309, 1);
    btnG.fillRoundedRect(btnCX-btnW/2, btnCY-btnH/2, btnW, btnH, 14);
    // top highlight
    btnG.fillStyle(0xfbbf24, 1);
    btnG.fillRoundedRect(btnCX-btnW/2, btnCY-btnH/2, btnW, btnH/2+2, 14);
    btnG.fillStyle(0xd97706, 1);
    btnG.fillRect(btnCX-btnW/2, btnCY, btnW, 2);
    // border
    btnG.lineStyle(2, 0xfcd34d, 0.9);
    btnG.strokeRoundedRect(btnCX-btnW/2, btnCY-btnH/2, btnW, btnH, 14);

    this.add.text(btnCX, btnCY-9, '✨  INVOQUER',
      {fontFamily:'Georgia,serif', fontSize:'17px', color:'#1c1000', fontStyle:'bold'})
      .setOrigin(0.5).setDepth(13);
    this.add.text(btnCX, btnCY+12, `Coût : ${SUMMON_COST}  💎  mana`,
      {fontFamily:'system-ui', fontSize:'11px', color:'#78350f'})
      .setOrigin(0.5).setDepth(13);

    // Hit zone
    const hitBtn = this.add.rectangle(btnCX, btnCY, btnW, btnH, 0x000000, 0)
      .setInteractive().setDepth(14);
    hitBtn.on('pointerdown', ()=>{ this.tweens.add({targets:btnG,alpha:0.7,duration:70,yoyo:true}); this.summon(); });
    hitBtn.on('pointerover', ()=>{ this.game.canvas.style.cursor='pointer'; });
    hitBtn.on('pointerout',  ()=>{ this.game.canvas.style.cursor='default'; });

    // ── Reset button ──
    const rst = this.add.text(W/2, BOT_Y+174, '↺  Recommencer',
      {fontFamily:'system-ui', fontSize:'12px', color:'#3d3570'})
      .setOrigin(0.5).setDepth(12).setInteractive();
    rst.on('pointerdown', ()=>this.reset());
    rst.on('pointerover', ()=>{ rst.setStyle({color:'#8b7fd4'}); this.game.canvas.style.cursor='pointer'; });
    rst.on('pointerout',  ()=>{ rst.setStyle({color:'#3d3570'}); this.game.canvas.style.cursor='default'; });
  }

  _buildOverlay(){
    this.overlay = this.add.container(0,0).setDepth(1700).setVisible(false);
    const bg    = this.add.rectangle(W/2, H/2, W, H, 0x060514, 0.93);
    const skull = this.add.text(W/2, H/2-74, '💀', {fontSize:'56px'}).setOrigin(0.5);
    const title = this.add.text(W/2, H/2-8, 'DÉFAITE',
      {fontFamily:'Georgia,serif', fontSize:'36px', color:'#ef4444', fontStyle:'bold',
       stroke:'#7f1d1d', strokeThickness:4}).setOrigin(0.5);
    const sub   = this.add.text(W/2, H/2+40, 'Appuie sur  ↺ Recommencer',
      {fontFamily:'system-ui', fontSize:'13px', color:'#8b7fd4'}).setOrigin(0.5);
    this.overlay.add([bg, skull, title, sub]);
  }

  // ── HUD updaters ───────────────────────────────────────────────

  _redrawHud(){
    // Castle HP
    const r = Math.max(0, this.castleHp/this.castleMaxHp);
    this.castleHpFill.scaleX = r;
    this.castleHpFill.setFillStyle(r>0.5 ? 0x22c55e : r>0.25 ? 0xf59e0b : 0xef4444);
    this.castleHpText.setText(`${Math.max(0,this.castleHp)}/${this.castleMaxHp}`);

    // Lives dots
    const livesLeft = Math.round(this.castleHp / (this.castleMaxHp/5));
    for(let i=0;i<5;i++) this.livesDots[i].setFillStyle(i<livesLeft ? 0xef4444 : 0x1e1b3a);

    // Wave
    this.waveLabel.setText(`VAGUE  ${this.wave}`);
    if(this.waveBreak)
      this.waveSubLabel.setText('Prochaine vague...');
    else if(this.waveLeft>0)
      this.waveSubLabel.setText(`${this.waveLeft} ennemi${this.waveLeft>1?'s':''} à venir`);
    else
      this.waveSubLabel.setText('Élimine les ennemis !');

    // Progress bar
    const prog = this.waveTotal>0 ? Math.min(1,(this.waveTotal-this.waveLeft)/this.waveTotal) : 0;
    this.waveProg.scaleX = prog;

    // Right stats
    this.killLabel.setText(`💀  ${this.kills}`);
    const wUntil = 5 - ((this.wave-1) % 5);
    this.bossCountdown.setText(wUntil<=0 ? '⚡ BOSS ACTIF' : `⚡ Boss dans ${wUntil}v`);
    this.lvlLabel.setText(`⭐ Nv max  ${this.maxLevel}`);

    this._redrawMana();
  }

  _redrawMana(){
    const full = Math.floor(this.mana);
    for(let i=0;i<MANA_MAX;i++){
      this.manaOrbs[i].setFillStyle(i<full ? 0x3b82f6 : 0x1e1b40);
      this.manaOrbs[i].setAlpha(i<full ? 1 : 0.28);
    }
    this.manaText.setText(`${full} / ${MANA_MAX}`);
  }

  // ── Wave system ───────────────────────────────────────────────

  _startWave(){
    this.wave++;
    this.waveBreak = false;
    const boss = (this.wave % 5 === 0);
    this.waveTotal = boss ? Math.ceil((8+this.wave)/2) : 6+this.wave*2;
    this.waveLeft  = this.waveTotal;
    this.spawnAcc  = 0;
    if(boss){ this.time.delayedCall(600, ()=>{ if(!this.over) this.spawnBoss(); }); this.toast('⚡ VAGUE BOSS !'); }
    this._redrawHud();
  }

  _endWave(){
    if(this.waveBreak||this.over) return;
    this.waveBreak  = true;
    this.waveBreakT = 3800;
    this.toast(`✓  Vague ${this.wave} terminée !`);
    this._redrawHud();
  }

  // ── Grid helpers ──────────────────────────────────────────────

  cellXY(c,r){ return {x:this.ox+c*CW, y:this.oy+r*CW}; }
  emptyCells(){ const e=[]; for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++) if(!this.grid[r][c]) e.push([c,r]); return e; }
  eachUnit(fn){ for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++){ const u=this.grid[r][c]; if(u) fn(u); } }

  // ── Units ─────────────────────────────────────────────────────

  summon(instant){
    const free = instant===true;
    const e = this.emptyCells();
    if(e.length===0){ this.toast('Plateau plein — fusionne !'); return; }
    if(!free&&this.mana<SUMMON_COST){ this.toast('Pas assez de mana'); return; }
    if(!free) this.mana -= SUMMON_COST;
    const [c,r] = Phaser.Utils.Array.GetRandom(e);
    this.makeUnit(c, r, Phaser.Utils.Array.GetRandom(PLAYABLE), 1, !free);
    this._redrawMana();
  }

  makeUnit(c, r, key, level, animate){
    const def = ROSTER[key]; const [fw,fh] = FRAMES[def.sprite];
    const {x,y} = this.cellXY(c,r);
    const u = this.add.container(x,y).setDepth(20);

    const shadow = this.add.ellipse(0, 20, 40, 12, 0x000000, 0.3);
    const sc = Math.min(44/fh, 48/fw);
    const s  = this.add.sprite(0, 4, def.sprite).setScale(sc).setOrigin(0.5, 0.82).play(key+'_idle');

    // Level badge — colored gem in bottom-right
    const badgeBg  = this.add.circle(CELL/2-9, CELL/2-9, 10, def.color, 1);
    badgeBg.setStrokeStyle(1.5, 0xffffff, 0.25);
    const badgeTxt = this.add.text(CELL/2-9, CELL/2-9, level+'',
      {fontFamily:'system-ui', fontSize:'11px', fontStyle:'bold', color:'#fff'}).setOrigin(0.5);

    u.add([shadow, s, badgeBg, badgeTxt]);
    u.key=key; u.def=def; u.sprite=s; u.badgeBg=badgeBg; u.badgeTxt=badgeTxt; u.cdLeft=def.cd;
    u.setData('col',c); u.setData('row',r); u.setData('key',key); u.setData('level',level);
    u.setSize(CELL, CELL);
    u.setInteractive(new Phaser.Geom.Rectangle(-CELL/2,-CELL/2,CELL,CELL), Phaser.Geom.Rectangle.Contains);
    this.input.setDraggable(u);
    this.grid[r][c] = u;
    if(animate){ u.setScale(0); this.tweens.add({targets:u, scale:1, duration:220, ease:'Back.Out'}); }
    return u;
  }

  attackAnim(u){
    if(!u.sprite||!u.sprite.active) return;
    this.tweens.add({targets:u.sprite, y:-2, duration:75, yoyo:true, ease:'Quad.Out'});
    u.sprite.play({key:u.key+'_atk', repeat:0});
    u.sprite.once('animationcomplete', ()=>{ if(u.sprite&&u.sprite.active) u.sprite.play({key:u.key+'_idle', repeat:-1}); });
  }

  resolveDrop(o){
    o.setDepth(20);
    const c=Math.round((o.x-this.ox)/CW), r=Math.round((o.y-this.oy)/CW);
    if(c<0||c>=COLS||r<0||r>=ROWS) return this.snap(o);
    const t=this.cellXY(c,r);
    if(Phaser.Math.Distance.Between(o.x,o.y,t.x,t.y)>CELL*0.7) return this.snap(o);
    const occ=this.grid[r][c];
    if(occ===o) return this.snap(o);
    if(!occ){
      this.grid[o.getData('row')][o.getData('col')]=null; this.grid[r][c]=o;
      o.setData('col',c); o.setData('row',r);
      return void this.tweens.add({targets:o, x:t.x, y:t.y, duration:140, ease:'Quad.Out'});
    }
    if(occ.getData('key')===o.getData('key') && occ.getData('level')===o.getData('level'))
      this.merge(o,occ);
    else this.snap(o);
  }

  snap(o){ const {x,y}=this.cellXY(o.getData('col'),o.getData('row')); this.tweens.add({targets:o,x,y,duration:155,ease:'Quad.Out'}); }

  merge(drag, tgt){
    this.grid[drag.getData('row')][drag.getData('col')]=null;
    if(drag.trap) this.killTrap(drag.trap);
    const nl = tgt.getData('level')+1;
    this.tweens.add({targets:drag, x:tgt.x, y:tgt.y, duration:115, ease:'Quad.In',
      onComplete:()=>{ this.tweens.killTweensOf(drag.sprite); drag.destroy(); }});
    this.time.delayedCall(115, ()=>{
      tgt.setData('level',nl); tgt.badgeTxt.setText(nl+'');
      this.tweens.add({targets:tgt, scale:{from:1,to:1.28}, duration:120, yoyo:true, ease:'Back.Out'});
      const flash=this.add.circle(0,0,32,0xffffff,0.55); tgt.add(flash);
      this.tweens.add({targets:flash, alpha:0, scale:2, duration:310, onComplete:()=>flash.destroy()});
      // Star burst for milestone levels
      if(nl>=3){ const star=this.add.text(tgt.x,tgt.y-30,'⭐',{fontSize:'20px'}).setDepth(900).setOrigin(0.5);
        this.tweens.add({targets:star, y:tgt.y-60, alpha:0, duration:700, onComplete:()=>star.destroy()}); }
      if(nl>this.maxLevel){ this.maxLevel=nl; }
      this._redrawHud();
    });
  }

  // ── Enemies ───────────────────────────────────────────────────

  addEyes(p,y,sep,size,white){
    white=white||0xffffff;
    const wl=this.add.circle(-sep,y,size,white), wr=this.add.circle(sep,y,size,white);
    const pl=this.add.circle(-sep,y+1,Math.max(1.5,size*0.5),0x161616), pr=this.add.circle(sep,y+1,Math.max(1.5,size*0.5),0x161616);
    p.add([wl,wr,pl,pr]); return [wl,wr];
  }

  blinkAll(){
    for(const e of this.enemies) if(e.alive&&e.eyes&&Math.random()<0.6)
      this.tweens.add({targets:e.eyes, scaleY:0.12, duration:75, yoyo:true});
  }

  spawnEnemy(){
    const c = Phaser.Utils.Array.GetRandom(ENEMIES);
    this.addEnemy(c, Math.round(c.hp*(1+this.wave/7)), c.speed*(1+this.wave/25));
  }

  addEnemy(cfg, hp, speed){
    const rad=cfg.rad; const e=this.add.container(SPAWNX,LANEY).setDepth(300);
    const shadow=this.add.ellipse(0,rad-1,rad*1.9,rad*0.5,0x000000,0.22);
    const char=this.add.container(0,0); e.anim=[];
    if(cfg.kind==='bat'){
      const wl=this.add.ellipse(-rad-2,-2,18,11,lighten(cfg.color,0.12)),
            wr=this.add.ellipse( rad+2,-2,18,11,lighten(cfg.color,0.12));
      char.add([wl,wr]); e.anim.push(wl,wr);
      this.tweens.add({targets:[wl,wr],scaleY:{from:1,to:0.35},duration:150,yoyo:true,repeat:-1,ease:'Sine.InOut'});
    }
    const body=this.add.graphics();
    body.fillStyle(cfg.color,1); body.fillCircle(0,0,rad);
    body.lineStyle(2,lighten(cfg.color,0.3),1); body.strokeCircle(0,0,rad);
    char.add(body);
    const eyes=this.addEyes(char,-rad*0.15,rad*0.36,Math.max(3,rad*0.22));
    const bw=44, by=-(rad+14);
    const barBg  =this.add.rectangle(0,by,bw,6,0x000000,0.6).setOrigin(0.5);
    const barFill=this.add.rectangle(-bw/2,by,bw,6,0xef4444,1).setOrigin(0,0.5);
    e.add([shadow,char,barBg,barFill]);
    e.char=char; e.eyes=eyes; e.hpFill=barFill; e.hp=hp; e.maxHp=hp; e.speed=speed;
    e.alive=true; e.slowT=0; e.boss=false; e.rad=rad;
    this.tweens.add({targets:char,angle:{from:-5,to:5},
      duration:cfg.kind==='bat'?170:cfg.kind==='ogre'?520:380,yoyo:true,repeat:-1,ease:'Sine.InOut'});
    if(cfg.kind==='ogre')
      this.tweens.add({targets:char,scaleY:{from:1,to:0.9},duration:480,yoyo:true,repeat:-1,ease:'Sine.InOut'});
    this.enemies.push(e);
  }

  spawnBoss(){
    const hp=Math.round(500*(1+this.wave/8)); const rad=34;
    const e=this.add.container(SPAWNX,LANEY).setDepth(300);
    const shadow=this.add.ellipse(0,rad-2,rad*2,rad*0.5,0x000000,0.25);
    const char=this.add.container(0,0);
    const s=this.add.sprite(0,0,'dragon').setScale(Math.min(66/178,84/213)).setOrigin(0.5,0.72).play('dragon_idle');
    char.add(s); e.anim=[];
    const bw=70, by=-(rad+18);
    const barBg  =this.add.rectangle(0,by,bw,7,0x000000,0.6).setOrigin(0.5);
    const barFill=this.add.rectangle(-bw/2,by,bw,7,0xf5c451,1).setOrigin(0,0.5);
    e.add([shadow,char,barBg,barFill]);
    e.char=char; e.hpFill=barFill; e.hp=hp; e.maxHp=hp; e.speed=20; e.alive=true; e.slowT=0; e.boss=true; e.rad=rad;
    this.tweens.add({targets:char, y:{from:0,to:-4}, duration:600, yoyo:true, repeat:-1, ease:'Sine.InOut'});
    this.enemies.push(e);
    this.cameras.main.shake(220, 0.009);
    this.toast('🐉  DRAGON !');
  }

  nearestEnemy(){ let b=null; for(const e of this.enemies){ if(!e.alive)continue; if(!b||e.x<b.x) b=e; } return b; }

  // ── Combat ────────────────────────────────────────────────────

  shoot(u, e){
    this.attackAnim(u);
    const p=this.add.circle(u.x, u.y-10, 5, u.def.color).setDepth(500);
    this.tweens.add({targets:p, x:e.x, y:e.y, duration:190, ease:'Quad.In',
      onComplete:()=>{ p.destroy(); this.onHit(u,e); }});
  }

  onHit(u, e){
    if(!e.alive||e.hp<=0) return;
    const dmg = Math.round(u.def.dmg * u.getData('level'));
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
    for(const o of this.enemies.slice()){ if(o===e||!o.alive)continue;
      if(Phaser.Math.Distance.Between(e.x,e.y,o.x,o.y)<=50) this.applyDamage(o,splash); }
  }

  burn(e,dmg){
    e.burnEnd=this.now+2000; e.burnDps=dmg*0.5;
    if(!e.burnRing){ const r=this.add.circle(0,0,e.rad+2,0xff7b29,0).setStrokeStyle(2,0xff7b29,0.85); e.char.add(r); e.burnRing=r; }
  }

  chain(e,dmg){
    const hit=[e]; let from=e;
    for(let k=0;k<2;k++){ let best=null;
      for(const o of this.enemies){ if(!o.alive||hit.indexOf(o)>=0)continue;
        const d=Phaser.Math.Distance.Between(from.x,from.y,o.x,o.y);
        if(d<90&&(!best||d<best.d)) best={o,d}; }
      if(!best) break;
      const g=this.add.graphics().setDepth(550);
      g.lineStyle(2,0x9fe8ff,0.9); g.lineBetween(from.x,from.y,best.o.x,best.o.y);
      this.tweens.add({targets:g,alpha:0,duration:220,onComplete:()=>g.destroy()});
      this.applyDamage(best.o,dmg); hit.push(best.o); from=best.o;
    }
  }

  slow(e,ms){
    e.slowT=Math.max(e.slowT,ms);
    if(!e.slowRing){ const s=this.add.circle(0,0,e.rad+3,0x22d3ee,0).setStrokeStyle(2,0x22d3ee,0.9); e.char.add(s); e.slowRing=s; }
  }

  applyDamage(e,dmg){
    e.hp-=dmg;
    const t=this.add.text(e.x,e.y-e.rad-10,'-'+dmg,
      {fontFamily:'system-ui',fontSize:'14px',color:'#fde68a',fontStyle:'bold'}).setOrigin(0.5).setDepth(900);
    this.tweens.add({targets:t,y:t.y-28,alpha:0,duration:580,ease:'Quad.Out',onComplete:()=>t.destroy()});
    const f=this.add.circle(0,0,e.rad,0xffffff,0.65); e.char.add(f);
    this.tweens.add({targets:f,alpha:0,duration:180,onComplete:()=>f.destroy()});
    this.tweens.add({targets:e.char,x:'+=5',duration:55,yoyo:true});
    e.hpFill.scaleX=Math.max(0,e.hp/e.maxHp);
    if(e.hp<=0) this.killEnemy(e);
  }

  cleanEnemy(e){ this.tweens.killTweensOf(e.char); for(const a of e.anim) this.tweens.killTweensOf(a); }

  killEnemy(e){
    if(!e.alive) return;
    e.alive=false; this.removeEnemy(e); this.cleanEnemy(e);
    // Death burst
    const burst=this.add.circle(e.x,e.y,e.rad,0xffffff,0.7).setDepth(350);
    this.tweens.add({targets:burst,scale:2.5,alpha:0,duration:260,onComplete:()=>burst.destroy()});
    this.tweens.add({targets:e,scaleX:0,scaleY:0,alpha:0,duration:200,ease:'Back.In',
      onComplete:()=>{ this.tweens.killTweensOf(e); e.destroy(); }});
    this.kills++;
    this._redrawHud();
  }

  reachGate(e){
    e.alive=false; this.removeEnemy(e); this.cleanEnemy(e);
    this.tweens.add({targets:e,alpha:0,duration:140,onComplete:()=>{ this.tweens.killTweensOf(e); e.destroy(); }});
    this.castleHp -= (e.boss ? 5 : 1);
    this.cameras.main.shake(180, 0.014);
    const flash=this.add.rectangle(W/2,H/2,W,H,0xff2020,0.3).setDepth(1500);
    this.tweens.add({targets:flash,alpha:0,duration:280,onComplete:()=>flash.destroy()});
    this._redrawHud();
    if(this.castleHp<=0) this.gameOver();
  }

  removeEnemy(e){ const i=this.enemies.indexOf(e); if(i>=0) this.enemies.splice(i,1); }

  // ── Main loop ─────────────────────────────────────────────────

  update(time, delta){
    if(this.over) return;
    this.now=time; const dt=delta/1000; this.elapsed+=dt;

    // Mana regen
    this.mana=Math.min(MANA_MAX, this.mana+MANA_REGEN*dt);
    this._redrawMana();

    // Wave progression
    if(this.waveBreak){
      this.waveBreakT-=delta;
      if(this.waveBreakT<=0) this._startWave();
    } else {
      if(this.waveLeft>0){
        this.spawnAcc+=delta;
        const interval=Math.max(650,1500-this.wave*32);
        if(this.spawnAcc>=interval){
          this.spawnAcc=0; this.waveLeft--;
          this.spawnEnemy();
          this._redrawHud();
        }
      } else if(this.enemies.length===0){
        this._endWave();
      }
    }

    // Traps
    for(let i=this.traps.length-1;i>=0;i--){
      const t=this.traps[i];
      if(this.now>=t.until){ t.gfx.destroy(); this.traps.splice(i,1); continue; }
      for(const e of this.enemies) if(e.alive&&Math.abs(e.x-t.x)<t.r) this.slow(e,200);
    }

    // Enemy movement & burn
    for(let i=this.enemies.length-1;i>=0;i--){
      const e=this.enemies[i]; if(!e.alive) continue;
      if(e.burnEnd&&time<e.burnEnd){
        e.hp-=e.burnDps*dt; e.hpFill.scaleX=Math.max(0,e.hp/e.maxHp);
        if(e.hp<=0){ this.killEnemy(e); continue; }
      } else if(e.burnRing){ e.burnRing.destroy(); e.burnRing=null; }
      let f=1;
      if(e.slowT>0){ e.slowT-=delta; f=0.45; if(e.slowT<=0&&e.slowRing){ e.slowRing.destroy(); e.slowRing=null; } }
      e.x-=e.speed*f*dt;
      if(e.x<=GATEX) this.reachGate(e);
    }

    // Unit attacks
    this.eachUnit(u=>{
      u.cdLeft-=delta;
      if(u.cdLeft<=0){
        if(u.def.behavior==='trap'){ this.dropTrap(u); u.cdLeft=u.def.cd; }
        else { const t=this.nearestEnemy(); if(t){ this.shoot(u,t); u.cdLeft=u.def.cd; } else u.cdLeft=100; }
      }
    });
  }

  // ── Utilities ─────────────────────────────────────────────────

  toast(msg){
    const t=this.add.text(W/2, BOT_Y-20, msg,
      {fontFamily:'system-ui',fontSize:'14px',color:'#f5c451',fontStyle:'bold',
       stroke:'#1c0c00',strokeThickness:3}).setOrigin(0.5).setDepth(2000);
    this.tweens.add({targets:t,y:t.y-18,alpha:0,delay:500,duration:480,onComplete:()=>t.destroy()});
  }

  gameOver(){ this.over=true; this.overlay.setVisible(true); }

  reset(){
    this.eachUnit(u=>{ this.tweens.killTweensOf(u.sprite); if(u.trap) this.killTrap(u.trap); u.destroy(); });
    this.grid=[]; for(let r=0;r<ROWS;r++) this.grid.push(new Array(COLS).fill(null));
    for(const e of this.enemies){ this.cleanEnemy(e); e.destroy(); } this.enemies=[];
    for(const t of this.traps) if(t.gfx&&t.gfx.active) t.gfx.destroy(); this.traps=[];
    this._initState();
    this.overlay.setVisible(false);
    this._startWave();
    for(let i=0;i<3;i++) this.summon(true);
    this._redrawHud();
  }
}
