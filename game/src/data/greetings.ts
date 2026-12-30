// Flavor text for wild-crystal encounters and battle outcomes. Purely
// cosmetic (no gameplay effect), but tied to a real property of the
// material -- its main `type` -- rather than being fully generic, so a
// magnet and a superconductor don't say the same thing. `{name}` is
// replaced with the wild material's display name.

import { tr } from '../i18n';
import type { CourseType, Material, MaterialType } from './types';

export const ENCOUNTER_GREETINGS = {
  metal: '{name} shrugs. "No topological protection here. Ordinary as it gets."',
  insulator: '{name} doesn\'t budge. Its gap is wide enough that nothing crosses it easily.',
  semiconductor: '{name} sits behind its own modest gap, waiting for you to cross it.',
  metallicMagnet: '{name} snaps its moments into line and runs a current straight through them, aimed your way.',
  insulatingMagnet: '{name} locks its moments into line behind a gap no carrier crosses.',
  quantumSpinLiquid: '{name} refuses to settle down, on principle.',
  kondoHeavyFermion: '{name} moves like it weighs a thousand times what it should.',
  superconductor: '{name} glides in with zero resistance and zero manners.',
  chernSuperconductor: '{name} pairs up and braids a knot you cannot easily untie.',
  chernInsulator: '{name} circles you at a suspiciously quantized conductance.',
  quantumSpinHall: '{name} refuses to be perturbed. "Try the edge, if you dare. It runs both ways."',
  fractionalChern: '{name} splits its own charge into pieces you cannot recombine.',
  ferroelectric: '{name} points the same way no matter how you look at it.',
  multiferroic: '{name} hums with a polarization that shouldn\'t line up with its spins, and does anyway.',
} satisfies Record<CourseType, string> as Record<MaterialType, string>;

// A wild crystal is won and not broken: it keeps its order and lets the player pass, since
// the loss of that order is what the Decoherence does (worldLore.ts).
export const VICTORY_LINES = {
  metal: 'The {name} has no gap to hide behind, and it lets you through. Victory!',
  insulator: 'The {name} keeps its gap and shows you a way around it. Victory!',
  semiconductor: 'The {name} lends you a carrier, and you cross its gap. Victory!',
  metallicMagnet: 'The {name} keeps its moments in line and lets you pass with the current. Victory!',
  insulatingMagnet: 'The {name} turns all its moments together and makes room for you. Victory!',
  quantumSpinLiquid: 'The {name} still does not settle down, but it lets you pass. Victory!',
  kondoHeavyFermion: 'The {name} steps aside, slowly, as heavy things do. Victory!',
  superconductor: 'The {name} offers you no resistance at all. Victory!',
  chernSuperconductor: 'The {name} lets you pass along its edge, and the braid stays tied. Victory!',
  chernInsulator: 'The {name} shows you the way along its edge, and it goes in one direction only. Victory!',
  quantumSpinHall: 'The {name} lets you run along its edge, and nothing throws you back. Victory!',
  fractionalChern: 'The {name} keeps its fractions and lets you through in one piece. Victory!',
  ferroelectric: 'The {name} turns its polarization and points the way for you. Victory!',
  multiferroic: 'The {name} turns its spins and its polarization together, out of your way. Victory!',
} satisfies Record<CourseType, string> as Record<MaterialType, string>;

// A golem of Worlds 1 to 9 has a line of its own, since its order comes back when it
// falls (story.ts's STORY_BEATS tells how), while the lines above say how a wild crystal
// gives way. One stands in a pass of the first road, one in a pass of the ultraquantum
// one, and one behind an ultraportal, where no pass is.
const GOLEM_VICTORY_LINES = {
  pass: 'The {name} goes still. Its grains stop pulling against each other, and the pass is open.',
  quantumPass: 'The {name} goes quiet and lets you through. The pass is open.',
  portal: 'The {name} goes quiet, and what it kept is yours.',
};

export const DEFEAT_LINES = {
  metal: 'You run out of ordinary tricks first. The {name} wins.',
  insulator: "The {name}'s gap shrugs off everything you throw at it. Defeat.",
  semiconductor: 'The {name} outlasts you from behind its own gap.',
  metallicMagnet: "The {name}'s moments stand together, and this time the current is theirs.",
  insulatingMagnet: "The {name}'s moments hold their line to the end. Defeat.",
  quantumSpinLiquid: 'The {name} outlasts you without ever settling down.',
  kondoHeavyFermion: 'The {name} is slow and heavy, and this time you cannot move it. Defeat.',
  superconductor: 'The {name} freezes you out at zero resistance.',
  chernSuperconductor: "The {name}'s braided pairs are impossible to untangle. Defeat.",
  chernInsulator: 'The {name} circles back around and wins.',
  quantumSpinHall: "The {name}'s helical edge carries it straight past you. Defeat.",
  fractionalChern: "The {name}'s fractional pieces slip through every hit. Defeat.",
  ferroelectric: "The {name} never wavers from its own polarization. Defeat.",
  multiferroic: 'The {name} locks its polarization to your every move. Defeat.',
} satisfies Record<CourseType, string> as Record<MaterialType, string>;

// Under the physics blurb of a lost fight's summary (BattleScene.showSummary):
// the blurb has just taught what the opponent is, so a loss is a lesson too.
// The finale's last two stages show no blurb and no such line.
export const DEFEAT_LESSON = 'You know it a little better now.';

// A name that carries its own article ("The Adapted") stands in for the
// template's "The {name}" whole, so it never reads "The The Adapted".
// Only in English: a translation puts the name in without an article.
function fill(template: string, name: string): string {
  const shown = tr(template);
  const own = shown === template && name.startsWith('The ') ? template.replace('The {name}', '{name}') : shown;
  return own.replace('{name}', tr(name));
}

export function encounterGreeting(material: Material): string {
  return fill(ENCOUNTER_GREETINGS[material.type], material.name);
}

export function victoryLine(material: Material): string {
  return fill(VICTORY_LINES[material.type], material.name);
}

export function golemVictoryLine(material: Material, place: keyof typeof GOLEM_VICTORY_LINES): string {
  return fill(GOLEM_VICTORY_LINES[place], material.name);
}

export function defeatLine(material: Material): string {
  return fill(DEFEAT_LINES[material.type], material.name);
}
