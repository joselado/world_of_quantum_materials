// Colors reused for a shared UI role across multiple scene/panel files (a button's
// plate, an "active/highlighted" accent, etc.), pulled here so the meaning
// stays defined in one place instead of the same hex repeated at every call site.
// A guardian's own identity color (their `art/<guardian>.ts` avatar plus their
// `scenes/panels/<guardian>.ts` panel) stays a literal in those two files instead --
// it never appears outside that pair, so there's nothing to share. Numeric constants
// are Phaser's `0xRRGGBB` fill/stroke color; the `_HEX` twins are the
// `'#RRGGBB'` CSS-style string Phaser text styles take, the same color or, where
// it would be too dark to read as text, a lighter one.

// The dark the screen fades through at a pass between two worlds.
export const PANEL_BG = 0x10101c;

// The border of every menu: light blue, with a glint of the polished bronze of
// InstituteQ's logo where the light lies on it. Both are light, so the edge
// stands out on the dark fill and over any world. Whose panel it is, its title
// and picture say in their own colour; the frames that are signals (a rival's
// red, a nameplate, a turn, a guardian's ring) keep theirs.
export const MENU_BORDER = 0x8fd3fa;
export const MENU_GLINT = 0xffdca6;

// Active/highlighted gold accent: Noether's own color, reused system-wide for
// the in-battle analytic-question panel, world-finale panel, and
// BattleScene's boost halo/ring.
export const GOLD_ACCENT = 0xffe066;
export const GOLD_ACCENT_HEX = '#ffe066';

// The light that the keys move over what can be pressed (ui/keyLight.ts).
export const KEY_LIGHT = 0xffffff;

// Reference-station blue-grey (Lab's Moves/Stats/Abilities/Settings panels and
// their icons), also used broadly as muted/secondary text color. Deliberately
// distinct from the wild-encounter panel's own blue-grey (0x444466).
export const REFERENCE_BLUE_GREY = 0x8fa0c9;
export const REFERENCE_BLUE_GREY_HEX = '#a9b8e0';
// The plate behind a readout that lies straight on the world: dark enough to
// carry light text over a bright sky and a pale floor alike.
export const HUD_PLATE = 'rgba(8,10,28,0.6)';

// A standing rival's red: its name over the golem at the world's goal, in the
// map menu's rival list, and on its boss banner in battle.
export const BOSS_RED = 0xff8f8f;
export const BOSS_RED_HEX = '#ff8f8f';
// The plate under that name in a world. A red has less contrast than white, so it is
// denser than HUD_PLATE.
export const RIVAL_PLATE = 'rgba(8,10,28,0.88)';

// The tutorial's icon and titles.
export const TUTORIAL_CYAN = 0x5ad9ff;
export const TUTORIAL_CYAN_HEX = '#5ad9ff';

// The story's titles, start door and portal between worlds, also the Lab's
// Story station icon.
export const STORY_LAVENDER = 0xd9a5ff;
export const STORY_LAVENDER_HEX = '#d9a5ff';

// The plate a label is given says what it is (ui/plates.ts paints each of
// them its own way). These are the values a Text's `backgroundColor` takes:
// a button at rest, the one button a panel is there for, the chosen row or
// tab (and the heading of an open list), a row or tab not chosen (and the
// heading of a closed one).
export const PLATE_BUTTON = '#222244';
export const PLATE_PRIMARY = '#46c9e8';
export const PLATE_CHOSEN = '#3a2a5c';
export const PLATE_IDLE = '#1c1c30';

// The text that goes on each.
export const ON_BUTTON = '#dfe8ff';
export const ON_PRIMARY = '#06222e';
export const ON_CHOSEN = '#ffffff';
