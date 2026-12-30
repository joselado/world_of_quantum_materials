# Quasiparticles & moves

Every move is named after a real quasiparticle or excitation, never a generic
"attack type." A crystal can only ever learn moves its own physics actually
supports. A plain band insulator has no magnetic order, so it never gets a
magnon move. Move power climbs with how exotic the underlying physics is. An
ordinary lattice vibration sits at the bottom, a topological or non-Abelian
excitation at the top.

<img src="../screenshots/docs-quasiparticles-movemenu.png" width="300" alt="The in-battle move menu, paged between ordinary attacks and other move kinds">

## Ordinary moves

<!-- GENERATED:MOVES_TABLE START -->
| Move | Quasiparticle | Power | Crystal types that can use it |
| --- | --- | --- | --- |
| Phonon Beam | Phonon | 6 | Every type |
| Electron Pulse | Electron | 7 | Chern Insulator, Chern Superconductor, Fractional Chern Insulator, Kondo Heavy Fermion, Metal, Metallic Magnet, Quantum Spin Hall Insulator, Semiconductor, Superconductor |
| Magnon Wave | Magnon | 8 | Insulating Magnet, Metallic Magnet, Multiferroic |
| Plasmon Resonance | Plasmon | 8 | Metal, Metallic Magnet |
| Ferron Switch | Ferron | 8 | Ferroelectric, Multiferroic |
| Triplon Surge | Triplon | 9 | Quantum Spin Liquid |
| Electromagnon Drive | Electromagnon | 9 | Multiferroic |
| Spinon Swap | Spinon | 10 | Kondo Heavy Fermion, Quantum Spin Liquid |
| Chiral Current | Chiral | 10 | Chern Insulator, Chern Superconductor |
| Helical Lock | Helical | 10 | Quantum Spin Hall Insulator |
| Higgs Oscillation | Higgs | 10 | Chern Superconductor, Superconductor |
| Heavy Fermion Drag | Heavy Fermion | 10 | Kondo Heavy Fermion |
| Vison Loop | Vison | 10 | Quantum Spin Liquid |
| Anyon Braid | Anyon | 11 | Fractional Chern Insulator |
| Majorana Split | Majorana | 11 | Chern Superconductor |
<!-- GENERATED:MOVES_TABLE END -->

## Which crystal types can host which quasiparticles

This is the game's only type-interaction rule. If the defender's own type
cannot host the attacking move's quasiparticle at all, the hit lands at
**double damage**. That is the whole rule, with no separate strong/weak chart
on top of it.

<!-- GENERATED:COMPATIBILITY_TABLE START -->
| Crystal type | Quasiparticles it can host |
| --- | --- |
| Chern Insulator | Chiral, Electron, Phonon |
| Chern Superconductor | Chiral, Electron, Higgs, Majorana, Phonon |
| Ferroelectric | Ferron, Phonon |
| Fractional Chern Insulator | Anyon, Electron, Phonon |
| Insulating Magnet | Magnon, Phonon |
| Insulator | Phonon |
| Kondo Heavy Fermion | Electron, Heavy Fermion, Phonon, Spinon |
| Metal | Electron, Phonon, Plasmon |
| Metallic Magnet | Electron, Magnon, Phonon, Plasmon |
| Multiferroic | Electromagnon, Ferron, Magnon, Phonon |
| Quantum Spin Hall Insulator | Electron, Helical, Phonon |
| Quantum Spin Liquid | Phonon, Spinon, Triplon, Vison |
| Semiconductor | Electron, Phonon |
| Superconductor | Electron, Higgs, Phonon |
<!-- GENERATED:COMPATIBILITY_TABLE END -->

World 1 goes easy on you while you are starting out. As long as your Energy,
Momentum and Lifetime are all still below 5, every opponent there, the wild
crystals and the world's rival alike, attacks only with Phonon Beam. Every
crystal type hosts phonons, so nothing World 1 throws at you can land at double
damage, which makes it a safe place to learn the rule before it starts cutting
both ways. Once any one of your three stats reaches 5, World 1 fights with its
full moveset too, and from World 2 on opponents always do.

## Watching your own moves

The Lab's Moves station lists everything you can currently swing and plays it
for you. Pick a move and its real battle effect loops on a small stage, at
whatever level you carry it at, over a line saying which quasiparticle it
throws and how hard it lands, and a short piece on what that quasiparticle
actually is in physics (a couple of lines on the Brief Text Length setting, the
full paragraph on Detailed). Kondo's screening cloud is shown the way it is
actually used, rising on your own crystal rather than thrown at anyone.

<img src="../screenshots/docs-quasiparticles-moves.png" width="300" alt="The Lab's Moves station, an Ultimate meteor playing on its stage beside what the move carries and what a phonon is">

## Landau's Analytic moves

Landau (World 4) teaches two moves, a lance and an eruption, that are not in
the table above, since they are quiz-gated. Using either one asks a
physics-equation question first. Answer right and it hits for double damage,
answer wrong and the damage is halved.

Landau's panel also lets you tune each move to any quasiparticle that your
*current* form can host, the choice that an ordinary move has already made for
you. Each move's name always reads "<quasiparticle> Lance"/"<quasiparticle>
Eruption," defaulting to Phonon Lance/Phonon Eruption until tuned, so they are
always usable. See [Guardians](guardians.md#landaus-formulas) for how the
tuning works.

## Skłodowska-Curie's Ultimate moves

Skłodowska-Curie (World 10) teaches two more moves outside the table above, a
meteor and a nova. Each is far more powerful than any ordinary move (power 100,
ten times an Analytic move's) and gated to match. Landing one takes three
physics questions in a row, all correct, drawn from a broad pool spanning the
whole course rather than one world's topic. Miss even one question and the move
does no damage, and the swing is still spent.

Like Landau's Analytic moves, each one can be tuned to any quasiparticle that
your *current* form can host, and always reads "<quasiparticle>
Meteor"/"<quasiparticle> Nova." Tuning is not a flat purchase here, though.
Each quasiparticle costs 1000 qumatessence to unlock per move, the first time
you pick it. After that, retuning back to it is free forever. See
[Guardians](guardians.md#skłodowska-curies-experiments) for how the panel and
its prices work.

## Kondo's clouds

Kondo's five moves sit outside the roster above entirely, since they are clouds
that you raise around yourself, not attacks. They deal no damage and never
trigger the quasiparticle-mismatch rule, so there is no compatibility list to
check. A cloud works from the moment you cast it and for three more rounds,
until your last swing in the third. Three of them are screening clouds, one for
spin, one for charge, and one for the order parameter of a broken symmetry. An
incoming attack lands for half damage if the cloud can couple to its
quasiparticle, and every other attack lands in full. A cloud of mobile charge
couples to plasmons and electric dipoles too, although they carry no net charge.
The other two screen nothing. Restoring Cloud heals you, and Anomalous
Cloud tips your own chance rolls toward their best outcome. Only one can be
active at a time. See [Guardians](guardians.md#kondos-clouds) for the list of
which quasiparticles each screening cloud screens and what the other two do.

## In the Ultraquantum edition

Every attack and every cloud on this page can get an ultraquantum form there. It is
the same quasiparticle with the same rule of double damage, and it hits several times
harder while your crystal is in the ultraquantum state. The edition also has three
attacks of its own. Maelstrom is a third Analytic attack, Cataclysm a third Ultimate,
and Fibonacci Weave belongs to three hybrids that theory predicts. See
[The Ultraquantum edition](ultraquantum.md) for all of them.

See [Crystals](crystals.md) for which crystal types appear in which world.
