import Phaser from 'phaser';
import { onKeyPress } from './keys';
import { isHandheldDevice } from '../data/settings';
import { tr } from '../i18n';
import { DISPLAY_FONT_FAMILY } from './gameFont';

// The one place the browser's Fullscreen API is reached from, so the Lab's
// Settings station (scenes/panels/hubStations.ts's showSettingsPanel), the
// F key and the button on a phone's or a tablet's screen are the same action
// reading the same state.
//
// Unlike every other Settings row, this one deliberately gets no
// `SaveData`/`defaultSave`/`persistFromRegistry` entry. A browser grants
// fullscreen only from inside a user gesture, so a persisted "was fullscreen"
// flag could not be honoured at boot: the game would come back windowed with a
// setting claiming otherwise, which is worse than a switch the player flips
// again. The browser holds the state and every reader asks it.
//
// The whole page is what fills the screen, asked for here and not through
// Phaser's scale manager. Phaser would send a box of its own: it moves the
// canvas into it in the middle of the very touch that asks, and it leaves
// behind what stands beside the canvas (index.html's `#turn`, the button
// below). It also passes a WebKit browser an argument of an older API. Its
// scale manager still hears the browser's event, measures the canvas again and
// emits ENTER_FULLSCREEN/LEAVE_FULLSCREEN.

// Safari on an iPad knows the older names only.
type Root = HTMLElement & { webkitRequestFullscreen?: (options?: FullscreenOptions) => Promise<void> | void };
type Page = Document & { webkitFullscreenEnabled?: boolean; webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void };
const root = document.documentElement as Root;
const page = document as Page;

export function fullscreenAvailable(): boolean {
  return !!(page.fullscreenEnabled ?? page.webkitFullscreenEnabled) && !!(root.requestFullscreen ?? root.webkitRequestFullscreen);
}

export function isFullscreen(): boolean {
  return !!(page.fullscreenElement ?? page.webkitFullscreenElement);
}

// Whether the game was opened from an icon of its own, with no browser around
// it (public/manifest.webmanifest). Asked once, as the page loads: a page that
// fills the screen later answers to the same media query.
const installed =
  !isFullscreen() &&
  (['standalone', 'fullscreen'].some((mode) => window.matchMedia(`(display-mode:${mode})`).matches) || !!(navigator as Navigator & { standalone?: boolean }).standalone);

// Whether full screen is worth offering: wherever the browser has it, and on
// a phone or a tablet also where it has not, since the player is then told the
// other way there (showHelp). A handheld that runs the game from its icon has
// the whole screen already.
export function fullscreenOffered(): boolean {
  return isHandheldDevice() ? !installed : fullscreenAvailable();
}

// Every way in comes through here, from inside the event of the player's own
// press. Phaser handles a DOM input event in the native handler rather than
// queueing it to the next frame, so a keypress or a Settings chip still
// carries the user gesture the API requires -- as long as the chip answers the
// pointer's release: a touchscreen's press is a touchstart, which browsers do
// not count as a gesture (the Settings panel's `onRelease` option).
//
// The request resolves a tick later -- `isFullscreen()` read immediately after
// this call still reports the old state, so anything that draws the current
// state listens for the browser's event instead of assuming the toggle took.
export function toggleFullscreen(): void {
  if (isFullscreen()) {
    if (page.exitFullscreen) page.exitFullscreen().catch(() => {});
    else page.webkitExitFullscreen?.();
    return;
  }
  // Once for each press: a request can be refused and then run out of time as well.
  let told = false;
  const refused = () => {
    if (told) return;
    told = true;
    if (isHandheldDevice() && !isFullscreen()) showHelp();
  };
  if (!fullscreenAvailable()) return refused();
  const options: FullscreenOptions = { navigationUI: 'hide' };
  const asked = root.requestFullscreen ? root.requestFullscreen(options) : root.webkitRequestFullscreen!(options);
  let entered = false;
  for (const event of CHANGE) document.addEventListener(event, () => (entered = true), { once: true });
  Promise.resolve(asked).then(() => holdLandscape(), refused);
  // A browser that is an app around Android's WebView (DuckDuckGo) hands the
  // request to the app, which may never answer it.
  window.setTimeout(() => {
    if (!entered) refused();
  }, ANSWER_MS);
}
const CHANGE = ['fullscreenchange', 'webkitfullscreenchange'];
const ANSWER_MS = 1500;

// A phone or a tablet that fills its screen with the game is held to
// landscape, where the browser can do it; one that cannot says so by
// rejecting, and nothing else depends on it. Asked again a little later, since
// an app around a WebView refuses until its own window has followed.
function holdLandscape(tries = 3): void {
  if (!isHandheldDevice() || !isFullscreen()) return;
  const orientation = screen.orientation as (ScreenOrientation & { lock?: (to: string) => Promise<void> }) | undefined;
  orientation?.lock?.('landscape').catch(() => {
    if (tries > 1) window.setTimeout(() => holdLandscape(tries - 1), 400);
  });
}

// Installed per scene rather than once on the document: KeyboardPlugin is
// scene-scoped, so a scene shutting down takes its own binding with it and
// nothing needs tearing down by hand. Every scene the player can be looking at
// installs it, so F works from wherever they are.
export function installFullscreenKey(scene: Phaser.Scene) {
  onKeyPress(scene, 'F', () => toggleFullscreen());
}

// The button on a phone or a tablet, which have no F key: in the top right
// corner of the page, beside the picture or above it where the screen is not
// of the canvas's shape, and over the corner that every screen of the game
// leaves free where it is (index.html's `#fullscreen` places it). A button of
// the page and not of the canvas, so it stands in every scene, also over the
// text that asks for the phone to be turned, and its click is a gesture no
// browser doubts.
const CORNERS = {
  enter: 'M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5',
  leave: 'M4 9h5V4M20 9h-5V4M4 15h5v5M20 15h-5v5',
};

// A line of text keeps out of that corner as well where it has to be read there
// (scenes/panels/scrim.ts's counter), by this many canvas pixels: the button's
// 44 CSS pixels and its margin on the smallest phone of the canvas's shape.
export const fullscreenCorner = (): number => (isHandheldDevice() && fullscreenOffered() ? 64 : 0);

export function installFullscreenButton(): void {
  if (!isHandheldDevice() || !fullscreenOffered()) return;
  const button = document.createElement('button');
  button.id = 'fullscreen';
  button.tabIndex = -1;
  const draw = () => {
    button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${isFullscreen() ? CORNERS.leave : CORNERS.enter}" /></svg>`;
    button.setAttribute('aria-label', tr('Full Screen'));
    button.setAttribute('aria-pressed', String(isFullscreen()));
  };
  button.addEventListener('click', () => {
    button.blur(); // Space belongs to the game
    toggleFullscreen();
  });
  for (const event of CHANGE) document.addEventListener(event, draw);
  draw();
  keepPresses(button);
  document.body.append(button);
}

// Phaser listens for the beginning of a press on the window as well, so one on
// an element of the page that lies over the canvas would also press the game
// under it. What stands over the canvas keeps its own. Only the two events a
// press begins with are held back: the releases are what lets go of the walking
// arrows, and the sound wakes on a pointer event (audio/music.ts).
export function keepPresses(element: HTMLElement): void {
  for (const event of ['touchstart', 'mousedown']) element.addEventListener(event, (e) => e.stopPropagation(), { passive: true });
}

// Where the browser keeps the screen to itself, the player is told the way
// around it. On an iPhone every browser does, and the way is the game's own
// icon. On Android some do, and an icon made by one of those opens the game in
// that same browser, so there the way is another one.
const APPLE = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

function showHelp(): void {
  if (document.getElementById('fullscreen-help')) return;
  const help = document.createElement('div');
  help.id = 'fullscreen-help';
  help.setAttribute('role', 'dialog');
  help.style.fontFamily = DISPLAY_FONT_FAMILY;
  const text = document.createElement('p');
  text.textContent = APPLE
    ? tr(
        'This browser keeps a part of the screen for itself. To fill the whole screen, open its Share button and choose "Add to Home Screen". The game then has an icon of its own and opens without the browser around it, with a save of its own.'
      )
    : tr(
        'This browser keeps a part of the screen for itself. To fill the whole screen, open the game in another one, such as Chrome or Firefox, and press this button there. Your save stays in this browser.'
      );
  const close = document.createElement('button');
  close.textContent = tr('Close');
  close.addEventListener('click', () => help.remove());
  help.append(text, close);
  keepPresses(help);
  document.body.append(help);
}
