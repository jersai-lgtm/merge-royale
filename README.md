# Merge Royale

Petit tower-defense à fusion (Phaser 3 + Vite). Base de projet pour itérer en local.

## Lancer
```bash
npm install
npm run dev
```
Puis ouvre l'URL affichée (http://localhost:5173).

## Structure
- `src/roster.js` — **toute la config data-driven**. Une ligne = un type d'unité (sprite, dégâts, cadence, comportement, effet). C'est ici qu'on ajoute / équilibre.
- `src/GameScene.js` — la logique de jeu (invocation, fusion, tir, ennemis, boss).
- `src/main.js` — démarrage Phaser.
- `public/assets/` — les sprite sheets (`sprite_<type>.png`).

## Ajouter un type
1. Mets ta feuille dans `public/assets/sprite_montype.png`
2. Ajoute sa taille de case dans `FRAMES` et une ligne dans `ROSTER` (roster.js)
3. C'est tout — le moteur la charge et l'anime automatiquement.

## Régler une animation qui rend mal
Ouvre la feuille concernée, compte les cases, et ajuste `idle:[a,b]` / `atk:[a,b]` dans `roster.js`.
Astuce : si une sheet IA "tremble", mets une seule frame (`idle:[0,0]`) et anime par code.

## Prochaines étapes pour que ça fasse "vrai jeu"
- **Son** : `this.load.audio('hit','assets/hit.mp3')` puis `this.sound.play('hit')` — énorme sur le ressenti.
- Des **assets cohérents** (packs itch.io / Kenney) plutôt que des sheets IA.
- Système d'évolution (fusion au palier max -> type supérieur).
