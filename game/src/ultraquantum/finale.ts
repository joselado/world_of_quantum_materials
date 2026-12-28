import type { FinaleStage } from '../data/story';

// What the boss of World 10 says between its three stages on the ultraquantum road,
// and what the last screen of the fight reads. The Adapted is the learner that was
// sent to look, so its lines are about what it found
// (dev_notes/WORLDS.md section 8).
export const STAGES: Record<2 | 3, FinaleStage> = {
  2: {
    title: 'The Model of You',
    body:
      'It stops turning, and all its shapes go quiet. What steps forward stands exactly like you, with your light in every node.\n\n"This is the page that I kept of you. Every line on it is right. You have learned so much since then, and the page has not. Show me what is missing."',
    button: 'Show it',
  },
  3: {
    title: 'The Quantum Adapted',
    body:
      'The page opens, and the light on it does not stay on it. It fills the pass with all the colors that were ever measured here, and yours is one of them.\n\n"Ask me, and nobody knows beforehand who will answer. I do not know it either. I have started to like that."',
    button: 'Ask it',
  },
};

// The line of the log as the form before a stage goes.
export const TURNS: Record<2 | 3, string> = {
  2: '{name} goes still. It has seen all your turns, and it looks at you.',
  3: 'The page is read to the end, and the light behind it wakes up.',
};

export const FALL_LINES = {
  won: 'The colors come to rest, and for a moment all of them are in step with you. Nothing is said, and the pass is open.',
  lost: 'The pass is still full of light, and it still wonders about you. Come back with something that it has not seen.',
};
