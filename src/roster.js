// ===== Constantes de jeu =====
export const W = 380, H = 640;
export const COLS = 5, ROWS = 3, CELL = 60, GAP = 9, CW = CELL + GAP;
export const LANEY = 80, GATEX = 46, SPAWNX = 372;
export const MANA_MAX = 10, SUMMON_COST = 3, MANA_REGEN = 1.4;

// ===== Le ROSTER : une ligne = un type. Ajoute / modifie ici. =====
// idle / atk = plages de frames dans la sprite sheet (a, b inclus).
// Si une anim rend mal, ouvre public/assets/sprite_<type>.png, compte les cases et ajuste.
export const FRAMES = {
  archer:[191,191], frost:[269,185], fire:[231,183],
  zeus:[197,212], brute:[184,208], trap:[196,193], dragon:[213,178],
};
export const ROSTER = {
  archer:{ sprite:'archer', idle:[0,3], atk:[10,13], dmg:8,  cd:550,  color:0x9ad36b, behavior:'shoot' },
  frost :{ sprite:'frost',  idle:[0,3], atk:[4,7],   dmg:10, cd:750,  color:0x22d3ee, behavior:'shoot', effect:'slow'  },
  fire  :{ sprite:'fire',   idle:[0,3], atk:[12,15], dmg:18, cd:1150, color:0xff7b29, behavior:'shoot', effect:'fire'  },
  zeus  :{ sprite:'zeus',   idle:[0,3], atk:[14,17], dmg:16, cd:1000, color:0x9fe8ff, behavior:'shoot', effect:'chain' },
  brute :{ sprite:'brute',  idle:[0,3], atk:[12,15], dmg:30, cd:1150, color:0xcfc08a, behavior:'shoot' },
  trap  :{ sprite:'trap',   idle:[0,3], atk:[10,13], dmg:0,  cd:2300, color:0x22d3ee, behavior:'trap'  },
};
export const PLAYABLE = Object.keys(ROSTER);

export const ENEMIES = [
  { kind:'zombie', color:0x6b8e4e, hp:55,  speed:40, rad:18 },
  { kind:'bat',    color:0x7c3aed, hp:32,  speed:66, rad:14 },
  { kind:'ogre',   color:0x9b2c2c, hp:120, speed:28, rad:24 },
];

export function lighten(c, a){
  const r=(c>>16)&255, g=(c>>8)&255, b=c&255;
  return (Math.round(r+(255-r)*a)<<16)|(Math.round(g+(255-g)*a)<<8)|Math.round(b+(255-b)*a);
}
