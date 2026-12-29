/**
 * What jsdom cannot check: layout, real focus and the top layer.
 * Runs against dist/ in Chromium, Firefox and WebKit.
 */

import { expect, test } from '@playwright/test';

/** Selection box of the component rendered for a <select>. */
function selectionOf(page, id) {
  return page.locator(`#${id} + .vs-container .vs-selection`);
}

/** Dropdown of the component, found through aria-controls. */
async function dropdownOf(page, id) {
  const listboxId = await selectionOf(page, id).getAttribute('aria-controls');
  return page.locator(`.vs-dropdown:has([id="${listboxId}"])`);
}

/** Asserts the dropdown sits right under (or above) its selection box. */
async function expectAttached(page, id) {
  const anchor = await selectionOf(page, id).boundingBox();
  const dropdown = await (await dropdownOf(page, id)).boundingBox();

  expect(Math.abs(dropdown.x - anchor.x)).toBeLessThanOrEqual(2);
  expect(Math.abs(dropdown.width - anchor.width)).toBeLessThanOrEqual(3);

  const gapBelow = dropdown.y - (anchor.y + anchor.height);
  const gapAbove = anchor.y - (dropdown.y + dropdown.height);
  const gap = gapBelow >= -1 ? gapBelow : gapAbove;
  // The default theme leaves a small margin between the two
  expect(gap).toBeGreaterThanOrEqual(-1);
  expect(gap).toBeLessThanOrEqual(8);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/e2e/fixture.html');
});

test.describe('positioning', () => {
  test('the dropdown opens attached to the select', async ({ page }) => {
    await selectionOf(page, 'basic').click();

    await expect(await dropdownOf(page, 'basic')).toBeVisible();
    await expectAttached(page, 'basic');
  });

  test('it follows the select when the page scrolls', async ({ page }) => {
    await selectionOf(page, 'plain').click();
    await page.evaluate(() => window.scrollBy(0, 60));
    // Wait for the scroll handler to reposition
    await page.waitForTimeout(100);

    await expectAttached(page, 'plain');
  });

  test('inside a scrolled modal it stays attached to the select', async ({
    page
  }) => {
    await page.evaluate(() => {
      const modal = document.getElementById('modal');
      modal.style.display = 'block';
      modal.scrollTop = 380;
    });

    await selectionOf(page, 'in-modal').click();

    const dropdown = await dropdownOf(page, 'in-modal');
    await expect(dropdown).toBeVisible();
    await expectAttached(page, 'in-modal');
  });

  test('inside a modal <dialog> the dropdown can be seen and clicked', async ({
    page
  }) => {
    await page.evaluate(() => document.getElementById('dialog').showModal());

    await selectionOf(page, 'in-dialog').click();
    await expectAttached(page, 'in-dialog');
    const dropdown = await dropdownOf(page, 'in-dialog');
    await dropdown.locator('.vs-result', { hasText: 'Beta' }).click();

    await expect(page.locator('#in-dialog')).toHaveValue('b');
    await expect(selectionOf(page, 'in-dialog')).toContainText('Beta');
  });
});

test.describe('focus and keyboard', () => {
  test('search, Enter selects and focus returns to the select', async ({
    page
  }) => {
    const selection = selectionOf(page, 'basic');
    await selection.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.vs-search:visible')).toBeFocused();

    await page.keyboard.type('ban');
    await page.keyboard.press('Enter');

    await expect(page.locator('#basic')).toHaveValue('banana');
    await expect(selection).toContainText('Banana');
    await expect(selection).toBeFocused();
  });

  test('Esc closes and returns focus to the select', async ({ page }) => {
    const selection = selectionOf(page, 'basic');
    await selection.click();
    await expect(page.locator('.vs-search:visible')).toBeFocused();

    await page.keyboard.press('Escape');

    await expect(await dropdownOf(page, 'basic')).toBeHidden();
    await expect(selection).toBeFocused();
  });

  test('Tab closes without selecting and leaves the component', async ({
    page
  }) => {
    const selection = selectionOf(page, 'plain');
    await selection.focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Tab');

    await expect(await dropdownOf(page, 'plain')).toBeHidden();
    await expect(page.locator('#plain')).toHaveValue('x');
    await expect(selection).not.toBeFocused();
  });

  test('clicking another field closes and leaves focus there', async ({
    page
  }) => {
    await selectionOf(page, 'basic').click();
    await expect(await dropdownOf(page, 'basic')).toBeVisible();
    // The dropdown ignores outside clicks for an instant after opening
    await page.waitForTimeout(100);

    await page.locator('#next').click();

    await expect(await dropdownOf(page, 'basic')).toBeHidden();
    await expect(page.locator('#next')).toBeFocused();
  });
});

test.describe('form', () => {
  test('an item that came from the data option is submitted', async ({
    page
  }) => {
    await selectionOf(page, 'dynamic').click();
    const dropdown = await dropdownOf(page, 'dynamic');
    await dropdown.locator('.vs-result', { hasText: 'Porto' }).click();
    await page.evaluate(() => window.selects.required.val('a'));

    await page.locator('#submit').click();

    const submitted = await page.evaluate(() => window.submitted);
    expect(submitted.dynamic).toBe('2');
    expect(submitted.required).toBe('a');
  });

  test('an empty required select blocks the submit and is marked invalid', async ({
    page
  }) => {
    await page.locator('#submit').click();

    expect(await page.evaluate(() => window.submitted)).toBeUndefined();
    await expect(page.locator('#required + .vs-container')).toHaveClass(
      /vs-container--invalid/
    );
    await expect(selectionOf(page, 'required')).toHaveCSS(
      'border-top-color',
      'rgb(220, 53, 69)'
    );
  });
});
