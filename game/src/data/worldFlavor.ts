import type { StoryLength } from './settings';

// Bloch's own destination blurb (scenes/panels/bloch.ts) -- one short
// paragraph per world, in the same epic-plus-physics voice every guardian's
// own intro quote uses (e.g. Noether's "Every continuous symmetry hides a conservation
// law..."), grounded in that world's own course topic (DESIGN.md's world-map
// table, cross-referenced against
// lecture_notes/src/sessions/sessionNN.tex). Distinct from
// worldLore.ts's two-page Decoherence-arc history (shown once, narrates an
// attack on that world's physics) and story.ts's STORY_BEATS (one-line
// transition beats between worlds): this blurb is neither narrative nor
// transitional, just a plain physics description of whichever destination is
// currently previewed in Bloch's own table/map, at whichever length the
// Settings station's Text Length row asks for (worldFlavorFor below), kept as
// plain data so the copy can be edited without touching panel code.
export const WORLD_FLAVOR: Record<number, string> = {
  1: "Left alone, the field's spins have no reason to point anywhere, and the Hamiltonian does not care. The interaction only makes it cheaper to agree. Then one small fluctuation leans, every spin follows the average of the others, and the whole field ends in one of two equal states.",
  2: "Every cell here repeats its neighbor exactly, and Bloch's theorem takes that symmetry seriously. An electron built to respect it can't live in just one cell. It spreads as a plane wave dressed by the lattice, labeled only by a crystal momentum, never a single site.",
  3: 'No single measurement inside a domain tells you its phase. You have to integrate the Berry curvature of one spin species over its whole filled band, and what falls out is always an integer. Where two integers disagree the gap has to close at the border, and a protected edge channel is what that invariant looks like underfoot.',
  4: 'A field this strong bends every trajectory into a closed orbit, and only certain orbits are allowed. Each encloses exactly one flux quantum more than the orbit inside it. Electrons fill these Landau levels one flat, massively degenerate rung at a time. The only current that survives runs along the edge.',
  5: 'Two electrons that should repel each other bind into a pair, and the paired condensate commits to one phase. A Bogoliubov quasiparticle is part particle and part hole. In a topological superconductor one fermion splits into two halves, each an equal mix of both and so its own antiparticle. Pulled to opposite ends, each is a Majorana zero mode, real and unpaired.',
  6: "Push the Stoner criterion past its threshold and a magnetized ground state costs less, self-consistently, than a paramagnetic one. Tip a single spin out of that order and the disturbance doesn't stay put. It travels outward as a magnon, a coherent spin wave.",
  7: 'A generic many-body wavefunction here needs coefficients that scale exponentially with system size, far more than any world could store. The ground state of a gapped chain obeys an area law instead, so the entanglement across a cut stops growing as the chain gets longer, and a matrix product state captures it with a bond dimension that barely has to grow.',
  8: "A frustrated lattice refuses to order the way a magnet does. A spin fractionalizes into deconfined spinons instead, carrying the original moment's spin but none of its charge. Where a local moment survives long enough to meet a conduction sea, the electrons screen it and bind with it into a single Kondo singlet.",
  9: 'A perfect crystal only tells you what it can be. A broken one tells you what it actually is. Every impurity here rings the electron sea around it in Friedel oscillations, and those rings read the Fermi surface straight off. Where disorder piles up thick enough, Anderson localization traps the electrons without a single broken bond.',
  10: "Nothing here is fixed. The terrain rewrites itself around whatever quantum material you currently are, and what waits at the end of it adapts live rather than defending one fixed form. Only a variational ansatz, a neural or tensor network trained fast enough to keep up, has any hope of describing either one.",
};

// The Brief versions, what Bloch's pane shows while the Settings station's
// Text Length row is on Brief (data/settings.ts's STORY_LENGTH_PRESETS). Each
// keeps the one physics claim its world stands for, in about a third of the
// words. Same keys as WORLD_FLAVOR, so worldFlavorFor below only chooses which
// table to read.
export const WORLD_FLAVOR_BRIEF: Record<number, string> = {
  1: 'The Hamiltonian picks no direction. The interaction favors agreement, and one small fluctuation decides which way.',
  2: "Bloch's theorem spreads an electron over every identical cell, as a lattice-modulated plane wave labeled by crystal momentum.",
  3: 'The Berry curvature of one spin species integrates to an integer. Where two differ the gap closes in a protected edge channel.',
  4: 'Only closed orbits one flux quantum apart are allowed, the flat, degenerate Landau levels. The only current left runs along the edge.',
  5: 'Electrons pair into a condensate with one phase. In a topological superconductor a fermion splits into two Majorana zero modes, each its own antiparticle.',
  6: 'Past the Stoner threshold the ground state magnetizes. Tip one spin and a magnon travels outward.',
  7: 'A generic wavefunction needs exponentially many coefficients. The ground state of a gapped chain obeys an area law and fits a small matrix product state.',
  8: 'Frustrated spins fractionalize into spinons, spin without charge, instead of ordering. A local moment in a conduction sea forms a Kondo singlet.',
  9: 'Every impurity rings the electron sea in Friedel oscillations that read off the Fermi surface. Thick enough disorder Anderson-localizes the electrons.',
  10: 'Nothing here is fixed. Terrain and rival adapt to whatever you are, and only a fast-trained variational ansatz keeps up.',
};

// The blurb Bloch's pane shows for a discovered world, picked by the Text
// Length setting.
export function worldFlavorFor(world: number, length: StoryLength): string {
  return (length === 'brief' ? WORLD_FLAVOR_BRIEF[world] : undefined) ?? WORLD_FLAVOR[world];
}
