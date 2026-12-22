import { readFile } from 'fs/promises';
import { JSDOM } from 'jsdom';

export default async function loadPage() {
  const page = await readFile('index.html', 'utf8');
  const { window } = new JSDOM(page);
  return { page, doc: window.document };
}
