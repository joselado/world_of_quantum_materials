// Whether the browser is asked for little motion.
export const stillness = () => window.matchMedia?.('(prefers-reduced-motion)').matches ?? false;
