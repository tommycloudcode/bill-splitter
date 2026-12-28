import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC_DIR = path.join(ROOT, 'public');

export const LEGAL_PAGES = [
  {
    source: 'PRIVACY.md',
    output: 'privacy.html',
    title: 'Privacy Policy — Split Ledger',
    description: 'Privacy Policy for Split Ledger, a browser-based shared expense ledger and bill splitter.',
    footerLinks: [
      { href: './', label: 'Split Ledger home' },
      { href: 'terms.html', label: 'Terms of Use' },
      { href: 'https://github.com/tommycloudcode/bill-splitter/issues', label: 'Contact' },
    ],
  },
  {
    source: 'TERMS.md',
    output: 'terms.html',
    title: 'Terms of Use — Split Ledger',
    description: 'Terms of Use for Split Ledger, a browser-based shared expense ledger and bill splitter.',
    footerLinks: [
      { href: './', label: 'Split Ledger home' },
      { href: 'privacy.html', label: 'Privacy Policy' },
      { href: 'https://github.com/tommycloudcode/bill-splitter/issues', label: 'Contact' },
    ],
  },
];

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function safeUrl(url) {
  const trimmed = String(url || '').trim();
  if (/^(https?:\/\/|mailto:|\/|\.\/|#)/i.test(trimmed)) return trimmed;
  return '#';
}

export function renderInlineMarkdown(text) {
  const tokens = [];
  const stash = (html) => {
    tokens.push(html);
    return `\u0000${tokens.length - 1}\u0000`;
  };

  let value = String(text).replace(/`([^`]+)`/g, (_, code) => (
    stash(`<code>${escapeHtml(code)}</code>`)
  ));
  value = value.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, url) => (
    stash(`<a href="${escapeHtml(safeUrl(url))}">${renderInlineMarkdown(label)}</a>`)
  ));
  value = escapeHtml(value);
  value = value.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  return value.replace(/\u0000(\d+)\u0000/g, (_, index) => tokens[Number(index)]);
}

export function convertMarkdownToHtml(markdown) {
  const lines = String(markdown || '').replace(/\r\n?/g, '\n').split('\n');
  const output = [];
  let paragraph = [];
  let listType = null;
  let listItems = [];

  const flushParagraph = () => {
    if (!paragraph.length) return;
    output.push(`<p>${renderInlineMarkdown(paragraph.join(' '))}</p>`);
    paragraph = [];
  };
  const flushList = () => {
    if (!listType) return;
    output.push(`<${listType}>${listItems.map((item) => `<li>${renderInlineMarkdown(item)}</li>`).join('')}</${listType}>`);
    listType = null;
    listItems = [];
  };
  const flushAll = () => {
    flushParagraph();
    flushList();
  };

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    const trimmed = line.trim();
    if (!trimmed) {
      flushAll();
      continue;
    }
    const heading = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (heading) {
      flushAll();
      const level = heading[1].length;
      output.push(`<h${level}>${renderInlineMarkdown(heading[2])}</h${level}>`);
      continue;
    }
    const unordered = trimmed.match(/^[-*]\s+(.+)$/);
    if (unordered) {
      flushParagraph();
      if (listType && listType !== 'ul') flushList();
      listType = 'ul';
      listItems.push(unordered[1]);
      continue;
    }
    const ordered = trimmed.match(/^\d+\.\s+(.+)$/);
    if (ordered) {
      flushParagraph();
      if (listType && listType !== 'ol') flushList();
      listType = 'ol';
      listItems.push(ordered[1]);
      continue;
    }
    if (listType) flushList();
    paragraph.push(trimmed);
  }
  flushAll();
  return output.join('\n');
}

function pageTemplate({ title, description, body, footerLinks }) {
  const footer = footerLinks.map(({ href, label }) => (
    `<a href="${escapeHtml(href)}">${escapeHtml(label)}</a>`
  )).join('\n        ');
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="theme-color" content="#f6f7fb" />
    <meta name="description" content="${escapeHtml(description)}" />
    <link rel="icon" type="image/svg+xml" href="favicon.svg" />
    <title>${escapeHtml(title)}</title>
    <style>
      :root { color-scheme: light; --ink: #242a3a; --muted: #646b7c; --line: #e6e8ef; --purple: #635bca; --bg: #f6f7fb; }
      * { box-sizing: border-box; }
      body { margin: 0; color: var(--ink); background: var(--bg); font: 15px/1.65 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
      a { color: var(--purple); }
      .page { max-width: 860px; margin: 0 auto; padding: 30px 20px 54px; }
      header { display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; margin-bottom: 24px; }
      .brand { display: inline-flex; align-items: center; gap: 10px; color: var(--ink); text-decoration: none; font-weight: 800; font-size: 18px; letter-spacing: -.4px; }
      .brand-mark { width: 27px; height: 27px; display: inline-flex; align-items: center; justify-content: center; gap: 3px; border-radius: 9px; background: #efedff; }
      .brand-mark span { width: 5px; border-radius: 5px; background: #7068d4; }
      .brand-mark span:first-child { height: 10px; margin-top: 5px; }
      .brand-mark span:last-child { height: 15px; margin-top: -3px; }
      .brand-light { color: #858a9a; font-weight: 500; }
      .back-link { font-size: 13px; font-weight: 700; text-decoration: none; padding: 7px 11px; border-radius: 7px; background: #efedff; }
      main { background: #fff; border: 1px solid var(--line); border-radius: 14px; box-shadow: 0 4px 18px #252a3a07; padding: 32px; }
      h1 { margin: 0 0 10px; font-size: 30px; line-height: 1.2; letter-spacing: -.6px; }
      h2 { margin: 28px 0 10px; font-size: 18px; line-height: 1.3; }
      h3 { margin: 18px 0 6px; font-size: 15px; }
      p, li { color: #3e4557; }
      p:first-of-type { color: var(--muted); font-size: 13px; }
      code { font-size: 13px; padding: 1px 4px; border-radius: 4px; background: #f3f2ff; color: #4d45b2; overflow-wrap: anywhere; }
      footer { margin-top: 20px; color: var(--muted); font-size: 12px; display: flex; gap: 14px; flex-wrap: wrap; }
      @media (max-width: 620px) { main { padding: 22px 18px; } h1 { font-size: 25px; } }
    </style>
  </head>
  <body>
    <div class="page">
      <header>
        <a class="brand" href="./" aria-label="Split Ledger home">
          <span class="brand-mark" aria-hidden="true"><span></span><span></span></span>
          <span>split<span class="brand-light">ledger</span></span>
        </a>
        <a class="back-link" href="./">Open Split Ledger</a>
      </header>
      <main>
${body}
      </main>
      <footer>
        ${footer}
      </footer>
    </div>
  </body>
</html>
`;
}

export async function generateLegalPages() {
  await mkdir(PUBLIC_DIR, { recursive: true });
  for (const page of LEGAL_PAGES) {
    const markdown = await readFile(path.join(ROOT, page.source), 'utf8');
    const body = convertMarkdownToHtml(markdown);
    const html = pageTemplate({ ...page, body });
    await writeFile(path.join(PUBLIC_DIR, page.output), html, 'utf8');
  }
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
  await generateLegalPages();
  console.log(`Generated ${LEGAL_PAGES.map((page) => `public/${page.output}`).join(', ')}`);
}
