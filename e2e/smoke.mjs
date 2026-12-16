// Browser smoke test of the main flows against a freshly seeded server.
// Usage: start the app on a fresh DB, then: npm run e2e  (set CHROME_PATH / BASE_URL if needed)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright-core';
const base = process.env.BASE_URL || 'http://localhost:3001';
const out = process.argv[2] || 'docs/screenshots';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const errors = [];
async function session(email) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 }, acceptDownloads: true });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(email + ': ' + e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(email + ' console: ' + m.text()));
  await page.goto(base);
  await page.fill('input[type=email]', email);
  await page.fill('input[type=password]', 'password123');
  await page.click('button:has-text("Sign in")');
  await page.waitForSelector('text=My documents');
  return page;
}
const alice = await session('alice@example.com');
await alice.screenshot({ path: `${out}/02-documents.png` });

// Create + format
await alice.click('text=+ New document');
await alice.waitForSelector('.tiptap');
await alice.fill('.title-input', 'Launch plan');
await alice.click('.tiptap');
await alice.selectOption('.block-select', '1');
await alice.keyboard.type('Launch plan');
await alice.keyboard.press('Enter');
await alice.keyboard.type('This is ');
await alice.keyboard.press('Control+b'); await alice.keyboard.type('bold'); await alice.keyboard.press('Control+b');
await alice.keyboard.type(', ');
await alice.keyboard.press('Control+i'); await alice.keyboard.type('italic'); await alice.keyboard.press('Control+i');
await alice.keyboard.type(' and ');
await alice.click('button[title^="Underline"]'); await alice.keyboard.type('underlined'); await alice.click('button[title^="Underline"]');
await alice.keyboard.type('.');
await alice.keyboard.press('Enter');
await alice.click('button[title="Bulleted list"]');
await alice.keyboard.type('First point'); await alice.keyboard.press('Enter'); await alice.keyboard.type('Second point');
await alice.keyboard.press('Enter'); await alice.keyboard.press('Enter');
await alice.click('button[title="Numbered list"]');
await alice.keyboard.type('Step one'); await alice.keyboard.press('Enter'); await alice.keyboard.type('Step two');
await alice.waitForSelector('.save-status.saved', { timeout: 5000 });
await alice.screenshot({ path: `${out}/03-editor.png` });
const url = alice.url();
await alice.reload();
await alice.waitForSelector('.tiptap h1');
const html = await alice.innerHTML('.tiptap');
assert.equal(await alice.inputValue('.title-input'), 'Launch plan');
for (const tag of ['<strong>bold</strong>', '<em>italic</em>', '<u>underlined</u>', '<ol>', '<ul>']) assert.ok(html.includes(tag), `formatting lost after reload: ${tag}`);
console.log('✓ create, format, autosave, reload');

// Share with Carol as viewer
await alice.click('button:has-text("Share")');
await alice.fill('.share-form input', 'carol@example.com');
await alice.click('.share-form button');
await alice.waitForSelector('.share-list >> text=Carol Viewer');
await alice.fill('.share-form input', 'nobody@example.com');
await alice.click('.share-form button');
await alice.waitForSelector('.modal .error');
assert.match(await alice.textContent('.modal .error'), /No user/);
console.log('✓ share + unknown-user error');
await alice.fill('.share-form input', '');
await alice.screenshot({ path: `${out}/04-share-dialog.png` });
await alice.click('text=Done');

const carol = await session('carol@example.com');
await carol.screenshot({ path: `${out}/05-shared-with-me.png` });
await carol.click('.doc-row:has-text("Launch plan")');
await carol.waitForSelector('.tiptap h1');
assert.equal(await carol.getAttribute('.tiptap', 'contenteditable'), 'false');
assert.equal(await carol.textContent('.save-status'), 'View only');
console.log('✓ viewer sees shared doc read-only');
await carol.screenshot({ path: `${out}/06-viewer.png` });

// Live update: alice edits, carol (viewer) picks it up via polling
await alice.click('.tiptap h1');
await alice.keyboard.press('End');
await alice.keyboard.type(' v2');
await alice.waitForSelector('.save-status.saved', { timeout: 5000 });
await carol.waitForSelector('.tiptap h1:has-text("v2")', { timeout: 12000 });
console.log('✓ viewer picks up owner edits');

// Conflict: Bob (editor on welcome doc) and Alice edit concurrently
const bob = await session('bob@example.com');
await bob.click('.doc-row:has-text("Welcome to Inkwell")');
await alice.goto(base);
await alice.click('.doc-row:has-text("Welcome to Inkwell")');
await bob.waitForSelector('.tiptap h1'); await alice.waitForSelector('.tiptap h1');
await bob.click('.tiptap h1'); await bob.keyboard.press('End'); await bob.keyboard.type(' (Bob)');
await bob.waitForSelector('.save-status.saved', { timeout: 5000 });
await alice.click('.tiptap h1'); await alice.keyboard.press('End'); await alice.keyboard.type(' (Alice)');
await alice.waitForSelector('.conflict-banner', { timeout: 5000 });
await alice.screenshot({ path: `${out}/07-conflict.png` });
await alice.click('text=Load their version');
assert.equal(await alice.textContent('.tiptap h1'), 'Welcome to Inkwell (Bob)');
console.log('✓ concurrent edit conflict detected and resolved');

// Import markdown + docx
await alice.goto(base);
await alice.setInputFiles('input[type=file]', 'samples/project-brief.md');
await alice.waitForSelector('.tiptap h2');
assert.equal(await alice.inputValue('.title-input'), 'project-brief');
await alice.screenshot({ path: `${out}/08-imported-md.png` });
await alice.goto(base);
await alice.setInputFiles('input[type=file]', 'samples/meeting-notes.docx');
await alice.waitForSelector('.tiptap h1');
assert.match(await alice.innerHTML('.tiptap'), /<strong>final<\/strong>/);
console.log('✓ .md and .docx import');
await alice.goto(base);
await alice.setInputFiles('input[type=file]', { name: 'pic.png', mimeType: 'image/png', buffer: Buffer.from('x') });
await alice.waitForSelector('.error');
assert.match(await alice.textContent('.error'), /Unsupported file type/);
console.log('✓ unsupported upload rejected');

// Login page
const anon = await (await browser.newContext({ viewport: { width: 1280, height: 820 } })).newPage();
await anon.goto(base);
await anon.screenshot({ path: `${out}/01-login.png` });
// 404 doc
await carol.goto(base + '/documents/2');
await carol.waitForSelector('.error');
assert.match(await carol.textContent('.error'), /doesn't exist or hasn't been shared/);
console.log('✓ unshared doc is hidden');
const unexpected = errors.filter((e) => !/status of (400|403|404|409)/.test(e));
assert.deepEqual(unexpected, [], 'unexpected browser errors');
console.log('All smoke checks passed');
await browser.close();
