export function initCriticalApp(): void {
  initDynamicText();
  initMenu();
  initSectionRail();
  initExperienceTabs();
  initSmoothScroll();
  initScrollHandler();
  initProjectToggle();
  initFacts();
}

export function initDeferredApp(): void {
  initScrollAnimations();
  initSkills();
}

function initDynamicText(): void {
  // Rounded up so the current partial year counts; the HTML keeps a static fallback.
  const experienceTime = Math.ceil(
    (+new Date() - +new Date('2016-01-01')) / (86400 * 365 * 1000),
  );
  const year = new Date().getFullYear();

  document.querySelectorAll('.exp').forEach((el) => {
    el.textContent = String(experienceTime);
  });
  document.querySelectorAll('.year').forEach((el) => {
    el.textContent = String(year);
  });

  // Tech chips declare when they were first used; the year count is derived so
  // it never goes stale. data-paused subtracts months spent not using it.
  document.querySelectorAll<HTMLElement>('.years[data-since]').forEach((el) => {
    const since = new Date(`${el.dataset.since}-01T00:00:00Z`).getTime();
    const elapsed = (Date.now() - since) / (365.25 * 86400 * 1000);
    const paused = Number(el.dataset.paused ?? 0);
    el.textContent = `${Math.max(0, Math.trunc(elapsed - paused))}yr`;
  });
}

// Replaces WOW.js — triggers animate.css classes on scroll via IntersectionObserver
function initScrollAnimations(): void {
  const wowElements = document.querySelectorAll<HTMLElement>('.wow');

  wowElements.forEach((el) => {
    el.style.visibility = 'hidden';
  });

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          const el = entry.target as HTMLElement;
          const duration = el.dataset.wowDuration;
          if (duration) {
            el.style.animationDuration = duration;
          }
          el.style.visibility = 'visible';
          el.classList.add('animated');
          observer.unobserve(el);
        }
      });
    },
    { rootMargin: '0px 0px -200px 0px' },
  );

  wowElements.forEach((el) => observer.observe(el));
}

function initMenu(): void {
  const menu = document.getElementById('menu');
  const sideMenu = document.getElementById('side-menu');

  menu?.addEventListener('click', () => {
    menu.classList.toggle('active-menu');
    sideMenu?.classList.toggle('active-side-menu');
    sideMenu
      ?.querySelectorAll('a')
      .forEach((a) => a.classList.remove('selected-item'));
  });

  sideMenu?.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => {
      link.classList.add('selected-item');
      sideMenu.querySelectorAll('a').forEach((a) => {
        if (a !== link) a.classList.remove('selected-item');
      });
      menu?.classList.toggle('active-menu');
      sideMenu.classList.toggle('active-side-menu');
    });
  });
}

function initSectionRail(): void {
  const rail = document.getElementById('section-rail');
  if (!rail) return;

  const links = Array.from(
    rail.querySelectorAll<HTMLAnchorElement>('a[data-section]'),
  );
  const sections = links
    .map((link) => document.getElementById(link.dataset.section ?? ''))
    .filter((section): section is HTMLElement => section !== null);

  const setActive = (id: string): void => {
    links.forEach((link) => {
      const isActive = link.dataset.section === id;
      link.classList.toggle('active', isActive);
      if (isActive) {
        link.setAttribute('aria-current', 'true');
      } else {
        link.removeAttribute('aria-current');
      }
    });
    // Nothing to navigate to while the hero fills the screen.
    rail.classList.toggle('is-hidden', id === 'header');
  };

  setActive('header');

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) setActive(entry.target.id);
      });
    },
    { rootMargin: '-45% 0px -50% 0px' },
  );

  sections.forEach((section) => observer.observe(section));
}

function initExperienceTabs(): void {
  const root = document.getElementById('experiences');
  if (!root) return;

  const tabs = Array.from(
    root.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
  );
  const panels = tabs.map((tab) =>
    document.getElementById(tab.getAttribute('aria-controls') ?? ''),
  );
  const total = root.querySelector<HTMLElement>('.exp-total');

  const select = (index: number): void => {
    tabs.forEach((tab, i) => {
      const isSelected = i === index;
      tab.setAttribute('aria-selected', String(isSelected));
      tab.tabIndex = isSelected ? 0 : -1;
      if (panels[i]) panels[i].hidden = !isSelected;
    });
    if (total) total.hidden = tabs[index].hasAttribute('data-hide-total');
  };

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => select(index));
    tab.addEventListener('keydown', (event) => {
      let next = index;
      switch (event.key) {
        case 'ArrowRight':
        case 'ArrowLeft': {
          const step = event.key === 'ArrowRight' ? 1 : -1;
          next = (index + step + tabs.length) % tabs.length;
          break;
        }
        case 'Home':
          next = 0;
          break;
        case 'End':
          next = tabs.length - 1;
          break;
        default:
          return;
      }
      event.preventDefault();
      select(next);
      tabs[next].focus();
    });
  });
}

function initSmoothScroll(): void {
  document.getElementById('mouse')?.addEventListener('click', () => {
    document.getElementById('about-me')?.scrollIntoView({ behavior: 'smooth' });
  });

  document
    .querySelectorAll<HTMLAnchorElement>("a[href^='#']")
    .forEach((link) => {
      link.addEventListener('click', (e) => {
        const targetId = link.getAttribute('href');
        if (!targetId || targetId === '#') return;
        const target = document.querySelector(targetId);
        if (target) {
          e.preventDefault();
          target.scrollIntoView({ behavior: 'smooth' });
        }
      });
    });
}

function initScrollHandler(): void {
  const backToTop = document.querySelector<HTMLElement>('.back-to-top');
  const nav = document.querySelector<HTMLElement>('nav');
  const menuEl = document.getElementById('menu');
  let lastScrollTop = 0;
  let ticking = false;
  const delta = 5;
  const navbarHeight = nav?.offsetHeight ?? 69;

  backToTop?.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  window.addEventListener(
    'scroll',
    () => {
      if (ticking) return;
      ticking = true;

      requestAnimationFrame(() => {
        const scrollTop = window.scrollY;

        if (nav && menuEl) {
          if (scrollTop >= 600) {
            nav.classList.add('shown');
            nav.classList.remove('hiden');
            menuEl.classList.add('shown');
            menuEl.classList.remove('hiden');
          } else {
            nav.classList.add('hiden');
            nav.classList.remove('shown');
            menuEl.classList.add('hiden');
            menuEl.classList.remove('shown');
          }
        }

        if (backToTop) {
          backToTop.classList.toggle('show-button', scrollTop >= 400);
        }

        if (Math.abs(lastScrollTop - scrollTop) > delta && nav) {
          if (scrollTop > lastScrollTop && scrollTop > navbarHeight) {
            nav.style.top = '-69px';
          } else if (
            scrollTop + window.innerHeight <
            document.body.scrollHeight
          ) {
            nav.style.top = '0px';
          }
          lastScrollTop = scrollTop;
        }

        ticking = false;
      });
    },
    { passive: true },
  );
}

function initFacts(): void {
  const factsSection = document.getElementById('facts');
  const facts = Array.from(
    document.querySelectorAll<HTMLElement>('#facts .fact'),
  );
  if (!factsSection || facts.length === 0) return;

  const prefersReducedMotion = window.matchMedia(
    '(prefers-reduced-motion: reduce)',
  ).matches;

  const countUp = (fact: HTMLElement): void => {
    const el = fact.querySelector<HTMLElement>('.fact-number');
    const match = el?.textContent?.match(/^(\D*)([\d.,]+)(.*)$/);
    if (!el || !match) return;

    const [, prefix, digits, suffix] = match;
    const target = Number(digits.replace(/[.,]/g, ''));
    if (!Number.isFinite(target)) return;

    if (prefersReducedMotion) {
      el.textContent = `${prefix}${target}${suffix}`;
      return;
    }

    const duration = 900;
    const start = performance.now();
    const frame = (now: number): void => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      el.textContent = `${prefix}${Math.round(target * eased)}${suffix}`;
      if (progress < 1) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  };

  facts.forEach((fact) => fact.classList.add('is-pending'));

  observeElement(
    factsSection,
    () => {
      facts.forEach((fact, i) => {
        window.setTimeout(() => {
          fact.classList.remove('is-pending');
          fact.classList.add('is-visible');
          countUp(fact);
        }, i * 100);
      });
    },
    -120,
  );
}

function initProjectToggle(): void {
  const grid = document.querySelector<HTMLElement>('.project-grid');
  const button = document.querySelector<HTMLButtonElement>('.project-more');
  if (!grid || !button) return;

  button.addEventListener('click', () => {
    grid.classList.add('is-expanded');
    button.hidden = true;
  });
}

function initSkills(): void {
  const skillsSection = document.getElementById('skills');
  if (!skillsSection) return;

  let animated = false;

  observeElement(
    skillsSection,
    () => {
      if (animated) return;
      animated = true;

      skillsSection.querySelectorAll<HTMLElement>('.skill-card').forEach((card, i) => {
        setTimeout(() => card.classList.add('visible'), i * 120);
      });

      const toolsCarousel = skillsSection.querySelector<HTMLElement>('.tools-carousel');
      if (toolsCarousel) {
        setTimeout(() => toolsCarousel.classList.add('visible'), 260);
      }

      skillsSection.querySelectorAll<HTMLElement>('.lang-row').forEach((row, i) => {
        setTimeout(() => row.classList.add('visible'), 400 + i * 100);
      });
    },
    -150,
  );
}

// --- Utilities ---

function observeElement(
  el: Element,
  callback: () => void,
  offsetY: number = 0,
): void {
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          callback();
          observer.unobserve(el);
        }
      });
    },
    { rootMargin: `0px 0px ${offsetY}px 0px` },
  );

  observer.observe(el);
}
