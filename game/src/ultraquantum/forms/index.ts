import { ANALYTIC_SHAPES, ULTIMATE_SHAPES, resolveAttackShape } from '../../art/attackStyles';
import { MOVES } from '../../data/materials';
import type { Cast, Stage } from '../attacks';
import { chargedAnyon } from './chargedAnyon';
import { chiral } from './chiral';
import { electromagnon } from './electromagnon';
import { electron } from './electron';
import { eruption } from './eruption';
import { ferron } from './ferron';
import { heavyFermion } from './heavyFermion';
import { helical } from './helical';
import { lance } from './lance';
import { magnon } from './magnon';
import { majorana } from './majorana';
import { meteor } from './meteor';
import { nova } from './nova';
import { perform, type Form } from './perform';
import { phonon } from './phonon';
import { plasmon } from './plasmon';
import { spinon } from './spinon';
import { triplon } from './triplon';
import { vison } from './vison';

// The form of each attack, by its move id. The golems' moves carry the same
// quasiparticles and have the same forms.
const FORMS: Record<string, Form> = {
  tunnelStrike: electron,
  magneticField: magnon,
  thermalFluctuation: phonon,
  fluxTwist: chargedAnyon,
  entanglementSwap: spinon,
  decoherenceWave: majorana,
  plasmonPulse: plasmon,
  triplonSurge: triplon,
  chiralCurrent: chiral,
  helicalCurrent: helical,
  heavyFermionPulse: heavyFermion,
  ferronPulse: ferron,
  visonLoop: vison,
  electromagnonPulse: electromagnon,
  decoheredMagnon: magnon,
  decoheredSpinon: spinon,
  decoheredTriplon: triplon,
  decoheredChiral: chiral,
  decoheredHelical: helical,
  decoheredVison: vison,
  decoheredPlasmon: plasmon,
  decoheredElectromagnon: electromagnon,
  skyfallBeam: lance,
  groundEruption: eruption,
  ultimateMeteor: meteor,
  ultimateNova: nova,
};

// The silhouette of its ordinary form, which it sounds like.
const shapeOf = (id: string) => ANALYTIC_SHAPES[id] ?? ULTIMATE_SHAPES[id] ?? resolveAttackShape(MOVES[id].class);

export const FORM_ANIMATIONS: Record<string, (stage: Stage, cast: Cast) => void> = Object.fromEntries(
  Object.entries(FORMS).map(([id, form]) => [id, (stage: Stage, cast: Cast) => perform(form, shapeOf(id), stage, cast)])
);
