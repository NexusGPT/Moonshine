/* The app page's one script (index.html). Each file of the app is a module that only declares when it is imported;
   this file starts them, in the order their start-up work depends on each other. */
import { shared } from "./shared.js";
import * as dataData from "../_data/data.js";
import * as store from "./store.js";
import * as words from "./words.js";
import * as kitBrand from "../_kit/brand.js";
import * as aiBadge from "./ai-badge.js";
import * as aiSampleLine from "./ai-sample-line.js";
import * as kitAlts from "../_kit/alts.js";
import * as kitRoutes from "../_kit/routes.js";
import * as kitTip from "../_kit/tip.js";
import * as logosIndex from "./logos/index.js";
import * as decide from "./decide.js";
import * as data from "./data.js";
import * as copy from "./copy.js";
import * as flow from "./flow.js";
import * as linker from "./linker.js";
import * as writerWait from "./writer-wait.js";
import * as screen from "./screen.js";
import * as screenTable from "./screen-table.js";
import * as needDoc from "./need-doc.js";
import * as reason from "./reason.js";
import * as screenNeed from "./screen-need.js";
import * as calibCore from "./calib-core.js";
import * as calibEngine from "./calib-engine.js";
import * as calibProfile from "./calib-profile.js";
import * as calibDock from "./calib-dock.js";
import * as screenCriteria from "./screen-criteria.js";
import * as screenSearchesCols from "./screen-searches-cols.js";
import * as liPlaces from "./li-places.js";
import * as placePick from "./place-pick.js";
import * as screenSearchesCrit from "./screen-searches-crit.js";
import * as screenSearchesScore from "./screen-searches-score.js";
import * as screenSearchesProf from "./screen-searches-prof.js";
import * as screenSearchOwn from "./screen-search-own.js";
import * as screenSearches from "./screen-searches.js";
import * as screenSearchRead from "./screen-search-read.js";
import * as screenNeedSearch from "./screen-need-search.js";
import * as screenProfile from "./screen-profile.js";
import * as screenPerson from "./screen-person.js";
import * as screenSequences from "./screen-sequences.js";
import * as screenInbox from "./screen-inbox.js";
import * as screenConnections from "./screen-connections.js";
import * as screenTeam from "./screen-team.js";
import * as teamList from "./team-list.js";
import * as screenDash from "./screen-dash.js";
import * as clarify from "./clarify.js";
import * as screenNewneed from "./screen-newneed.js";
import * as screenPeople from "./screen-people.js";
import * as screenClient from "./screen-client.js";
import * as clientTabs from "./client-tabs.js";
import * as clientTabsRecords from "./client-tabs-records.js";
import * as screenClients from "./screen-clients.js";
import * as kitApp from "../_kit/app.js";
import { SETUP_URL } from "./setup-card.js";
import * as shell from "./shell.js";
import * as crmWrite from "./crm-write.js";
import * as emptyPopups from "./empty-popups.js";
import { APPBOOT, AppStore } from "./store.js";
import { APPBRAND } from "./words.js";
import { O01MODE } from "./data.js";
import { readAhead } from "./read-ahead.js";

/* For the click tests and a developer's console: every module's exports by name, read live, and the shared values
   (window.moonshine.AppStore.flush()). The app itself reads none of it. */
const modules = [
  dataData,
  store,
  words,
  kitBrand,
  aiBadge,
  aiSampleLine,
  kitAlts,
  kitRoutes,
  kitTip,
  logosIndex,
  decide,
  data,
  copy,
  flow,
  linker,
  writerWait,
  screen,
  screenTable,
  needDoc,
  reason,
  screenNeed,
  calibCore,
  calibEngine,
  calibProfile,
  calibDock,
  screenCriteria,
  screenSearchesCols,
  liPlaces,
  placePick,
  screenSearchesCrit,
  screenSearchesScore,
  screenSearchesProf,
  screenSearchOwn,
  screenSearches,
  screenSearchRead,
  screenNeedSearch,
  screenProfile,
  screenPerson,
  screenSequences,
  screenInbox,
  screenConnections,
  screenTeam,
  teamList,
  screenDash,
  clarify,
  screenNewneed,
  screenPeople,
  screenClient,
  clientTabs,
  clientTabsRecords,
  screenClients,
  kitApp,
  shell,
  crmWrite,
  emptyPopups
];
window.moonshine = new Proxy(
  {},
  {
    get: (_, name) => (name in shared ? shared[name] : modules.find(m => name in m)?.[name]),
    // a test may set a shared value (a hand-off one screen leaves another); every other export belongs to its module
    set: (_, name, value) => {
      shared[name] = value;
      return true;
    }
  }
);

/* the start read of store.js: v3/boot, else v3/state (read-ahead.js) */
const [bootRead, stateRead] = store.startAddresses();
if (bootRead && (await readAhead(bootRead)).status !== 200) await readAhead(stateRead);
dataData.start();
store.start();
/* Welcome: a visitor with no session (the start read of store.js answered 401) goes to the Welcome page, public/app/welcome/; the one
   place this is decided. With ?nostore=1 (the pages' own sample mode) nothing is read, so nothing is sent. A signed-in visitor who opens
   the Welcome page is sent here by public/app/welcome/welcome.js (go). */
if (AppStore && !AppStore.off && AppStore.error() === "the state answered 401") {
  document.documentElement.style.visibility = "hidden";
  location.replace("/app/welcome/index.html");
} else if (AppStore && !AppStore.off && APPBOOT?.signin && APPBOOT.signin.status === 200) {
  /* a session with no team yet (the start read's sign-in part says "first sign-in") goes to Welcome's "Name your team" */
  const WS = APPBOOT.signin.body,
    WD = WS && (WS.data || WS);
  if (WD && WD.access === "first sign-in") {
    document.documentElement.style.visibility = "hidden";
    location.replace("/app/welcome/index.html#team");
  }
}
/* a page the browser kept in its memory (Back after a sign-out) is read again, so the gate asks the server once more */
window.addEventListener("pageshow", e => {
  if (e.persisted && AppStore && !AppStore.off) location.reload();
});
/* what the start read did not carry, each read where a file used to ask it (the same conditions), all at once */
await Promise.all([
  AppStore && !AppStore.off && AppStore.startStatus() === 200 && !APPBOOT?.crm && readAhead("/api/v3/crm"),
  !APPBOOT?.app && readAhead("/api/v3/boot/app"),
  !Array.isArray(APPBOOT?.app?.crm?.views) && readAhead("/api/v3/crm/views"),
  readAhead("/api/v3/rules/contact"),
  AppStore && !AppStore.off && readAhead(SETUP_URL)
]);
words.start();
/* the page title is the product name of the settings */
if (APPBRAND?.name) document.title = APPBRAND.name;
kitBrand.start();
aiBadge.start();
aiSampleLine.start();
kitAlts.start();
kitRoutes.start();
kitTip.start();
logosIndex.start();
decide.start();
data.start();
// what of the start read failed is said now that the page's mode is known (store.js badge)
AppStore?.showLine();
// the invented copy of the CRM, read only in the page's own sample mode
if (O01MODE?.mode !== "real") (await import("./copy-sample.js")).start();
copy.start();
flow.start();
linker.start();
writerWait.start();
screen.start();
screenTable.start();
needDoc.start();
reason.start();
screenNeed.start();
calibCore.start();
calibEngine.start();
calibProfile.start();
calibDock.start();
screenCriteria.start();
screenSearchesCols.start();
liPlaces.start();
placePick.start();
screenSearchesCrit.start();
screenSearchesScore.start();
screenSearchesProf.start();
screenSearchOwn.start();
screenSearches.start();
screenSearchRead.start();
screenNeedSearch.start();
screenProfile.start();
screenPerson.start();
screenSequences.start();
screenInbox.start();
screenConnections.start();
screenTeam.start();
teamList.start();
screenDash.start();
clarify.start();
screenNewneed.start();
screenPeople.start();
screenClient.start();
clientTabs.start();
clientTabsRecords.start();
screenClients.start();
kitApp.start();
shell.start();
crmWrite.start();
emptyPopups.start();
