import { readFile } from 'fs/promises';
import { load } from 'cheerio';

export default async function loadPage() {
  const page = await readFile('index.html', 'utf8');
  return { page, $: load(page) };
}
