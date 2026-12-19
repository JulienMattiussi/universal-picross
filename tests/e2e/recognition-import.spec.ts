import { test, expect, type Page } from '@playwright/test'
import { picross05393 } from '../../src/lib/corpus/fixtures/picross05393'
import { photoYellow10x10 } from '../../src/lib/corpus/fixtures/photoYellow10x10'
import type { OcrFixture } from '../../src/lib/corpus/types'
import { solve } from '../../src/lib/solver'

const fixturePath = (imageUrl: string) => `public${imageUrl}`

async function openImage(page: Page, imageUrl: string) {
  await page.goto('/')
  await page.getByRole('button', { name: /Ouvrir une image/ }).click()
  await page.locator('input[type="file"]').setInputFiles(fixturePath(imageUrl))
  await expect(page.getByText('Début de la reconnaissance du picross')).toBeVisible()
  await page.getByRole('button', { name: 'Commencer' }).click()
}

/** Après la lecture : une lecture sûre lance la partie, sinon on valide les propositions. */
async function playReading(page: Page) {
  const grid = page.getByRole('grid')
  const play = page.getByRole('button', { name: 'Jouer' })
  await expect(grid.or(play)).toBeVisible({ timeout: 30_000 })
  if (await play.isVisible()) await play.click()
  await expect(grid).toBeVisible({ timeout: 30_000 })
}

/**
 * Les indices lus sont ceux de la transcription : le solveur de la page trouve la même grille
 * que celle qu'ils définissent (unique pour une fixture du corpus).
 */
async function expectFixtureClues(page: Page, fixture: OcrFixture) {
  const { rows, cols } = fixture.size
  const expected = solve({ rows, cols, clues: { rows: fixture.rowClues, cols: fixture.colClues } })!
  await page.getByRole('button', { name: 'Résoudre' }).click()
  await expect(page.getByText('Tricheur !').first()).toBeVisible({ timeout: 10_000 })
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      await expect(
        page.getByRole('gridcell', { name: `Case ${r + 1},${c + 1} :` }),
      ).toHaveAccessibleName(
        expected[r][c]
          ? `Case ${r + 1},${c + 1} : filled`
          : new RegExp(`Case ${r + 1},${c + 1} : (?!filled)`),
      )
    }
  }
}

test.describe('Import d’un picross par la reconnaissance', () => {
  test('capture d’écran : grille trouvée seule, indices lus justes, partie lancée', async ({
    page,
  }) => {
    await openImage(page, picross05393.imageUrl)
    await expect(page.getByText('Grille de 5 × 5 cases')).toBeVisible({ timeout: 30_000 })
    await page.getByRole('button', { name: 'Oui, lire les indices' }).click()
    await playReading(page)
    await expectFixtureClues(page, picross05393)
  })

  test('photo : grille montrée en touchant deux cases', async ({ page }) => {
    await openImage(page, photoYellow10x10.imageUrl)
    const reject = page.getByRole('button', { name: 'Non, positionner manuellement' })
    const tapHelp = page.getByText('Touchez la case en haut à gauche de la grille.')
    await expect(reject.or(tapHelp)).toBeVisible({ timeout: 30_000 })
    if (await reject.isVisible()) await reject.click()

    const canvas = page.getByRole('img', { name: 'Positionner la grille' })
    const box = (await canvas.boundingBox())!
    // Image de 640 × 480 : les points de l'indication, à l'échelle du dessin
    const { firstCell, lastCell } = photoYellow10x10.gridHint!
    const tap = (p: { x: number; y: number }) =>
      canvas.click({ position: { x: (p.x / 640) * box.width, y: (p.y / 480) * box.height } })
    await tap(firstCell)
    await expect(page.getByText('Touchez maintenant la case en bas à droite.')).toBeVisible()
    await tap(lastCell)

    await expect(page.getByText('Grille de 10 × 10 cases')).toBeVisible({ timeout: 30_000 })
    await page.getByRole('button', { name: 'Oui, lire les indices' }).click()
    await playReading(page)
  })
})
