import { expect, test } from '@playwright/test';

const origin = 'http://127.0.0.1:4300';

test.use({ serviceWorkers: 'block' });

// Optional smoke test; run only with the local Conduit process from RESULTS.md.
test('a normal Conduit comment appears and remains visible after reload', async ({ context, page }) => {
  await context.route('**/*', route => new URL(route.request().url()).origin === origin
    ? route.continue() : route.abort('blockedbyclient'));
  await context.routeWebSocket('**/*', socket => { void socket.close(); });

  const id = crypto.randomUUID().slice(0, 12);
  const username = `rc${id}`;
  const title = `Ricochet smoke ${id}`;
  const text = `A single local browser smoke comment ${id}.`;
  await page.goto(origin);
  await page.getByRole('link', { name: 'Sign up', exact: true }).click();
  await page.getByPlaceholder('Username').fill(username);
  await page.getByPlaceholder('Email').fill(`${username}@example.test`);
  await page.getByPlaceholder('Password').fill(`Synthetic-smoke-${id}!`);
  await page.getByRole('button', { name: 'Sign up', exact: true }).click();
  await expect(page.locator(`nav a[href="#/@${username}"]`)).toHaveText(username);

  await page.getByRole('link', { name: 'New Post' }).click();
  await page.getByPlaceholder('Article Title').fill(title);
  await page.getByPlaceholder("What's this article about?").fill('Local happy-path test');
  await page.getByPlaceholder('Write your article (in markdown)').fill('A fictional test article.');
  await page.getByRole('button', { name: 'Publish Article' }).click();
  await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();

  await page.getByPlaceholder('Write a comment...').fill(text);
  const [reply] = await Promise.all([
    page.waitForResponse(response => response.request().method() === 'POST'
      && new URL(response.url()).origin === origin
      && /^\/api\/articles\/[^/]+\/comments$/.test(new URL(response.url()).pathname)),
    page.getByRole('button', { name: 'Post Comment' }).click(),
  ]);
  expect(reply.ok()).toBe(true);
  await expect(page.getByText(text, { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText(text, { exact: true })).toHaveCount(1);
  await expect(page.getByText(text, { exact: true })).toBeVisible();
});
