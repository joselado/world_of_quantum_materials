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
    prompt: 'Each of these scales as a power of the magnetic field B. Order them by that power, lowest first.',
    order: [
      'Magnetic length',
      'Energy of the $n = 1$ level of massless Dirac electrons',
      'Cyclotron energy of Schrödinger electrons',
    ],
    why: 'The magnetic length goes as $B^{−1/2}$, since orbits shrink in a stronger field. The Dirac level goes as $B^{1/2}$, and the cyclotron energy is linear in B.',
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

  // ------------------------------------------------------------- session 9
  // |E_b|/Δ = 0, 3/5 = 0.6 and 15/17 = 0.88.
  {
    world: 9,
    prompt: 'A magnetic impurity in a superconductor binds a state at $E_b = Δ(1 − α²)/(1 + α²)$, where α grows with the exchange. Order these cases by $|E_b|$, smallest first.',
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
    why: 'The slope at $θ = 1$ is 2, so the step ends at 0, at 0.8 and at −1.2. The losses are 0, 0.64 and 1.44. A rate above 1 jumps so far over the minimum that the loss ends higher than it started.',
  },
  // L × 2 × D² for the periodic matrix product state and 2^L for the full
  // list: 800, 4000 and 1048576. Open ends or gauge freedom lower the first
  // two by less than a factor of about 2 and do not change the order.
  {
    world: 10,
    prompt: 'Order these descriptions of a spin-1/2 chain by how many numbers they store, fewest first. D is the bond dimension of a matrix product state.',
    order: [
      'Matrix product state, 100 spins, $D = 2$',
      'Matrix product state, 20 spins, $D = 10$',
      'Full list of coefficients, 20 spins',
    ],
    why: 'A matrix product state stores about $2LD²$ numbers for L spins, which gives 800 and 4000. The full list has $2^{20}$ coefficients, about a million, because it doubles with every spin.',
  },
];
