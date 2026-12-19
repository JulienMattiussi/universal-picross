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
| Tesseract.js | OCR (lazy-load, ~15 MB) |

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
│   ├── image/                  # Traitement d'image (modulaire)
│   │   ├── types.ts            # Point, GridCellsResult, GridStructure, Band
│   │   ├── profiles.ts         # Analyse luminosité, saturation, edges
│   │   ├── canvas.ts           # Manipulation canvas, Otsu, normalisation
│   │   ├── gridDetection.ts    # Détection de grille (dark, extended, bandes, hue)
│   │   ├── gridBounds.ts       # Détection des bornes (dark + edge scan)
│   │   ├── cellExtraction.ts   # Découpe des cases
│   │   ├── ocr.ts              # Reconnaissance OCR (banque apprise → Tesseract → templates)
│   │   ├── templateMatch.ts, hausdorffMatch.ts, templateBank.ts  # Matching de chiffres
│   │   ├── learnedBank.ts, bankRegistry.ts, bankPacks/           # Banques apprises par jeu
│   │   ├── debugLog.ts         # Logs du mode diagnostic
│   │   ├── benchmarks/         # Corpus OCR et banc de mesure
│   │   │   ├── types.ts        # OcrFixture, BenchFixture, ClueLayout
│   │   │   ├── fixtures/       # Une fixture par image (solution transcrite)
│   │   │   ├── checkFixture.ts # Contrôle d'une transcription (totaux, unicité)
│   │   │   ├── runner.ts       # Banc OCR (méthodes génériques par blob)
│   │   │   └── index.ts        # OCR_FIXTURES, BENCH_FIXTURES
│   │   └── index.ts            # Ré-exports publics
│   ├── recognition/            # Nouveau pipeline de reconnaissance (sans DOM, cf. plus bas)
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
│   ├── photoToPuzzle.ts        # Conversion image → grille booléenne
│   ├── photoToPuzzleWorker.ts  # Worker : unicité + ajustement pixels
│   └── preloadOCR.ts           # Préchargement Tesseract offline
├── store/
│   ├── gameStore.ts     # Zustand — état de jeu (puzzle, grid, status, cheated)
│   ├── debugStore.ts    # Zustand — mode diagnostic (Ctrl+D)
│   └── settingsStore.ts # Zustand — paramètres (darkMode, offlineMode)
├── i18n/
│   ├── types.ts         # Locale, TranslationKeys (contrat typé)
│   ├── i18nStore.ts     # Zustand — langue + persistence localStorage
│   ├── useTranslation.ts
│   └── translations/    # fr.ts, en.ts, de.ts, it.ts, es.ts, index.ts
├── hooks/
│   ├── useGame.ts
│   ├── useTimer.ts
│   └── useCamera.ts
├── components/
│   ├── ui/              # Button, BackButton, Spinner
│   ├── game/            # Cell, ClueCell, ClueList, GameGrid, GameBoard,
│   │                    # InputModeToggle, VictoryOverlay
│   ├── solver/          # SolverPanel
│   ├── importer/        # ImageUploader, CameraCapture, CornerSelector, GridMosaic,
│   │                    # GridCorrector, ClueValidator, ImportPanel
│   ├── recognition/     # RecognitionPanel (nouvel import), RecognitionSteps, GridTapSelector,
│   │                    # GridPreview, GridIcon, ClueReview, RasterCanvas, Duration
│   ├── photoToPuzzle/   # PhotoToPuzzlePanel, PixelPreview
│   └── benchmark/       # FixtureBoard (grille en lecture seule pour la relecture)
└── pages/
    ├── HomePage.tsx     # 4 actions : image, photo, photo→puzzle, génération
    ├── GamePage.tsx     # Import/photo→puzzle + jeu, breadcrumb retour
    ├── OptionsPage.tsx  # Langue, dark mode, mode offline
    ├── OcrBenchmarkPage.tsx   # Debug : banc OCR
    ├── FixtureReviewPage.tsx  # Debug : relecture des fixtures
    └── TemplatesPage.tsx      # Debug : banque de templates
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
- `page: 'home' | 'game' | 'options'`
- `importMode: 'image' | 'camera' | 'photo' | undefined` pour distinguer import OCR, photo→puzzle, et génération.
- Les callbacks `onImport`, `onGenerated`, `onBack`, `onOptions` relient les pages.
- **Important** : quand on navigue vers le jeu en mode import, le store de jeu est reset (`status: 'idle'`) pour éviter que l'ImportPanel soit court-circuité par un puzzle précédent encore en mémoire.
- GamePage utilise un état local `importDone` pour savoir quand passer du panel d'import au jeu.
- GamePage route vers `RecognitionPanel` (modes `image`/`camera`, nouveau pipeline) ou `PhotoToPuzzlePanel` (mode `photo`). En mode diagnostic, un lien bascule vers l'ancien `ImportPanel` (Tesseract), gardé jusqu'à son retrait.

---

## Contraintes techniques

- **100% front-end** : aucun appel à un serveur externe, pas de backend, pas d'API distante.
- **Pas de SSR** : Vite SPA uniquement. Ne pas introduire Next.js ou Remix.
- **Alias `@/`** pointe vers `src/`. Toujours utiliser cet alias pour les imports internes, jamais de chemins relatifs `../../`.
- **Tailwind v4** : utiliser `@import 'tailwindcss'` dans le CSS, pas de fichier `tailwind.config.js`. Les classes utilitaires sont la norme — pas de CSS custom sauf dans `index.css` et `theme.css`.
- **Node 26** (`.nvmrc`) : lancer `nvm use` avant toute commande npm. TypeScript reste en 6.0 tant que `typescript-eslint` ne supporte pas TypeScript 7.
- **Tests e2e sur le port 5180** (`playwright.config.ts`, `--strictPort`) avec la locale `fr-FR` : évite de réutiliser un autre serveur Vite ouvert sur 5173, et les tests ciblent les libellés français.
- **Tesseract.js est lourd** (~15 MB avec les données de langue) : il doit rester en **import dynamique / lazy-load**, jamais importé statiquement.
- **TypeScript strict** : `noUnusedLocals`, `noUnusedParameters`, `erasableSyntaxOnly` sont activés. Ne pas désactiver ces options.
- **Pas de dépendances inutiles** : préférer les solutions custom légères quand la complexité est faible (ex : i18n custom plutôt que i18next pour ~80 clés).
- **Modules de traitement d'image** : la logique d'image est dans `src/lib/image/` (pas un seul fichier monolithique). Chaque module < 300 lignes. Les imports pointent vers `@/lib/image` (le barrel `index.ts`).

---

## Règles de développement

### Structure
- `src/lib/` contient uniquement de la **logique pure** (fonctions, types, algorithmes) — zéro import React.
- `src/lib/image/` contient le traitement d'image découpé en modules (profils, canvas, détection, extraction, OCR).
- `src/store/` contient uniquement les stores Zustand.
- `src/hooks/` contient uniquement des hooks React.
- `src/i18n/` contient tout le système de traduction (types, store, hook, fichiers de traduction).
- `src/components/` est organisé par domaine fonctionnel (`game/`, `ui/`, `importer/`, `photoToPuzzle/`…), pas par type technique.
- Chaque composant est dans son propre fichier. Pas de fichier `index.ts` barrel sauf pour les modules multi-fichiers (`image/`, `translations/`).
- **Surveiller la taille des fichiers** : au-delà de ~300 lignes, envisager un découpage. Fichiers critiques à surveiller : `ImportPanel.tsx` (~285 lignes), `HomePage.tsx` (~210 lignes).

### Composants
- Composants simples, unitaires, avec une seule responsabilité.
- Les props sont typées via des interfaces locales (pas de `React.FC<>`).
- Les interactions utilisateur dans `GameGrid.tsx` :
  - **Clic gauche** : fill/unfill selon le `inputMode` (fill, mark, erase).
  - **Clic droit** : toujours mark/unmark, avec support du drag (glisser).
  - **Long-press** (mobile, 400ms) : bascule mark en mode fill uniquement.
  - **Drag** : fonctionne pour les 3 modes (fill, mark, erase) + clic droit.
- Le calcul de `cellSize` s'adapte à la taille de la grille et de l'écran :
  - **Desktop** (>= 640px) : taille fixe de 32px.
  - **Mobile** (< 640px) : calculé pour que `(maxRowClueCount + cols) * cellSize` tienne dans la largeur de l'écran, min 12px. Ne pas appliquer de contrainte de largeur sur desktop (régression constatée).
- Les **séparateurs épais** (toutes les 5 cases) ne s'affichent que si la grille est un multiple de 5 dans les deux dimensions.

### Indices visuels (ClueStatuses)
- `getClueStatuses(clue, cells)` dans `clues.ts` retourne un statut par indice :
  - `completed` (grisé) : un groupe de cases remplies consécutives a la bonne taille, sans exiger de croix autour.
  - `impossible` (rouge) : espace insuffisant, groupe trop grand, ou indice ne rentre dans aucun segment.
- Les statuts sont calculés dans `GameBoard` et propagés via `ClueList` → `ClueCell`.

### Internationalisation (i18n)
- **Solution custom sans dépendance** : Zustand store + fichiers de traduction typés.
- 5 langues : français (défaut), anglais, allemand, italien, espagnol.
- ~90 clés organisées par namespace (`home`, `game`, `solver`, `import`, `corner`, `photoToPuzzle`, etc.).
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
- **OG image** : `public/og-image.png` (1200×630) pour Discord, Twitter, etc. Meta tags dans `index.html`. Après déploiement, remplacer `/og-image.png` par l'URL absolue pour une compatibilité maximale avec les crawlers.

### Style
- **Prettier** est configuré (`.prettierrc`) : single quotes, no semi, trailing comma, printWidth 100.
- Toujours lancer `npm run format` avant de commiter.
- Pas d'emoji dans le code source sauf dans l'UI (labels de boutons).
- Pas de commentaires redondants avec le code. Commenter uniquement ce qui n'est pas évident.

### État global
- L'état de jeu passe **exclusivement** par `useGameStore` (Zustand).
- Les paramètres utilisateur (darkMode, offlineMode) passent par `useSettingsStore` (persisté en localStorage).
- La langue passe par `useI18nStore` (persisté en localStorage).
- Les composants n'utilisent pas `useState` pour l'état de jeu — uniquement pour l'état local UI.
- Les actions du store (`fillCell`, `markCell`, `clearCell`, `reset`…) sont exposées via le hook `useGame`.
- **Attention aux closures** : dans les `setTimeout` ou callbacks asynchrones, lire le state depuis `useXxxStore.getState()` et non depuis la closure du render (la valeur peut être stale).

### Générateur
- `generatePuzzle()` est **asynchrone** et tourne dans un **Web Worker** (`generatorWorker.ts`).
- La boucle génère des grilles aléatoires et appelle `solve()` pour vérifier l'unicité — `solve()` étant synchrone et coûteux sur les grosses grilles (20×20), le Web Worker est indispensable.
- Accepte un `AbortSignal` : l'annulation appelle `worker.terminate()` instantanément.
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
- Chips `ocr-bench`, `fixtures` et `templates` en position `fixed` top-right dans `App.tsx` (composant `DebugChip`).
- Les pages de debug ne passent pas par l'i18n (texte en français en dur).
- En mode debug, les fonctions de traitement d'image logguent dans la console du navigateur :
  - `[bounds]` : détection des bornes de la grille (stratégie dark, edge scan, positions, consensus).
  - `[grid]` : extraction des cases (isColor, stratégies de détection, dimensions, analyse de bandes).
  - `[expand]` : expansion des coins (luminosité de référence, positions trouvées).

### Import image / OCR (ancien pipeline)
Ce qui suit décrit l'ancien import (`ImportPanel`, `src/lib/image/`), joignable seulement en mode diagnostic depuis l'arrivée du nouveau pipeline (plus bas). À retirer avec Tesseract une fois le nouveau mesuré sur téléphone.

#### Modules de traitement d'image (`src/lib/image/`)
- **`profiles.ts`** : analyse de luminosité (grayscale, darkness, edge, saturation, lightness profiles) + détection N&B/couleur.
- **`canvas.ts`** : manipulation canvas (crop, upscale, Otsu, normalisation, padding, suppression traits).
- **`gridDetection.ts`** : toutes les stratégies de détection de grille :
  - Dark (lignes sombres) — fiable pour N&B.
  - Extended (saturation, edge, light) — fallback pour couleur.
  - Bandes (`detectGridByBands`) — analyse pixel-par-pixel des alternances trait/case, la méthode la plus fiable pour les grilles couleur.
  - Hue scan (`detectGridByHueScan`) — scan par séparateurs de luminosité.
- **`gridBounds.ts`** : détection automatique des bornes de la grille sur l'image complète.
- **`cellExtraction.ts`** : découpe des cases (intérieures + indices) en data URLs.
- **`ocr.ts`** : reconnaissance Tesseract avec timeout (10s) et recréation du worker si bloqué.

#### Distinction N&B / Couleur
- `isColorImage()` mesure la saturation sur la zone croppée. Seuil 0.15, pixels très sombres/clairs ignorés.
- **N&B** : `detectGridStructure` (dark uniquement) avec retry/élargissement +5/10/15px.
- **Couleur** : cascade `detectGridByBands` → `detectGridByHueScan` → `detectGridStructureExtended` → fallback dark.
- **Règle critique** : ne jamais utiliser edge/light/bandes sur des images N&B — faux positifs sur les rangées de cases remplies.

#### Détection par analyse de bandes (grilles couleur)
- `scanBands()` parcourt une ligne pixel par pixel et produit une séquence de bandes (largeur + luminosité) : ex: `4 28 4 28 4 28...` = traits 4px + cases 28px.
- `detectGridByBands()` scanne 3 lignes parallèles par axe, identifie les bandes "case" (larges) vs "trait" (fins), et retourne les positions exactes.
- `extractGridCells` utilise ces positions pour un découpage pixel-perfect — chaque case est découpée entre ses deux lignes de grille réelles, pas par division uniforme.
- **En mode debug** : `debugBandAnalysis` affiche la séquence de largeurs de bandes en console.

#### Détection automatique des bornes (`detectGridBounds`)
- Stratégie 1 : `detectGridStructureDark` (lignes sombres, fiable pour N&B).
- Stratégie 2 : `detectGridBoundsByEdgeScan` — scanne depuis les 4 bords de l'image vers l'intérieur sur 10 lignes parallèles. Groupe les positions de premier contraste par proximité (±10px). Pour `left`/`top` (direction indices), prend le groupe **le plus éloigné du bord** avec ≥2 membres (la grille est plus loin que le texte). Pour `right`/`bottom`, prend le groupe le plus éloigné du bord opposé.
- **Problème connu** : le bord gauche et le haut sont souvent mal détectés car les indices (chiffres) créent des contrastes avant la grille. Le cadrage automatique est approximatif — l'utilisateur peut ajuster manuellement.

#### Expansion des coins (`expandCornersToGridEdges`)
- Depuis deux points cliqués à l'intérieur de cases, cherche les bords de la grille.
- `findFirstEdge` (haut, gauche — direction indices) : s'arrête au premier trait fin (≤5px). Les chiffres collés aux traits font >5px → pas de dépassement.
- `findLastEdge` (bas, droite — bord extérieur) : traverse tous les traits fins (≤15px) → s'arrête au dernier.
- Luminosité de référence = moyenne 5×5 autour du point cliqué.
- **Problème connu** : si la luminosité des cases est trop proche de celle de la zone d'indices (toutes quasi blanches), l'expansion peut déborder. Le cadrage par bandes corrige ensuite.

#### OCR
- Tesseract.js importé dynamiquement (`await import('tesseract.js')`).
- **Timeout 10s par case** : si Tesseract bloque, le worker est **terminé et recréé** (pas juste un `Promise.race` — le worker bloqué empêcherait les appels suivants).
- Pipeline par case : normalisation → suppression traits → rognage contenu → upscale → OCR.
- `repairClueString` : sépare les chiffres collés (ex: "11" → "1 1" si max=5).

#### Validation post-OCR
- En mode debug : `ClueValidator` (case par case) → si non solvable → `GridCorrector`.
- En mode normal : si solvable → jeu direct, sinon → `GridCorrector`.
- `handleValidationComplete` vérifie la solvabilité avant de charger le puzzle. Si `solve()` retourne null → redirige vers `GridCorrector`.

### Photo vers puzzle
- Flux séparé de l'import OCR, avec `PhotoToPuzzlePanel` et `photoToPuzzle.ts`.
- Pipeline : choix source (image/caméra) → choix taille (5-20) → crop carré → resize NxN → Otsu → preview → unicité (Web Worker) → jeu.
- `processPhotoToPuzzle()` lance un worker qui ajuste les pixels pour l'unicité (50 tentatives max).
- `PixelPreview` : prévisualisation de la grille en noir/blanc.

### Mode hors-ligne
- PWA (`vite-plugin-pwa`) : assets pré-cachés par le Service Worker.
- Le jeu fonctionne offline nativement.
- L'import OCR nécessite un préchargement (~15 MB) → option "Mode hors-ligne" dans Options.
- `preloadOCR()` : crée un worker Tesseract (provoque le téléchargement), puis le ferme. Cache en IndexedDB.
- Au démarrage : si `offlineMode` activé et cache vide, précharge silencieusement.

### Détection de victoire
- `checkWin` compare case par case contre `puzzle.solution`.
- Cases vides : `'unknown'` ou `'marked'` acceptés — seul `'filled'` interdit.
- Vérifiée à chaque `fillCell` et `applyGrid`.
- Animation : confettis + "Bravo !" ou "Tricheur !".

### Nouveau pipeline de reconnaissance (`src/lib/recognition/`)
Refonte en cours de l'import OCR, à côté de l'ancien pipeline (`src/lib/image/`) qui reste en place tant que le nouveau ne fait pas mieux sur le corpus. Quatre étapes : A détection de la grille, B découpage des indices et regroupement en nombres, C lecture des chiffres, D décodage sous contraintes. Les quatre existent et sont branchées dans l'interface (`RecognitionPanel`) ; l'ancien pipeline reste joignable en mode diagnostic jusqu'à la mesure sur téléphone. Le corpus mêle captures d'écran et photos d'écran (`photo-*`, avec `gridHint` : les deux cases qu'un utilisateur toucherait).
- **Sans DOM** : tout travaille sur un `Raster` (RGBA, compatible `ImageData`), jamais sur un canvas ou une image HTML. Le même code tourne dans le navigateur, un Web Worker et Node (banc).
- **Les étapes amont produisent des hypothèses, pas une seule lecture** : pour chaque ligne et colonne, plusieurs indices possibles avec leur log-probabilité (`ClueHypotheses`), y compris les découpages ambigus ("22" ou "2 2").
- **`decodeClues`** choisit la combinaison la plus probable dont les indices tiennent dans les lignes, dont les totaux lignes et colonnes sont égaux, et dont le puzzle a une solution unique. Les combinaisons sont parcourues par coût croissant ; le contrôle des totaux, gratuit, filtre avant le solveur.
- **Statuts** : `verified` seulement si aucune autre combinaison valide n'est proche (marge ln 20) et si chaque ligne a été lue avec assurance (poids >= 0.9). Sinon `needs-review`, avec `doubtfulLines` (toujours les lignes corrigées) et `alternatives` : l'interface devra faire confirmer ces lignes. `verified` n'est pas une certitude : des erreurs qui se compensent peuvent former un autre puzzle valide, et sa fiabilité dépend de la calibration des probabilités de l'OCR.
- **Étape A sans clic** (`detectGrid`) : redresse l'image, puis `detectGridLattice` trouve la grille par sa régularité : traits = contrastes qui courent longtemps (un chiffre est court), suites de traits à pas constant (case d'au moins 9 px, et 1,5 % du plus grand côté contre le moiré), puis couple de suites qui se croisent (chaque trait couvre l'étendue de l'autre axe). Les traits faibles en bordure (bords de chiffres alignés, bandeaux décoratifs) sont retirés, une suite qui saute un trait sur deux est écartée. Rend la position de chaque trait et le côté des indices (énergie du gradient de chaque côté). Fiable sur les captures d'écran ; sur les photos, ne marche presque jamais : elles passent par l'indication.
- **Étape A avec indication** (`detectGridFromHint`, pour les photos) : l'utilisateur touche la case en haut à gauche et celle en bas à droite. La perspective est estimée sur les traits de cette zone seulement (`rectifyScreen` avec région), puis, sur chaque axe, un peigne régulier est ajusté sur le profil des crêtes mesuré entre les deux points (force sans signe par tronçons de 16 px : un trait clair entre deux cases remplies compte aussi). Parmi les peignes dont aucune dent ne tombe au milieu des cases, celui qui recueille le plus de force ; les bords sont à une demi-case au-delà des points touchés. Supporte mal un point posé sur un trait ou hors de la grille : l'interface devra montrer la grille trouvée pour confirmation.
- **Redressement** (`rectifyScreen`) : les traits de l'écran sont dans un même plan. Les traits verticaux convergent vers un point de fuite, les horizontaux vers un autre ; on les estime (Hough, puis ajustement robuste de la pente en fonction de la position, initialisé sur la meilleure paire de traits) et on les renvoie à l'infini. Une capture d'écran ressort inchangée (en dessous d'une pente de 0,004, rien n'est rééchantillonné).
- **Étape B** (`segmentClues`, sur l'image redressée) : l'encre est ce qui est nettement plus sombre que son fond local (chapeau haut-de-forme noir après un léger flou contre le moiré : bandeaux, dégradés et surlignages ignorés), détectée à un seuil bas puis redessinée à la moitié du contraste propre de chaque tache (indices grisés gardés, chiffres collés par le flou séparés). Sont retirés les traits qui traversent toute une zone (cadre) et les prolongements de la grille. Les taches sont classées par rapport à la hauteur typique d'un chiffre (mesurée sur la tache la plus proche de la grille de chaque ligne) : chiffre, point ou barre séparateurs, morceau de chiffre recollé, objet étranger ; une tache de colonne haute de plusieurs chiffres est coupée. Depuis la grille, la lecture s'arrête à un objet étranger ou à un vide bien plus grand que l'écart habituel. Regroupement : deux chiffres d'un même nombre ont leurs centres à moins de 0,8 hauteur de chiffre, deux nombres à plus de 1,05 (l'écart entre bords ne sépare pas les polices pixel) ; une colonne se lit par rangées ; une tache nettement plus large que les chiffres de l'image peut être deux chiffres collés ; une tache collée au bord de la bande peut être un reste de trait (double trait du cadre, redressement imparfait), d'autant plus probablement qu'elle est mince. Chaque ligne reçoit plusieurs découpages avec leur log-probabilité ; la valeur des nombres (étape C) et l'étape D tranchent. Limites : indices grisés presque invisibles perdus, restes de traits quand le redressement est imparfait, polices claires sur fond sombre non gérées.
- **Étape C** (`clueHypotheses`) : chaque chiffre découpé est ramené à une image 16×16 (contraste de la tache rapporté au sien, proportions gardées, centré, plus sa largeur sur hauteur), lue par un réseau de neurones à une couche cachée écrit à la main (257 → 64 → 10, environ 17 000 poids sur 8 bits, 24 Ko, quelques microsecondes par chiffre). Le « □ » d'une ligne vide est lu comme 0. Les valeurs des nombres combinent les probabilités des chiffres et des découpages ; seuls restent les nombres possibles dans la ligne (pas de zéro en tête, pas plus que la longueur, un 0 seul), et les lectures qui y tiennent (nombres plus une case entre chacun). Entraînement hors ligne : `make train-digits` (`tests/bench/digits/`) apprend sur des chiffres synthétiques (polices du système, polices pixel dessinées à la main, épaissis, flous, bruités) et sur les chiffres du corpus étiquetés par l'étape B ; il mesure d'abord honnêtement (chaque jeu lu par un réseau entraîné sans lui), règle la température des probabilités sur ces lectures, puis réécrit `digitWeights.ts`. À relancer après un changement des étapes B ou C, ou un ajout au corpus.
- **Interface** (`RecognitionPanel`, tout le calcul dans `recognitionWorker.ts`) : trois étapes numérotées (image, grille, indices). L'image chargée, un écran annonce la reconnaissance pendant que la grille est cherchée seule ; trouvée, elle est dessinée sur l'image redressée pour confirmation ; introuvable ou refusée (« positionner manuellement »), l'utilisateur touche la case en haut à gauche puis celle en bas à droite. Puis lecture des indices : une lecture `verified` lance la partie directement (sauf en mode diagnostic, qui montre toujours la lecture) ; sinon `ClueReview` montre les lignes à confirmer (douteuses, ou qui changent dans une combinaison rivale ; toutes en cas d'échec), chacune avec l'extrait de l'image, la lecture retenue modifiable et les autres lectures possibles. Les indices corrigés ne lancent la partie que s'ils ont une solution, et une seule. Les durées de la détection et de la lecture sont affichées, pour mesurer sur téléphone.
- **Budget de l'étape D** : 2 s de recherche au plus (le solveur est lent sur les grandes grilles, plus encore sur téléphone). Une recherche interrompue ne rend jamais `verified`.
- **Banc** (`make bench`) : un tableau par étape sur tout le corpus, plus la chaîne complète (A, B, C avec le modèle livré, D), et pour finir un bilan par forme de grille (régulière ou penchée). Le tableau de l'étape C est optimiste (le modèle a appris sur ces images) : la mesure honnête est celle de `make train-digits`. L'étape D y est mesurée sur un OCR simulé (`tests/helpers/simulateOcr.ts`) ; il échoue si une lecture fausse est validée comme sûre. `BENCH_OVERLAY_DIR=<dossier> make bench` dessine en plus la grille détectée sur chaque image (à regarder : un compte de cases juste ne garantit pas des traits bien placés).

### Corpus OCR : ajouter un picross au banc
Chaque image du corpus a sa **solution transcrite à la main** (vérité terrain), qui doit être sûre avant de mesurer quoi que ce soit.
1. Copier l'image dans `public/test-fixtures/<id>.<ext>` (ce dossier est déployé avec l'application).
2. Créer `src/lib/image/benchmarks/fixtures/<nom>.ts` (type `OcrFixture`) : `rowClues` de haut en bas, `colClues` de gauche à droite, chaque indice dans l'ordre de lecture. Une ligne vide s'écrit `[0]`. `grid` : `'regular'` pour une capture d'écran (traits droits, pas constant), `'tilted'` pour une photo d'écran (grille penchée, perspective, flou, moiré) ; le banc donne ses taux de réussite selon ce critère. `clueLayout: 'bottom-right'` si les indices sont à droite et en bas. `defaultCorners` seulement si l'on veut la passer au banc OCR actuel (`BENCH_FIXTURES`).
3. L'ajouter à `OCR_FIXTURES` dans `benchmarks/index.ts`.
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
