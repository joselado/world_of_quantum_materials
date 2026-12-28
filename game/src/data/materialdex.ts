import type { CourseType, MaterialType } from './types';
import type { StoryLength } from './settings';

// One physics-grounded blurb per real compound -- shown after a battle
// (BattleScene.endBattle, "tying the move/outcome to the real physics" per
// DESIGN.md §4) and collected in the Hub's Materialdex once a material has
// been seen (OverworldScene.recordDiscovery). Sourced from the same
// session01/session02 physics data/quiz.ts already draws its questions
// from. Materials without a dedicated entry fall back to a generic blurb
// keyed by MaterialType -- the same "not every world is filled in yet"
// pattern the per-world crystal/biome tables already use.
//
// The end-of-battle summary reads a blurb at whichever length the Settings
// station's Text Length row asks for (materialBlurbFor below, the Brief
// tables further down); the Materialdex station always shows the full one
// (materialBlurb).
export const MATERIAL_BLURBS: Record<string, string> = {
  Graphene:
    "Graphene's honeycomb lattice carries two atoms per unit cell, and its bands touch linearly at the K and K' points, so electrons there behave as massless, relativistic (Dirac-like) particles instead of ordinary parabolic ones.",
  'Manganese Oxide':
    'MnO stays insulating even though a naive band picture would call its 3d electrons itinerant. Hubbard repulsion U splits the band into lower and upper Hubbard bands, opening a Mott gap and locking in antiferromagnetic order.',
  'Nickel Oxide':
    'Like MnO, NiO is a textbook Mott insulator. On-site Coulomb repulsion, not a conventional band gap, is what keeps its electrons from conducting, and mean-field Hubbard theory captures the resulting antiferromagnetic order.',
  'Gallium Nitride':
    'GaN is an ordinary semiconductor that conducts once it is doped. A single-particle band picture governs its transport, with no symmetry breaking or topology involved.',
  'Magnesium Oxide':
    'MgO is a simple ionic band insulator, the textbook baseline against which topological insulators (a gapped spectrum for a very different reason) are usually contrasted.',
  'Sodium Chloride':
    'Table salt is Na⁺ and Cl⁻ alternating on a rock-salt lattice, with a gap of about 8.5 eV. The two ions sit at very different energies, so the alternating on-site potential a charge density wave has to build for itself out of interactions is simply there in NaCl from the start. NaCl is gapped with no interaction at all, and there is no ordering transition at which the gap would close.',
  'Lithium Fluoride':
    'The lightest alkali and the most electronegative halogen on a rock-salt lattice give LiF the widest gap of any alkali halide, about 14 eV, which is why it stays transparent further into the ultraviolet than any other common optical window. Like MgO and NaCl, it is an insulator with every interaction switched off, since its filled shells leave nothing for interactions to order.',
  // The eight authored rivals, and the one place the game states plainly what
  // a golem is. A rival's blurb is what BattleScene shows the moment it falls,
  // so this is the text a player reads once per boss, each time naming the
  // specific order that boss lost. Kept as physics rather than as accusation:
  // the material says what happened to it, and the player assembles the
  // pattern (WORLDS.md section 6).
  //
  // Worlds 1-8 have an entry each, below. The last two worlds reach
  // `materialBlurb` by other routes: World 9's rival is one of the eight rolled
  // RIVAL_9_NAMES and takes `TYPE_FALLBACK_BLURBS` for its rolled type, which
  // is accurate physics for that type if not specific to the golem; World 10's
  // is read through BattleScene's `opponentView()`, so The Adapted shows the
  // blurb of whichever real compound it is currently wearing.
  'Polycrystalline Silicon Golem':
    "Silicon's electrons fill a conventional band structure right up to a gap. It is an ordinary semiconductor, with no protected states or broken symmetry needed to explain that gap. In this body each grain picked the direction of its lattice on its own, so averaged over all of them no crystal axis is left. A thousand commitments, summing to nothing decided.",
  'Polycrystalline Silica Golem':
    "Silica in grains, each one a small perfect lattice, with a film of glass at every boundary between them. Bloch's theorem needs the repetition to reach the edge of the solid, and here it stops at the edge of a grain. There is no crystal momentum for the body as a whole, no band that spans it, and nothing in it that can be labelled by k. Every grain still repeats. No two of them agree on where.",
  'Polycrystalline Bismuth Telluride Golem':
    "Bi₂Te₃'s topological surface state is protected by time reversal, and protection has a limit. With enough disorder the topological insulator is gone, and what remains is a trivial Anderson insulator. Every state is localized, and no protected surface state is left anywhere on it. What is left still glows along the seam, and nothing along that seam has moved in a long time.",
  'Polycrystalline Manganese Bismuth Telluride Golem':
    'MnBi₂Te₄ quantizes from the inside, since its own magnetic order stands in for an applied field. Real samples are riddled with Mn/Bi antisite disorder, and that disorder kills the quantization outright. Push it far enough and the extended states that carry the Chern number are gone, the invariant falls to zero, and the plateau is not noisy but absent. There is nothing left in it to count.',
  'Polycrystalline YBCO Golem':
    'Granular YBCO superconducts grain by grain, and the grain boundaries are Josephson weak links that can still lock the whole body to one phase. That agreement is real, and it is a treaty rather than an identity. It holds while the current stays small, the field stays low and the cold stays deep. It is the one thing on this road the Decoherence has not yet been able to take.',
  'Polycrystalline Iron Golem':
    'Polycrystalline iron is still a magnet. Every grain keeps its order, and the domain walls still slide, though the grain boundaries hold them back. What the grains take is the free flight of the magnon. A spin wave shorter than a grain can scatter at every boundary it meets, so it soon loses its direction. Only the long waves, which average over many grains, still cross the body.',
  'Polycrystalline Herbertsmithite Golem':
    "Herbertsmithite's kagome lattice frustrates every spin into never choosing, and its ground state is one long-range entangled whole. Each grain of this body is still a spin liquid, enormous on lattice scales, and the single system-wide state that made them one is gone. A spin liquid is locally featureless by design, so nothing inside it can tell the difference.",
  'Polycrystalline Ruthenium Trichloride Golem':
    "α-RuCl₃'s Kitaev bonds fractionalize a flipped spin into halves that travel apart, and travelling apart needs one coherent resonating background to travel through. Stacking faults and grain boundaries end that background. The halves are confined back into an ordinary whole flip at the first seam they reach. It still comes apart. It no longer gets anywhere.",
  // CrI3 itself is "just" a van der Waals ferromagnet, not multiferroic --
  // twisting two layers together is what's new, and even then this is a
  // theoretical proposal (noncollinear moiré spin textures inducing
  // magnetoelectric coupling), not yet an established experimental result,
  // so this overrides the type's fallback blurb to say so rather than assert
  // it as settled fact.
  'Twisted CrI₃':
    'A single layer of CrI₃ is only an ordinary van der Waals ferromagnet. Stacking two layers at a twist angle is predicted to create noncollinear moiré spin textures whose magnetoelectric coupling would host genuine electromagnons.',
  'HgTe/CdTe Quantum Well':
    "Neither HgTe nor CdTe is a topological insulator on its own. HgTe's bands are inverted, but it has no gap. Between CdTe barriers, a HgTe layer thicker than about 6.3 nm keeps its bands inverted and opens a gap, and a protected helical edge state runs around it. This is the original Bernevig-Hughes-Zhang quantum spin Hall insulator.",
  'Y₂BaNiO₅':
    'This S=1 Heisenberg chain opens a Haldane gap rather than ordering. Its ground state is adiabatically connected to the AKLT state, the exactly solvable valence-bond-solid wavefunction matrix product states were introduced to describe in the first place.',
  'Thallium Copper Chloride':
    'The copper spins of TlCuCl₃ pair up into dimers, and each pair settles into a singlet, so nothing orders and a gap opens. Breaking one singlet makes a triplon, a spin-1 excitation that hops from dimer to dimer. A magnetic field of roughly 5.5 T closes the gap. The triplons condense, and the magnet orders at last.',
  'Strontium Copper Borate':
    'SrCu₂(BO₃)₂ realizes the Shastry-Sutherland model, a frustrated magnet whose ground state is known exactly. It is a product of singlets, one on each copper dimer. Breaking one makes a triplon, and the same frustration keeps it nearly in place, so a strong field packs the triplons into regular patterns, seen as plateaus in the magnetization.',
  'α-Ruthenium Trichloride':
    'This is the leading Kitaev candidate. On its honeycomb lattice each of the three bonds couples a different spin component, the interaction that can split a flipped spin into spinons and visons. Without a field α-RuCl₃ still orders, as a zigzag antiferromagnet below about 7 K. An in-plane field near 8 T suppresses that order, and whether a spin liquid takes its place is still debated.',
  'YbRh₂Si₂':
    'A conduction electron entangling with a local Yb 4f-moment renormalizes into a quasiparticle hundreds of times heavier than a bare electron, and YbRh₂Si₂ sits right at the Kondo-lattice quantum critical point where that heavy Fermi liquid itself breaks down.',
  'Barium Titanate':
    "BaTiO₃'s Ti⁴⁺ ion sits off-center in its oxygen cage below ~120°C, giving the whole lattice a spontaneous, switchable electric polarization. This is the textbook ferroelectric, the electric analog of a ferromagnet's spontaneous moment.",
  GeTe:
    'A IV-VI semiconductor whose rhombohedral distortion gives it a robust, switchable polarization well above room temperature. Unlike BaTiO₃, its own strong spin-orbit coupling also locks that polarization to a Rashba-split spin texture.',
  Silver:
    "Silver's half-filled 5s conduction band gives it one of the sharpest plasmons of any metal, the reason many plasmonic and nanophotonic devices are built on silver (and gold). Doped graphene carries a plasmon too, at much lower frequencies.",
  HgTe:
    "HgTe's bands are inverted. The s-like band, a conduction band in CdTe, lies below the p-like ones. Two of those p-like bands touch at a single point, so the crystal has zero gap. It is a semimetal, and not yet a topological insulator, since that also needs a gap.",
  Diamond:
    "Diamond's ~5.5 eV indirect gap is far too wide for heat to lift a carrier across it at room temperature, so a pure crystal is the textbook covalent insulator. Its stiff sp³ lattice still makes it an exceptional phonon conductor.",
  'Monolayer Boron Nitride':
    "hBN is a clean, atomically flat insulator with a wide gap (~5.9 eV), which is why real graphene devices are built on or encapsulated in it. Its honeycomb lattice nearly matches graphene's, so aligning the two creates the long moiré superlattice of Rhombohedral Pentalayer Graphene/hBN Moiré.",
  'Yttrium Iron Garnet':
    'YIG is ferrimagnetic, not ferromagnetic (two magnetic sublattices order antiparallel with unequal moment), but its defining feature is having the lowest magnon damping of any known material, which is why nearly every real spin-wave-transport and magnon-BEC experiment is actually done in YIG.',
  'Bismuth Ferrite':
    "BiFeO₃ is the flagship room-temperature single-phase multiferroic. A large, switchable polarization (from the Bi³⁺ lone pair, not a Ti⁴⁺-style off-centering) coexists with G-type antiferromagnetic order carrying a spin cycloid, and their magnetoelectric coupling produces electromagnons actually observed in its THz/Raman spectrum, unlike Twisted CrI₃'s still-theoretical coupling.",
  'Hafnium Oxide':
    'Bulk HfO₂ is an ordinary centrosymmetric insulator, not ferroelectric at all, but a thin, strained film locks into a polar orthorhombic phase that switches, and this works in pristine, undoped epitaxial HfO₂ as well, not just in the more common dopant-stabilized version, which is what makes it the CMOS-compatible ferroelectric behind real FeRAM/FeFET devices.',
  'Lanthanum Decahydride':
    "LaH₁₀ superconducts up to roughly 250-260 K, but only under ~170 GPa of pressure, and its mechanism is still ordinary phonon-mediated BCS pairing, just driven to extremes by how light and strongly coupled hydrogen's own phonons are inside the hydride's clathrate cage.",
  'Uranium Ditelluride':
    'UTe₂ is the leading candidate spin-triplet superconductor. Critical fields far beyond the ordinary Pauli limit and contested reports of broken time-reversal symmetry and chiral in-gap surface states point toward genuine topological pairing, though newer high-quality crystals have complicated that picture, leaving a real, still-open research question rather than settled physics.',
  'Cerium Cobalt Indide':
    "CeCoIn₅'s Ce 4f moments hybridize with its conduction electrons into quasiparticles roughly a hundred times an electron's bare mass. It is a heavy-fermion compound sitting right next to an antiferromagnetic quantum critical point, whose own T→0 ground state is actually an unconventional d-wave superconductor built from those heavy quasiparticles.",
  'Cerium Zirconate Pyrochlore':
    'Ce₂Zr₂O₇ shows no magnetic order or spin freezing down to tens of millikelvin. Its Ce³⁺ dipole-octupole doublets on the pyrochlore lattice are read as evidence for a U(1) quantum spin ice, a quantum spin liquid with an emergent photon and gapped spinons rather than the Z2 gauge structure a vison-hosting spin liquid carries.',
  'Rhombohedral Pentalayer Graphene/hBN Moiré':
    'Five rhombohedrally-stacked graphene layers aligned to a hBN substrate host a flat, topologically nontrivial moiré band. At the right filling and displacement field, that band fractionalizes into a genuine fractional quantum anomalous Hall state at zero magnetic field (2023-2024 experiments), the same charged-anyon edge physics as Twisted Bilayer MoTe₂ by an entirely different route.',
  Tungsten:
    "Tungsten's partially filled 5d bands make it an ordinary band conductor, but it holds the record for the highest melting point of any elemental metal, with no exotic order needed to explain it.",
  'Europium Oxide':
    "EuO's half-filled Eu²⁺ 4f⁷ shell gives it well-isolated localized moments. Its magnetization-vs-temperature curve is the textbook test of Weiss/mean-field theory's Brillouin-function prediction, a distinct localized-moment derivation from Iron/Cobalt's itinerant Stoner picture, though both reach the same ordered magnetic state.",
  'Manganese Fluoride':
    "MnF₂ is a simple ionic antiferromagnet. Each Mn²⁺ ion holds a local moment, and superexchange through the fluorine sets it against its neighbors. The coupling is nearly Heisenberg, and its weak easy axis comes mostly from the dipolar field of the moments. That makes it a clean case for mean-field theory with two sublattices, while Chromium's order is an itinerant spin-density wave.",
  'Potassium Dihydrogen Phosphate':
    "KH₂PO₄ is an order-disorder ferroelectric. Protons hop between two off-center sites in each O-H...O bond, described by a pseudospin (Ising-like) mean-field model, unlike Barium Titanate's displacive transition (an ion shifting off-center). Same SSB, a different microscopic route.",
  'Titanium Diselenide':
    "1T-TiSe₂'s charge density wave (~200 K) breaks the lattice's own discrete translational symmetry. A softened lattice/charge modulation freezes into a commensurate 2a×2a×2c superlattice and opens a small gap, the textbook real-material CDW. Its low-energy mode is the ordinary lattice phonon. Unlike a magnon or Higgs mode, acoustic phonons stay gapless in every material, CDW included.",
  Bismuthene:
    "A honeycomb sheet of bismuth grown on silicon carbide, carrying the largest quantum spin Hall gap anyone has measured, close to 0.8 eV. Graphene has the same lattice and is technically a quantum spin Hall insulator too, but carbon's intrinsic spin-orbit coupling is minuscule. Swap in atoms as heavy as bismuth and the same opposite-mass-per-spin construction opens a gap big enough for the helical edge to matter at room temperature.",
  Jacutingaite:
    'Pt₂HgSe₃ is a genuine mineral, first found in an iron ore body in Minas Gerais, and its monolayer is predicted to realize the Kane-Mele model almost exactly, with a honeycomb lattice gapped by the intrinsic spin-orbit coupling of heavy platinum and mercury. The prediction comes with supporting measurements rather than a direct transport signature, so it sits a step behind Monolayer WTe₂ in how firmly established it is.',
  'Fe₃GeTe₂':
    'The itinerant one among the two-dimensional magnets. The same delocalized band electrons carry both its current and its magnetic moment, unlike the insulating chromium trihalides whose moments sit still on their ions. An isotropic two-dimensional magnet could not order at any finite temperature at all, and this one gets around that with strong uniaxial anisotropy. An ionic gate on flakes three or four layers thick pushes its Curie temperature up to roughly room temperature.',
  'FePS₃':
    'The Ising member of the MPS₃ family. MnPS₃ is Heisenberg-like and NiPS₃ XY-like, while FePS₃ locks its spins hard along one axis, which is exactly the anisotropy a two-dimensional magnet needs before it can order at all. It orders antiferromagnetically near 118 K and keeps doing so down to a single layer, tracked there by a Raman mode that appears along with the order.',
  'Monolayer SnTe':
    "Ferroelectricity surviving all the way to the two-dimensional limit. A film one unit cell thick polarizes in the plane of the sheet rather than across it, and stays polarized up to about 270 K, above the temperature bulk SnTe's own distortion survives to. Its domains can be imaged and switched with the electric field from a scanning tunneling microscope tip.",
  Phosphorene:
    'Black phosphorus thinned to a single sheet, and the odd one out among two-dimensional materials. Its puckered lattice gives neither a Dirac cone like graphene nor an isotropic parabola. Its direct gap climbs from roughly 0.3 eV in the bulk to around 2 eV in one layer, and its carrier masses are strongly anisotropic, light along the armchair direction and heavy along the zigzag one, so which way you send a current through it genuinely matters.',
};

export const TYPE_FALLBACK_BLURBS = {
  metal:
    'An ordinary conductor. Its electrons are well described by a single-particle picture, with no symmetry breaking and no topological protection involved, and its partially filled band can carry a plasmon.',
  insulator:
    'An ordinary gapped band compound whose gap is too wide to practically cross. No carriers go anywhere, and what is left to excite is the lattice itself.',
  semiconductor:
    'An ordinary gapped band compound with a narrow enough gap to dope or thermally excite carriers across, in a single-particle picture with no symmetry breaking or topology involved.',
  metallicMagnet:
    'A magnet that also conducts. Its moments order (ferro- or antiferromagnetically) on the same partially filled band that carries its current, so an ordinary band electron and a free-electron-gas plasmon travel alongside its spin waves, its magnons.',
  insulatingMagnet:
    'A magnet with a gap. Its local moments order (ferro- or antiferromagnetically) through superexchange or a Hubbard-U picture, with no carriers underneath them, so its spin waves, its magnons, are the only excitation it has beyond the lattice itself.',
  quantumSpinLiquid:
    'Frustration is thought to keep its spins from ever ordering, even at zero temperature. It is a candidate for a highly entangled, fractionalized state that would carry spinons and (in a Z2 liquid) visons.',
  kondoHeavyFermion:
    'A conduction electron hybridizes with a local moment and comes out the other side mass-renormalized, as a heavy-fermion quasiparticle, the hallmark of a Kondo lattice.',
  superconductor:
    'Below its critical temperature, electrons pair into Cooper pairs and condense into a single phase-coherent state with zero DC resistance.',
  chernSuperconductor:
    "A superconductor whose pairing is itself topological (vortices or edges of a chiral condensate, or a superconductor-proximitized topological surface), which is what actually hosts a Majorana zero mode. An ordinary s-wave pairing alone doesn't.",
  chernInsulator:
    'Quantized Hall conductance set by a nonzero (integer) Chern number. Whether from real Landau levels in a strong magnetic field or a zero-field anomalous Hall state, both are the same topological invariant, and it counts the chiral edge channels.',
  quantumSpinHall:
    'A gapped bulk (3D) or an engineered quantum-well/monolayer heterostructure (2D) alike, hiding a protected helical boundary state, robust to local perturbations that would kill an ordinary state. One direction of spin travels one way around the edge/surface, the other spin the other way.',
  fractionalChern:
    'Unlike an ordinary Chern insulator, its edge is a fractionalized chiral mode whose quanta are charged anyons with fractional charge and genuine braiding statistics, not free chiral fermions.',
  ferroelectric:
    'Electric dipoles order into a spontaneous, switchable polarization with no magnetic order involved at all. It is the electric analog of a ferromagnet, and its low-energy excitation (a ferron) is the analog of a magnon.',
  multiferroic:
    'Magnetically ordered with an electric polarization coupled to that order. Its spin waves (electromagnons) carry an electric-dipole activity an ordinary magnon never does.',
} satisfies Record<CourseType, string> as Record<MaterialType, string>;

export function materialBlurb(material: { name: string; type: MaterialType }): string {
  return MATERIAL_BLURBS[material.name] ?? TYPE_FALLBACK_BLURBS[material.type];
}

// The Brief versions, what the end-of-battle summary shows while the Settings
// station's Text Length row is on Brief (data/settings.ts's
// STORY_LENGTH_PRESETS). Each keeps the one physics claim its compound stands
// for, with its numbers and its hedges ("predicted", "candidate"), in a bit
// over a third of the words. A blurb under BRIEF_MIN_WORDS words is already
// brief and has no entry, so it reads the same at both lengths. A golem's
// still names the specific order that boss lost. Same keys as MATERIAL_BLURBS
// and TYPE_FALLBACK_BLURBS, so materialBlurbFor below only chooses which
// table to read.
export const MATERIAL_BLURBS_BRIEF: Record<string, string> = {
  Graphene: "Graphene's bands touch linearly at K and K', giving massless Dirac electrons.",
  'Manganese Oxide': "Hubbard repulsion splits MnO's band, opening a Mott gap and locking in antiferromagnetic order.",
  'Nickel Oxide': 'A textbook Mott insulator. On-site repulsion, not a band gap, localizes its electrons.',
  'Sodium Chloride':
    'Table salt, gap near 8.5 eV. Its two ions sit at different energies, so the alternating potential a charge density wave must build is already there.',
  'Lithium Fluoride':
    'The widest gap of any alkali halide, about 14 eV, keeps LiF transparent deep into the ultraviolet. Its filled shells leave nothing to order.',
  'Polycrystalline Silicon Golem':
    'An ordinary semiconductor in grains. Each picked the direction of its lattice on its own, so averaged over the whole body no crystal axis is left.',
  'Polycrystalline Silica Golem':
    "Silica in grains, each a perfect lattice. Bloch's theorem needs the repetition to span the solid. Here it stops at each grain, so the whole body has no crystal momentum.",
  'Polycrystalline Bismuth Telluride Golem':
    "Time reversal protects Bi₂Te₃'s surface state only so far. Past a critical disorder the crystal is a trivial Anderson insulator, every state localized.",
  'Polycrystalline Manganese Bismuth Telluride Golem':
    "MnBi₂Te₄'s magnetic order stands in for an applied field. Enough antisite disorder removes the extended states carrying the Chern number, and the plateau is gone.",
  'Polycrystalline YBCO Golem':
    'Granular YBCO superconducts grain by grain. Josephson weak links still lock it to one phase, a treaty that holds only at small current, low field and deep cold.',
  'Polycrystalline Iron Golem':
    'Polycrystalline iron is still a magnet. What its grains take is the short magnon, which scatters at the boundaries and soon loses its direction.',
  'Polycrystalline Herbertsmithite Golem':
    'Each grain is still a spin liquid, but the one long-range entangled state joining them is gone, and nothing local can tell.',
  'Polycrystalline Ruthenium Trichloride Golem':
    "α-RuCl₃'s Kitaev bonds split a flipped spin into halves that travel apart. Stacking faults confine them again at the first seam.",
  'Twisted CrI₃': 'Twisting two CrI₃ layers is predicted to create moiré spin textures hosting electromagnons.',
  'HgTe/CdTe Quantum Well':
    'Between CdTe barriers, a HgTe layer above about 6.3 nm keeps its inverted bands and opens a gap, with a helical edge state.',
  'Y₂BaNiO₅': 'An S=1 chain with a Haldane gap. Its ground state connects adiabatically to the AKLT state.',
  'Thallium Copper Chloride':
    'Copper spins pair into singlets, leaving a gap and no order. A broken singlet hops on as a triplon.',
  'Strontium Copper Borate':
    'A Shastry-Sutherland magnet. Its exact ground state is a product of singlets, one per copper dimer. A broken one, a triplon, hardly moves.',
  'α-Ruthenium Trichloride':
    'The leading Kitaev candidate, whose bonds could split a flipped spin in two. It orders below about 7 K, until an in-plane field suppresses that.',
  'YbRh₂Si₂': 'A heavy-fermion metal at the Kondo-lattice quantum critical point, where its heavy Fermi liquid breaks down.',
  'Barium Titanate': 'BaTiO₃ is the textbook ferroelectric. Below ~120°C its off-center Ti⁴⁺ gives a switchable polarization.',
  GeTe: 'A ferroelectric semiconductor. Spin-orbit coupling locks its polarization to a Rashba spin texture.',
  Silver: "Silver's half-filled 5s band carries one of the sharpest plasmons of any metal, ideal for plasmonics.",
  HgTe: 'HgTe is a zero-gap semimetal, not yet a topological insulator. Its bands are inverted and touch at one point.',
  Diamond: "Pure diamond's ~5.5 eV gap blocks charge, while its stiff sp³ lattice conducts phonons exceptionally well.",
  'Monolayer Boron Nitride':
    "A clean, atomically flat insulator with a wide gap (~5.9 eV), which is why graphene devices are built on it.",
  'Yttrium Iron Garnet': 'A ferrimagnet with the lowest magnon damping known, so most spin-wave experiments are done in it.',
  'Bismuth Ferrite':
    'The flagship room-temperature multiferroic. Polarization coexists with antiferromagnetic order, and their coupling yields electromagnons seen in experiment.',
  'Hafnium Oxide':
    'Bulk HfO₂ is not ferroelectric, but a thin strained film locks into a switchable polar phase, the CMOS-compatible ferroelectric of real devices.',
  'Lanthanum Decahydride':
    'LaH₁₀ superconducts up to roughly 250-260 K, but only under ~170 GPa, by ordinary phonon-mediated BCS pairing.',
  'Uranium Ditelluride':
    'The leading candidate spin-triplet superconductor, with critical fields far beyond the Pauli limit and topological pairing still an open question.',
  'Cerium Cobalt Indide':
    'Ce 4f moments and conduction electrons hybridize into quasiparticles about a hundred times heavier, which pair into a d-wave superconductor.',
  'Cerium Zirconate Pyrochlore':
    'No magnetic order down to tens of millikelvin, evidence for a U(1) quantum spin ice, with an emergent photon and gapped spinons.',
  'Rhombohedral Pentalayer Graphene/hBN Moiré':
    'Five graphene layers on aligned hBN host a flat topological band that can become a fractional quantum anomalous Hall state at zero field.',
  Tungsten: 'An ordinary band conductor with the highest melting point of any elemental metal.',
  'Europium Oxide':
    "EuO's 4f moments are localized, and their magnetization curve is the textbook test of Weiss mean-field theory.",
  'Manganese Fluoride':
    "MnF₂'s ionic local moments form a nearly Heisenberg antiferromagnet with a weak easy axis, a clean case for two-sublattice mean-field theory.",
  'Potassium Dihydrogen Phosphate':
    'An order-disorder ferroelectric. Protons pick one of two sites in each hydrogen bond, an Ising-like pseudospin.',
  'Titanium Diselenide':
    "Below ~200 K a charge density wave breaks 1T-TiSe₂'s translational symmetry, freezing into a commensurate 2a×2a×2c superlattice and opening a small gap.",
  Bismuthene:
    "Honeycomb bismuth on silicon carbide, with the largest quantum spin Hall gap measured, near 0.8 eV. It is graphene's lattice, built from atoms heavy enough to gap it.",
  Jacutingaite:
    'Pt₂HgSe₃ is a real mineral whose monolayer is predicted to realize the Kane-Mele model, a honeycomb lattice gapped by spin-orbit coupling. Not yet confirmed by transport.',
  'Fe₃GeTe₂':
    'The itinerant two-dimensional magnet. The same band electrons carry its current and its moment. Uniaxial anisotropy lets it order, and gating lifts its Curie point to about room temperature.',
  'FePS₃':
    'The Ising member of the MPS₃ family, with spins locked along one axis, which lets it order antiferromagnetically near 118 K, down to a single layer.',
  'Monolayer SnTe':
    'Ferroelectricity surviving to the two-dimensional limit. A film one unit cell thick polarizes in its own plane, up to about 270 K.',
  Phosphorene:
    'Black phosphorus thinned to one sheet. Its direct gap climbs from roughly 0.3 eV in bulk to around 2 eV, and its carriers are light along armchair, heavy along zigzag.',
};

const TYPE_FALLBACK_BLURBS_BRIEF: Partial<Record<MaterialType, string>> = {
  quantumSpinLiquid: 'A spin-liquid candidate, whose spins are thought never to order.',
  metal: 'An ordinary conductor. Its partially filled band can carry a plasmon.',
  metallicMagnet: 'A magnet that also conducts. Its moments order on the band that carries its current.',
  insulatingMagnet: 'A gapped magnet. Local moments order with no carriers beneath, leaving only magnons and phonons.',
  chernSuperconductor: 'A superconductor whose pairing is itself topological, which hosts a Majorana zero mode.',
  chernInsulator: 'Hall conductance quantized by an integer Chern number and carried by a chiral edge channel.',
  quantumSpinHall: 'A gapped bulk hiding a protected helical boundary state. Opposite spins travel opposite ways around the edge.',
  ferroelectric: 'The electric analog of a ferromagnet. Electric dipoles order into a switchable polarization.',
};

// The blurb the end-of-battle summary shows, picked by the Text Length
// setting. A compound's own Brief entry and its type's Brief fallback are
// looked up the same way the full ones are, each falling back to the full
// text where no Brief sibling exists.
export function materialBlurbFor(material: { name: string; type: MaterialType }, length: StoryLength): string {
  if (length === 'detailed') return materialBlurb(material);
  if (material.name in MATERIAL_BLURBS) return MATERIAL_BLURBS_BRIEF[material.name] ?? MATERIAL_BLURBS[material.name];
  return TYPE_FALLBACK_BLURBS_BRIEF[material.type] ?? TYPE_FALLBACK_BLURBS[material.type];
}

// One epic-narrative-plus-physics blurb per `HYBRID_RECIPES` result
// (`data/materials.ts`), shown in Majorana's fuse panel below the two
// component crystals and the resulting hybrid's own render. A separate
// table from MATERIAL_BLURBS above (not an override of the three hybrid
// results -- Twisted CrI₃, HgTe/CdTe Quantum Well, Rhombohedral Pentalayer
// Graphene/hBN Moiré -- that already have a MATERIAL_BLURBS entry of their
// own) since that table's post-battle/Materialdex wording is deliberately
// dry and hedged (e.g. Twisted CrI₃'s still-theoretical multiferroicity),
// while this one is Majorana's own showman voice -- grounded in the same
// underlying physics fact, just told with more flourish. Twisted CrI₃ keeps
// the "predicted, not yet observed" hedge for the same reason the
// MATERIAL_BLURBS/DESIGN.md entries do; CrI₃/NbSe₂ is grounded by analogy to
// the confirmed NbSe₂/CrBr₃ heterostructure below rather than asserting the
// same result directly, since only NbSe₂/CrBr₃ is the actual observed pair
// (real-world grounding for both -- InAs/Al: the Copenhagen/Delft Majorana
// nanowire platform; Twisted Bilayer Graphene: Cao et al.'s magic-angle
// result; Fe/Pb: Nadj-Perge et al.'s iron chain on lead; NbSe₂/CrBr₃:
// Kezilebieke et al.'s topological heterostructure; HgTe/CdTe: König et
// al.'s original quantum spin Hall well; the graphene/hBN moiré result: the
// 2023-2024 zero-field fractional quantum anomalous Hall experiments -- kept
// out of the player-facing text itself, which stays flavor-plus-physics
// with no years or paper citations).
export const HYBRID_FUSION_LORE: Record<string, string> = {
  'InAs/Al Majorana Wire':
    'Cooper pairs meet spin-orbit coupling. One fermion splits, half at each end of the wire.',
  'Twisted Bilayer Graphene':
    'Twist graphene against its own twin at the magic angle, and flat bands birth superconductivity.',
  'CrI₃/NbSe₂ Topological-SC Heterostructure':
    'A van der Waals magnet layered on a superconductor warps its pairing topological.',
  'Cr-doped (Bi,Sb)₂Te₃':
    'Chromium seeds a topological insulator. Symmetry breaks inside, and one chiral edge remains.',
  'Fe/Pb Majorana Chain':
    'Iron atoms chained on lead braid magnetism into the pairing. Majorana modes wait at the ends.',
  'Twisted CrI₃':
    'Twist two CrI₃ sheets and their spins spiral. A polarization is predicted, not yet confirmed.',
  'Twisted Bilayer MoTe₂':
    'Twist two MoTe₂ sheets until flat bands emerge. Electrons fractionalize into charged anyons.',
  'NbSe₂/CrBr₃ Topological-SC Heterostructure':
    'A superconductor stacked with a ferromagnet warps its pairing into chiral Majorana edges.',
  '1T/1H-TaS₂ Heterostructure':
    'Two TaS₂ phases interfaced. One locks in moments, the other screens them with free electrons.',
  'HgTe/CdTe Quantum Well':
    'A thin inverted layer between ordinary barriers hides a protected edge neither parent had.',
  'Rhombohedral Pentalayer Graphene/hBN Moiré':
    'Five aligned graphene layers grow a flat band that fractures into charged anyons.',
};
