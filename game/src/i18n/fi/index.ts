// Finnish: one file for each kind of text (`npm run i18n` writes the missing
// keys of all of them to a list).
import blurbs from './blurbs.json';
import names from './names.json';
import quiz from './quiz.json';
import story from './story.json';
import ui from './ui.json';

export default { ...quiz, ...blurbs, ...story, ...names, ...ui };
