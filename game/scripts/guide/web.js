/* What the page does by itself: the contents open and close, they show where
   one is, and an address behind the seal opens it. Without this script the
   contents stand at the top of the page. */

(() => {
  const root = document.documentElement;
  const contents = document.getElementById('contents');
  const open = document.querySelector('.bar .open');
  const main = document.querySelector('main');
  const beside = matchMedia('(min-width: 1100px)');

  const show = (on, back = true) => {
    root.classList.toggle('menu', on);
    root.style.overflow = on ? 'hidden' : '';
    main.inert = on;
    open.setAttribute('aria-expanded', String(on));
    if (on) {
      contents.querySelector('[aria-current]')?.scrollIntoView({ block: 'center' });
      contents.querySelector('.close').focus({ preventScroll: true });
    } else if (back) open.focus({ preventScroll: true });
  };
  open.addEventListener('click', () => show(true));
  contents.querySelector('.close').addEventListener('click', () => show(false));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && root.classList.contains('menu')) show(false);
  });
  document.addEventListener('click', (e) => {
    if (!root.classList.contains('menu') || open.contains(e.target)) return;
    if (e.target.closest('.contents a')) show(false, false);
    else if (!contents.contains(e.target)) show(false);
  });
  beside.addEventListener('change', () => root.classList.contains('menu') && show(false, false));

  // Where one is: the last chapter whose head has passed the top of the screen.
  const links = [...contents.querySelectorAll('a[href^="#"]')];
  const places = links.map((a) => document.getElementById(a.hash.slice(1)));
  const here = document.querySelector('.bar .here');
  let now = -1;
  let asked = false;
  const look = () => {
    asked = false;
    let at = -1;
    for (let i = 0; i < places.length && places[i].getBoundingClientRect().top < innerHeight * 0.4; i++) at = i;
    if (at === now) return;
    links[now]?.removeAttribute('aria-current');
    now = at;
    links[now]?.setAttribute('aria-current', 'true');
    here.textContent = links[now]?.textContent ?? '';
    if (beside.matches && now >= 0) {
      const a = links[now];
      if (a.offsetTop < contents.scrollTop + 60 || a.offsetTop > contents.scrollTop + contents.clientHeight - 80) contents.scrollTop = a.offsetTop - contents.clientHeight / 2;
    }
  };
  addEventListener('scroll', () => {
    if (!asked) requestAnimationFrame(look);
    asked = true;
  }, { passive: true });
  look();

  const unseal = () => {
    const place = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
    const seal = place && place.closest('details:not([open])');
    if (!seal) return;
    seal.open = true;
    place.scrollIntoView();
  };
  addEventListener('hashchange', unseal);
  unseal();
})();
