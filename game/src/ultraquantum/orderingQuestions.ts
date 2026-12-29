// The ordering questions of the Ultraquantum edition. The player reads a
// prompt that names one quantity and a direction, and presses the three
// options in that order.
//
// Each question belongs to the course session that teaches its physics, and
// its scope is that session's short notes, as for data/quiz.ts. The three
// values must be strictly ordered under every defensible convention, so any
// condition the order needs is written into the prompt. The comment above each
// question gives the three values that prove the order. Formulas use the
// `$...$` syntax of ui/mathtext.ts.

export interface OrderingQuestion {
  // The course session (1 to 10) that teaches it.
  world: number;
  // Names the quantity that orders the three and the direction.
  prompt: string;
  // The three options in the right order.
  order: [string, string, string];
  // Why this is the order, in two or three short sentences. Read after the
  // answer, right or wrong.
  why: string;
}

export const ORDERING_QUESTIONS: OrderingQuestion[] = [
  // ------------------------------------------------------------- session 1
  // One particle on L sites has L states, a spinless Fock space 2^L and a
  // spinful one 4^L: 100, 2^10 = 1024, 4^10 = 1048576.
  {
    world: 1,
    prompt: 'Each site has one orbital. Order these systems by the dimension of their Hilbert space, smallest first.',
    order: [
      'One spinless electron on 100 sites',
      'Any number of spinless electrons on 10 sites',
      'Any number of spin-1/2 electrons on 10 sites',
    ],
    why: 'One electron on 100 sites has 100 states. Each site doubles the count for spinless electrons, so 10 sites give $2^{10}$ = 1024. With spin a site has four states, so 10 sites give $4^{10}$, about a million.',
  },
  // Steps in time: the guess fixes H_MF, H_MF fixes the filled states, and the
  // filled states fix the new expectation values. Each step needs the output
  // of the one before, so 1, 2, 3 is the only possible order.
  {
    world: 1,
    prompt: 'One pass of the self-consistent mean-field loop starts from guessed expectation values. Order its steps in time, first to last.',
    order: [
      'Build the mean-field Hamiltonian',
      'Diagonalize and fill the lowest states',
      'Compute the new expectation values',
    ],
    why: 'The guess fixes the Hamiltonian, the Hamiltonian fixes the filled states, and the filled states fix the new expectation values. The loop repeats until these no longer change.',
  },
  // Lowest level with hopping −t: −2t on the ring of three, −√2 t on the open
  // chain of three, −t on two sites.
  {
    world: 1,
    prompt: 'One electron hops between first neighbors, with the matrix element $−t$ and $t > 0$. Order these islands by the lowest energy of the electron, lowest first.',
    order: [
      'Closed ring of three sites',
      'Open chain of three sites',
      'Two sites',
    ],
    why: 'The lowest energies are −2t, about −1.41t and −t. With this sign of the hopping, the more neighbors an electron can hop to, the lower its energy. On the ring every site has two neighbors, and at the ends of an open chain a site has only one.',
  },
  // Ways to occupy the levels: 4, C(4,2) = 6 and C(8,2) = 28.
  {
    world: 1,
    prompt: 'Each site has one orbital. Order these systems by the number of many-body states, fewest first.',
    order: [
      'One spinless electron on 4 sites',
      'Two spinless electrons on 4 sites',
      'Two spin-1/2 electrons on 4 sites',
    ],
    why: 'One electron has 4 choices. Two spinless electrons take two different sites out of 4, which gives 6. With spin there are 8 single-particle states, and two out of 8 can be chosen in 28 ways.',
  },
  // One state, two states, and a continuum of directions.
  {
    world: 1,
    prompt: 'Order these mean-field solutions by how many different ground states of the same energy they have in the bulk, fewest first.',
    order: [
      'Insulator that breaks no symmetry',
      'Charge density wave on a chain, with the charge on every second site',
      'Magnet whose moments can point along any direction',
    ],
    why: 'The bulk of this insulator breaks no symmetry and has only one ground state. The charge density wave can sit on the even or on the odd sites, which gives two. A magnet can choose any direction in space, so it has infinitely many.',
  },
  // E = ±√(4t² cos²(ka) + m²), so the gap is 2|m| for any t: 0, 0.4 and 1.
  {
    world: 1,
    prompt: 'Electrons on a long chain feel a potential $+m$ and $−m$ on alternating sites, as the mean field of a charge density wave. The first-neighbor hopping is t. Order these chains by the gap between the two bands, smallest first.',
    order: [
      '$t = 3$ and $m = 0$',
      '$t = 1$ and $m = 0.2$',
      '$t = 0.5$ and $m = 0.5$',
    ],
    why: 'The bands are $±√(4t² cos²(ka) + m²)$, so the gap is $2|m|$ and does not depend on the hopping. This gives 0, 0.4 and 1. Without the order parameter the chain is a metal.',
  },

  // ------------------------------------------------------------- session 2
  // States per area with |E| < ε, per band and spin: Dirac ε²/(4πħ²v²),
  // parabolic mε/(2πħ²), flat the whole band. As ε goes to 0 these scale as
  // ε², ε and a constant.
  {
    world: 2,
    prompt: 'Order these two-dimensional bands by how many states per unit area lie within a very small energy of $E = 0$, fewest first.',
    order: [
      '$E(k) = ħv|k|$',
      '$E(k) = ħ²k²/(2m)$',
      '$E(k) = 0$',
    ],
    why: 'Within a small energy ε of zero, the linear band has a number of states that goes as ε², and the parabolic band as ε. In the flat band every state is there, whatever ε is.',
  },
  // v = (2ta/ħ) sin(ka): 0, 1 and 2 in units of ta/ħ.
  {
    world: 2,
    prompt: 'A chain has the band $E(k) = −2t cos(ka)$ with $t > 0$. Order these momenta by the group velocity, smallest first.',
    order: [
      '$k = π/a$',
      '$k = π/(6a)$',
      '$k = π/(2a)$',
    ],
    why: 'The velocity is the slope of the band divided by ħ, $(2ta/ħ) sin(ka)$. It vanishes at the top of the band, $k = π/a$, has half of its maximum at $π/(6a)$, and is largest at $π/(2a)$.',
  },
  // m* = ħ²/(2ta²), so 1/(ta²): 1/4, 1/2 and 1.
  {
    world: 2,
    prompt: 'A chain has the band $E(k) = −2t cos(ka)$ with $t > 0$. Order these chains by the effective mass at the bottom of the band, lightest first. The units are the same for all.',
    order: [
      '$t = 1$ and $a = 2$',
      '$t = 2$ and $a = 1$',
      '$t = 1$ and $a = 1$',
    ],
    why: 'Close to $k = 0$ the band is a parabola with mass $ħ²/(2ta²)$. A larger hopping makes the electron lighter, and the lattice spacing enters squared, so doubling it counts more than doubling the hopping.',
  },
  // From −3t to 3t, from −4t to 4t, and from −6t to 3t: 6, 8 and 9.
  {
    world: 2,
    prompt: 'Each lattice has one orbital per site and the same first-neighbor hopping of size t. Order them by the energy difference between the lowest and the highest state of all their bands, smallest first.',
    order: [
      'Honeycomb lattice',
      'Square lattice',
      'Triangular lattice',
    ],
    why: 'The honeycomb bands go from −3t to 3t, and the square band from −4t to 4t. The triangular band has one end at 6t in size, but only 3t at the other, since the waves cannot alternate on a triangle. This gives 6t, 8t and 9t.',
  },
  // Sites per unit cell: 1, 2 and 3.
  {
    world: 2,
    prompt: 'Each lattice has one orbital per site, and electrons without spin. Order the lattices by the number of bands, fewest first.',
    order: [
      'Triangular lattice',
      'Honeycomb lattice',
      'Kagome lattice',
    ],
    why: 'There is one band for each orbital in the unit cell. The triangular lattice has one site per cell, the honeycomb lattice has two, which make the Dirac cones, and the kagome lattice has three, and one of them is flat when electrons hop only between first neighbors.',
  },
  // Phase per step 0, π/2, π and E = −2t cos φ: −2t, 0 and 2t.
  {
    world: 2,
    prompt: 'An electron on a closed ring of four sites hops between first neighbors, with the matrix element $−t$ and $t > 0$. Order these eigenstates by energy, lowest first. The numbers are the amplitudes on the four sites, going around the ring, up to a normalization.',
    order: [
      '$(1, 1, 1, 1)$',
      '$(1, i, −1, −i)$',
      '$(1, −1, 1, −1)$',
    ],
    why: 'The phase from one site to the next is 0, π/2 and π. The energy is $−2t cos(φ)$ for a phase φ, which gives −2t, 0 and 2t. The symmetry of the ring gives the states before we diagonalize anything.',
  },

  // ------------------------------------------------------------- session 3
  // E = ±|t + e^(ik)|, so the gap is 2|1 − t|: 0, 1 and 4.
  {
    world: 3,
    prompt: 'An SSH chain has hopping t inside the unit cell and hopping 1 between cells. Order these chains by their bulk gap, smallest first.',
    order: [
      '$t = 1$',
      '$t = 0.5$',
      '$t = 3$',
    ],
    why: 'The bulk gap is $2|1 − t|$, which gives 0, 1 and 4. It closes at $t = 1$, where the chain changes between its trivial and its topological phase.',
  },
  // Bulk-boundary correspondence: 0, |C| = 1 chiral mode, and one mode per
  // spin, which makes a helical pair, 2.
  {
    world: 3,
    prompt: 'Order these insulators by the number of protected modes on one edge, counting both directions of motion, fewest first. The quantum spin Hall state has time-reversal symmetry.',
    order: [
      'Atomic insulator with $C = 0$ for each spin',
      'Chern insulator with $C = 1$ in total',
      'Quantum spin Hall state with $C = ±1$ for the two spins',
    ],
    why: 'The Chern number counts the chiral modes on the edge. The atomic insulator has none and $C = 1$ gives one. In the quantum spin Hall state each spin has one, moving in opposite directions, which makes two.',
  },
  // C = sgn(m) sgn(λ)/2 for each cone: 0, 1/2 and 1 in size.
  {
    world: 3,
    prompt: 'A gapped Dirac cone contributes ½ times the sign of its mass times its chirality to the Chern number. Order these sets of cones by the size of their total, smallest first.',
    order: [
      'Two cones of equal chirality, with masses 1 and −1',
      'One cone alone, with mass −1',
      'Two cones of opposite chirality, with masses 1 and −1',
    ],
    why: 'In the first set the two halves cancel, and one cone gives one half. In the last set the mass and the chirality both change sign, so the halves add to one. This is how the Haldane model becomes a Chern insulator.',
  },
  // The end state falls by a factor t per cell, so its length is 1/ln(1/t):
  // 0.43, 1.44 and 9.5 cells.
  {
    world: 3,
    prompt: 'A long open SSH chain has hopping t inside the unit cell and hopping 1 between cells, and it has a zero mode at each end. Order these chains by how far the zero mode reaches into the bulk, shortest first.',
    order: [
      '$t = 0.1$',
      '$t = 0.5$',
      '$t = 0.9$',
    ],
    why: 'From one unit cell to the next, the size of the amplitude of the end state is multiplied by t. For $t = 0.1$ almost all of it sits at the end. Toward $t = 1$ it spreads over more and more cells, and there the bulk gap closes.',
  },
  // |C1 − C2|: 0, 1 and 2.
  {
    world: 3,
    prompt: 'Two insulators with Chern numbers $C_1$ and $C_2$ touch along a line. Order these pairs by the net number of chiral modes along the line, fewest first. The direction of the modes does not matter.',
    order: [
      '$C_1 = 2$ and $C_2 = 2$',
      '$C_1 = 1$ and $C_2 = 0$',
      '$C_1 = 1$ and $C_2 = −1$',
    ],
    why: 'The net number is the difference of the two Chern numbers, which gives 0, 1 and 2. What counts is the change across the line, so two Chern insulators with the same Chern number need no mode between them.',
  },
  // |Ω(0)| = v²/(2m²) with ħ = 1: 1/18, 1/8 and 1/2 in units of v².
  {
    world: 3,
    prompt: 'A gapped Dirac cone has $H = v(k_x σ_x + k_y σ_y) + m σ_z$. Order these masses by the size of the Berry curvature at $k = 0$, smallest first. The velocity is the same.',
    order: [
      '$m = 3$',
      '$m = −2$',
      '$m = 1$',
    ],
    why: 'At the center of the cone the size of the Berry curvature is $v²/(2m²)$. A small gap concentrates it close to $k = 0$, and its integral over the plane keeps the same size. The sign of the mass only changes the sign of the curvature.',
  },

  // ------------------------------------------------------------- session 4
  // R_xy = h/(νe²) with ν = 2, 1, 1/3: 1/2, 1 and 3 in units of h/e².
  {
    world: 4,
    prompt: 'Order these states of a spin-polarized electron gas in a semiconductor by the size of their Hall resistance, smallest first.',
    order: [
      'Two filled Landau levels',
      'One filled Landau level',
      'Laughlin state at $ν = 1/3$',
    ],
    why: 'The Hall resistance is $h/(νe²)$, so a smaller filling gives a larger resistance. For ν equal to 2, 1 and 1/3 it is 1/2, 1 and 3 in units of $h/e²$.',
  },
  // l_B = √(ħ/(eB)), E_1 = v_F √(2eħB), ħω_c = ħeB/m: powers −1/2, 1/2, 1.
  {
    world: 4,
    prompt: 'Each of these scales as a power of the magnetic field B. Order them by that power, with its sign, lowest first.',
    order: [
      'Magnetic length',
      'Energy of the $n = 1$ level of massless Dirac electrons',
      'Cyclotron energy of Schrödinger electrons',
    ],
    why: 'The magnetic length goes as $B^{−1/2}$, since orbits shrink in a stronger field. The Dirac level goes as $B^{1/2}$, and the cyclotron energy is linear in B.',
  },
  // E ∝ √(nB): √2, √3 and √4.
  {
    world: 4,
    prompt: 'Massless Dirac electrons are in a magnetic field, with the same velocity in all cases. Order these Landau levels by their energy above the Dirac point, lowest first.',
    order: [
      'Level $n = 2$ at 1 T',
      'Level $n = 1$ at 3 T',
      'Level $n = 4$ at 1 T',
    ],
    why: 'The energy of Dirac electrons goes as $√(nB)$, so only the product of n and B counts. This product is 2, 3 and 4 here. For Schrödinger electrons the levels would be equally spaced in n.',
  },
  // e/5, e/3 and e.
  {
    world: 4,
    prompt: 'Order these excitations by the size of their electric charge, smallest first.',
    order: [
      'Quasihole of the Laughlin state at $ν = 1/5$',
      'Quasihole of the Laughlin state at $ν = 1/3$',
      'Missing electron in a filled Landau level',
    ],
    why: 'A quasihole of the Laughlin state at $ν = 1/m$ has charge e/m, so it is e/5 and e/3. In a filled level nothing is fractional, and a missing electron has the full charge e.',
  },
  // BA in T µm², one state per h/e: 4, 6 and 9.
  {
    world: 4,
    prompt: 'Order these samples by the number of states in one Landau level, for electrons of one spin in the same material, fewest first.',
    order: [
      'Field of 4 T and area of 1 µm²',
      'Field of 2 T and area of 3 µm²',
      'Field of 1 T and area of 9 µm²',
    ],
    why: 'A Landau level has one state for each flux quantum h/e through the sample. The flux is the field times the area, which is 4, 6 and 9 T µm² here.',
  },
  // 0, π/3 and π.
  {
    world: 4,
    prompt: 'Two identical particles are exchanged once, far from all others. Order the particles by the size of the statistical phase that the wave function gets, taken between −π and π, smallest first.',
    order: [
      'Bosons',
      'Quasiholes of the Laughlin state at $ν = 1/3$',
      'Electrons',
    ],
    why: 'Bosons get no phase, and electrons get a phase of size π, which is the minus sign of fermions. The quasiholes are anyons and get π/3, which is between the two.',
  },

  // ------------------------------------------------------------- session 5
  // Zeros of |Δ| on the circle. |k_x + i k_y| = k_F has none, k_x = 0 gives 2,
  // k_x = ±k_y gives 4.
  {
    world: 5,
    prompt: 'A two-dimensional superconductor has a circular Fermi surface around $k = 0$. Order these pairings by the number of gap nodes on it, fewest first.',
    order: [
      '$Δ(k) ∝ k_x + i k_y$',
      '$Δ(k) ∝ k_x$',
      '$Δ(k) ∝ k_x² − k_y²$',
    ],
    why: 'The size of $k_x + i k_y$ is the same all around the circle, so there is no node. The factor $k_x$ vanishes at two points, and $k_x² − k_y²$ at the four points on the diagonals.',
  },
  // E = √(ε² + |Δ|²): √8 = 2.83, 5 and 6. The wrong sum ε + |Δ| would give
  // 4, 7 and 6, which swaps the last two.
  {
    world: 5,
    prompt: 'An electron has energy ε from the Fermi level and feels a pairing Δ, both in meV. Order these cases by the positive quasiparticle energy, lowest first.',
    order: [
      '$ε = 2$ and $|Δ| = 2$',
      '$ε = 3$ and $|Δ| = 4$',
      '$ε = 6$ and $|Δ| = 0$',
    ],
    why: 'The quasiparticle energy is $√(ε² + |Δ|²)$, which gives about 2.8, 5 and 6 meV. The two energies add as the two short sides of a right triangle, so 3 and 4 give 5.',
  },
  // min E = |2t − |μ|| for Δ = t: 0, t and 3t.
  {
    world: 5,
    prompt: 'A long Kitaev chain has $ε(k) = −2t cos(k) − μ$ and $|Δ(k)| = 2t |sin(k)|$. Order these chains by the lowest quasiparticle energy in the bulk, smallest first.',
    order: [
      '$μ = 2t$',
      '$μ = t$',
      '$μ = 5t$',
    ],
    why: 'The energy is $√(ε² + |Δ|²)$. It is lowest where the pairing vanishes, at $k = 0$ or $k = π$, and there it is $|2t − |μ||$ in size. This gives 0, t and 3t. A large gap alone does not make the chain topological, since at $μ = 5t$ it is trivial.',
  },
  // 2^(N/2) for N Majoranas: 1, 2 and 4.
  {
    world: 5,
    prompt: 'Order these long Kitaev chains with open ends by the number of ground states, fewest first. The phase of the pairing is fixed. Count the states with an even and an odd number of electrons.',
    order: [
      'One chain in the trivial phase',
      'One chain in the topological phase',
      'Two separate chains in the topological phase',
    ],
    why: 'A topological chain has a Majorana at each end. The two together make one fermion level at zero energy, empty or filled, which gives two states. Two chains give two times two, and the trivial chain has only one ground state.',
  },
  // States per area with energy below ε as ε goes to 0: none, ε² and ε.
  {
    world: 5,
    prompt: 'Three two-dimensional materials have the same circular Fermi surface in the normal state. Order them by how many excited states per area of the bulk lie within a very small energy above the ground state, fewest first.',
    order: [
      'Superconductor with $Δ(k) ∝ k_x + i k_y$',
      'Superconductor with $Δ(k) ∝ k_x² − k_y²$',
      'Metal without pairing',
    ],
    why: 'The size of $k_x + i k_y$ is the same all around the circle, so there is a full gap and no state at low energy in the bulk. With four nodes there are a few states close to the nodes. In the metal every point of the Fermi surface has them.',
  },
  // |cos 2θ| at 45°, 30° and 0°: 0, 1/2 and 1.
  {
    world: 5,
    prompt: 'A superconductor has a circular Fermi surface around $k = 0$ and pairing $Δ(k) ∝ k_x² − k_y²$. Order these directions by the size of the gap on the Fermi surface, smallest first.',
    order: [
      '45° from the $k_x$ axis',
      '30° from the $k_x$ axis',
      'Along the $k_x$ axis',
    ],
    why: 'On the circle the pairing goes as cos(2θ), where θ is the angle from the $k_x$ axis. This gives 0, 1/2 and 1. The gap vanishes on the diagonals, and these are the nodes.',
  },

  // ------------------------------------------------------------- session 6
  // Sum of S_i · S_j over the three bonds, in units of JS²: −3/2, −1 and 3.
  {
    world: 6,
    prompt: 'Three classical spins sit on a triangle, and each pair has the same antiferromagnetic Heisenberg coupling. Order these states by energy, lowest first.',
    order: [
      'Three spins at 120° from each other',
      'Two spins up and one spin down',
      'Three spins up',
    ],
    why: 'The energy is the sum of $J S_i·S_j$ over the three bonds. In units of $JS²$ it is −3/2 for the 120° state, −1 with one spin down, and 3 with all spins up. Three antiparallel bonds would give −3, but on a triangle this is impossible.',
  },
  // z = 4 and γ = (cos k_x + cos k_y)/2. AFM |J|Sz√(1 − γ²) with γ = −1 and
  // γ = 0, FM |J|Sz(1 − γ) with γ = −1: 0, 4 and 8 in units of |J|S.
  {
    world: 6,
    prompt: 'A ferromagnet and an antiferromagnet on the square lattice have the same spin and the same size of the first-neighbor Heisenberg exchange. The lattice spacing is 1. Order these magnons by linear spin-wave energy, lowest first.',
    order: [
      'Antiferromagnet at $k = (π, π)$',
      'Antiferromagnet at $k = (π/2, π/2)$',
      'Ferromagnet at $k = (π, π)$',
    ],
    why: 'In the antiferromagnet $(π, π)$ is the wavevector of the order itself, so the magnon there is a Goldstone mode with zero energy, and at $(π/2, π/2)$ it is at the top of its band, $4|J|S$. In the ferromagnet the magnon at $(π, π)$ is at the top of its band, $8|J|S$.',
  },
  // J = 4t²/U: 0.1, 0.2 and 0.4.
  {
    world: 6,
    prompt: 'A Hubbard model at half filling has hopping t and a much larger repulsion U. Order these cases by the antiferromagnetic exchange between first neighbors, weakest first.',
    order: [
      '$t = 1$ and $U = 40$',
      '$t = 1$ and $U = 20$',
      '$t = 2$ and $U = 40$',
    ],
    why: 'The exchange is $J = 4t²/U$, which gives 0.1, 0.2 and 0.4. It comes from a virtual hop to the neighbor and back, so the hopping enters twice. Doubling t then counts more than halving U.',
  },
  // Powers of k at small k: k², k and a constant gap.
  {
    world: 6,
    prompt: 'Three magnets have first-neighbor Heisenberg exchange and long-range order. Order them by the energy of the lowest magnon at a very small wavevector k, not zero, lowest first.',
    order: [
      'Ferromagnet with no anisotropy',
      'Antiferromagnet with no anisotropy',
      'Ferromagnet with an easy axis',
    ],
    why: 'At small k the magnon energy goes as k² in the ferromagnet and as k in the antiferromagnet, so the first is lower. With an easy axis it costs energy to turn even all the spins together, so there is a gap.',
  },
  // The classical angle is arctan(|D|/|J|): 0, 45° and 90°.
  {
    world: 6,
    prompt: 'Classical spins on a chain lie in the xy plane. First neighbors have a ferromagnetic exchange of size J and a Dzyaloshinskii-Moriya coupling of size D along z. Order these chains by the angle between neighboring spins in the ground state, smallest first.',
    order: [
      '$J = 1$ and $D = 0$',
      '$J = 1$ and $D = 1$',
      '$J = 0$ and $D = 1$',
    ],
    why: 'The exchange wants parallel spins and the Dzyaloshinskii-Moriya coupling wants them at 90°. The angle has tangent D/J, which gives 0, 45° and 90°. With any D that is not zero the ground state is a spiral.',
  },
  // Splitting U m: 0.8, 1 and 1.6.
  {
    world: 6,
    prompt: 'In mean-field theory the Hubbard repulsion U and the magnetization m, the difference of the up and down occupations per site, split the two spin bands. Order these ferromagnets by their exchange splitting, smallest first.',
    order: [
      '$U = 8$ and $m = 0.1$',
      '$U = 2$ and $m = 0.5$',
      '$U = 4$ and $m = 0.4$',
    ],
    why: 'The exchange splitting is U times m, which gives 0.8, 1 and 1.6. A strong repulsion splits the bands only if there is a magnetization, and this is why both are found together in a self-consistent loop.',
  },

  // ------------------------------------------------------------- session 7
  // The first is the product |↑⟩(|↑⟩ + |↓⟩)/√2. Schmidt weights (1, 0),
  // (0.9, 0.1) and (0.5, 0.5) give S = 0, 0.325 and ln 2 = 0.693.
  {
    world: 7,
    prompt: 'Order these states of two spins by the entanglement entropy between the spins, smallest first.',
    order: [
      '$(|↑↑⟩ + |↑↓⟩)/√2$',
      '$(3|↑↓⟩ − |↓↑⟩)/√(10)$',
      '$(|↑↓⟩ − |↓↑⟩)/√2$',
    ],
    why: 'The first state is a product, with the first spin up and the second in a superposition, so its entropy is zero. In the second the two terms have weights 0.9 and 0.1, which gives about 0.33. In the singlet they are equal, which gives the maximum, ln 2.',
  },
  // Area law in 1D is a constant, in 2D it is the boundary ℓ, and a random
  // state has a volume law ℓ²: powers 0, 1 and 2.
  {
    world: 7,
    prompt: 'A block of linear size ℓ sits in a much larger spin system with short-range couplings. Order these states by how fast its entanglement entropy grows at large ℓ, slowest first.',
    order: [
      'Typical gapped ground state in one dimension',
      'Typical gapped ground state in two dimensions',
      'Random many-body state in two dimensions',
    ],
    why: 'With a gap, mainly the spins near the boundary are entangled with the outside. In one dimension the boundary is two points, so the entropy saturates, and in two dimensions it grows as ℓ. In a random state it grows with the number of spins in the block, as ℓ².',
  },
  // L × 2 × D² for the periodic matrix product state and 2^L for the full
  // list: 800, 4000 and 1048576. Open ends or gauge freedom lower the first
  // two by less than a factor of about 2 and do not change the order.
  {
    world: 7,
    prompt: 'Order these descriptions of a spin-1/2 chain by how many numbers they store, fewest first. D is the bond dimension of a matrix product state.',
    order: [
      'Matrix product state, 100 spins, $D = 2$',
      'Matrix product state, 20 spins, $D = 10$',
      'Full list of coefficients, 20 spins',
    ],
    why: 'A matrix product state stores about $2LD²$ numbers for L spins, which gives 800 and 4000. The full list has $2^{20}$ coefficients, about a million, because it doubles with every spin.',
  },
  // ln D and ln 2³: 0, ln 4 and ln 8.
  {
    world: 7,
    prompt: 'Order these by the largest entanglement entropy that they allow across the middle of an open chain of six spins 1/2, smallest first. D is the bond dimension of a matrix product state.',
    order: [
      'Matrix product states with $D = 1$',
      'Matrix product states with $D = 4$',
      'All states of the six spins',
    ],
    why: 'A matrix product state has at most an entropy ln(D) across a bond, so $D = 1$ gives zero, a product state, and $D = 4$ gives ln(4). Half of the chain has three spins and eight states, so in general the limit is ln(8).',
  },
  // Number of singlets cut times ln 2: 0, ln 2 and 2 ln 2.
  {
    world: 7,
    prompt: 'In a dimerized chain every spin 1/2 is in a singlet with one neighbor. Order these blocks by the entanglement entropy with the rest of the chain, smallest first.',
    order: [
      'Block that cuts no singlet',
      'Block that cuts one singlet at one end',
      'Block that cuts one singlet at each end',
    ],
    why: 'Each singlet that is cut adds ln(2), and a singlet that is fully inside or outside adds nothing. This gives 0, ln(2) and 2 ln(2). The length of the block does not matter, which is the area law in one dimension.',
  },
  // Constant, logarithm of ℓ and linear in ℓ.
  {
    world: 7,
    prompt: 'A block of ℓ neighboring spins sits in a much longer chain with short-range couplings. Order these states by how fast the entanglement entropy of the block grows at large ℓ, slowest first.',
    order: [
      'Ground state of a chain with a gap',
      'Ground state of a critical chain',
      'Random state of the whole chain',
    ],
    why: 'With a gap the entropy stops growing. In a critical chain, as in the gapless Heisenberg chain of spins 1/2, it grows as the logarithm of ℓ. In a random state it grows as ℓ, so no matrix product state of small bond dimension can hold it.',
  },

  // ------------------------------------------------------------- session 8
  // ⟨S₁·S₂⟩ = −3/4 for the singlet, −1/4 for the product state (only S^z S^z
  // contributes) and +1/4 for the triplet state.
  {
    world: 8,
    prompt: 'Two spins 1/2 have the Hamiltonian $H = J S₁·S₂$ with $J > 0$. Order these states by their average energy, lowest first.',
    order: [
      '$(|↑↓⟩ − |↓↑⟩)/√2$',
      '$|↑↓⟩$',
      '$|↑↑⟩$',
    ],
    why: 'The average energies are $−3J/4$, $−J/4$ and $J/4$. In the singlet the spins are opposite along x, y and z, and each direction gives $−J/4$. In $|↑↓⟩$ they are opposite only along z, and in $|↑↑⟩$ they are parallel along z, which costs energy.',
  },
  // Spin 0 (the chargon has only the charge), 1/2 and 1.
  {
    world: 8,
    prompt: 'Order these emergent quasiparticles by their spin quantum number S, smallest first.',
    order: [
      'Chargon',
      'Spinon',
      'Magnon',
    ],
    why: 'A chargon carries the charge of the electron and no spin, and a spinon carries its spin 1/2 and no charge. A magnon is one spin flip, which changes the spin by 1.',
  },
  // One singlet, 2² spin states and 2⁴ fermion states: 1, 4 and 16.
  {
    world: 8,
    prompt: 'Take two spins 1/2 on two sites. In the parton construction each site has an up and a down fermion level. Order these sets by how many independent states they have, fewest first.',
    order: [
      'States of the two spins with total spin 0',
      'All states of the two spins',
      'All states of the fermions, before the constraint',
    ],
    why: 'Two spins have four states, and only the singlet has total spin 0. Each site has two fermion levels, so it can be empty, spin up, spin down or doubly occupied. These are four states for each site and 16 for two sites. The constraint of one fermion per site brings them back to 4.',
  },
  // Dimer coverings with first-neighbor singlets: 1, 2 and 3.
  {
    world: 8,
    prompt: 'In a short-range valence bond state each spin makes a singlet with one first neighbor. Order these clusters by the number of ways to cover them with such singlets, fewest first.',
    order: [
      'Two neighboring sites',
      'Square of four sites',
      'Ladder of two rows with three sites each',
    ],
    why: 'Two sites have one singlet. On the square the two singlets are both horizontal or both vertical. The ladder has three ways. The resonating valence bond state is a superposition of all these coverings, and their number grows very fast with the size.',
  },
  // Spin gap 0, J = 1 and J = 2.
  {
    world: 8,
    prompt: 'All couplings are antiferromagnetic Heisenberg, $J S_i·S_j$, between spins 1/2. Order these systems by the energy of the lowest excitation above the ground state, smallest first.',
    order: [
      'Infinite chain with $J = 1$ on every bond',
      'Separate pairs of spins with $J = 1$',
      'Separate pairs of spins with $J = 2$',
    ],
    why: 'In a pair the triplet lies at energy J above the singlet, which gives 1 and 2. The uniform chain of spins 1/2 has no gap, and its excitations are spinons.',
  },
  // States per area with energy below ε as ε goes to 0: none, ε² and ε.
  {
    world: 8,
    prompt: 'Order these two-dimensional quantum spin liquids by how many spinon states per area lie within a very small energy of the Fermi level of the spinons, fewest first.',
    order: [
      'Gapped spinons',
      'Dirac spinons',
      'Spinons with a Fermi surface',
    ],
    why: 'With a gap there are no states close to the Fermi level. Dirac spinons have only a few, close to points, and their number goes as the square of the energy. A spinon Fermi surface has a whole line of them, as in a metal, although the material is an insulator.',
  },

  // ------------------------------------------------------------- session 9
  // |E_b|/Δ = 0, 3/5 = 0.6 and 15/17 = 0.88.
  {
    world: 9,
    prompt: 'A magnetic impurity in a superconductor with gap Δ binds a state at $E_b = Δ(1 − α²)/(1 + α²)$, where α grows with the exchange. The gap is the same for all. Order these cases by $|E_b|$, smallest first.',
    order: [
      '$α = 1$',
      '$α = 2$',
      '$α = 1/4$',
    ],
    why: 'In units of the gap Δ the energies are 0, −0.6 and about 0.88, so the sizes are 0, 0.6 and 0.88. The bound state starts at the gap edge Δ for weak exchange, crosses zero at $α = 1$, and goes toward $−Δ$ for strong exchange.',
  },
  // 100 × 0.01² = 0.01, then 0.5² + 100 × 0.005² = 0.2525, then
  // 2 × 0.5² = 0.5.
  {
    world: 9,
    prompt: 'A state has probability $|ψ_i|²$ on site i. Order these states by the inverse participation ratio, the sum of $|ψ_i|^4$ over all sites, smallest first.',
    order: [
      'Equal probability on 100 sites, zero elsewhere',
      'Half of the probability on one site, half spread evenly over 100 others',
      'Equal probability on two sites, zero elsewhere',
    ],
    why: 'The sum is 1/100 for the first state and 1/2 for the last. In the second, the one site gives 1/4 and the 100 others add almost nothing. The more a state is concentrated on few sites, the larger the ratio is.',
  },
  // χ₀/(1 − Uχ₀): 2, 4 and 10.
  {
    world: 9,
    prompt: 'In the random phase approximation the spin response of a metal is $χ = χ_0/(1 − Uχ_0)$. Order these metals by their spin response, smallest first. The units are the same for all.',
    order: [
      '$χ_0 = 2$ and $U = 0$',
      '$χ_0 = 1$ and $U = 0.75$',
      '$χ_0 = 2$ and $U = 0.4$',
    ],
    why: 'The response is 2, 4 and 10. The repulsion makes the denominator small and the response large. When $Uχ_0$ reaches 1 it diverges, which is the Stoner instability, and the metal becomes a magnet.',
  },
  // k_F ∝ √(mE_F) = 3, 2 and 1, and the wavelength is π/k_F.
  {
    world: 9,
    prompt: 'An impurity in a free-electron metal makes Friedel oscillations. Order these metals by the wavelength of the oscillations, shortest first. The mass m and the Fermi energy $E_F$ are in the same units for all.',
    order: [
      '$m = 9$ and $E_F = 1$',
      '$m = 1$ and $E_F = 4$',
      '$m = 1$ and $E_F = 1$',
    ],
    why: 'The oscillations have wavevector $2k_F$, so their wavelength is $π/k_F$. The Fermi wavevector goes as $√(m E_F)$, which gives 3, 2 and 1. A larger Fermi surface makes finer ripples.',
  },
  // The length falls with W and is infinite at W = 0.
  {
    world: 9,
    prompt: 'A long chain has hopping $t = 1$ and random site energies between $−W/2$ and $W/2$. Order these chains by the localization length at the center of the band, shortest first.',
    order: [
      '$W = 2$',
      '$W = 1$',
      '$W = 0$',
    ],
    why: 'In one dimension any disorder localizes the states. The localization length is shorter for stronger disorder, and at weak disorder it goes as $1/W²$. Without disorder the states extend over the whole chain, so the length is infinite.',
  },
  // V/ΔE: 0.1, 0.25 and 0.5.
  {
    world: 9,
    prompt: 'A weak perturbation couples the ground state to one excited state, with matrix element V and energy difference E. Order these cases by the size of the amplitude of the excited state that is mixed in, at first order and without its sign, smallest first.',
    order: [
      '$V = 1$ and $E = 10$',
      '$V = 2$ and $E = 8$',
      '$V = 1$ and $E = 2$',
    ],
    why: 'At first order the size of the amplitude is V divided by E, which gives 0.1, 0.25 and 0.5. States close in energy respond most, and this is why a gap makes a material rigid against a weak perturbation.',
  },

  // ------------------------------------------------------------ session 10
  // One step with rate r gives θ = 1 − 2r and the loss (1 − 2r)²: 0, 0.64, 1.44.
  // The largest rate overshoots the minimum and ends higher than it started.
  {
    world: 10,
    prompt: 'Gradient descent on the loss $L = θ²$ starts at $θ = 1$. One step changes θ by minus the learning rate times $dL/dθ$. Order these rates by the loss after one step, smallest first.',
    order: [
      'Learning rate 0.5',
      'Learning rate 0.1',
      'Learning rate 1.1',
    ],
    why: 'The slope at $θ = 1$ is 2, so the step ends at 0, at 0.8 and at −1.2. The losses are 0, 0.64 and 1.44. For this loss, a rate above 1 jumps so far over the minimum that the loss ends higher than it started.',
  },
  // (n + 1)m + (m + 1) parameters: 121, 241 and 441.
  {
    world: 10,
    prompt: 'A fully connected network has one hidden layer and one output. Each connection has a weight, and each hidden neuron and the output have a bias. Order these networks by the number of parameters, fewest first.',
    order: [
      '10 inputs and 10 hidden neurons',
      '10 inputs and 20 hidden neurons',
      '20 inputs and 20 hidden neurons',
    ],
    why: 'The number of weights between two layers is the product of the sizes of the layers. With the biases this gives 121, 241 and 441. For large layers, doubling both the inputs and the hidden neurons makes about four times as many parameters.',
  },
  // wx + b = −1, 1 and 3, so the outputs are 0, 1 and 3.
  {
    world: 10,
    prompt: 'A neuron gives $f(wx + b)$, where f(z) is z for positive z and zero otherwise. The input is $x = 1$. Order these neurons by their output, smallest first.',
    order: [
      '$w = −3$ and $b = 2$',
      '$w = 3$ and $b = −2$',
      '$w = 2$ and $b = 1$',
    ],
    why: 'The sums $wx + b$ are −1, 1 and 3. The function cuts the negative one to zero, so the outputs are 0, 1 and 3. This cut is what makes the network able to learn more than straight lines.',
  },
  // 2³ outcomes, 3³ settings and 4³ − 1 parameters: 8, 27 and 63.
  {
    world: 10,
    prompt: 'We want to reconstruct an unknown state of three spins 1/2, and we have many copies of it. In each run we choose one axis, x, y or z, for each spin and measure all three spins. Order these numbers, smallest first.',
    order: [
      'Possible outcomes of one run, once the axes are chosen',
      'Different ways to choose the axes of the three spins',
      'Independent real numbers in a general density matrix',
    ],
    why: 'Each spin gives two outcomes, so one run has 8. There are three axes for each spin, which gives 27 choices, and a general density matrix has 63 independent real numbers. All three grow exponentially with the number of spins. A network can describe many states of interest with far fewer numbers.',
  },
  // N + M + NM for the network and 2^20 for the list: 230, 440 and 1048576.
  {
    world: 10,
    prompt: 'Order these descriptions of a state of 20 spins 1/2 by how many numbers they store, fewest first. The restricted Boltzmann machine has a weight for each pair of a spin and a hidden unit, and a bias for each spin and each hidden unit.',
    order: [
      'Restricted Boltzmann machine with 10 hidden units',
      'Restricted Boltzmann machine with 20 hidden units',
      'List of all the coefficients of the state',
    ],
    why: 'The two machines store 230 and 440 numbers, and the list has $2^{20}$ coefficients, about a million. The network computes a coefficient when we need it and does not store all of them.',
  },
  // One coupling, 19 bonds and 20·19/2 pairs: 1, 19 and 190.
  {
    world: 10,
    prompt: 'We learn the Heisenberg couplings of an open chain of 20 spins from its measured correlations. Order these models by the number of unknown couplings, fewest first.',
    order: [
      'The same coupling on every first-neighbor bond',
      'A different coupling on each first-neighbor bond',
      'A different coupling for each pair of spins',
    ],
    why: 'The first model has one unknown, the second one for each of the 19 bonds, and the third one for each of the 190 pairs. Locality keeps the number of unknowns small, and this makes the Hamiltonian easier to learn from measurements.',
  },
];
