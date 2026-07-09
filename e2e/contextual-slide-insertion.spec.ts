import { expect, test } from '@playwright/test';

const tinyPng = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAEAQH/69f4GQAAAABJRU5ErkJggg==';

test('generates, retries, cancels, and confirms a contextual slide insertion', async ({ page }) => {
  let generationCount = 0;
  let failNextRebuild = false;
  let sessionRequests = 0;
  await page.route('**/api/auth/session', (route) => {
    sessionRequests += 1;
    return route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      user: { id: 'owner-1', name: 'Owner', email: 'owner@example.com' },
      expires: '2099-01-01T00:00:00.000Z',
    }),
    });
  });
  await page.route('**/api/cloud-history', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify([{
      id: 'cloud-e2e',
      title: 'E2E Deck',
      slide_count: 2,
      visual_style: 'minimal blue',
      created_at: new Date().toISOString(),
    }]),
  }));
  await page.route('**/api/presentation/cloud-e2e', async (route) => {
    if (route.request().method() === 'PUT') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true }) });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        meta: { id: 'cloud-e2e', title: 'E2E Deck', visual_style: 'minimal blue' },
        slides: [
          { slide_number: 1, slide_type: 'cover', title: 'Opening', bullet_points: ['Start'], image_base64: tinyPng },
          { slide_number: 2, slide_type: 'summary', title: 'Ending', bullet_points: ['Finish'], image_base64: tinyPng },
        ],
      }),
    });
  });
  await page.route('**/api/regenerate-slide', async (route) => {
    generationCount += 1;
    await new Promise((resolve) => setTimeout(resolve, 150));
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        candidate: {
          slideNumber: 2,
          slideType: 'content',
          title: `Bridge ${generationCount}`,
          bulletPoints: ['Connect the story'],
          speakerNotes: 'Explain how the two ideas connect.',
          imagePrompt: 'A polished bridge slide',
          imageBase64: tinyPng,
        },
        insertAfterSlideNumber: 1,
      }),
    });
  });
  await page.route('**/api/rebuild-pptx', async (route) => {
    if (failNextRebuild) {
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Rebuild failed for test' }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ pptxBase64: btoa('updated-pptx'), fileName: 'E2E_Deck.pptx' }),
    });
  });

  await page.goto('/');
  await expect.poll(() => sessionRequests).toBeGreaterThan(0);
  await page.getByText('E2E Deck', { exact: true }).click();
  await expect(page.getByText('Opening', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'แทรกหลังสไลด์ 1' }).first().click();
  await page.getByLabel('คำสั่งสำหรับสไลด์ใหม่').fill('เพิ่มสไลด์เชื่อมเนื้อหา');
  await page.getByRole('button', { name: 'คิดและออกแบบ' }).click();
  await expect(page.getByText('กำลังคิดและออกแบบสไลด์')).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'ตัวอย่างสไลด์ใหม่' })).toBeVisible();
  await expect(page.getByText('Bridge 1', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'ลองใหม่' }).click();
  await expect(page.getByText('Bridge 2', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'ยกเลิก' }).click();
  await expect(page.getByRole('dialog', { name: 'ตัวอย่างสไลด์ใหม่' })).toHaveCount(0);

  await page.getByRole('button', { name: 'แทรกหลังสไลด์ 1' }).first().click();
  await page.getByLabel('คำสั่งสำหรับสไลด์ใหม่').fill('เพิ่มสไลด์เชื่อมเนื้อหา');
  await page.getByRole('button', { name: 'คิดและออกแบบ' }).click();
  await expect(page.getByText('Bridge 3', { exact: true })).toBeVisible();
  failNextRebuild = true;
  await page.getByRole('button', { name: 'แทรกสไลด์' }).click();
  await expect(page.getByRole('dialog', { name: 'ตัวอย่างสไลด์ใหม่' })).toBeVisible();
  await expect(page.getByText('2 สไลด์').first()).toBeVisible();

  failNextRebuild = false;
  await page.getByRole('button', { name: 'แทรกสไลด์' }).click();

  await expect(page.getByText('3 สไลด์').first()).toBeVisible();
  await expect(page.getByText('Bridge 3', { exact: true })).toBeVisible();
  expect(generationCount).toBe(3);
});
