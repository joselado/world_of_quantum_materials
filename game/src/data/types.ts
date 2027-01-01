// The type system's sole source of truth. `TAXONOMY.txt` in this same
// directory is the hand-edited design spec this file implements -- when a
// MaterialType/MoveClass changes here, check whether that file needs the
// matching edit (and vice versa: an edit to TAXONOMY.txt means this file and
// materials.ts's MOVE_COMPATIBILITY need reconciling to match it).

export type MoveClass =
  // Ordinary band electron -- Electron Pulse's class.
  | 'electron'
  // Collective spin wave -- Magnon Wave's class.
  | 'magnon'
  // Lattice vibration -- Phonon Beam's class, the one quasiparticle every
  // crystal hosts regardless of type, so it's on every type's
  // MOVE_COMPATIBILITY list and never triggers the quasiparticle-mismatch
  // bonus.
  | 'phonon'
  // Fractionalized spin excitation -- Spinon Swap's class.
  | 'spinon'
  // Propagating S=1 excitation of a singlet/dimer (valence-bond) ground
  // state -- Triplon Surge's class. A *confined* mode, conceptually the
  // opposite of a spinon's fractionalization, but both live on
  // 'quantumSpinLiquid' here (a deliberate simplification, not a claim that
  // every quantum-spin-liquid candidate is literally dimerized).
  | 'triplon'
  // Carries Electromagnon Drive (multiferroic type only) -- the quasiparticle
  // a multiferroic hosts on top of its ordinary magnons, a spin wave that
  // picks up electric-dipole activity through magnon-phonon hybridization
  // (the magnetoelectric coupling itself).
  | 'electromagnon'
  // One-way edge/surface mode of a Chern band -- no backscattering channel,
  // time-reversal broken. Chiral Current's class.
  | 'chiral'
  // Counter-propagating, spin-momentum-locked edge/surface pair protected by
  // time reversal (a Kramers pair) -- Helical Lock's class. Distinct from
  // 'chiral': a helical channel can backscatter a Kramers partner into its
  // pair without breaking time-reversal symmetry, a chiral one has no
  // partner to backscatter into at all.
  | 'helical'
  // Amplitude oscillation of an ordered/paired condensate -- Higgs
  // Oscillation's class. Needs actual long-range order (pairing here), not
  // just a gap.
  | 'higgs'
  // Fractional-statistics excitation (bulk and edge) carrying fractional
  // charge -- Anyon Braid's class, fractional states only. Distinct from
  // 'chiral'/'helical': those are ordinary (non-fractionalized) free-fermion
  // edge channels, ordinary once you're on the edge; a charged anyon's
  // fractional charge and braiding statistics are the actually exotic part.
  | 'chargedAnyon'
  // Non-Abelian zero mode -- Majorana Split's class. Needs genuine
  // topological *pairing* (vortices/edges of a chiral superconductor, or a
  // superconductor-proximitized topological surface) -- a topological gap
  // alone (no superconductivity in the picture at all) does not host one.
  | 'majorana'
  // Mass-renormalized conduction-electron/local-moment composite -- Heavy
  // Fermion Pulse's class, the Kondo-lattice hybridization quasiparticle.
  | 'heavyFermion'
  // Quantized excitation of the polarization order parameter -- Ferron
  // Pulse's class, the ferroelectric analog of a magnon. Distinct from
  // 'electromagnon': a ferron needs no magnetic order at all, while an
  // electromagnon is specifically a magnon hybridized with the electric
  // polarization.
  | 'ferron'
  // Z2 gauge-flux (vortex) excitation of a Z2 spin liquid -- Vison Loop's
  // class, spinon's topological-order companion.
  | 'vison'
  // Collective charge-density oscillation of a free electron gas -- Plasmon
  // Pulse's class. Only the two conducting types host it, 'metal' and
  // 'metallicMagnet' (a partially filled band is what lets a free electron
  // gas support one at all).
  | 'plasmon'
  // Kondo's five moves (§5, World 8): Spin Screening, Charge Screening,
  // Symmetry Cloud, Restoring Cloud, Anomalous Cloud -- self-buffs, not
  // attacks. Each raises a cloud on the *caster's own* side (BattleScene's
  // resolveHit/resolveSelfBuff) instead of dealing damage: the first three
  // halve incoming hits whose quasiparticle carries the quantum number that
  // cloud screens (materials.ts's SCREENING_CHANNELS), Restoring Cloud mends
  // its caster and Anomalous Cloud pulls its caster's chance rolls toward
  // their best outcome. Left out of every type's MOVE_COMPATIBILITY list
  // entirely (see materials.ts) rather than gated by it -- a self-buff
  // never hosts/mismatches, so it doesn't need a compatibility entry to be
  // usable from any form.
  | 'screening'
  | EditionClass;

// The quasiparticle that only the Ultraquantum edition has, the Fibonacci anyon,
// and the phase that hosts it. The tables keyed by class or by type are written
// without them (CourseClass, CourseType), and src/ultraquantum/fibonacci.ts puts
// their rows in while the edition is on.
export type EditionClass = 'fibonacci';
export type EditionType = 'fibonacciPhase';
export type CourseClass = Exclude<MoveClass, EditionClass>;
export type CourseType = Exclude<MaterialType, EditionType>;

export type MaterialType =
  // Ordinary conduction-electron metal/semimetal -- no gap, no symmetry
  // breaking, no topological structure, and (unlike 'semiconductor'/
  // 'insulator') a partially filled band, which is what lets it carry a
  // plasmon.
  | 'metal'
  // A wide-gap band compound (MgO) -- same "ordinary single-particle band
  // picture, no symmetry breaking or topology" physics as 'semiconductor',
  // just too wide a gap to practically dope/excite across. Hosts 'phonon'
  // and nothing else: no carriers to make an 'electron'/'plasmon' out of,
  // and no order of any kind to carry a collective mode.
  | 'insulator'
  // An ordinary gapped band compound with a narrow enough gap to dope/
  // thermally excite carriers across (Si, GaN) -- unlike 'metal', no
  // partially-filled band to carry a plasmon; unlike 'insulator', the gap is
  // narrow enough for an ordinary band electron to still get through.
  | 'semiconductor'
  // Magnetically ordered *and* conducting -- the itinerant magnets (Iron,
  // Cobalt, Chromium), whose moments are carried by the same delocalized
  // band electrons that carry the current. Splits from 'insulatingMagnet'
  // exactly the way 'metal' splits from 'insulator': a partially filled band
  // means an ordinary band electron and a free-electron-gas plasmon sit
  // alongside the magnon.
  | 'metallicMagnet'
  // Magnetically ordered and gapped -- ordered local moments with no
  // carriers (NiO, MnF₂, CrI₃, YIG), whether the order is reached through
  // a Mott-Hubbard/mean-field picture or plain superexchange. Hosts the
  // magnon and the lattice and nothing else: with no partially filled band
  // there is neither an electron nor a plasmon to excite.
  | 'insulatingMagnet'
  // Frustrated/fractionalized -- never orders, even at zero temperature.
  // Hosts both spinon (the fractionalized excitation itself) and vison (its
  // topological-order companion) and triplon (a dimerized/valence-bond
  // quantum-paramagnet's own confined mode, grouped in here rather than a
  // separate class).
  | 'quantumSpinLiquid'
  // Hybridized f-electron/conduction-electron compound (YbRh₂Si₂) -- the
  // Kondo-lattice physics topic 8's own guardian (Kondo) is named for, kept
  // distinct from 'quantumSpinLiquid' even though it also hosts 'spinon'
  // (Kondo-breakdown/fractionalized-Fermi-liquid physics at the quantum
  // critical point) since its defining excitation is the heavy-fermion
  // composite, not a frustrated magnet's own ground state.
  | 'kondoHeavyFermion'
  // Cooper pairing -- ordinary (s-wave or otherwise non-topological)
  // superconductivity.
  | 'superconductor'
  // A chiral/topological superconductor -- genuine topological *pairing*
  // (vortices/edges of a chiral SC, or a superconductor-proximitized
  // topological surface), which is what actually hosts Majorana zero modes.
  // Kept distinct from plain 'superconductor': an ordinary s-wave
  // superconductor's pairing alone does not host one.
  | 'chernSuperconductor'
  // Quantized Hall conductance from a nonzero (integer) Chern number, one
  // chiral edge channel -- whether via real Landau levels in a field or a
  // zero-field anomalous-Hall state (both are the same topological
  // invariant, so field-driven and zero-field integer Chern states share
  // one type rather than two).
  | 'chernInsulator'
  // A protected helical (time-reversal-protected) boundary state -- a bulk
  // 3D topological insulator's own spin-momentum-locked surface Dirac cone
  // (Bi₂Te₃), a single bulk-derived monolayer's own quantum spin Hall state
  // (Monolayer WTe₂), and the engineered-heterostructure route into that
  // same physics (a quantum well whose *inverted* band ordering, not any
  // bulk crystal symmetry, opens the gap) all live here rather than getting
  // separate 3D/2D/engineered types -- the boundary physics (helical, not
  // chiral) is what the game's move roster actually cares about, not the
  // bulk dimensionality. No Majorana mode on its own (no superconducting
  // proximity) -- see 'chernSuperconductor' for that.
  | 'quantumSpinHall'
  // A fractional Chern insulator -- unlike in an ordinary 'chernInsulator', its
  // quasiparticles are charged anyons with genuine braiding statistics, and its
  // edge is a fractionalized chiral mode, not one of free chiral fermions.
  | 'fractionalChern'
  // Electric polarization order with no magnetic order at all -- hosts
  // 'ferron', the polarization order parameter's own quantized excitation,
  // the non-magnetic analog of a magnet's magnon.
  | 'ferroelectric'
  // Magnetically ordered *and* magnetoelectrically coupled -- hosts both an
  // ordinary magnon, 'ferron' (the polarization order's own excitation),
  // and 'electromagnon' (the two hybridized together), all three distinct.
  | 'multiferroic'
  | EditionType;

// Which solid a compound is drawn as (art/crystals.ts). Each one is a real
// crystal habit, picked from the compound's own lattice rather than for
// variety: `cubic` for the cubic systems (rock salt, bcc/fcc, zinc blende,
// perovskite), `octahedral` for the tetrahedrally-bonded diamond family whose
// habit is the {111} octahedron, `rhombohedral` for the R-3m/R3c trigonal
// compounds, `tetragonal` for the square-planed I4/mmm and P4 families,
// `prism` for the hexagonal/wurtzite/hcp ones, and `shard` where a compound's
// structure is low-symmetry enough to have no characteristic habit at all.
// `spire` is the one entry that is a *growth* habit rather than a lattice
// symmetry -- a single body grown tall and brought to a point -- so it sits
// happily over any of the above.
//
// The last three are two-dimensional rather than solid: `layer`, `layerTriangle`
// and `layerSquare` are one monolayer seen as a thin plate, cut to the shape of
// its own in-plane lattice (honeycomb/hexagonal, triangular, square).
//
// Every habit here is one body. A crystal drawn from separate co-equal pieces
// only ever means a Majorana fusion, which is `hybridParents`' own render
// (art/crystals.ts's `drawHybridCrystal`), so a compound rendering as two
// offset plates reads as "this is a fused state" and nothing else.
export type CrystalVariant =
  | 'shard'
  | 'spire'
  | 'prism'
  | 'cubic'
  | 'octahedral'
  | 'rhombohedral'
  | 'tetragonal'
  | 'layer'
  | 'layerTriangle'
  | 'layerSquare';

export interface Move {
  id: string;
  name: string;
  class: MoveClass;
  power: number;
  // What the attack costs at its guardian, where that is not the price of its
  // kind: the two attacks of the Ultraquantum edition. Feynman's levels are
  // then half of it, times the level.
  cost?: number;
  // One-line effect description, shown under each row of Kondo's shop
  // (scenes/panels/kondo.ts) the same way data/passives.ts's own
  // `description` field is shown under each of Franklin's own rows.
  // Optional -- only Kondo's five self-buff moves carry one, since every
  // other move's physics-flavored name plus its fixed power/class already
  // says what it does. It has a single version, shown at both Text Length
  // settings, so it stays under data/settings.ts's BRIEF_MIN_WORDS words
  // (content-lint's check 19).
  description?: string;
}

export interface Material {
  name: string;
  // A short chemical-formula/acronym form (e.g. "MnO", "YIG"), for a spot
  // where the full descriptive `name` is too long -- optional, since it's
  // only worth authoring where a genuinely shorter, recognizable form
  // exists (data/materials.ts's `materialDisplayName` is the one place
  // that reads it today, for the Materialdex's "Name (ShortName)" line).
  // Not set for a compound where `name` already is that short form (e.g.
  // "YBCO", "Bi₂Te₃").
  shortName?: string;
  type: MaterialType;
  color: number;
  variant: CrystalVariant;
  // No `maxHp` here -- HP is never intrinsic to a crystal form. An ordinary
  // wild's and a rival's max HP are both computed live from the current
  // world (`data/balance.ts`'s `wildHpForWorld`/`rivalHpForWorld`,
  // `BattleScene.create`), and the player's own max HP follows the same
  // `wildHpForWorld` reasoning off whichever world they're currently in.
  moves: string[];
  // Set on every hybrid material -- both parents' own look, carried forward
  // so art/crystals.ts can render the fused crystal as an actual mixture
  // instead of just `color`'s flat blend, whether the player fused it
  // (data/materials.ts's combineMaterials) or met it wild in World 10 (the
  // same field stamped on each HYBRID_RECIPES result). Optional because an
  // ordinary single-compound crystal has no parents at all; a hybrid
  // `playerForm` restored from a save that predates the field gets it back
  // from the roster on load (data/save.ts), so a hybrid always draws fused.
  hybridParents?: HybridParents;
}

// The bodies a fused crystal is drawn as: both parents, and for the hybrids of
// the edition that host the Fibonacci anyon (ultraquantum/fibonacci.ts) the phase
// that appears where the two work together. Those compounds are two-dimensional, so
// with a third each body is a sheet, of three different outlines, one above the other.
// `sheetA` is what shows on the parent's own: its atomic layers, the colour of the crystal
// it lies on, and the domains of its long pattern along a side.
export interface HybridParents {
  colorA: number;
  variantA: CrystalVariant;
  colorB: number;
  variantB: CrystalVariant;
  third?: { color: number; variant: CrystalVariant };
  sheetA?: { layers: number; on?: number; domains?: number };
}

// `quantumness` -> how hard this side's hits land; `velocity` -> which side
// acts first each round, and how many times; `correlation` -> how much of an
// incoming hit this side soaks (per DESIGN.md §3's attribute table). These field names are internal identifiers only -- the
// player reads Energy/Momentum/Lifetime, from data/balance.ts's STAT_LABELS.
// Only the player and the current world's opponent carry a live
// Stats block (see data/materials.ts's DEFAULT_STATS/enemyStatsForWorld) --
// ordinary wild/rival Material rows don't need their own, since opponent
// stats scale off the world number rather than the species.
export interface Stats {
  quantumness: number;
  velocity: number;
  correlation: number;
}
