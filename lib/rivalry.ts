import { RIVALRIES } from "./data";
/** Today's rivalry. The day changes at midnight in India, same as the database. */
export const rivalry = () => RIVALRIES[Math.floor((Date.now() + 19_800_000) / 86_400_000) % RIVALRIES.length];
