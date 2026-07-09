import { expect, test, type Page } from '@playwright/test';

const tinyPng = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAEAQH/69f4GQAAAABJRU5ErkJggg==';

async function mockSession(page: Page, signedIn: boolean) {
  await page.route('**/api/auth/session', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify(signedIn
      ? {
          user: { id: 'owner-1', name: 'Owner', email: 'owner@example.com' },
          expires: '2099-01-01T00:00:00.000Z',
        }
      : {}),
  }));
}

test('landing suggestions are keyboard-accessible buttons', async ({ page }) => {
  await mockSession(page, false);
  await page.goto('/');

  const suggestion = page.getByRole('button', { name: /เขียนรายงานนวัตกรรม สพม\./ });
  await expect(suggestion).toBeVisible();
  await suggestion.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('textbox', { name: 'บอก AI ว่าต้องการสไลด์แบบไหน' })).toHaveValue(/เขียนรายงานนวัตกรรม/);
});

test('login prompt is a modal dialog that traps focus and closes with Escape', async ({ page }) => {
  await mockSession(page, false);
  await page.goto('/');

  const prompt = page.getByRole('textbox', { name: 'บอก AI ว่าต้องการสไลด์แบบไหน' });
  await prompt.fill('สร้างสไลด์เรื่องการเรียนรู้ด้วย AI');
  await page.getByRole('button', { name: 'สร้างสไลด์อัตโนมัติ' }).click();

  const dialog = page.getByRole('dialog', { name: 'เข้าสู่ระบบเพื่อใช้งาน' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'ปิด' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'สร้างสไลด์อัตโนมัติ' })).toBeFocused();
});

test('theme follows the system and persists a manual override', async ({ page }) => {
  await mockSession(page, false);
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');

  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dusk');
  await page.getByRole('button', { name: 'สลับธีมสี' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('landing page stays within common responsive viewports', async ({ page }) => {
  await mockSession(page, false);

  for (const viewport of [
    { width: 360, height: 800 },
    { width: 768, height: 900 },
    { width: 1024, height: 900 },
    { width: 1440, height: 1000 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await expect(page.locator('.prs-landing-composer')).toBeVisible();
    await expect(page.getByRole('button', { name: /เขียนรายงานนวัตกรรม สพม\./ })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('completed workspace keeps every primary action inside a 360px viewport', async ({ page }) => {
  await mockSession(page, true);
  await page.route('**/api/cloud-history', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify([{
      id: 'cloud-ui',
      title: 'Responsive Deck',
      slide_count: 3,
      visual_style: 'minimal',
      created_at: new Date().toISOString(),
    }]),
  }));
  await page.route('**/api/presentation/cloud-ui', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      meta: { id: 'cloud-ui', title: 'Responsive Deck', visual_style: 'minimal' },
      slides: [1, 2, 3].map((slideNumber) => ({
        slide_number: slideNumber,
        slide_type: slideNumber === 1 ? 'cover' : 'content',
        title: `Slide ${slideNumber}`,
        bullet_points: ['Point'],
        image_base64: tinyPng,
      })),
    }),
  }));
  await page.route('**/api/rebuild-pptx', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ pptxBase64: btoa('pptx'), fileName: 'Responsive_Deck.pptx' }),
  }));

  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Toggle Sidebar' }).click();
  await page.getByText('Responsive Deck', { exact: true }).click();
  await expect(page.getByText('Slide 1', { exact: true })).toBeVisible();

  const download = page.getByRole('link', { name: 'ดาวน์โหลด PowerPoint' });
  await expect(download).toBeVisible();
  const box = await download.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(16);
  expect(box!.x + box!.width).toBeLessThanOrEqual(344);
  await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 360);
});

test('mobile viewer keeps the slide visible and opens slide and comment drawers', async ({ page }) => {
  await mockSession(page, false);
  await page.route('**/api/presentation/view-ui/comments**', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: '[]',
  }));
  await page.route('**/api/presentation/view-ui?token=token', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      meta: { id: 'view-ui', title: 'Mobile Viewer', slide_count: 2, visual_style: 'minimal' },
      slides: [1, 2].map((slideNumber) => ({
        id: `slide-${slideNumber}`,
        slide_number: slideNumber,
        slide_type: 'content',
        title: `Viewer Slide ${slideNumber}`,
        bullet_points: ['Point'],
        image_base64: tinyPng,
        speaker_notes: null,
      })),
      isOwner: false,
    }),
  }));

  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/presentation/view-ui/view?token=token');
  const slide = page.locator('.prs-viewer-canvas').getByRole('img', { name: 'Viewer Slide 1' });
  await expect(slide).toBeVisible();
  const slideBox = await slide.boundingBox();
  expect(slideBox).not.toBeNull();
  expect(slideBox!.width).toBeGreaterThan(280);

  await page.getByRole('button', { name: 'เปิดรายการสไลด์' }).click();
  await expect(page.getByRole('dialog', { name: 'รายการสไลด์' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'เปิดความคิดเห็น' }).click();
  await expect(page.getByRole('dialog', { name: 'ความคิดเห็น' })).toBeVisible();
});
