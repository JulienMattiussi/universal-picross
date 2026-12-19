# Universal Picross — Agent File

## Description du projet

Application web de **picross / nonogramme** entièrement front-end, sans backend.
L'utilisateur peut générer des puzzles, jouer manuellement, importer un puzzle depuis une image ou une photo, transformer n'importe quelle photo en puzzle jouable, et demander une résolution automatique.

L'application fonctionne sur mobile et desktop, peut être installée comme une PWA, supporte le mode hors-ligne et le dark mode.

---

## Stack technique

| Outil | Usage |
|---|---|
| React 19 + TypeScript | UI |
| Vite 8 | Build / dev server |
| Tailwind CSS v4 | Styles (via `@tailwindcss/vite`) |
| Zustand | État global (jeu, debug, paramètres, i18n) |
| Vitest + Testing Library | Tests unitaires et composants |
| Playwright | Tests e2e |
| Prettier | Formatage |
| ESLint (typescript-eslint) | Linting |
| vite-plugin-pwa | Service Worker + manifest |

---

## Architecture

```
src/
├── lib/                   # Logique pure, zéro React
│   ├── types.ts
│   ├── clues.ts                # Calcul d'indices + getClueStatuses
│   ├── solver.ts               # solve + countSolutions (unicité)
│   ├── generator.ts            # generatePuzzle (async, Web Worker)
│   ├── generatorWorker.ts      # Worker dédié à la génération
│   ├── uniqueness.ts           # Retouche d'une grille pour une solution unique (générateur, photo)
│   ├── runWorker.ts            # Calcul ponctuel dans un Web Worker, annulable
│   ├── corpus/                 # Corpus de reconnaissance : images avec solution transcrite
│   │   ├── types.ts            # OcrFixture, ClueLayout, GridShape
│   │   ├── fixtures/           # Une fixture par image (solution transcrite)
│   │   ├── checkFixture.ts     # Contrôle d'une transcription (totaux, unicité)
│   │   └── index.ts            # OCR_FIXTURES
│   ├── recognition/            # Reconnaissance d'un picross dans une image (sans DOM, cf. plus bas)
│   │   ├── types.ts            # Raster, LineHypothesis, ClueHypotheses, DecodeResult
│   │   ├── raster.ts           # Luminance et flou d'un Raster
│   │   ├── resample.ts         # Homographies, réduction, redressement d'un Raster
│   │   ├── lineFamilies.ts     # Traits droits même inclinés (Hough), en deux familles
│   │   ├── rectify.ts          # Redressement d'une photo (points de fuite)
│   │   ├── edgeMap.ts          # Carte des contrastes d'un axe (captures d'écran)
│   │   ├── ridgeMap.ts         # Profils de crêtes (photos : moiré, flou, dégradés)
│   │   ├── latticeChains.ts    # Étape A sans clic : traits candidats, suites à pas constant
│   │   ├── gridLattice.ts      # Étape A sans clic : couple de suites qui se croisent, côté des indices
│   │   ├── hintedLattice.ts    # Étape A avec deux cases touchées (photos)
│   │   ├── morphology.ts       # Minimum, maximum glissants, chapeau haut-de-forme noir
│   │   ├── clueInk.ts          # Étape B : encre des zones d'indices, traits retirés
│   │   ├── inkBlobs.ts         # Étape B : taches d'encre d'une bande
│   │   ├── clueGlyphs.ts       # Étape B : chiffres, séparateurs, fin des indices
│   │   ├── clueNumbers.ts      # Étape B : découpages en nombres (segmentClues)
│   │   ├── glyphFeatures.ts    # Étape C : un chiffre ramené à une image 16×16
│   │   ├── digitNet.ts         # Étape C : classifieur de chiffres (petit réseau de neurones)
│   │   ├── digitWeights.ts     # Étape C : poids livrés, générés par `make train-digits`
│   │   ├── readClues.ts        # Étapes B et C : lectures possibles de chaque ligne
│   │   ├── detectGrid.ts       # Étape A sans clic complète (redressement + détection)
│   │   ├── decode.ts           # Étape D : décodage des indices sous contraintes
│   │   ├── recognizePuzzle.ts  # Les étapes telles que l'interface les enchaîne, contrôle des indices
│   │   ├── recognitionWorker.ts   # Worker : toute la reconnaissance hors du fil de l'interface
│   │   └── recognitionSession.ts  # Client du worker (une session par image)
│   ├── photo/                  # Photo vers puzzle
│   │   ├── drawing.ts          # Photo → dessin : luminosité des cases, réglages, nettoyage
│   │   ├── toPuzzle.ts         # Client du worker de retouche
│   │   └── worker.ts           # Worker : lance la retouche hors du fil de l'interface
│   ├── library.ts              # Picrossothèque : entrée, résultats (statut, meilleur temps), durées
│   └── thumbnail.ts            # Vignette JPEG d'une image (seul module de lib/ qui touche au DOM)
├── store/
│   ├── gameStore.ts     # Zustand — état de jeu (puzzle, grid, status, cheated, libraryId)
│   ├── libraryStore.ts  # Zustand — picrossothèque, persistée en localStorage
│   ├── debugStore.ts    # Zustand — mode diagnostic (Ctrl+D)
│   └── settingsStore.ts # Zustand — paramètres (darkMode)
├── i18n/
│   ├── types.ts         # Locale, TranslationKeys (contrat typé)
│   ├── i18nStore.ts     # Zustand — langue + persistence localStorage
│   ├── useTranslation.ts
│   └── translations/    # fr.ts, en.ts, de.ts, it.ts, es.ts, index.ts
├── hooks/
│   ├── useGame.ts
│   ├── useTimer.ts
│   ├── useLibrary.ts    # Lancer une partie en la rangeant, noter les victoires
│   └── useCamera.ts
├── components/
│   ├── ui/              # Button, BackButton, Spinner
│   ├── game/            # Cell, ClueCell, ClueList, GameGrid, GameBoard,
│   │                    # InputModeToggle, VictoryOverlay
│   ├── solver/          # SolverPanel
│   ├── capture/         # ImageUploader, CameraCapture, CaptureTile (source d'une image)
│   ├── recognition/     # RecognitionPanel (import d'un picross), RecognitionSteps, GridTapSelector,
│   │                    # GridPreview, GridIcon, ClueReview, RasterCanvas, Duration
│   ├── photoToPuzzle/   # PhotoToPuzzlePanel, DrawingControls, PixelPreview
│   ├── library/         # LibraryCard
│   ├── home/            # HomeAction (grand bouton de l'accueil)
│   └── corpus/          # FixtureBoard (grille en lecture seule pour la relecture)
└── pages/
    ├── HomePage.tsx     # Actions : image, photo, photo→puzzle, picrossothèque, génération
    ├── LibraryPage.tsx  # Picrossothèque
    ├── GamePage.tsx     # Import/photo→puzzle + jeu, breadcrumb retour
    ├── OptionsPage.tsx  # Langue, dark mode
    └── FixtureReviewPage.tsx  # Debug : relecture des fixtures
tests/
├── unit/          # Vitest — logique pure + i18n
├── component/     # Vitest + Testing Library
├── bench/         # Banc de reconnaissance dans Node (`make bench`, sharp pour décoder les images)
│   └── digits/    # Entraînement du classifieur de chiffres (`make train-digits`)
├── helpers/       # Outils partagés par les tests (OCR simulé…)
└── e2e/           # Playwright
```

---

## Navigation

L'application utilise une **navigation par état** (pas de router), gérée dans `App.tsx` :
- `page: 'home' | 'game' | 'options' | 'library' | 'fixtures'`
- `importMode: 'image' | 'camera' | 'photo' | undefined` pour distinguer import d'un picross, photo→puzzle, et génération.
- Les callbacks `onImport`, `onGenerated`, `onBack`, `onOptions`, `onLibrary` relient les pages. `gameOrigin` dit où revient le retour du jeu (accueil ou picrossothèque).
- **Important** : quand on navigue vers le jeu en mode import, le store de jeu est reset (`status: 'idle'`) pour éviter que le panneau d'import soit court-circuité par un puzzle précédent encore en mémoire.
- GamePage utilise un état local `importDone` pour savoir quand passer du panel d'import au jeu.
- GamePage route vers `RecognitionPanel` (modes `image`/`camera`) ou `PhotoToPuzzlePanel` (mode `photo`).

---

## Contraintes techniques

- **100% front-end** : aucun appel à un serveur externe, pas de backend, pas d'API distante.
- **Pas de SSR** : Vite SPA uniquement. Ne pas introduire Next.js ou Remix.
- **Alias `@/`** pointe vers `src/`. Toujours utiliser cet alias pour les imports internes, jamais de chemins relatifs `../../`.
- **Tailwind v4** : utiliser `@import 'tailwindcss'` dans le CSS, pas de fichier `tailwind.config.js`. Les classes utilitaires sont la norme — pas de CSS custom sauf dans `index.css` et `theme.css`.
- **Node 26** (`.nvmrc`) : lancer `nvm use` avant toute commande npm. TypeScript reste en 6.0 tant que `typescript-eslint` ne supporte pas TypeScript 7.
- **Tests e2e sur le port 5180** (`playwright.config.ts`, `--strictPort`) avec la locale `fr-FR` : évite de réutiliser un autre serveur Vite ouvert sur 5173, et les tests ciblent les libellés français.
- **TypeScript strict** : `noUnusedLocals`, `noUnusedParameters`, `erasableSyntaxOnly` sont activés. Ne pas désactiver ces options.
- **Pas de dépendances inutiles** : préférer les solutions custom légères quand la complexité est faible (ex : i18n custom plutôt que i18next pour ~110 clés).
- **Reconnaissance** : la logique est dans `src/lib/recognition/`, un module par responsabilité, chacun < 300 lignes.

---

## Règles de développement

### Structure
- `src/lib/` contient uniquement de la **logique pure** (fonctions, types, algorithmes) — zéro import React.
- `src/lib/recognition/` contient la reconnaissance d'un picross dans une image, `src/lib/corpus/` les images de référence qui la mesurent.
- `src/store/` contient uniquement les stores Zustand.
- `src/hooks/` contient uniquement des hooks React.
- `src/i18n/` contient tout le système de traduction (types, store, hook, fichiers de traduction).
- `src/components/` est organisé par domaine fonctionnel (`game/`, `ui/`, `recognition/`, `photoToPuzzle/`…), pas par type technique.
- Chaque composant est dans son propre fichier. Pas de fichier `index.ts` barrel sauf pour les modules multi-fichiers (`corpus/`, `translations/`).
- **Surveiller la taille des fichiers** : au-delà de ~300 lignes, envisager un découpage. Fichiers critiques à surveiller : `clueNumbers.ts` (~285 lignes), `clueGlyphs.ts` (~275 lignes), `HomePage.tsx` (~195 lignes).

### Composants
- Composants simples, unitaires, avec une seule responsabilité.
- Les props sont typées via des interfaces locales (pas de `React.FC<>`).
- Les interactions utilisateur dans `GameGrid.tsx` :
  - **Clic gauche** : fill/unfill selon le `inputMode` (fill, mark, erase).
  - **Clic droit** : toujours mark/unmark, avec support du drag (glisser).
  - **Long-press** (mobile, 400ms) : bascule mark en mode fill uniquement.
  - **Drag** : fonctionne pour les 3 modes (fill, mark, erase) + clic droit.
- **Annuler** (bouton du jeu, Ctrl+Z) : un geste entier s'annule d'un coup. `GamePage` appelle `beginStroke` au début de chaque toucher sur la grille (`onPointerDownCapture`), qui range la grille de départ dans `history` ; un geste qui n'a rien changé est ignoré (`undoableHistory`). Historique vidé à chaque nouvelle partie, plus d'annulation une fois gagné.
- Le calcul de `cellSize` s'adapte à la taille de la grille et de l'écran :
  - **Desktop** (>= 640px) : taille fixe de 32px.
  - **Mobile** (< 640px) : calculé pour que `(maxRowClueCount + cols) * cellSize` tienne dans la largeur de l'écran, min 12px. Ne pas appliquer de contrainte de largeur sur desktop (régression constatée).
- Les **séparateurs épais** (toutes les 5 cases) ne s'affichent que si la grille est un multiple de 5 dans les deux dimensions.

### Indices visuels (ClueStatuses)
- `getClueStatuses(clue, cells)` dans `clues.ts` retourne un statut par indice :
  - Calcul exact par `feasibleStarts` : les positions encore possibles de chaque bloc, compte tenu des cases jouées (les croix comptant comme cases vides). Ne pas revenir à des approximations (appariement glouton des groupes, calcul par segments) : elles grisaient un groupe mal placé et rougissaient des indices encore possibles.
  - `completed` (grisé) : à toutes ses positions possibles, le bloc tombe sur des cases déjà remplies, sans exiger de croix autour.
  - `impossible` (rouge) : un bloc n'a plus aucune position possible, la ligne ne peut plus être complétée.
- Les statuts sont calculés dans `GameBoard` et propagés via `ClueList` → `ClueCell`.

### Internationalisation (i18n)
- **Solution custom sans dépendance** : Zustand store + fichiers de traduction typés.
- 5 langues : français (défaut), anglais, allemand, italien, espagnol.
- ~110 clés organisées par namespace (`home`, `game`, `solver`, `recognition`, `photoToPuzzle`, `library`, etc.).
- `TranslationKeys` dans `i18n/types.ts` est le contrat — TypeScript garantit la structure de chaque fichier de traduction, et les tests unitaires vérifient l'absence de valeurs vides.
- `useTranslation()` retourne l'objet typé `t` — autocomplétion complète, pas de clés string.
- Interpolation simple par `.replace('{var}', value)` au site d'appel.
- La langue est persistée en `localStorage` (clé `picross-locale`).
- **Toutes les strings UI passent par `t.xxx.yyy`** — pas de texte en dur dans les composants.
- Les constantes définies au niveau module qui contiennent des labels doivent être recalculées dans le corps du composant pour accéder au hook `useTranslation()`.

### Thème, couleurs et dark mode
- Le thème est centralisé dans **`src/theme.css`** via la directive `@theme` de Tailwind v4.
- **Dark mode** : implémenté via des **CSS custom properties sémantiques** définies dans `:root` (light) et `.dark` (dark) dans `theme.css`. La classe `.dark` est appliquée sur `<html>` par `settingsStore`.
- **Règle critique** : ne jamais utiliser de couleurs Tailwind en dur dans les composants (`bg-white`, `text-gray-700`, `bg-gray-100`, etc.). Toujours utiliser les **tokens sémantiques** :
  - Surfaces : `bg-surface`, `bg-surface-card`, `bg-surface-secondary`, `bg-surface-tertiary`, `bg-surface-inverse`
  - Texte : `text-txt`, `text-txt-secondary`, `text-txt-tertiary`, `text-txt-muted`, `text-txt-disabled`, `text-txt-inverse`
  - Bordures : `border-brd`, `border-brd-strong`, `border-brd-heavy`
  - Jeu : `bg-cell-filled`, `bg-cell-empty`
  - Statuts : `text-status-success`, `text-status-error`, `text-warn-text`, `bg-warn-bg`, `border-warn-border`, `bg-error-cell`
  - UI : `bg-toggle-off`
- Les couleurs `primary-*` (orange) restent des tokens Tailwind classiques (pas de remapping dark).
- Le dark mode est persisté en `localStorage` (clé `picross-settings`), toggle dans la page Options.

### Favicon, OG image et SEO
- **`public/favicon.svg`** : grille picross 5×6 fond orange, forme U en blanc.
- Le favicon est aussi affiché dans le header de `HomePage.tsx` via `<img src="/favicon.svg" />`.
- La couleur de fond du favicon (`fill` sur le `<rect>`) doit rester cohérente avec `primary-600`.
- Syntaxe SVG native pour la transparence : `stroke-opacity="0.2"` — ne pas utiliser `rgba()`.
- **OG image** : `public/og-image.png` (1200×630) pour Discord, Twitter, etc. Meta tags dans `index.html`, avec des URL absolues (`og:url`, `og:image`, `twitter:image`, `canonical`) sur le domaine de production https://universal-picross.yavadeus.dev/ : à changer si le domaine change.

### Style
- **Prettier** est configuré (`.prettierrc`) : single quotes, no semi, trailing comma, printWidth 100.
- Toujours lancer `npm run format` avant de commiter.
- Pas d'emoji dans le code source sauf dans l'UI (labels de boutons).
- Pas de commentaires redondants avec le code. Commenter uniquement ce qui n'est pas évident.

### État global
- L'état de jeu passe **exclusivement** par `useGameStore` (Zustand).
- Les paramètres utilisateur (darkMode) passent par `useSettingsStore` (persisté en localStorage).
- La picrossothèque passe par `useLibraryStore` (persistée en localStorage).
- La langue passe par `useI18nStore` (persisté en localStorage).
- Les composants n'utilisent pas `useState` pour l'état de jeu — uniquement pour l'état local UI.
- Les actions du store (`fillCell`, `markCell`, `clearCell`, `reset`…) sont exposées via le hook `useGame`.
- **Attention aux closures** : dans les `setTimeout` ou callbacks asynchrones, lire le state depuis `useXxxStore.getState()` et non depuis la closure du render (la valeur peut être stale).

### Générateur
- `generatePuzzle()` est **asynchrone** et tourne dans un **Web Worker** (`generatorWorker.ts`).
- `generateUniquePuzzle` (dans le worker) tire une grille au hasard et la retouche (`adjustForUniqueness`, sans solveur complet) jusqu'à ce que la logique ligne par ligne suffise : solution unique, trouvable sans deviner. Ne jamais tester l'unicité en comparant `solve()` à la grille tirée : le solveur rend une solution, pas la preuve qu'elle est seule. Le calcul est synchrone et peut durer sur les grandes grilles : le Web Worker est indispensable.
- Accepte un `AbortSignal` : l'annulation appelle `worker.terminate()` instantanément. Les calculs ponctuels dans un worker (génération, retouche de photo vers puzzle) passent par `runWorker` (`src/lib/runWorker.ts`) ; la reconnaissance garde son propre client (`RecognitionSession`), qui sert plusieurs requêtes.
- HomePage affiche un spinner pendant la génération avec un bouton Annuler.
- **Règle critique** : ne jamais remettre `solve()` ou la boucle de génération sur le thread principal — même avec `setTimeout` ou `await`, un `solve()` synchrone de plusieurs secondes gèle le navigateur et empêche l'UI de réagir.

### Solveur
- L'algorithme : **propagation de contraintes itérative** en premier, **backtracking** en fallback.
- La résolution d'une ligne (`solveLine`) est une **programmation dynamique** sur les états (blocs posés, prochaine case libre) : ne jamais revenir à l'énumération de tous les placements, combinatoire sur les lignes longues (plusieurs secondes sur un 30×20).
- `countSolutions(puzzle, limit = 2)` compte les solutions en s'arrêtant à `limit` : `=== 1` signifie solution unique.
- Le solveur est synchrone — utilisé sur le thread principal (bouton "Résoudre") et dans les Web Workers (génération, photo→puzzle).
- Quand utilisé via le bouton, `cheated = true` → victoire affiche "Tricheur !".

### Mode diagnostic
- Activé / désactivé par **Ctrl+D**.
- Chip `fixtures` en position `fixed` top-right dans `App.tsx` (composant `DebugChip`).
- Les pages de debug ne passent pas par l'i18n (texte en français en dur).
- Dans l'import d'un picross, la lecture des indices est toujours montrée, même sûre.

### Photo vers puzzle
- Flux séparé de l'import d'un picross, avec `PhotoToPuzzlePanel` et `src/lib/photo/`. Sans DOM : travaille sur un `Raster`, comme la reconnaissance (l'image est d'abord réduite à 800 px de côté).
- Pipeline : choix source (image/caméra) → aperçu réglable → unicité (Web Worker) → dessin retouché montré s'il a changé → jeu.
- **Aperçu réglable** (`DrawingControls`), recalculé à chaque réglage : taille (5-20), remplissage (seuil de luminosité ; le curseur va toujours de peu à beaucoup de cases remplies), inversion (remplir les zones claires), effacement des points isolés et des trous d'une case (`cleanDrawing`). Départ : seuil d'Otsu à mi-chemin des moyennes des deux classes, la classe majoritaire est le fond. On ne peut jouer qu'entre 10 % et 90 % de cases remplies.
- `measureCells()` donne la luminosité moyenne de chaque case du carré centré ; `drawPhoto()` en tire le dessin et, pour chaque case, l'écart au seuil (`margin`) : une case proche du seuil peut changer sans que le dessin change visiblement.
- `adjustForUniqueness()` (`uniqueness.ts`, dans le worker lancé par `processPhotoToPuzzle()`, avec `stopWhenUnique` : moins de cases changées, au prix du solveur complet à chaque tour) : tant que le solveur trouve plusieurs solutions, inverse, parmi les cases que la logique ligne par ligne laisse indécises (`deduce` du solveur), celle dont l'écart au seuil est le plus petit, jamais deux fois la même. Les cases changées sont montrées en orange avant de jouer ; si l'unicité n'est pas atteinte, l'interface propose de jouer quand même.
- `PixelPreview` : prévisualisation de la grille en noir/blanc, cases à faire ressortir en orange.

### Picrossothèque
- Range les picross créés depuis une photo de grille (`source: 'grid'`) ou de sujet (`'subject'`) pour les rejouer : date, vignette de la photo (JPEG d'environ 160 px, le carré centré pour un sujet), statut (`solved`, `cheated` avec le solveur, `unsolved`), meilleur temps sans solveur, nombre de parties lancées.
- Persistée en `localStorage` (clé `picross-library`). Stockage plein : elle reste en mémoire jusqu'au rechargement. Un même picross (mêmes indices) n'est rangé qu'une fois.
- Les panneaux d'import lancent la partie par `useLibraryPlay().playNew`, la page par `playEntry` : le `libraryId` passe dans `gameStore`, et `useLibraryRecording` (dans `GamePage`) note la victoire. Les puzzles générés n'y vont pas.
- Le statut ne fait que progresser (une réussite reste une réussite même si on triche ensuite).

### Mode hors-ligne
- PWA (`vite-plugin-pwa`) : assets pré-cachés par le Service Worker.
- Tout fonctionne hors ligne, import compris : la reconnaissance et les poids de son réseau sont dans le bundle.

### Détection de victoire
- `checkWin` compare les indices des cases remplies à ceux du puzzle : toute grille qui respecte les indices gagne, même différente de `puzzle.solution` (puzzle ambigu joué quand même).
- Vérifiée à chaque `fillCell` et `applyGrid`.
- `VictoryOverlay` : carte de victoire (gerbe de confettis, emoji, temps de résolution, bouton Continuer) ou version taquine "Tricheur !" sans confettis. Animations dans `index.css`, coupées si `prefers-reduced-motion`.

### Reconnaissance d'un picross (`src/lib/recognition/`)
Quatre étapes : A détection de la grille, B découpage des indices et regroupement en nombres, C lecture des chiffres, D décodage sous contraintes, enchaînées par l'interface (`RecognitionPanel`). Elle a remplacé un import par Tesseract et heuristiques empilées, qui demandait un cas particulier par jeu. Le corpus mêle captures d'écran et photos d'écran (`photo-*`, avec `gridHint` : les deux cases qu'un utilisateur toucherait).
- **Sans DOM** : tout travaille sur un `Raster` (RGBA, compatible `ImageData`), jamais sur un canvas ou une image HTML. Le même code tourne dans le navigateur, un Web Worker et Node (banc).
- **Les étapes amont produisent des hypothèses, pas une seule lecture** : pour chaque ligne et colonne, plusieurs indices possibles avec leur log-probabilité (`ClueHypotheses`), y compris les découpages ambigus ("22" ou "2 2").
- **`decodeClues`** choisit la combinaison la plus probable dont les indices tiennent dans les lignes, dont les totaux lignes et colonnes sont égaux, et dont le puzzle a une solution unique. Les combinaisons sont parcourues par coût croissant ; le contrôle des totaux, gratuit, filtre avant le solveur.
- **Statuts** : `verified` seulement si aucune autre combinaison valide n'est proche (marge ln 20) et si aucune ligne n'a dû être corrigée vers une lecture peu probable (poids < 0.9). Une ligne lue avec hésitation mais gardée à sa meilleure lecture ne demande pas de confirmation : les contraintes ont écarté les autres. Sinon `needs-review`, avec `doubtfulLines` (les lignes corrigées) et `alternatives` : l'interface fait confirmer ces lignes. `verified` n'est pas une certitude : des erreurs qui se compensent peuvent former un autre puzzle valide (au banc, jamais avec une seule erreur de lecture, environ 0,6 % des grilles simulées avec 3 ou 6 erreurs), et sa fiabilité dépend de la calibration des probabilités de l'OCR.
- **Étape A sans clic** (`detectGrid`) : redresse l'image, puis `detectGridLattice` trouve la grille par sa régularité : traits = contrastes qui courent longtemps (un chiffre est court), suites de traits à pas constant (case d'au moins 9 px, et 1,5 % du plus grand côté contre le moiré), puis couple de suites qui se croisent (chaque trait couvre l'étendue de l'autre axe). Les traits faibles en bordure (bords de chiffres alignés, bandeaux décoratifs) sont retirés, une suite qui saute un trait sur deux est écartée. Rend la position de chaque trait et le côté des indices (énergie du gradient de chaque côté). Fiable sur les captures d'écran ; sur les photos, ne marche presque jamais : elles passent par l'indication.
- **Étape A avec indication** (`detectGridFromHint`, pour les photos) : l'utilisateur touche la case en haut à gauche et celle en bas à droite. La perspective est estimée sur les traits de cette zone seulement (`rectifyScreen` avec région), puis, sur chaque axe, un peigne régulier est ajusté sur le profil des crêtes mesuré entre les deux points (force sans signe par tronçons de 16 px : un trait clair entre deux cases remplies compte aussi). Parmi les peignes dont aucune dent ne tombe au milieu des cases, celui qui recueille le plus de force ; les bords sont à une demi-case au-delà des points touchés. Supporte mal un point posé sur un trait ou hors de la grille : l'interface devra montrer la grille trouvée pour confirmation.
- **Redressement** (`rectifyScreen`) : les traits de l'écran sont dans un même plan. Les traits verticaux convergent vers un point de fuite, les horizontaux vers un autre ; on les estime (Hough, puis ajustement robuste de la pente en fonction de la position, initialisé sur la meilleure paire de traits) et on les renvoie à l'infini. Une capture d'écran ressort inchangée (en dessous d'une pente de 0,004, rien n'est rééchantillonné).
- **Étape B** (`segmentClues`, sur l'image redressée) : l'encre est ce qui est nettement plus sombre que son fond local (chapeau haut-de-forme noir après un léger flou contre le moiré : bandeaux, dégradés et surlignages ignorés), détectée à un seuil bas puis redessinée à la moitié du contraste propre de chaque tache (indices grisés gardés, chiffres collés par le flou séparés). Sont retirés les traits qui traversent toute une zone (cadre) et les prolongements de la grille. Les taches sont classées par rapport à la hauteur typique d'un chiffre (mesurée sur la tache la plus proche de la grille de chaque ligne) : chiffre, point ou barre séparateurs, morceau de chiffre recollé, objet étranger ; une tache de colonne haute de plusieurs chiffres est coupée. Depuis la grille, la lecture s'arrête à un objet étranger ou à un vide bien plus grand que l'écart habituel. Regroupement : deux chiffres d'un même nombre ont leurs centres à moins de 0,8 hauteur de chiffre, deux nombres à plus de 1,05 (l'écart entre bords ne sépare pas les polices pixel) ; une colonne se lit par rangées ; une tache nettement plus large que les chiffres de l'image peut être deux chiffres collés ; une tache collée au bord de la bande peut être un reste de trait (double trait du cadre, redressement imparfait), d'autant plus probablement qu'elle est mince. Chaque ligne reçoit plusieurs découpages avec leur log-probabilité ; la valeur des nombres (étape C) et l'étape D tranchent. Limites : indices grisés presque invisibles perdus, restes de traits quand le redressement est imparfait, polices claires sur fond sombre non gérées.
- **Étape C** (`clueHypotheses`) : chaque chiffre découpé est ramené à une image 16×16 (contraste de la tache rapporté au sien, proportions gardées, centré, plus sa largeur sur hauteur), lue par un réseau de neurones à une couche cachée écrit à la main (257 → 64 → 10, environ 17 000 poids sur 8 bits, 24 Ko, quelques microsecondes par chiffre). Le « □ » d'une ligne vide est lu comme 0. Les valeurs des nombres combinent les probabilités des chiffres et des découpages ; seuls restent les nombres possibles dans la ligne (pas de zéro en tête, pas plus que la longueur, un 0 seul), et les lectures qui y tiennent (nombres plus une case entre chacun). Entraînement hors ligne : `make train-digits` (`tests/bench/digits/`) apprend sur des chiffres synthétiques (polices du système, polices pixel dessinées à la main, épaissis, flous, bruités) et sur les chiffres du corpus étiquetés par l'étape B ; il mesure d'abord honnêtement (chaque jeu lu par un réseau entraîné sans lui), règle la température des probabilités sur ces lectures, puis réécrit `digitWeights.ts`. À relancer après un changement des étapes B ou C, ou un ajout au corpus.
- **Interface** (`RecognitionPanel`, tout le calcul dans `recognitionWorker.ts`) : trois étapes numérotées (image, grille, indices). L'image chargée, un écran annonce la reconnaissance pendant que la grille est cherchée seule ; trouvée, elle est dessinée sur l'image redressée pour confirmation ; introuvable ou refusée (« positionner manuellement »), l'utilisateur touche la case en haut à gauche puis celle en bas à droite. Puis lecture des indices : une lecture `verified` lance la partie directement (sauf en mode diagnostic, qui montre toujours la lecture) ; sinon `ClueReview` montre les lignes à confirmer (douteuses, ou qui changent dans une combinaison rivale ; toutes en cas d'échec), chacune avec l'extrait de l'image, la lecture retenue modifiable et les autres lectures possibles. Les indices corrigés ne lancent la partie que s'ils ont une solution, et une seule. Les durées de la détection et de la lecture sont affichées, pour mesurer sur téléphone.
- **Budget de l'étape D** : 2 s de recherche au plus (le solveur est lent sur les grandes grilles, plus encore sur téléphone). Une recherche interrompue ne rend jamais `verified`.
- **Banc** (`make bench`) : un tableau par étape sur tout le corpus, plus la chaîne complète (A, B, C avec le modèle livré, D), et pour finir un bilan par forme de grille (régulière ou penchée). Le tableau de l'étape C est optimiste (le modèle a appris sur ces images) : la mesure honnête est celle de `make train-digits`. L'étape D y est mesurée sur un OCR simulé (`tests/helpers/simulateOcr.ts`) ; il échoue si une lecture fausse est validée comme sûre sur une vraie image ou avec une seule erreur simulée, ou sur plus de 1 % des grilles simulées avec plusieurs erreurs. `BENCH_OVERLAY_DIR=<dossier> make bench` dessine en plus la grille détectée sur chaque image (à regarder : un compte de cases juste ne garantit pas des traits bien placés).

### Corpus : ajouter un picross au banc
Chaque image du corpus a sa **solution transcrite à la main** (vérité terrain), qui doit être sûre avant de mesurer quoi que ce soit.
1. Copier l'image dans `public/test-fixtures/<id>.<ext>` (ce dossier est déployé avec l'application).
2. Créer `src/lib/corpus/fixtures/<nom>.ts` (type `OcrFixture`) : `rowClues` de haut en bas, `colClues` de gauche à droite, chaque indice dans l'ordre de lecture. Une ligne vide s'écrit `[0]`. `grid` : `'regular'` pour une capture d'écran (traits droits, pas constant), `'tilted'` pour une photo d'écran (grille penchée, perspective, flou, moiré) ; le banc donne ses taux de réussite selon ce critère. `clueLayout: 'bottom-right'` si les indices sont à droite et en bas.
3. L'ajouter à `OCR_FIXTURES` dans `src/lib/corpus/index.ts`.
4. Vérifier : `tests/unit/fixtures.test.ts` contrôle chaque fixture (totaux lignes = colonnes, indices qui tiennent dans la grille, solution unique). Une faute de lecture casse presque toujours l'un des trois.
5. Relire visuellement : mode debug (Ctrl+D) → chip `fixtures`, qui affiche l'image, la grille reconstruite dans la même disposition et la grille résolue (le dessin obtenu doit avoir un sens).

### Tests
- **Toute logique dans `src/lib/`** doit avoir des tests unitaires dans `tests/unit/`.
- **Tout composant non trivial** doit avoir des tests dans `tests/component/`.
- **Ne pas mocker la logique métier** dans les tests de composants.
- **Tests i18n** : vérifient clés identiques dans toutes les langues + aucune valeur vide.
- **Web Workers** : jsdom ne les supporte pas → mocker avec `vi.stubGlobal('Worker', MockWorker)`.
- Les stores Zustand sont testables via `getState()` / `setState()` — reset dans `beforeEach`.

---

## Workflow obligatoire après chaque modification

```bash
make format-check   # Vérifie le formatage Prettier
make typecheck      # Vérifie les types TypeScript
```

Si l'un des deux échoue, corriger avant de considérer le travail terminé.

---

## Commandes utiles

Préférer le Makefile aux commandes `npm run` directement :

```bash
make install        # npm install + playwright install chromium
make start          # Serveur de développement (http://localhost:5173)
make build          # Build de production
make test-unit      # Tests unitaires et composants (Vitest)
make test-e2e       # Tests e2e Playwright
make bench          # Banc de reconnaissance OCR dans Node (corpus de fixtures)
make train-digits   # Entraîne le classifieur de chiffres, réécrit digitWeights.ts
make test           # Tous les tests
make format         # Formatage Prettier
make format-check   # Vérification formatage (sans écrire)
make typecheck      # Vérification TypeScript
make lint           # ESLint
make fix            # format + lint
make check          # build + lint + typecheck + test-unit
make clean          # Supprime dist/ et node_modules/
```
