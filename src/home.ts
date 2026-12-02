export function initCriticalApp(): void {
  initDynamicText();
  initMenu();
  initSectionRail();
  initSmoothScroll();
  initAccordion();
  initScrollHandler();
}

export function initDeferredApp(): void {
  initScrollAnimations();
  initSkills();
}

function initDynamicText(): void {
  // Rounded up: "10+" understates ten years and ten months.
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

function initAccordion(): void {
  const activeContent = document.querySelector(
    '.acc-title.active + .acc-content',
  ) as HTMLElement | null;
  if (activeContent) {
    activeContent.style.maxHeight = activeContent.scrollHeight + 'px';
    activeContent.style.paddingTop = '10px';
    activeContent.style.paddingBottom = '10px';
  }

  document.querySelectorAll('.acc-title').forEach((title) => {
    title.addEventListener('click', () => {
      const content = title.nextElementSibling as HTMLElement;
      const isActive = title.classList.contains('active');

      document.querySelectorAll('.acc-title').forEach((t) => {
        t.classList.remove('active');
        const c = t.nextElementSibling as HTMLElement;
        if (c?.classList.contains('acc-content')) {
          c.style.maxHeight = '0';
          c.style.paddingTop = '';
          c.style.paddingBottom = '';
        }
      });

      if (!isActive) {
        title.classList.add('active');
        content.style.maxHeight = content.scrollHeight + 20 + 'px';
        content.style.paddingTop = '10px';
        content.style.paddingBottom = '10px';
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
