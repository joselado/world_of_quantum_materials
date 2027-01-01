import Phaser from 'phaser';
import { TitleScene } from './scenes/TitleScene';
import { HubScene } from './scenes/HubScene';
import { OverworldScene, BUILT_WORLDS } from './scenes/OverworldScene';
import { BattleScene } from './scenes/BattleScene';
import { checkDataIntegrity } from './data/integrity';
import { CANVAS_W, CANVAS_H } from './config/screen';
import { installCanvasRenderer } from './art/canvasRenderer';
import { installGraphicsCache, setGraphicsCacheEnabled } from './art/graphicsCache';
import { installGraphicsArcs, setSizedArcs } from './art/arcs';
import { installArcSteps } from './art/shapes';
import { makeAirPipelines } from './art/airPipeline';
import { installCrispText } from './ui/crispText';
import { installDisplayScale, followDisplayScale, displayScaleFromUrl } from './art/displayScale';
import { installGameFont, loadGameFont } from './ui/gameFont';
import { installTextPlates } from './ui/plates';
import { installFingerReach } from './ui/touch';
import { installFullscreenButton, keepPresses } from './ui/fullscreen';
import { installTranslatedText } from './ui/translatedText';
import { installTextOnce } from './ui/textOnce';
import { loadStoredLanguage, untranslated } from './i18n';
import { editionFromAddress } from './data/edition';

// Dev-only: catches a renamed/removed move id or a built world missing its
// biome before the game even boots, rather than a specific save/player
// hitting it at runtime later (see data/integrity.ts).
if (import.meta.env.DEV) {
  checkDataIntegrity(BUILT_WORLDS);
}

// Before the game exists, so a browser without WebGL gets a Canvas renderer
// that draws gradients, tints and masks as the WebGL one does
// (art/canvasRenderer.ts).
installCanvasRenderer();
// Every Graphics that is drawn once and then only moved keeps its triangles
// from one frame to the next, under WebGL (art/graphicsCache.ts).
installGraphicsCache();
// Every circle and arc tessellated to its size, not to a fixed hundred
// segments: a Graphics' `arc` (art/arcs.ts) and a circle shape
// (art/shapes.ts).
installGraphicsArcs();
installArcSteps();
// Every Text drawn on a whole pixel, in either renderer (ui/crispText.ts).
installCrispText();
// Every Text rasterized at the display's own resolution (art/displayScale.ts).
installDisplayScale();
// Every Text set in the game's own face unless its style names another
// (ui/gameFont.ts).
installGameFont();
// Every label's background plate drawn with rounded corners (ui/plates.ts).
installTextPlates();
// Every Text drawn in the language of the game (ui/translatedText.ts).
installTranslatedText();
// Every Text drawn once when it is made, after all that wraps its drawing (ui/textOnce.ts).
installTextOnce();
// A finger that lands beside a button presses it (ui/touch.ts).
installFingerReach();

// Which renderer draws the game. WebGL on a real GPU is the cheapest by far;
// but WebGL offered by a software rasterizer (a machine with no usable GPU)
// emulates a GPU on the CPU and runs the overworld at a third of the frame
// rate the browser's own 2D canvas manages on the same CPU, at several times
// the cost. So a software WebGL is passed over for the Canvas renderer, and
// anything else is left to Phaser.AUTO. `?renderer=webgl` or `?renderer=canvas`
// in the URL picks one outright -- the check scripts under scripts/ pin WebGL
// with it, since headless Chrome's WebGL is itself a software one.
const software = softwareWebGL();

function chooseRenderer(): number {
  const asked = new URLSearchParams(window.location.search).get('renderer');
  if (asked === 'webgl') return Phaser.WEBGL;
  if (asked === 'canvas') return Phaser.CANVAS;
  return software ? Phaser.CANVAS : Phaser.AUTO;
}

function softwareWebGL(): boolean {
  const gl = document.createElement('canvas').getContext('webgl');
  if (!gl) return false;
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
}

const config: Phaser.Types.Core.GameConfig = {
  type: chooseRenderer(),
  width: CANVAS_W,
  height: CANVAS_H,
  parent: 'game',
  backgroundColor: '#111111',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  // Two fingers at once: the overworld's walking arrows are held down
  // (scenes/overworld/touchControls.ts) while the other hand taps a prompt or
  // the Lab hint, and Phaser tracks only one touch pointer unless asked for
  // more.
  input: { activePointers: 3 },
  // Every sound is audio/music.ts's and audio/sfx.ts's, on a context of their
  // own. Phaser's would be a second one that plays silence.
  audio: { noAudio: true },
  scene: [TitleScene, HubScene, OverworldScene, BattleScene],
};

// The game is created once its typeface can be drawn with: a Text made
// before its font is ready is measured and rasterized in the fallback face
// and stays that way (ui/gameFont.ts). A font that never arrives does not
// hold the game back -- loadGameFont settles either way. The language is
// waited for likewise, and one that does not come leaves the game in English.
void Promise.all([loadGameFont(), loadStoredLanguage(), editionFromAddress()]).then(() => {
  const game = new Phaser.Game(config);
  game.events.once(Phaser.Core.Events.READY, installFullscreenButton);
  game.events.once(Phaser.Core.Events.READY, () => makeAirPipelines(game));
  // The sheet that asks for the phone to be turned covers a game that is still
  // there (index.html), also where the game runs from its icon and has no button.
  // In the single file the script runs before the body has been read, and Phaser
  // is ready only after it.
  game.events.once(Phaser.Core.Events.READY, () => keepPresses(document.getElementById('turn')!));

  // The frame is drawn with the display's own pixels rather than stretched up
  // from the canvas's: on a real GPU the drawing buffer follows the size the
  // canvas is shown at, and on a software renderer it stays at the canvas's own
  // size unless `?scale=` says otherwise (art/displayScale.ts).
  followDisplayScale(game, displayScaleFromUrl(software));

  // Turning a phone: Phaser sizes the canvas in the orientation event from the
  // window's size of before the turn, stores the new size, and then finds no
  // change left to act on. So the parent is measured again a frame later.
  const settle = () =>
    requestAnimationFrame(() => {
      game.scale.getParentBounds();
      game.scale.refresh();
    });
  window.addEventListener('resize', settle);
  (screen.orientation ?? window).addEventListener(screen.orientation ? 'change' : 'orientationchange', settle);

  // Dev-only: lets a headless script drive scenes directly (open a specific
  // panel, read back its layout) without hand-scripting clicks through the
  // UI to reach it -- see DEVELOPMENT.md's "Verifying UI changes".
  if (import.meta.env.DEV) {
    (window as unknown as { __game: Phaser.Game }).__game = game;
    (window as unknown as { __untranslated: () => string[] }).__untranslated = untranslated;
    (window as unknown as { __vectorCache: (on: boolean) => void }).__vectorCache = setGraphicsCacheEnabled;
    (window as unknown as { __sizedArcs: (on: boolean) => void }).__sizedArcs = setSizedArcs;
  }
});
