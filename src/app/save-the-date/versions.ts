import "server-only";
import { SHIVAM_FIRST, SWARA_FIRST, SWARA_FIRST_ID, type CardNames } from "@/lib/saveTheDate";

// /save-the-date/{id}: which private link shows which name order. Any other id is
// a 404. `server-only` keeps this list out of the browser, so a guest with one
// link can't find the other by looking at the page's code.
const VERSIONS = new Map<string, CardNames>([
  [SWARA_FIRST_ID, SWARA_FIRST],
  ["rcyqkev42s", SHIVAM_FIRST],
]);

export const namesForLink = (id: string): CardNames | undefined => VERSIONS.get(id);
