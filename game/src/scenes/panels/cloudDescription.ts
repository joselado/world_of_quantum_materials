import { percentage, say } from '../../i18n';
import { MOVES, KONDO_CLOUD_BY_MOVE } from '../../data/materials';
import type { KondoCloud, MoveLevel } from '../../data/materials';
import { SCREEN_REDUCTION_BY_LEVEL, anomalousPull, restoringHealFraction } from '../../data/balance';

// The one number of a cloud that a level changes: the damage it takes off, the life it
// restores, how far it pulls a chance roll.
export const cloudStrength = (cloud: KondoCloud, level: MoveLevel): number =>
  cloud === 'restoring' ? restoringHealFraction(level) : cloud === 'anomalous' ? anomalousPull(level) : SCREEN_REDUCTION_BY_LEVEL[level];

// What one of Kondo's clouds does at the Feynman tier it is carried at, for
// the two panes that describe one (Kondo's own, the Lab's Moves station).
// `Move.description` is the uncorrected cloud in words; a corrected one swaps
// the phrase that states its strength for the number the battle reads from
// data/balance.ts at that level (BattleScene.cloudLevel). The phrases below
// are quoted from those descriptions and have to follow them.
export function cloudDescription(moveId: string, level: MoveLevel): string {
  const base = MOVES[moveId].description ?? '';
  if (level === 0) return base;
  const cloud = KONDO_CLOUD_BY_MOVE[moveId];
  const strength = cloudStrength(cloud, level);
  const percent = percentage(strength);
  if (cloud === 'restoring') return say(base.replace('restores 5%', 'restores {percent}'), { percent });
  if (cloud === 'anomalous') return say(base.replace('lean toward', strength >= 1 ? 'always reach' : 'lean {percent} of the way toward'), { percent });
  return say(base.replace('halves the damage of', 'takes {percent} off the damage of'), { percent });
}
