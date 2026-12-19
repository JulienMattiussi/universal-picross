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
    phaseSelecting: string
    phaseMosaic: string
    phaseRecognizing: string
    phaseValidating: string
    phaseCorrecting: string
    recognizingProgress: string
    extracting: string
    errorGridDetect: string
    errorCutting: string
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

  corner: {
    instruction1: string
    instruction1cell: string
    instruction2: string
    instruction2cell: string
    instructionAuto: string
    instructionManual: string
    validateSelection: string
    detectedBW: string
    detectedColor: string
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
  }

  mosaic: {
    detected: string
    legend: string
    continueOCR: string
    recrop: string
  }

  corrector: {
    noSolution: string
    columns: string
    rows: string
    stillNoSolution: string
    backButton: string
    validateAndPlay: string
  }

  validator: {
    noSolutionWarning: string
    column: string
    row: string
    xOfY: string
    previous: string
    finish: string
    validateNext: string
  }

  photoToPuzzle: {
    title: string
    titleDesc: string
    chooseSize: string
    convert: string
    processing: string
    preview: string
    previewDesc: string
    confirmAndPlay: string
    notUnique: string
    playAnyway: string
    tooEmpty: string
  }

  options: {
    title: string
    language: string
    darkMode: string
    offlineMode: string
    offlineDesc: string
    offlineDownloading: string
    offlineReady: string
  }

  languages: {
    fr: string
    en: string
    it: string
    de: string
    es: string
  }
}
