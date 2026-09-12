(() => {
  'use strict';

  const header = document.querySelector('[data-header]');
  const navToggle = document.querySelector('[data-nav-toggle]');
  const navMenu = document.querySelector('[data-nav-menu]');
  const main = document.querySelector('main');
  const footer = document.querySelector('footer');
  const navLinks = navMenu ? [...navMenu.querySelectorAll('a[href^="#"]')] : [];
  const mobileNav = window.matchMedia('(max-width: 56rem)');

  let menuOpen = false;
  let scrollQueued = false;

  const setPageInert = (inert) => {
    [main, footer].forEach((element) => {
      if (element) element.inert = inert;
    });
  };

  const openMenu = () => {
    if (!navToggle || !navMenu || !mobileNav.matches) return;

    menuOpen = true;
    navMenu.classList.add('is-open');
    navToggle.setAttribute('aria-expanded', 'true');
    navToggle.setAttribute('aria-label', 'Close navigation');
    document.body.classList.add('menu-open');
    setPageInert(true);
  };

  const closeMenu = ({ returnFocus = false } = {}) => {
    if (!navToggle || !navMenu) return;

    menuOpen = false;
    navMenu.classList.remove('is-open');
    navToggle.setAttribute('aria-expanded', 'false');
    navToggle.setAttribute('aria-label', 'Open navigation');
    document.body.classList.remove('menu-open');
    setPageInert(false);

    if (returnFocus) navToggle.focus();
  };

  navToggle?.addEventListener('click', () => {
    if (menuOpen) closeMenu();
    else openMenu();
  });

  navLinks.forEach((link) => {
    link.addEventListener('click', () => closeMenu());
  });

  document.addEventListener('keydown', (event) => {
    if (!menuOpen) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      closeMenu({ returnFocus: true });
      return;
    }

    if (event.key !== 'Tab' || !navToggle || !navMenu) return;

    const focusable = [navToggle, ...navMenu.querySelectorAll('a[href]')];
    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  const handleNavBreakpoint = (event) => {
    if (!event.matches) closeMenu();
  };

  mobileNav.addEventListener?.('change', handleNavBreakpoint);

  const updateHeader = () => {
    header?.classList.toggle('is-scrolled', window.scrollY > 12);
    scrollQueued = false;
  };

  updateHeader();
  window.addEventListener('scroll', () => {
    if (scrollQueued) return;
    scrollQueued = true;
    window.requestAnimationFrame(updateHeader);
  }, { passive: true });

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const revealElements = document.querySelectorAll('.reveal');

  if (reducedMotion || !('IntersectionObserver' in window)) {
    revealElements.forEach((element) => element.classList.add('is-visible'));
  } else {
    const revealObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -4% 0px' });

    revealElements.forEach((element) => revealObserver.observe(element));
  }

  if ('IntersectionObserver' in window && navLinks.length) {
    const linkById = new Map(navLinks.map((link) => [link.hash.slice(1), link]));
    const sections = [...linkById.keys()]
      .map((id) => document.getElementById(id))
      .filter(Boolean);

    const sectionObserver = new IntersectionObserver((entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];

      if (!visible) return;

      navLinks.forEach((link) => link.removeAttribute('aria-current'));
      linkById.get(visible.target.id)?.setAttribute('aria-current', 'location');
    }, { rootMargin: '-20% 0px -60% 0px', threshold: [0, 0.2, 0.5] });

    sections.forEach((section) => sectionObserver.observe(section));
  }

  const year = document.querySelector('[data-year]');
  if (year) year.textContent = String(new Date().getFullYear());
})();
