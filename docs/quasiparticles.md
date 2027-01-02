# Quasiparticles & moves

Your moves are the attacks and the clouds that you can use in a battle. An
attack throws a quasiparticle and deals damage, and every attack is named after
a real quasiparticle or excitation. Phonon Beam is an attack, for example, and
it throws a phonon. A cloud is a move that you raise around yourself, and it
deals no damage.

A crystal can only use the attacks that its own physics supports, or the physics
of an impurity that it carries. A plain band insulator has no magnetic order, so
it never gets a magnon attack. The power of an attack climbs with how exotic its
physics is. An ordinary lattice vibration is at the bottom, and a topological or
non-Abelian excitation at the top. Every crystal has a lattice that can ring, so
the phonon is yours from the first moment.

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

Every crystal has a type, and the type decides which quasiparticles it can host.
This is also the only rule between types in a battle. When the crystal that is
hit cannot host the quasiparticle of the attack, the hit lands at **double
damage**. When it can, the damage is the ordinary one. There is no other chart
of strong and weak types.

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

World 1 is gentle with you while you are new. As long as your Energy, Momentum
and Lifetime are all below 5, every opponent there attacks only with Phonon
Beam, the wild crystals and the rival alike. Every crystal type hosts phonons,
so nothing in World 1 can hit you at double damage. You have time to learn the
rule before it works against you. Once one of your three stats reaches 5, World
1 fights with all its attacks too, and from World 2 on opponents always do.

## Watching your own moves

The Moves station of the Lab lists every move that you can use at the moment,
and plays it for you. Pick one, and its real battle effect runs on a small
stage, at the level that you have chosen for it. A line says which quasiparticle
it throws and how hard it lands. Under it stands what this quasiparticle is in
physics, in a few lines with the Brief Text Length and as a full paragraph with
Detailed. A cloud is shown as you use it, rising around your own crystal.

<img src="../screenshots/docs-quasiparticles-moves.png" width="300" alt="The Lab's Moves station, an Ultimate meteor playing on its stage beside what the move carries and what a phonon is">

## Landau's Analytic moves

Landau (World 4) teaches two attacks that are not in the table above, a Lance
and an Eruption. They are called Analytic moves, and each one asks a question
about an equation before it lands. A right answer makes it hit for double
damage, and a wrong one halves the damage.

An ordinary attack always throws the same quasiparticle. For an Analytic move
you choose it at Landau's panel, among the ones that your crystal can host at
the moment. This is called tuning. The quasiparticle stands in the name, as in
Magnon Lance. Before you tune them they are Phonon Lance and Phonon Eruption, so
you can always use them. See [Guardians](guardians.md#landaus-formulas) for how
the tuning works.

## Skłodowska-Curie's Ultimate moves

Skłodowska-Curie (World 10) teaches two more attacks outside the table above, a
Meteor and a Nova. They are called Ultimate moves, and each has power 100, ten
times the power of an Analytic move. Before one lands it asks three physics
questions in a row, from all ten worlds and not from one. All three
answers have to be right. Miss one, and the move does no damage, and the swing
is spent.

You tune an Ultimate move like an Analytic one, and the quasiparticle stands in
its name, as in Phonon Nova. Here the tuning has a price. Each quasiparticle
costs 1000 qumatessence to unlock per move, the first time that you pick it, and
after that retuning back to it is free forever. See
[Guardians](guardians.md#skłodowska-curies-experiments) for how the panel works.

## Kondo's clouds

Kondo (World 8) teaches five clouds. A cloud is a move and no attack. It deals
no damage, so the rule of double damage has nothing to do with it, and any
crystal can use it. A cloud works from the moment when you use it and for three
more rounds, until your last swing in the third. Only one can be active at a
time.

Three of them are screening clouds, one for spin, one for charge, and one for
the order parameter of a broken symmetry. An attack that comes in deals half
damage if the cloud can couple to its quasiparticle, and full damage if it
cannot. A cloud of mobile charge couples to plasmons and electric dipoles too,
although they carry no net charge. The other two clouds screen nothing.
Restoring Cloud heals you, and Anomalous Cloud pulls your own chance rolls
toward their best outcome. See [Guardians](guardians.md#kondos-clouds) for the
list of what each screening cloud screens and what the other two do.

## In the Ultraquantum edition

Every attack and every cloud on this page can get an ultraquantum form there. It is
the same quasiparticle with the same rule of double damage, and it hits several times
harder while your crystal is in the ultraquantum state. The edition also has three
attacks of its own. Maelstrom is a third Analytic attack, Cataclysm a third Ultimate,
and Fibonacci Weave belongs to three hybrids that theory predicts. See
[The Ultraquantum edition](ultraquantum.md) for all of them.

See [Crystals](crystals.md) for which crystal types appear in which world.
