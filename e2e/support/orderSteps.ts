import type { Page } from '@playwright/test';
import { expect } from './test';

// Pasos de la pantalla de una orden en curso, compartidos por las pruebas de cierre.

// PNG de 8×8 píxeles, suficiente para pasar por la compresión y subir a Storage.
export const PHOTO = {
  name: 'evidencia.png',
  mimeType: 'image/png',
  buffer: Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEklEQVR4nGP4z8CAFWEXHbQSACj/P8Fu7N9hAAAAAElFTkSuQmCC',
    'base64',
  ),
};

export async function uploadEvidence(page: Page, section: RegExp): Promise<void> {
  // El contenedor más interno que tiene el título de la sección y sus botones.
  const card = page.locator('div')
    .filter({ has: page.getByRole('heading', { name: section }) })
    .filter({ has: page.getByRole('button', { name: /galería/i }) })
    .last();
  const chooser = page.waitForEvent('filechooser');
  await card.getByRole('button', { name: /galería/i }).click();
  await (await chooser).setFiles(PHOTO);
  await expect(card.getByRole('img').first()).toBeVisible();
}

export async function sign(page: Page): Promise<void> {
  await page.getByRole('button', { name: /registrar firma digital/i }).first().click();
  const canvas = page.locator('canvas');
  await expect(canvas).toBeVisible();
  const box = await canvas.boundingBox();
  if (!box) throw new Error('El lienzo de la firma no está visible');
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.3, { steps: 8 });
  await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.6, { steps: 8 });
  await page.mouse.up();
  await page.getByRole('button', { name: /guardar firma/i }).click();
  await expect(canvas).toBeHidden();
}
