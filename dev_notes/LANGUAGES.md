# Languages

How the game is shown in another language than English, how to translate a text that is new or
was rewritten, and how to add a language. The code is `game/src/i18n/`, the tool is
`npm run i18n` (`game/scripts/i18n.mjs`). The glossary at the end is binding for every Finnish
text.

## How it works

There is one build of the game. English is the source: every text is written in English where it
is used, and the English sentence is the key under which a language keeps its own. So there is no
table of ids. A sentence that is rewritten in English no longer finds its old translation, and it
is shown in English until it is translated again. It is never shown as a statement that the game
does not make any more.

`README.md`, `docs/` and the guide are in English, and so are all of their pictures. A new language
adds no picture there.

The lookup happens at one place, when a `Text` object is given its string
(`game/src/ui/translatedText.ts`). A whole sentence, a name or a paragraph therefore needs no call
where it is written. What needs a call is a text that is put together from pieces:

- `say('Learn {name}', { name })`: a sentence with slots. The sentence is the key, and what goes
  into a slot is looked up too. Never build a sentence with a template string.
- `sayCount(n, one, other, vars)`: a sentence that counts. The `other` form is the key, and a
  language gives one form for each of its plural categories.
- `tr(text)`: the text itself, for a caller that measures, cuts or joins it before it is drawn.
- `composed(shown, english)`: a text the caller joined from translated pieces.
- `byShownName`, `capitals`, `withoutArticle`, `percentage`: sorting, capitals, a name without "The",
  and a percentage as the language writes it.

The state of the game stays in English. The `name` of a material is also its identity in a save,
so it is translated where it is shown and nowhere else, and the code compares English with
English. A `Text` gives back its English from `.text`, so a comparison or a check script that
reads a label works in every language.

The choice of the language belongs to the device and not to a save (`wqm-language` in
`localStorage`). The first visit asks for it before the title is drawn (`TitleScene.askLanguage`),
which is every visit to a device that keeps no choice yet, also one with a save on it. Later it is
changed in Settings, Presentation. `?lang=fi` in the address picks a language for one visit, and
`?lang=ask` asks again. On the development server a browser driven by a script is not asked, since
every check starts with an empty one; `?lang=ask` shows it the menu. A language is one chunk that is fetched only when it is
chosen, and the single-file build has all of them inside. The language asked for last is the one that counts, also
while a file is on its way, and the Lab is drawn anew when it has arrived (`HubScene.update`).

## A text that is new or rewritten

Write it in English and go on: a missing translation is never an error, and it does not stop a
push. From time to time, or before a release, in `game/`:

1. `npm run i18n` says how many texts each language lacks. `npm run i18n -- --missing DIR` writes
   them to `DIR/<language>-<kind>.json` as pairs with an empty right side.
2. Fill in the right sides by the rules below. `npm run i18n -- --try FILE` looks at such a file.
3. `npm run i18n -- --add fi FILE` puts the pairs into `src/i18n/fi/`, and `--prune` drops the
   pairs whose English is gone.
4. `npm run component-check -- --lang fi` plays the game in the language. It fails on a text that
   does not fit its panel, and on a text that was drawn without a translation.

`npm run gate` runs `npm run i18n -- --check`, which fails only on a pair that would show
something wrong: a slot or a formula that is not there, a dash, a colon, a character the fonts lack,
or one of the few Finnish words that the glossary rules out (`RULED_OUT` in `i18n.mjs`).

## A new language

1. An entry in `LANGUAGES` and in `PACKS` of `src/i18n/index.ts`, and a folder
   `src/i18n/<id>/` with the five files (`{}` each) and an `index.ts` like the Finnish one.
2. The fonts. `src/ui/fonts/glyphs.json` lists the characters they hold. Latin languages are
   covered, except for the German capital ẞ. Vietnamese, Cyrillic, Chinese, Japanese, Korean, Hindi
   and Arabic need more characters or another face ("The game's typefaces" in `DEVELOPMENT.md`),
   and Arabic also needs lines that run from right to left, which the panels do not have.
   Chinese and Japanese break lines without spaces, which `ui/mathtext.ts` does not do.
3. A glossary in this file, before anything is translated.
4. The four steps above, and then somebody who reads the language and knows the physics reads at
   least the quiz.

## Rules for every translation

- **The physics is the same statement.** Same quantity, same sign, same condition, same hedge
  ("about", "can", "is predicted to"). A text is translated and not improved. If the English looks
  wrong, say so and do not repair it in the translation.
- **A quiz question has exactly one right option**, also in the translation. The two options stay
  alike in length and in grammar, so that the form does not give the answer away. An ending that
  agrees with the question must fit both options. The same option can stand under several
  questions, and it has one translation.
- **Slots** (`{name}`) are kept as they are, all of them, in any order. What comes into a slot
  cannot be declined, so the sentence is written for a name in its basic form.
- **Formulas** between dollar signs, chemical formulas, symbols and units are kept as they are.
- **No dash of any kind** (no em dash, no en dash, no double hyphen), as in English. A range has a
  plain hyphen.
- **No colon and no semicolon**, as in English (`STYLE.md`, "Player-facing writing"). A colon
  inside a word that joins an ending to a formula or an abbreviation ("NiO:n") is spelling and
  stays.
- **No paper citations**, and nothing about the structure of the game in a text on a material.
- **Length.** A label or a button is as short as the English one, within a few letters. Prose may
  be a tenth longer.
- **A translation reads like it was written in the language.** Short sentences, plain words, the
  jargon that physicists of that language use. Never word by word.

## Finnish

The voice speaks to the player as "sinä". The prose is plain modern written Finnish (yleiskieli),
with short sentences. The guardians speak a bit more solemnly, still in plain words. The lore is
quiet and concrete.

- Inserted names stand in the nominative. Good patterns: the name as subject ("{name} sammuu."),
  the name as the object of a command ("Avaa {name}"), the name after a declined noun
  ("maailmaan {world}", "Seosta aineella {name}", "muodossa {compound}").
- Names of materials, moves, worlds and abilities begin with a capital and have no other capitals.
  In running prose a material is a common noun: "nikkelioksidi", "herbertsmithiitti". A formula
  takes its ending after a colon: "NiO:n", "CrI₃:ssa", "BaTiO₃:ssa".
- Decimal comma in prose (5,5 eV), a space before the percent sign (30 %), "noin" for "~".
  Numbers inside dollar signs are not touched. English quotation marks "…" stay plain "…".
- Names of people stay, with the ending joined ("Kitaevin malli", "Néelin lämpötila",
  "Skłodowska-Curien").

### Glossary

| English | Finnish |
|---|---|
| adiabatic | adiabaattinen |
| Anderson insulator, localization | Andersonin eriste, Andersonin lokalisaatio |
| Andreev reflection | Andreevin heijastus |
| angular momentum | pyörimismäärä |
| annihilation, creation operator | hävitysoperaattori, luontioperaattori |
| ansatz, trial state | yrite, yritetila |
| antibonding, bonding state | hajottava tila, sitova tila |
| anticrossing | vältetty risteäminen |
| antiferromagnet | antiferromagneetti |
| antisite defect | paikanvaihtovirhe |
| area law | pinta-alalaki |
| attack, move | isku (the page ATTACKS is ISKUT), and the attacker is "hyökkääjä" |
| ARPES | kulmaerotteinen fotoemissiospektroskopia (ARPES) |
| band gap, gap, gapped, gapless | energiarako, rako, raollinen, raoton |
| band inversion, inverted bands | kaistainversio, kääntyneet kaistat |
| band unfolding | kaistojen aukitaittaminen |
| band, band structure | kaista, vyörakenne |
| bandwidth, dispersion | kaistanleveys, dispersio |
| beat (of two patterns) | huojunta, huojua |
| Berry phase, curvature | Berryn vaihe, Berryn kaarevuus |
| bias, hidden unit, learning rate, loss | vakiotermi (bias), piiloyksikkö, oppimisnopeus, häviö |
| bilayer, monolayer | kaksikerros (kaksikerroksinen), yksikerros (yksikerroksinen) |
| bond dimension | sidosdimensio |
| braiding | punonta |
| Brillouin zone | Brillouinin vyöhyke |
| bulk (as opposed to the edge) | sisäosa, "materiaalin sisällä" |
| bulk-boundary correspondence | sisäosan ja reunan vastaavuus |
| central charge | keskusvaraus |
| charge carrier | varauksenkuljettaja |
| charge density wave (CDW) | varaustiheysaalto (CDW) |
| Chern insulator, number | Chern-eriste, Chernin luku |
| chiral, helical | kiraalinen, helikaalinen |
| Coherence (the statistic) | Koherenssi |
| coherence length, penetration depth | koherenssipituus, tunkeutumissyvyys |
| coherence, decoherence | koherenssi, dekoherenssi |
| commensurate | yhteismitallinen |
| conductance, conductivity | konduktanssi, johtavuus |
| conduction, valence band | johtavuuskaista, valenssikaista |
| Cooper pair, pairing, to pair | Cooperin pari, pariutuminen, sitoa pareiksi (never "parittaa" or "paritus", which is procuring) |
| correlated | korreloitunut |
| critical temperature, field, point | kriittinen lämpötila, kriittinen kenttä, kriittinen piste |
| crystal momentum | kideliikemäärä |
| crystal, lattice, honeycomb, kagome | kide, hila, hunajakennohila, kagome-hila |
| degenerate, degeneracy | degeneroitunut, degeneraatio |
| density matrix (reduced) | tiheysmatriisi (redusoitu) |
| density of states | tilatiheys |
| dimer, valence-bond solid | dimeeri, valenssisidoskide |
| Dirac cone, point | Diracin kartio, Diracin piste |
| dislocation, stacking fault, grain boundary | dislokaatio, pinoamisvirhe, raeraja |
| disorder | epäjärjestys |
| displacement field | siirtymäkenttä |
| displacive, order-disorder transition | siirtymätyyppinen, järjestys-epäjärjestystyyppinen |
| domain wall | aluereuna |
| domain | alue |
| doping, dopant | seostus, seostusatomi |
| Dzyaloshinskii-Moriya interaction | Dzyaloshinskii-Moriya-vuorovaikutus |
| easy axis, anisotropy | helppo akseli, anisotropia |
| edge state, edge mode | reunatila, reunamoodi |
| effective mass | efektiivinen massa |
| eigenvalue, eigenstate | ominaisarvo, ominaistila |
| Elastic Scattering | Elastinen sironta |
| electric polarization | sähköinen polarisaatio |
| emergent | emergentti |
| entangled, entanglement (entropy) | lomittunut, lomittuminen (lomittumisentropia) |
| essence | essenssi (from kumatessenssi), one word with its quasiparticle, magnoniessenssi |
| exact diagonalization | eksakti diagonalisointi |
| exchange, superexchange | vaihtovuorovaikutus, supervaihto |
| exchange-correlation functional | vaihto-korrelaatiofunktionaali |
| excitation | viritys (viritystila) |
| expectation value | odotusarvo |
| Fermi level, surface, liquid | Fermi-taso, Fermi-pinta, Fermi-neste |
| ferroelectric, ferroelectricity | ferrosähköinen, ferrosähköisyys |
| ferromagnet, ferrimagnet | ferromagneetti, ferrimagneetti |
| Fibonacci anyon, Fibonacci Weave, Aura, phase | Fibonacci-anyoni, Fibonacci-kudos, -aura, -faasi |
| filling factor (Landau) | täyttöluku |
| filling, half filling | täyttö, puolitäyttö |
| Worlds, Ultraworlds, Ultraportals, Ultralab (the buttons of Bloch), first road | Maailmat, Ultramaailmat, Ultraportaalit, Ultralabra, alkutie |
| flat band | litteä kaista |
| flux, flux quantum | vuo, vuokvantti |
| fractional quantum Hall effect | murtolukuinen kvantti-Hall-ilmiö |
| fractional, fractionalized | murtolukuinen, murtolukuistunut |
| frustration, frustrated | turhautuminen, turhautunut |
| gate (of a world), gate (an electrode) | portti, hilaelektrodi |
| gate, gate voltage | hilaelektrodi, hilajännite |
| gauge field, theory, symmetry | mittakenttä, mittateoria, mittasymmetria |
| ground state | perustila |
| Hall conductance | Hallin konduktanssi |
| Hamiltonian | Hamiltonin operaattori |
| heavy fermion | raskas fermioni |
| hole | aukko |
| hopping | hyppely, hyppelytermi |
| Hubbard model, repulsion | Hubbardin malli, Hubbardin repulsio |
| hybridization | hybridisaatio |
| impurity | epäpuhtaus |
| Infinite {move}, Inf. {move} | {move} (ääretön), {move} (∞) |
| instability | epästabiilisuus |
| inverse participation ratio | käänteinen osallistumissuhde |
| itinerant, localized | itinerantti (kulkeva), lokalisoitunut |
| Josephson junction, weak link | Josephsonin liitos, heikko kytkös |
| Kane-Mele model | Kanen ja Melen malli |
| Kondo effect, temperature, lattice | Kondo-ilmiö, Kondo-lämpötila, Kondo-hila |
| Kramers pair | Kramersin pari |
| Landau level | Landau-taso |
| leading candidate | vahvin ehdokas (not "johtava", which conducts) |
| learner | oppija |
| local moment | paikallinen magneettinen momentti |
| Maelstrom, Cataclysm | Kurimus, Kataklysmi |
| magnetic length | magneettinen pituus |
| magnetization | magnetoituma |
| magnetoelectric | magnetosähköinen |
| matrix product state, tensor network | matriisitulotila, tensoriverkko |
| mean free path | vapaa matka |
| mean-field decoupling | keskikenttähajotelma |
| mean-field theory, mean field | keskikenttäteoria, keskikenttä |
| meter | mittari |
| mirage, Noether's mirage | kangastus, Noetherin kangastus |
| mobility edge | liikkuvuusreuna |
| mode, soft mode | moodi, pehmeä moodi |
| moiré superlattice | moiré-superhila |
| Mott insulator, gap | Mottin eriste, Mottin rako |
| multiferroic | multiferroinen |
| nearest, second neighbors | lähinaapurit, toiseksi lähimmät naapurit |
| nesting | sisäkkäisyys (nesting) |
| neural network, machine learning | neuroverkko, koneoppiminen |
| node (of a gap) | solmu |
| noncollinear, spin texture | epäkollineaarinen, spintekstuuri |
| nonmagnetic | ei-magneettinen |
| observable | havaintosuure |
| onsite energy | paikkaenergia |
| onsite | "samalla hilapaikalla", paikkakohtainen |
| order parameter | järjestysparametri |
| order, ordered | järjestys, järjestynyt |
| ordering question | järjestyskysymys |
| pairing of spins into bonds | parijako |
| pass (between worlds) | sola |
| phase (of matter), phase (of a wave), phase transition | faasi, vaihe, faasimuutos |
| plateau (Hall) | tasanne |
| ultraportal | ultraportaali |
| Ultraquantum Core (the Core) | Ultrakvanttiydin (ydin) |
| topological quantum computer | topologinen kvanttitietokone |
| Ultraquantum Aura | Ultrakvanttiaura |
| proximity effect | läheisilmiö |
| pump, charge pumping | pumppu, varauksen pumppaus |
| quadratic | kvadraattinen |
| quantization, quantized | kvantittuminen, kvantittunut |
| quantum anomalous Hall effect | kvanttianomaalinen Hall-ilmiö |
| quantum critical point | kvanttikriittinen piste |
| quantum epoch | kvanttiaikakausi, "in the first epoch" is "ensimmäisellä aikakaudella" |
| quantum Hall effect | kvantti-Hall-ilmiö |
| quantum intelligence | kvanttiäly |
| quantum spin Hall insulator | kvanttispin-Hall-eriste |
| quantum spin liquid | kvanttispinneste |
| quartic term | neljännen asteen termi |
| quasihole | kvasiaukko |
| quasiparticle | kvasihiukkanen |
| reciprocal lattice | käänteishila |
| resonating valence bond state | resonoiva valenssisidostila |
| restricted Boltzmann machine | rajoitettu Boltzmannin kone |
| rhombohedral | romboedrinen |
| rock-salt lattice | vuorisuolahila |
| s-wave, p-wave, d-wave | s-aalto, p-aalto, d-aalto (s-aaltosuprajohde) |
| scattering, backscattering | sironta, takaisinsironta |
| screening, screened | varjostus, varjostettu |
| second quantization | toinen kvantisointi |
| self-consistent | itsekonsistentti |
| semimetal, semiconductor | puolimetalli, puolijohde |
| singlet, triplet | singletti, tripletti |
| site, unit cell | hilapaikka, alkeiskoppi |
| Space (the key) | Space, not "välilyönti" |
| spin chain, spin wave | spinketju, spinaalto |
| spin-density wave | spintiheysaalto |
| spin-momentum locking | spinin ja liikemäärän lukittuminen |
| spin-orbit coupling | spin-rata-kytkentä |
| spontaneous symmetry breaking | spontaani symmetriarikko |
| STM | pyyhkäisytunnelointimikroskopia (STM) |
| Stoner criterion | Stonerin kriteeri |
| string operator | säieoperaattori |
| sublattice, supercell | alihila, superkoppi |
| super-moiré | supermoiré |
| superconductor, superconductivity | suprajohde, suprajohtavuus |
| supercurrent | supravirta |
| superposition | superpositio |
| theorem (Bloch, Kramers, Anderson, Goldstone) | teoreema (Blochin teoreema, Kramersin teoreema), not "lause" |
| thermodynamic limit | termodynaaminen raja |
| tight-binding model | tiukan sidoksen malli |
| time-reversal symmetry | ajankääntösymmetria |
| to drive | aiheuttaa, johtaa (not "ajaa") |
| topological insulator, invariant | topologinen eriste, topologinen invariantti |
| topological order | topologinen järjestys |
| transition temperature | muutoslämpötila |
| translational symmetry | siirtosymmetria |
| twist angle, magic angle | kiertokulma, maaginen kulma |
| Ultraposition Mode | Ultrapositiotila |
| ultraquantum, Ultraquantum {name}, UQ {move} | ultrakvantti- (ultrakvanttitila), {name} (ultrakvantti), UQ {move} |
| unconventional | epätavanomainen |
| unpaired | ilman paria jäänyt (not "pariton") |
| upgrade | parantaa, parannus |
| Usual offers, usual offers | Perustarjoukset, perustarjoukset |
| vacancy | vakanssi |
| valence bond | valenssisidos |
| van der Waals material | van der Waals -materiaali |
| vortex | vorteksi |
| wavefunction, wave vector | aaltofunktio, aaltovektori |
| winding number | kiertoluku |
| wisp (of qumatessence) | hattara, never pilvi, which is a cloud of Kondo |
| Z2 | Z2 |
| zero mode | nollamoodi |
| zigzag, armchair | siksak, nojatuoli |

Quasiparticles: elektroni, magnoni, fononi, spinoni, triploni, elektromagnoni, Higgs-moodi,
anyoni, Majorana, raskas fermioni, ferroni, visoni, plasmoni, chargoni, holoni, eksitoni.

The game: qumatessence is "kumatessenssi", the Qumatex stays, the Lab is "Labra", a world is
"maailma", a guardian "suojelija", a rival "päävastus", a move "isku", a buff "vahvistus", an
ability "kyky", a stat "ominaisuus", an epoch "aikakausi", an Analytic move "analyyttinen isku",
an Ultimate move "huippuisku", the pass "sola", the surveyor "maanmittari", the measurement record "tallenne", a ledge of World 3 "harjanne", to anneal "eheytyä", a station of the Lab "asema", the crystal of the
player "kiteesi", to transmute "muuntautua", to dope in "seostaa", to fuse "yhdistää", a critical
hit "kriittinen osuma", a turn "vuoro". Every name that is already translated is in
`game/src/i18n/fi/names.json` and `ui.json`, and a text uses it in exactly that form, declined as
the sentence needs.
