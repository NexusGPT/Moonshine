/* Starting state of the People journey (J20), on top of journeys/lib/plant.mjs.
     await dropFoundDocs(plant)   removes every numbered found document "x.found.<k>" of app_state; answers the count
   The page reads "x.found.0", "x.found.1", ... in turn (public/app/ui/data.js, the load of the found people) and draws each found
   person beside the people document; plant.resetPageDocs removes only the keys the page names whole ("x.found"), so the
   sample agency's "x.found.0" stays without this. */

export async function dropFoundDocs(plant) {
  const gone = await plant.sql("delete from app_state where key ~ '^x\\.found\\.[0-9]+$' returning key");
  return gone.length;
}
