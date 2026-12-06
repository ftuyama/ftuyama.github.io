#!/usr/bin/env node
/**
 * Roda depois do `vite build` e carimba o `lastmod` do sitemap do portfólio
 * com a data do deploy.
 *
 * Só a página do portfólio é datada aqui: é a única cujo conteúdo muda neste
 * repositório. As entradas do índice apontam para sitemaps de outros repositórios,
 * que carregam o próprio `lastmod`; datá-las aqui seria um sinal falso.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
const TODAY = new Date().toISOString().slice(0, 10);
const LASTMOD = /[ \t]*<lastmod>[^<]*<\/lastmod>\n?/g;

/** Remove lastmod existentes e insere um logo após o primeiro <loc>. */
function stamp(block, date) {
  const clean = block.replace(LASTMOD, '');
  return clean.replace(/(<loc>[^<]+<\/loc>\n)/, `$1    <lastmod>${date}</lastmod>\n`);
}

const pagesFile = join(DIST, 'sitemap-pages.xml');
const pages = await readFile(pagesFile, 'utf8');
await writeFile(pagesFile, pages.replace(/<url>[\s\S]*?<\/url>/g, (url) => stamp(url, TODAY)));

const indexFile = join(DIST, 'sitemap.xml');
const index = await readFile(indexFile, 'utf8');
await writeFile(indexFile, index.replace(/<sitemap>[\s\S]*?<\/sitemap>/g, (entry) => {
  const clean = entry.replace(LASTMOD, '');
  return clean.includes('/sitemap-pages.xml') ? stamp(clean, TODAY) : clean;
}));
