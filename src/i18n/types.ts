export type Locale = 'fr' | 'en' | 'it' | 'de' | 'es'

export const LOCALES: Locale[] = ['fr', 'en', 'it', 'de', 'es']

export interface TranslationKeys {
  common: {
    back: string
    previous: string
    cancel: string
    restart: string
  }

  home: {
    subtitle: string
    openImage: string
    openImageDesc: string
    takePhoto: string
    takePhotoDesc: string
    generate: string
    generateDesc: string
    sizeLabel: string
    difficulty: string
    easy: string
    medium: string
    hard: string
    generateButton: string
    generating: string
  }

  game: {
    bravo: string
    cheater: string
    victoryText: string
    cheatedText: string
    /** {time} : temps de résolution */
    solvedIn: string
    continue: string
    undo: string
    /** Nom de la grille pour les lecteurs d'écran */
    gridLabel: string
  }

  inputMode: {
    fill: string
    mark: string
    erase: string
  }

  solver: {
    title: string
    solveButton: string
    solving: string
    error: string
  }

  import: {
    phaseUploadImage: string
    phaseUploadCamera: string
  }

  recognition: {
    phaseIntro: string
    introText: string
    introStart: string
    stepImage: string
    stepGrid: string
    stepClues: string
    phaseLocating: string
    gridNotFound: string
    phaseTap: string
    tapFirst: string
    tapSecond: string
    tapRestart: string
    phaseConfirmGrid: string
    gridFound: string
    gridConfirm: string
    gridReject: string
    phaseReading: string
    phaseReview: string
    reviewIntro: string
    reviewFailed: string
    rowLabel: string
    colLabel: string
    showAll: string
    play: string
    errorInvalid: string
    errorNoSolution: string
    errorSeveralSolutions: string
    errorFailed: string
    duration: string
  }

  uploader: {
    dropOrClick: string
    clickToChoose: string
    acceptedFormats: string
    processing: string
  }

  camera: {
    capture: string
    photoTaken: string
    takePhotoButton: string
    hint: string
    error: string
  }

  photoToPuzzle: {
    title: string
    titleDesc: string
    chooseSize: string
    processing: string
    preview: string
    previewDesc: string
    fill: string
    invert: string
    clean: string
    ready: string
    /** {count} : nombre de cases changées par la retouche */
    retouched: string
    confirmAndPlay: string
    notUnique: string
    playAnyway: string
    tooEmpty: string
  }

  library: {
    title: string
    description: string
    empty: string
    sourceGrid: string
    sourceSubject: string
    statusSolved: string
    statusCheated: string
    statusUnsolved: string
    /** {time} : meilleur temps (mm:ss) */
    bestTime: string
    /** {count} : nombre de parties */
    plays: string
    play: string
    remove: string
    confirmRemove: string
  }

  options: {
    title: string
    language: string
    darkMode: string
  }

  languages: {
    fr: string
    en: string
    it: string
    de: string
    es: string
  }
}
