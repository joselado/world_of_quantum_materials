// The Ultraquantum edition, as the rest of the game sees it (data/edition.ts).
import { registerShapes } from './normalForms';
import { registerWeave } from './weave';

registerShapes();
registerWeave();

export { UltraquantumBattle, stateIsPermanent } from './battle';
export { guardianForm, makeAiGuardian } from './aiGuardian';
export { showChallenge } from './challengePanel';
export { beginNextQuantumEpoch, changeRoad, chooseQuantumEpoch, guardianStands, lastLabIsOpen, quantumEpochOf, quantumEpochs, quantumRoadOf, roadIsOpen, wayToLab } from './road';
export { quantumMap } from './mapLook';
export { paintTitleHalf, paintTitleSky } from './titlePicture';
export { layAside, takeUp } from './oneRun';
export { EPOCH_END, LAST_LAB, entryChapters, golemLine, golemTold, guardianChapter, markTold, wasTold } from './story';
export type { Chapter } from './story';
export { lookOf } from './look';
export type { WorldLook } from './look';
export { makeLightDoor } from './lightDoor';
export { goalLine, labLine, layRoadNotes, passingQuote } from './roadNotes';
export type { RoadNotes } from './roadNotes';
export { openChamber, openLastLab } from './lab';
export { LabLand } from './labLand';
export { isInLastLab, leaveLastLab } from './progress';
export type { BattleHost } from './battle';
export { offerFibonacci, wildsOf } from './fibonacci';
export { isNewAttackOnSale, offerNewAttacks } from './moves';
export { PORTAL_FOOT, PORTAL_SIZE, PORTAL_WAITS, golemColors, makeGroundRing, makePortal, partToRead, portalGolem, portalStands, portalTile } from './portals';
export { GOLEM_SIGHT, generatePortalLand } from './portalLand';
export { notebookPages } from './notebook';
export { addPageTabs } from './pageTabs';
export { hasPlate, makePlate } from './plates';
export { openEverything } from './ultraposition';
export { entryTip, labTip, offersTip, tellTip, tipPages } from './tips';
export { addUpgradeTab } from './upgradePanel';
export { paintWhirlAhead } from './whirl';
export { coherenceOnSale, essencesHeld } from './upgrades';
