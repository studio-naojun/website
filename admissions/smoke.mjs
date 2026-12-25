import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve('admissions');
const required = [
  'index.html',
  'feed.json',
  'assets/admissions.css',
  'PUBLISHER.md',
  '_templates/report-template.html'
];

let failed = false;
const fail = (message) => {
  failed = true;
  console.error(`FAIL: ${message}`);
};

for (const relative of required) {
  if (!fs.existsSync(path.join(root, relative))) fail(`missing ${relative}`);
}

let feed;
try {
  feed = JSON.parse(fs.readFileSync(path.join(root, 'feed.json'), 'utf8'));
} catch (error) {
  fail(`feed.json invalid: ${error.message}`);
}

if (feed) {
  if (feed.schema_version !== 1) fail('feed schema_version must be 1');
  if (!Array.isArray(feed.entries)) fail('feed.entries must be an array');

  const ids = new Set();
  for (const entry of feed.entries || []) {
    for (const field of ['id', 'type', 'published_at', 'title', 'summary', 'path', 'source_cycle']) {
      if (!entry[field]) fail(`feed entry missing ${field}: ${entry.id || '<unknown>'}`);
    }

    if (!['weekly', 'special'].includes(entry.type)) fail(`unsupported report type: ${entry.type}`);
    if (ids.has(entry.id)) fail(`duplicate feed id: ${entry.id}`);
    ids.add(entry.id);
    if (/\?{4,}/.test(entry.title) || /\?{4,}/.test(entry.summary)) {
      fail(`possible replacement-character corruption in feed metadata: ${entry.id}`);
    }

    if (entry.path.startsWith('/') || entry.path.includes('..')) fail(`unsafe feed path: ${entry.path}`);

    const reportPath = path.join(root, entry.path, 'index.html');
    if (!fs.existsSync(reportPath)) {
      fail(`feed target missing: ${reportPath}`);
      continue;
    }

    const html = fs.readFileSync(reportPath, 'utf8');
    if (!html.includes('<title>')) fail(`report missing title element: ${entry.id}`);
    if (!html.includes('中学受験')) fail(`report missing admissions identity: ${entry.id}`);
    if (/\?{4,}/.test(html.match(/<meta property="og:title"[^>]*>/)?.[0] ?? '') ||
        /\?{4,}/.test(html.match(/<meta property="og:description"[^>]*>/)?.[0] ?? '')) {
      fail(`possible replacement-character corruption in article social metadata: ${entry.id}`);
    }

    // Do not accidentally render the first body paragraph inside a section heading.
    for (const heading of html.matchAll(/<h[2-6]\b[^>]*>([\s\S]*?)<\/h[2-6]>/g)) {
      if (/\S\s*\r?\n\s*\S/.test(heading[1])) {
        fail(`heading contains following paragraph: ${entry.id}`);
      }
    }

    // Weekly reference and actual first-release dates must agree with canonical feed.
    const weeklyDate = entry.id.match(/^weekly-(\d{4})-(\d{2})-(\d{2})$/);
    if (weeklyDate) {
      const metadata = html.match(/<div class="article-metadata">([\s\S]*?)<\/div>/)?.[1] ?? '';
      const basis = metadata.match(/基準日：(\d{1,2})月(\d{1,2})日/);
      if (basis && (Number(basis[1]) !== Number(weeklyDate[2]) || Number(basis[2]) !== Number(weeklyDate[3]))) {
        fail(`reference date disagrees with report ID: ${entry.id}`);
      }
      const first = metadata.match(/初回公開：(\d{4})年(\d{1,2})月(\d{1,2})日/);
      if (first) {
        const displayDate = `${first[1]}-${first[2].padStart(2, '0')}-${first[3].padStart(2, '0')}`;
        if (displayDate !== entry.published_at) fail(`first release date disagrees with feed: ${entry.id}`);
      }
    }

    if (/kanade-report-library/i.test(html)) {
      fail(`private source repository exposed in public report: ${entry.id}`);
    }
  }
}

const landing = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
if (!landing.includes('中学受験')) fail('landing page missing marker: 中学受験');
for (const entry of feed?.entries || []) {
  if (!landing.includes(`href="${entry.path}"`)) fail(`landing page does not link report: ${entry.id}`);
}

if (failed) process.exit(1);
console.log('Admissions report smoke checks passed.');
