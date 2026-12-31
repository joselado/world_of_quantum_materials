import { composed, sourceOf, tr } from '../i18n';

// The name of an enemy in an offer to challenge it, behind a line break that holds only
// where the offer needs more than one line (OverworldScene.showPrompt), so that the
// name begins a line of its own.
export const enemyLine = (name: string) => composed(`\n${tr(name)}`, `\n${sourceOf(name) ?? name}`);

// The sentence has its own space before the name, so the break leaves nothing behind.
export const oneLine = (offer: string) => composed(offer.replace('\n', ''), (sourceOf(offer) ?? offer).replace('\n', ''));
