import { test, expect, devices } from '@playwright/test'

// Le benchmark OCR utilise des chips de mode debug visibles uniquement en viewport desktop.
test.use({ ...devices['Desktop Chrome'] })

/**
 * Garde-fou contre toute régression OCR sur Free Picross.
 *
 * Pipeline testé : extractGridCells → segmentBlobs → matching banque générique
 * → apprentissage depuis ground truth → matching banque apprise. Si la banque
 * packagée `freePicross.ts` ou n'importe quelle brique d'image se casse, ce
 * test pète.
 */
test.describe('OCR — pipeline complet', () => {
  test('reconnaît > 95% des chiffres de la fixture 2-C', async ({ page }) => {
    // Le runner du bench appelle Tesseract pour CHAQUE blob (~5s/case en headless).
    // Sur 30 cases × ~2 blobs, on peut atteindre 4-5 minutes. CI ne tournera pas
    // ce test souvent — la durée est acceptable.
    test.setTimeout(400_000)

    // Force la locale française : le test cible des labels FR ('Valider la sélection',
    // 'Apprendre la banque…') et la locale par défaut sous Chromium headless est en-US.
    await page.addInitScript(() => {
      localStorage.setItem('picross-locale', 'fr')
    })
    await page.goto('/')

    // Active le mode debug via dispatch direct du keydown (Ctrl+D peut être
    // intercepté par le navigateur sur certains environnements headless).
    await page.evaluate(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { ctrlKey: true, key: 'd' }))
    })

    await page.getByRole('button', { name: 'ocr-bench' }).click()
    await expect(page.getByText('Benchmark OCR')).toBeVisible()
    await expect(page.getByText(/Fixture\s*:.*Free Picross/)).toBeVisible()

    // Valide les coins par défaut → lance le benchmark complet
    await page.getByRole('button', { name: 'Valider la sélection' }).click()

    // Tesseract + matching générique sur 30 cellules — long en headless
    await expect(page.getByText('Résultats globaux')).toBeVisible({ timeout: 300_000 })

    // Déclenche l'apprentissage + ré-évaluation
    await page.getByRole('button', { name: /Apprendre la banque/ }).click()

    await expect(page.getByText(/Banque apprise \(\d+ templates extraits\)/)).toBeVisible({
      timeout: 60_000,
    })
    // L'évaluation par la banque apprise prend du temps : 74 templates × 74 blobs.
    // Les stats "Apprise — XXX" n'apparaissent qu'à la fin.
    await expect(page.getByText('Apprise — IoU')).toBeVisible({ timeout: 180_000 })
    await expect(page.getByText('Apprise — Hausdorff')).toBeVisible()

    // Extrait le ratio "chiffres reconnus / total" pour chaque méthode apprise.
    // Format attendu dans MethodStat : "Apprise — XXX\nCases : N/M (%)\nChiffres : N/M (%)"
    const mainText = await page.locator('main').innerText()

    const iouMatch = mainText.match(/Apprise — IoU[\s\S]*?Chiffres\s*:\s*(\d+)\/(\d+)/)
    const hausMatch = mainText.match(/Apprise — Hausdorff[\s\S]*?Chiffres\s*:\s*(\d+)\/(\d+)/)

    expect(iouMatch, 'stats Apprise — IoU introuvables').not.toBeNull()
    expect(hausMatch, 'stats Apprise — Hausdorff introuvables').not.toBeNull()

    const iouRatio = parseInt(iouMatch![1], 10) / parseInt(iouMatch![2], 10)
    const hausRatio = parseInt(hausMatch![1], 10) / parseInt(hausMatch![2], 10)

    expect(iouRatio, `IoU appris: ${iouMatch![1]}/${iouMatch![2]}`).toBeGreaterThanOrEqual(0.95)
    expect(hausRatio, `Hausdorff appris: ${hausMatch![1]}/${hausMatch![2]}`).toBeGreaterThanOrEqual(
      0.95,
    )
  })

  /**
   * Garde-fou pour les polices STANDARD (sans-serif classique). Cette image n'a
   * pas de banque apprise packagée — on s'attend à ce qu'au moins une méthode
   * générique (Tesseract, IoU sur banque système, ou Hausdorff) reconnaisse
   * correctement les chiffres. Couvre le fallback pour les jeux non packagés.
   */
  test('Picross 5×5 standard : au moins une méthode générique reconnaît > 90%', async ({
    page,
  }) => {
    test.setTimeout(180_000)
    await page.addInitScript(() => {
      localStorage.setItem('picross-locale', 'fr')
    })
    await page.goto('/')
    await page.evaluate(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { ctrlKey: true, key: 'd' }))
    })

    await page.getByRole('button', { name: 'ocr-bench' }).click()
    await expect(page.getByText('Benchmark OCR')).toBeVisible()

    // Sélectionne la fixture standard 5×5
    await page.getByRole('button', { name: /Picross simple 5×5/ }).click()
    await expect(page.getByText(/Fixture\s*:.*Picross simple 5×5/)).toBeVisible()

    // Lance le benchmark avec les coins par défaut
    await page.getByRole('button', { name: 'Valider la sélection' }).click()
    await expect(page.getByText('Résultats globaux')).toBeVisible({ timeout: 120_000 })

    // Extrait les ratios pour les 3 méthodes génériques et prend le meilleur
    const mainText = await page.locator('main').innerText()
    const methods = ['Tesseract', 'Template IoU', 'Hausdorff']
    const ratios = methods.map((name) => {
      const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      const m = mainText.match(new RegExp(`${escaped}[\\s\\S]*?Chiffres\\s*:\\s*(\\d+)\\/(\\d+)`))
      if (!m) return { name, ratio: 0, raw: '0/0' }
      return {
        name,
        ratio: parseInt(m[1], 10) / parseInt(m[2], 10),
        raw: `${m[1]}/${m[2]}`,
      }
    })

    const best = ratios.reduce((a, b) => (b.ratio > a.ratio ? b : a))
    expect(
      best.ratio,
      `Meilleure méthode: ${best.name} = ${best.raw} (${(best.ratio * 100).toFixed(0)}%)`,
    ).toBeGreaterThanOrEqual(0.9)
  })
})
