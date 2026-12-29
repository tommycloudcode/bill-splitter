import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { convertMarkdownToHtml, renderInlineMarkdown } from '../scripts/generate-legal-pages.mjs';

test('renders legal markdown headings, lists, links, code, and emphasis', () => {
  const html = convertMarkdownToHtml([
    '# Example Title',
    '',
    'A paragraph with **bold**, `code`, and a [link](https://example.com).',
    '',
    '- first item',
    '- second item with `key`',
    '',
    '## Next section',
    '',
    '1. one',
    '2. two',
  ].join('\n'));
  assert.match(html, /<h1>Example Title<\/h1>/);
  assert.match(html, /<strong>bold<\/strong>/);
  assert.match(html, /<code>code<\/code>/);
  assert.match(html, /<a href="https:\/\/example\.com">link<\/a>/);
  assert.match(html, /<ul><li>first item<\/li><li>second item with <code>key<\/code><\/li><\/ul>/);
  assert.match(html, /<h2>Next section<\/h2>/);
  assert.match(html, /<ol><li>one<\/li><li>two<\/li><\/ol>/);
});

test('escapes HTML and rejects unsafe markdown link targets', () => {
  assert.equal(renderInlineMarkdown('<script>alert(1)</script>'), '&lt;script&gt;alert(1)&lt;/script&gt;');
  assert.equal(renderInlineMarkdown('[unsafe](javascript:alert)'), '<a href="#">unsafe</a>');
});

test('source legal documents include the required policy content', async () => {
  const privacy = convertMarkdownToHtml(await readFile(new URL('../PRIVACY.md', import.meta.url), 'utf8'));
  const terms = convertMarkdownToHtml(await readFile(new URL('../TERMS.md', import.meta.url), 'utf8'));
  assert.match(privacy, /<h1>Privacy Policy<\/h1>/);
  assert.match(privacy, /How we use information/);
  assert.match(privacy, /What Google user data we access/);
  assert.match(privacy, /How we share, transfer, or disclose Google user data/);
  assert.match(privacy, /How we protect Google user data/);
  assert.match(privacy, /Limited Use requirements/);
  assert.match(privacy, /split-ledger-history/);
  assert.match(privacy, /Deleting your data and your choices/);
  assert.match(terms, /<h1>Terms of Use<\/h1>/);
  assert.match(terms, /Google Drive backup/);
  assert.match(terms, /non-consensual intimate imagery/);
});
