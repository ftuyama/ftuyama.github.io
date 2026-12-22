#!/usr/bin/env node
/**
 * Gera SEO-STATUS.md: uma tabela por página pública de cada projeto, com os
 * checks técnicos que o Google usa para descobrir a versão de cada idioma
 * (lang, canonical autorreferente, hreflang recíproco) e para indexar
 * (presença no sitemap, com alternates).
 *
 * Roda offline por padrão. `--live` adiciona o status HTTP de cada URL.
 *
 * Uso:
 *   node scripts/seo-status.mjs [--live]
 *   npm run seo:status
 *   npm run seo:status:live
 */
import { homedir } from 'node:os';
import { join, relative, sep } from 'node:path';
import { readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

const REPO = fileURLToPath(new URL('..', import.meta.url));
const HOME = homedir();
const OUTPUT = join(REPO, 'SEO-STATUS.md');
const LIVE = !process.argv.includes('--offline');

/**
 * `dir` é o diretório que o GitHub Pages publica, não a raiz do repositório:
 * git-light/flaky/google-reauth publicam `docs/`, silent-dungeon/cracking
 * publicam o `dist/` do build, stonks publica `web/`.
 */
const SITES = [
  { name: 'Portfólio', source: 'index.html', dir: REPO, sitemapDir: join(REPO, 'static'), assetDir: join(REPO, 'static'), base: 'https://ftuyama.github.io/' },
  { name: 'Git Light', source: 'docs/', dir: join(HOME, 'git-light', 'docs'), base: 'https://ftuyama.github.io/git-light/' },
  { name: 'Silent Dungeon', source: 'dist/', dir: join(HOME, 'silent-dungeon', 'dist'), base: 'https://ftuyama.github.io/silent-dungeon/' },
  { name: 'Estoico', source: 'raiz', dir: join(HOME, 'estoico'), base: 'https://ftuyama.github.io/estoico/' },
  { name: 'Stonks', source: 'web/', dir: join(HOME, 'stonks', 'web'), base: 'https://ftuyama.github.io/stonks/' },
  { name: 'Cracking the Tech Interview', source: 'dist/ (Astro)', dir: join(HOME, 'cracking-the-tech-interview', 'dist'), base: 'https://ftuyama.github.io/cracking-the-tech-interview/' },
  { name: 'Flaky RSpec Reporter', source: 'docs/', dir: join(HOME, 'flaky-rspec-reporter', 'docs'), base: 'https://ftuyama.github.io/flaky-rspec-reporter/' },
  { name: 'Google Re-auth Helper', source: 'docs/', dir: join(HOME, 'google-reauth-extension', 'docs'), base: 'https://ftuyama.github.io/google-reauth-extension/' },
];

const SKIP_DIRS = new Set([
  'node_modules', 'assets', '_astro', 'public', 'static', 'dist', 'build',
  'screenshots', 'icons', 'img', 'images', 'vendor', 'logs', 'coverage',
]);

/** Normaliza para comparar canonical/hreflang/URL com barra final. */
function norm(url) {
  const clean = (url ?? '').trim().replace(/[?#].*$/, '');
  return clean.endsWith('/') ? clean : `${clean}/`;
}

async function findPages(dir) {
  const pages = [];
  async function walk(current, depth) {
    const entries = await readdir(current, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name) || depth >= 6) continue;
        await walk(join(current, entry.name), depth + 1);
      } else if (entry.name === 'index.html') {
        pages.push(join(current, entry.name));
      }
    }
  }
  await walk(dir, 0);
  return pages.sort();
}

function collectSchemaTypes(node, out) {
  if (Array.isArray(node)) {
    for (const item of node) collectSchemaTypes(item, out);
    return;
  }
  if (!node || typeof node !== 'object') return;
  const type = node['@type'];
  if (typeof type === 'string') out.add(type);
  else if (Array.isArray(type)) for (const t of type) if (typeof t === 'string') out.add(t);
  for (const value of Object.values(node)) collectSchemaTypes(value, out);
}

function parsePage(html, url) {
  const { window } = new JSDOM(html);
  const doc = window.document;
  const alternates = [];
  for (const el of doc.querySelectorAll('link[rel="alternate"][hreflang]')) {
    const href = el.getAttribute('href');
    const hreflang = el.getAttribute('hreflang');
    if (href && hreflang) alternates.push({ hreflang, href });
  }

  const schemaTypes = new Set();
  for (const el of doc.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      collectSchemaTypes(JSON.parse(el.textContent), schemaTypes);
    } catch {
      // JSON-LD inválido é reportado como ausência de schema.
    }
  }

  const canonical = doc.querySelector('link[rel="canonical"]')?.getAttribute('href')?.trim() ?? '';
  const robots = doc.querySelector('meta[name="robots"]')?.getAttribute('content') ?? '';
  const htmlEl = doc.querySelector('html');

  const page = {
    url,
    lang: htmlEl?.getAttribute('lang')?.trim() ?? '',
    dir: htmlEl?.getAttribute('dir')?.trim() ?? '',
    title: doc.querySelector('title')?.textContent.trim() ?? '',
    description: doc.querySelector('meta[name="description"]')?.getAttribute('content')?.trim() ?? '',
    canonical,
    noindex: /noindex/i.test(robots),
    alternates,
    schemaTypes: [...schemaTypes],
    h1: doc.querySelectorAll('h1').length,
    ogImage: doc.querySelector('meta[property="og:image"]')?.getAttribute('content')?.trim() ?? '',
    twitterImage: doc.querySelector('meta[name="twitter:image"]')?.getAttribute('content')?.trim() ?? '',
  };
  window.close();
  return page;
}

async function readSitemap(dir) {
  let files = [];
  try {
    files = (await readdir(dir)).filter((name) => /^sitemap.*\.xml$/i.test(name));
  } catch {
    return { files: [], entries: new Map(), nonHtml: [], missingLastmod: [] };
  }

  const entries = new Map(); // loc -> { alternates, lastmod }
  const nonHtml = [];
  const missingLastmod = [];
  const isHtmlUrl = (loc) => {
    try {
      const pathname = new URL(loc).pathname;
      return pathname.endsWith('/') || pathname.endsWith('.html');
    } catch {
      return false;
    }
  };
  for (const file of files) {
    const xml = await readFile(join(dir, file), 'utf8');
    for (const match of xml.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
      const block = match[1];
      const loc = block.match(/<loc>\s*([^<\s]+)\s*<\/loc>/)?.[1];
      if (!loc) continue;
      const lastmod = Boolean(block.match(/<lastmod>\s*([^<\s]+)\s*<\/lastmod>/)?.[1]);
      entries.set(loc, { alternates: /hreflang=|xhtml:link/.test(block), lastmod });
      if (!isHtmlUrl(loc)) nonHtml.push(loc);
      if (!lastmod) missingLastmod.push(loc);
    }
  }
  return { files, entries, nonHtml, missingLastmod };
}

function sitemapLoc(site, page) {
  if (site.sitemap.files.length === 0) return null;
  return [...site.sitemap.entries.keys()]
    .find((entry) => norm(entry) === norm(page.url)) ?? null;
}

function pageIssues(page, site) {
  const issues = [];
  if (!page.lang) issues.push('sem `lang`');

  // Página utilitária (ex.: seletor de idioma) declara noindex de propósito:
  // não precisa de hreflang nem de entrar no sitemap.
  if (page.noindex) {
    if (sitemapLoc(site, page)) issues.push('`noindex` mas está no sitemap');
    return issues;
  }

  if (!page.title) issues.push('sem `<title>`');
  if (!page.description) issues.push('sem `description`');
  if (page.noindex) issues.push('`noindex`');
  if (page.h1 !== 1) issues.push(page.h1 === 0 ? 'sem `<h1>`' : `${page.h1} <h1>`);
  if (!page.ogImage) issues.push('sem `og:image`');
  if (!page.twitterImage) issues.push('sem `twitter:image`');

  if (!page.canonical) issues.push('sem canonical');
  else if (norm(page.canonical) !== norm(page.url)) issues.push(`canonical → ${page.canonical}`);

  if (site.multilingual) {
    if (page.alternates.length === 0) {
      issues.push('sem hreflang');
    } else {
      const selfListed = page.alternates.some((alt) => norm(alt.href) === norm(page.url));
      if (!selfListed) issues.push('hreflang não inclui a si mesmo');
      for (const alt of page.alternates) {
        const target = site.byUrl.get(norm(alt.href));
        if (!target) {
          if (norm(alt.href).startsWith(norm(site.base))) {
            issues.push(`hreflang → inexistente: ${alt.hreflang}`);
          }
          continue;
        }
        const back = target.alternates.some((backAlt) => norm(backAlt.href) === norm(page.url));
        if (!back) issues.push(`hreflang sem volta: ${alt.hreflang}`);
      }
    }
  }

  if (site.sitemap.files.length > 0) {
    const loc = sitemapLoc(site, page);
    if (!loc) issues.push('fora do sitemap');
    else if (site.multilingual && page.alternates.length > 0 && !site.sitemap.entries.get(loc)?.alternates) {
      issues.push('sitemap sem alternates');
    }
  }

  return issues;
}

function pageWarnings(page, site) {
  const warnings = [];
  if (page.noindex) return warnings;
  if (page.title.length > 60) warnings.push(`title ${page.title.length} chars`);
  if (page.description.length > 160) warnings.push(`description ${page.description.length} chars`);
  return warnings;
}

async function checkLive(url) {
  try {
    const response = await fetch(url, {
      method: 'HEAD',
      redirect: 'follow',
      signal: AbortSignal.timeout(10_000),
    });
    return response.status;
  } catch {
    return 'erro';
  }
}

async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await fn(items[index]);
    }
  });
  await Promise.all(workers);
  return results;
}

function pagePath(url, base) {
  const rest = norm(url).slice(norm(base).length);
  return rest === '' ? '/' : `/${rest}`;
}

const HEAVY_LIMITS = [
  { extensions: ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif'], bytes: 400 * 1024 },
  { extensions: ['.js'], bytes: 1024 * 1024 },
  { extensions: ['.css'], bytes: 300 * 1024 },
];

function formatSize(bytes) {
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`;
}

async function scanHeavyAssets(dir) {
  const found = [];
  async function walk(current, depth) {
    let entries;
    try {
      entries = await readdir(current, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const path = join(current, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === 'node_modules' || depth >= 6) continue;
        await walk(path, depth + 1);
        continue;
      }
      const lower = entry.name.toLowerCase();
      const limit = HEAVY_LIMITS.find((rule) => rule.extensions.some((ext) => lower.endsWith(ext)));
      if (!limit) continue;
      const { size } = await stat(path);
      if (size >= limit.bytes) {
        found.push({
          file: relative(dir, path).split(sep).join('/'),
          bytes: size,
          sizeLabel: formatSize(size),
        });
      }
    }
  }
  await walk(dir, 0);
  return found.sort((a, b) => b.bytes - a.bytes);
}

async function buildSite(site) {
  site.byUrl = new Map();
  try {
    const files = await findPages(site.dir);
    site.pages = [];
    for (const file of files) {
      const rel = relative(site.dir, file).split(sep).join('/').replace(/index\.html$/, '');
      const url = site.base + rel;
      site.pages.push(parsePage(await readFile(file, 'utf8'), url));
    }
    site.sitemap = await readSitemap(site.sitemapDir ?? site.dir);
    site.heavyAssets = await scanHeavyAssets(site.assetDir ?? site.dir);
  } catch (error) {
    site.error = error.code === 'ENOENT' ? 'diretório não encontrado' : error.message;
    site.pages = [];
    site.sitemap = { files: [], entries: new Map(), nonHtml: [], missingLastmod: [] };
    site.heavyAssets = [];
  }

  site.sitemapIssues = [];
  if (site.sitemap.files.length > 0) {
    if (site.sitemap.nonHtml.length > 0) {
      site.sitemapIssues.push(`sitemap com URL não-HTML: ${site.sitemap.nonHtml.slice(0, 3).join(', ')}`);
    }
    if (site.sitemap.missingLastmod.length > 0) {
      site.sitemapIssues.push(`sitemap sem lastmod em ${site.sitemap.missingLastmod.length} URL(s)`);
    }
  }

  for (const page of site.pages) site.byUrl.set(norm(page.url), page);
  site.multilingual = new Set(site.pages.map((page) => page.lang)).size > 1
    || site.pages.some((page) => page.alternates.length > 0);
  for (const page of site.pages) {
    page.issues = pageIssues(page, site);
    page.warnings = pageWarnings(page, site);
  }

  if (LIVE) {
    const statuses = await mapLimit(site.pages, 8, (page) => checkLive(page.url));
    site.pages.forEach((page, index) => { page.live = statuses[index]; });
  }
  return site;
}

function cell(value) {
  return String(value).replace(/\|/g, '\\|').replace(/\n/g, ' ');
}

function shortDir(dir) {
  return dir.startsWith(HOME) ? `~${dir.slice(HOME.length)}` : dir;
}

function langLabel(site) {
  const langs = [...new Set(site.pages.map((page) => page.lang).filter(Boolean))];
  return langs.length <= 2 ? `${langs.length} (${langs.join(', ')})` : String(langs.length);
}

function canonLabel(site) {
  if (!site.multilingual) return 'self-canonical';
  const broken = site.pages.some((page) => page.issues.some(
    (issue) => issue.startsWith('canonical') || issue.startsWith('hreflang'),
  ));
  if (broken) return '❌ com problema';

  const parts = ['ok, recíproco'];
  const xDefault = site.pages
    .flatMap((page) => page.alternates)
    .find((alt) => alt.hreflang === 'x-default');
  if (xDefault) {
    const target = pagePath(xDefault.href, site.base);
    if (target !== '/') parts.push(`x-default→${target}`);
  }

  const rtlLangs = [...new Set(
    site.pages.filter((page) => page.dir === 'rtl').map((page) => page.lang),
  )];
  if (rtlLangs.length > 0) parts.push(`dir="rtl" em ${rtlLangs.join(', ')}`);

  if (site.sitemap.files.length > 0 && [...site.sitemap.entries.values()].some((entry) => entry.alternates)) {
    parts.push('sitemap com alternates');
  }
  return parts.join(', ');
}

function liveLabel(site) {
  if (!LIVE) return '—';
  const failed = site.pages.filter((page) => page.live !== 200);
  if (failed.length === 0) {
    return site.pages.length > 1 ? `200 (${site.pages.length} URLs)` : '200';
  }
  const details = failed
    .map((page) => `${pagePath(page.url, site.base)} ${page.live}`)
    .join(', ');
  return `${site.pages.length - failed.length}/${site.pages.length} 200; ${details}`;
}

function seoLabel(site) {
  const broken = site.pages.filter((page) => page.issues.length > 0).length;
  if (broken > 0) return `❌ ${broken} página(s)`;
  if ((site.sitemapIssues?.length ?? 0) > 0) return '❌ sitemap';
  const withSchema = site.pages.filter((page) => page.schemaTypes.length > 0).length;
  return withSchema === 0 ? 'OK (sem JSON-LD)' : 'OK';
}

function renderSite(site) {
  const lines = [];
  lines.push(`### ${site.name}`);
  lines.push('');

  if (site.error) {
    lines.push(`> ${site.error}: \`${shortDir(site.dir)}\``);
    lines.push('');
    return lines.join('\n');
  }

  const paths = site.pages.map((page) => pagePath(page.url, site.base));
  const langs = [...new Set(site.pages.map((page) => page.lang).filter(Boolean))];
  const sitemapLabel = site.sitemap.files.length
    ? site.sitemap.files.join(', ')
    : 'ausente';

  lines.push(`Publicado de \`${shortDir(site.dir)}\` · ${site.pages.length} página(s) · `
    + `${langs.length} idioma(s) · sitemap: ${sitemapLabel}`);
  for (const issue of site.sitemapIssues ?? []) lines.push(`> ❌ ${issue}`);
  if (site.heavyAssets?.length) {
    lines.push(`> ⚠️ assets pesados: ${site.heavyAssets.slice(0, 5).map((asset) => `\`${asset.file}\` (${asset.sizeLabel})`).join(', ')}`);
  }
  lines.push('');

  const columns = ['Página', 'lang', 'canonical', 'hreflang', 'sitemap', 'schema'];
  if (LIVE) columns.push('live');
  columns.push('status');
  lines.push(`| ${columns.join(' | ')} |`);
  lines.push(`| ${columns.map(() => '---').join(' | ')} |`);

  const header = site.multilingual;
  site.pages.forEach((page, index) => {
    const canonical = page.canonical
      ? (norm(page.canonical) === norm(page.url) ? 'ok' : '❌ externo')
      : '❌';
    const hreflang = header
      ? (page.alternates.length > 0 ? `${page.alternates.length}` : '❌')
      : '—';
    const inSitemap = site.sitemap.files.length === 0
      ? '—'
      : (sitemapLoc(site, page) ? 'ok' : (page.noindex ? '—' : '❌'));
    const row = [
      `[\`${cell(paths[index])}\`](${page.url})`,
      page.lang || '❌',
      canonical,
      hreflang,
      inSitemap,
      page.schemaTypes.length > 0 ? 'ok' : '—',
    ];
    if (LIVE) row.push(String(page.live));
    const status = page.issues.length > 0
      ? `❌ ${page.issues.join('; ')}`
      : (page.noindex
        ? 'noindex'
        : (page.warnings.length > 0 ? `OK ⚠️ ${page.warnings.join('; ')}` : 'OK'));
    row.push(status);
    lines.push(`| ${row.join(' | ')} |`);
  });

  lines.push('');
  return lines.join('\n');
}

function renderReport(sites) {
  const now = new Date().toISOString().slice(0, 10);
  const totalPages = sites.reduce((sum, site) => sum + site.pages.length, 0);
  const totalIssues = sites.reduce(
    (sum, site) => sum + site.pages.filter((page) => page.issues.length > 0).length,
    0,
  );
  const totalWarnings = sites.reduce(
    (sum, site) => sum + site.pages.filter((page) => page.warnings.length > 0).length
      + (site.sitemapIssues?.length ?? 0) + (site.heavyAssets?.length ?? 0),
    0,
  );

  const lines = [
    '# Status SEO das páginas públicas',
    '',
    `> Gerado em ${now} por \`${LIVE ? 'npm run seo:status' : 'npm run seo:status -- --offline'}\`. Não edite à mão.`,
    '>',
    '> Verifica metadata técnica: `lang`, canonical autorreferente, hreflang recíproco,',
    '> presença no sitemap (com alternates e `lastmod`), `title`/`description`, `<h1>`,',
    '> `og:image`/`twitter:image` e schema; avisa sobre limites de `title`/`description`',
    '> e assets pesados (imagens > 400 KB, JS > 1 MB, CSS > 300 KB). Não verifica',
    '> indexação, posição nem qualidade da tradução — isso é no Search Console.',
    '',
    `**${sites.length} sites · ${totalPages} páginas · ${totalIssues} com problema · ${totalWarnings} aviso(s).**`,
    '',
    '## Visão geral',
    '',
    '| Site | Fonte publicada | Idiomas | canonical/hreflang | Ao vivo | SEO |',
    '| --- | --- | --- | --- | --- | --- |',
  ];

  for (const site of sites) {
    if (site.error) {
      lines.push(`| ${site.name} | \`${shortDir(site.dir)}\` | — | — | — | ❌ ${site.error} |`);
      continue;
    }
    lines.push(`| ${[
      site.name,
      `\`${site.source}\``,
      langLabel(site),
      canonLabel(site),
      liveLabel(site),
      seoLabel(site),
    ].join(' | ')} |`);
  }

  lines.push('');
  lines.push('## Detalhe por página');
  lines.push('');
  for (const site of sites) {
    lines.push(renderSite(site));
  }

  lines.push('## Como ler');
  lines.push('');
  lines.push('- **canonical/hreflang** `self-canonical` = página única sem hreflang; `ok, recíproco` = cada idioma aponta para si (canonical) e todos se listam de volta.');
  lines.push('- **Ao vivo** = status HTTP de cada URL no deploy atual (`200 (N URLs)` = todas respondendo).');
  lines.push('- **SEO** = `OK`, `OK (sem JSON-LD)` ou `❌ N página(s)` com o detalhe na seção do site.');
  lines.push('- No detalhe: `canonical` `ok` = aponta para si; `❌ externo` = aponta para outra URL.');
  lines.push('- No detalhe: `hreflang` = número de alternates; `❌` = página multilíngue sem alternate; `sem volta` = outra página não aponta de volta.');
  lines.push('- No detalhe: `sitemap` `ok` = URL declarada; `schema` `ok` = JSON-LD válido; `noindex` = página utilitária fora do índice.');
  lines.push('- **Avisos** = `title` > 60 caracteres, `description` > 160 caracteres, URL não-HTML no sitemap, URL sem `<lastmod>` ou arquivo pesado publicado (imagens > 400 KB, JS > 1 MB, CSS > 300 KB).');
  lines.push('');
  lines.push('## Como atualizar');
  lines.push('');
  lines.push('```sh');
  lines.push('npm run seo:status            # metadata local + status HTTP');
  lines.push('npm run seo:status -- --offline  # só metadata, sem rede');
  lines.push('```');
  lines.push('');
  lines.push('Sites diferentes publicam de diretórios diferentes (`docs/`, `dist/`, `web/`, raiz).');
  lines.push('Os repositórios precisam estar clonados ao lado deste (`~/git-light`, `~/estoico`, ...);');
  lines.push('`silent-dungeon` e `cracking-the-tech-interview` exigem `dist/` buildado antes de gerar.');
  lines.push('');

  return lines.join('\n');
}

const sites = [];
for (const site of SITES) sites.push(await buildSite(site));

await writeFile(OUTPUT, renderReport(sites), 'utf8');

const totalPages = sites.reduce((sum, site) => sum + site.pages.length, 0);
const totalIssues = sites.reduce(
  (sum, site) => sum + site.pages.filter((page) => page.issues.length > 0).length,
  0,
);
const totalWarnings = sites.reduce(
  (sum, site) => sum + site.pages.filter((page) => page.warnings.length > 0).length
    + (site.sitemapIssues?.length ?? 0) + (site.heavyAssets?.length ?? 0),
  0,
);
console.log(`SEO-STATUS.md: ${totalPages} páginas, ${totalIssues} com problema, ${totalWarnings} aviso(s)`);
for (const site of sites) {
  if (site.error) console.log(`  ${site.name}: ${site.error}`);
}
