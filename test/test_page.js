import assert from 'assert';
import { before, describe, it } from 'node:test';
import loadPage from './html_helper.js';

const SKIP_BLANK_PATTERN = /.*(resume|infinitusgo|google|twitter|#).*/;

describe('Page', () => {
  let page;
  let doc;

  before(async () => {
    ({ page, doc } = await loadPage());
  });

  describe('#page', () => {
    it('should exist', () => {
      assert.equal(true, !!page);
    });

    it('should have title', () => {
      assert.equal(
        'Felipe Tuyama | Senior Software Engineer',
        doc.querySelector('title').textContent,
        'Invalid page title',
      );
    });
  });

  describe('#links', () => {
    it('should have target blank', () => {
      for (const link of doc.querySelectorAll('a')) {
        const href = link.getAttribute('href');
        if (!href.match(SKIP_BLANK_PATTERN)) {
          assert.equal('_blank', link.getAttribute('target'), `${href} should have target _blank`);
        }
      }
    });
  });

  describe('#images', () => {
    it('should have lazy loading', () => {
      for (const img of doc.querySelectorAll('img')) {
        assert.equal(
          'lazy',
          img.getAttribute('loading'),
          `${img.getAttribute('src')} should have lazy load`,
        );
      }
    });
  });

  describe('#portfolio', () => {
    const projects = [
      'git-light',
      'stonks',
      'silent-dungeon',
      'google-reauth-extension',
      'cracking-the-tech-interview',
      'estoico',
      'arcania',
      'scroll-closing-your-eyes',
      'flaky-rspec-reporter',
    ];

    it('should show the selected GitHub projects', () => {
      assert.equal(false, doc.querySelector('#portfolio').hasAttribute('hidden'));
      const cards = [...doc.querySelectorAll('.project-card')];
      assert.equal(projects.length, cards.length);

      projects.forEach((project) => {
        const matching = cards.filter(
          (el) => el.querySelector('h3')?.textContent === project,
        );
        assert.equal(1, matching.length, `Missing ${project} project card`);
        const [card] = matching;
        const repo = `https://github.com/ftuyama/${project}`;
        const links = [...card.querySelectorAll('.project-links a')]
          .map((a) => a.getAttribute('href'));
        assert.ok(links.includes(repo), `${project} should link to its repository`);
        const live = links.find((href) => href !== repo);
        assert.equal(
          live || repo,
          card.querySelector('.project-card-title')?.getAttribute('href'),
          `${project} card should open its live page when it has one`,
        );
      });
    });

    it('should only show demos for projects with a homepage', () => {
      const demos = [...doc.querySelectorAll('.project-links a')]
        .filter((el) => el.textContent.includes('Live demo'));
      assert.equal(8, demos.length);
    });

    it('should keep certificates hidden', () => {
      assert.equal(true, doc.querySelector('.certificates').hasAttribute('hidden'));
    });
  });
});
