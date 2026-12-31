import assert from 'assert';
import { readFile } from 'fs/promises';
import { before, describe, it } from 'node:test';
import loadPage from './html_helper.js';

describe('SEO', () => {
  describe('robots.txt', () => {
    let robots;

    before(async () => {
      robots = await readFile('static/robots.txt', 'utf8');
    });

    it('should declare the sitemap', () => {
      assert.match(robots, /Sitemap:\s*https:\/\/ftuyama\.github\.io\/sitemap\.xml/);
    });

    it('should disallow certificate PDFs', () => {
      assert.match(robots, /Disallow:\s*\/public\/certificates\//);
    });

    it('should allow the site root', () => {
      assert.match(robots, /Allow:\s*\//);
    });
  });

  describe('llms.txt', () => {
    let llms;

    before(async () => {
      llms = await readFile('static/llms.txt', 'utf8');
    });

    it('should start with an H1 for the site name', () => {
      assert.ok(llms.startsWith('# Felipe Tuyama'));
    });

    it('should have a blockquote summary after the H1', () => {
      const lines = llms.split('\n');
      assert.equal(lines[0], '# Felipe Tuyama');
      assert.ok(lines[2].startsWith('> '));
    });

    it('should use absolute https URLs', () => {
      const links = [...llms.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)].map((m) => m[1]);
      assert.ok(links.length > 0, 'expected at least one markdown link');
      for (const url of links) {
        assert.ok(url.startsWith('https://'), `${url} should be an absolute https URL`);
      }
    });

    it('should reference /public/cache/ paths, not /static/public/', () => {
      assert.match(llms, /\/public\/cache\//);
      assert.doesNotMatch(llms, /\/static\/public\//);
    });
  });

  describe('sitemap.xml', () => {
    let sitemap;

    before(async () => {
      sitemap = await readFile('static/sitemap.xml', 'utf8');
    });

    it('should be valid XML with a sitemapindex', () => {
      assert.match(sitemap, /<\?xml\s/);
      assert.match(sitemap, /<sitemapindex[\s>]/);
      assert.match(sitemap, /<\/sitemapindex>/);
    });

    it('should reference the pages sitemap', () => {
      assert.match(sitemap, /<loc>https:\/\/ftuyama\.github\.io\/sitemap-pages\.xml<\/loc>/);
    });

    it('should reference each project sitemap', () => {
      for (const project of [
        'git-light',
        'silent-dungeon',
        'google-reauth-extension',
        'stonks',
        'estoico',
        'flaky-rspec-reporter',
      ]) {
        assert.match(
          sitemap,
          new RegExp(`<loc>https://ftuyama\\.github\\.io/${project}/sitemap\\.xml</loc>`),
          `expected a sitemap entry for ${project}`,
        );
      }
    });

    it('should reference the Astro child sitemap of cracking-the-tech-interview directly', () => {
      assert.match(
        sitemap,
        /<loc>https:\/\/ftuyama\.github\.io\/cracking-the-tech-interview\/sitemap-0\.xml<\/loc>/,
      );
      assert.doesNotMatch(sitemap, /\/sitemap-index\.xml</);
    });
  });

  describe('sitemap-pages.xml', () => {
    let pages;

    before(async () => {
      pages = await readFile('static/sitemap-pages.xml', 'utf8');
    });

    it('should be valid XML with a urlset', () => {
      assert.match(pages, /<\?xml\s/);
      assert.match(pages, /<urlset[\s>]/);
      assert.match(pages, /<\/urlset>/);
    });

    it('should list the canonical homepage URL', () => {
      assert.match(pages, /<loc>https:\/\/ftuyama\.github\.io\/<\/loc>/);
    });

    it('should use absolute https URLs only', () => {
      const locs = [...pages.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
      assert.ok(locs.length > 0, 'expected at least one <loc>');
      for (const url of locs) {
        assert.ok(
          url.startsWith('https://ftuyama.github.io/'),
          `${url} should be an absolute https URL on ftuyama.github.io`,
        );
      }
    });
  });

  describe('index.html metadata', () => {
    let doc;

    before(async () => {
      ({ doc } = await loadPage());
    });

    it('should have a canonical link', () => {
      assert.equal(
        doc.querySelector('link[rel="canonical"]').getAttribute('href'),
        'https://ftuyama.github.io/',
      );
    });

    it('should have Open Graph title', () => {
      assert.equal(
        doc.querySelector('meta[property="og:title"]').getAttribute('content'),
        'Felipe Tuyama | Senior Software Engineer',
      );
    });

    it('should have a Twitter card', () => {
      assert.equal(
        doc.querySelector('meta[name="twitter:card"]').getAttribute('content'),
        'summary_large_image',
      );
    });

    it('should include Person structured data', () => {
      const raw = doc.querySelector('script[type="application/ld+json"]').textContent;
      assert.ok(raw, 'expected JSON-LD script');
      const data = JSON.parse(raw);
      const nodes = data['@graph'] || [data];
      const person = nodes.find((n) => n['@type'] === 'Person');
      assert.ok(person, 'expected a Person node in JSON-LD');
      assert.equal(person.name, 'Felipe Tuyama');
    });

    it('should list the featured projects in JSON-LD', () => {
      const data = JSON.parse(
        doc.querySelector('script[type="application/ld+json"]').textContent,
      );
      const nodes = data['@graph'] || [data];
      const list = nodes.find((n) => n['@type'] === 'ItemList');
      assert.ok(list, 'expected an ItemList node in JSON-LD');
      assert.equal(list.itemListElement.length, doc.querySelectorAll('.project-card').length);
    });

    it('should link every featured project to GitHub and to a live page', () => {
      const withLivePage = [
        'git-light',
        'stonks',
        'silent-dungeon',
        'google-reauth-extension',
        'cracking-the-tech-interview',
        'estoico',
        'arcania',
        'flaky-rspec-reporter',
      ];
      const cards = [...doc.querySelectorAll('.project-card')];
      assert.equal(9, cards.length, `expected 9 featured project cards, found ${cards.length}`);
      for (const card of cards) {
        const name = card.querySelector('h3').textContent;
        const links = [...card.querySelectorAll('.project-links a')]
          .map((a) => a.getAttribute('href'));
        assert.ok(
          links.includes(`https://github.com/ftuyama/${name}`),
          `${name} should link to its GitHub repository`,
        );
        if (withLivePage.includes(name)) {
          assert.equal(2, links.length, `${name} should also link to its live page`);
        }
      }
    });
  });
});
