/* The app page's one script (index.html). Each file of the app is a module that only declares when it is imported;
   this file starts them, in the order their start-up work depends on each other. */
import { shared } from "./shared.ts";
import "./lists.ts";
import * as dataData from "../_data/data.ts";
import * as store from "./store.ts";
import * as words from "./words.ts";
import * as kitBrand from "../_kit/brand.ts";
import * as aiBadge from "./ai-badge.ts";
import * as aiSampleLine from "./ai-sample-line.ts";
import * as kitAlts from "../_kit/alts.ts";
import * as kitRoutes from "../_kit/routes.ts";
import * as kitTip from "../_kit/tip.ts";
import * as logosIndex from "./logos/index.ts";
import * as data from "./data.ts";
import * as copy from "./copy.ts";
import * as flow from "./flow.ts";
import * as writerWait from "./writer-wait.ts";
import * as screen from "./screen.ts";
import * as screenTable from "./screen-table.ts";
import * as needDoc from "./need-doc.ts";
import * as reason from "./reason.ts";
import * as screenNeed from "./screen-need.ts";
import * as calibCore from "./calib-core.ts";
import * as calibEngine from "./calib-engine.ts";
import * as calibProfile from "./calib-profile.ts";
import * as calibDock from "./calib-dock.ts";
import * as screenCriteria from "./screen-criteria.ts";
import * as screenSearchesCols from "./screen-searches-cols.ts";
import * as liPlaces from "./li-places.ts";
import * as placePick from "./place-pick.ts";
import * as screenSearchesCrit from "./screen-searches-crit.ts";
import * as screenSearchesScore from "./screen-searches-score.ts";
import * as screenSearchesProf from "./screen-searches-prof.ts";
import * as screenSearchOwn from "./screen-search-own.ts";
import * as screenSearches from "./screen-searches.ts";
import * as screenSearchRead from "./screen-search-read.ts";
import * as screenNeedSearch from "./screen-need-search.ts";
import * as screenProfile from "./screen-profile.ts";
import * as screenPerson from "./screen-person.ts";
import * as screenSequences from "./screen-sequences.ts";
import * as screenInbox from "./screen-inbox.ts";
import * as screenConnections from "./screen-connections.ts";
import * as screenTeam from "./screen-team.ts";
import * as teamList from "./team-list.ts";
import * as screenDash from "./screen-dash.ts";
import * as clarify from "./clarify.ts";
import * as screenNewneed from "./screen-newneed.ts";
import * as screenPeople from "./screen-people.ts";
import * as screenClient from "./screen-client.ts";
import * as clientTabs from "./client-tabs.ts";
import * as clientTabsRecords from "./client-tabs-records.ts";
import * as screenClients from "./screen-clients.ts";
import * as kitApp from "../_kit/app.ts";
import { SETUP_URL } from "./setup-card.ts";
import { mountNotConnected } from "./not-connected.ts";
import { safeWords } from "./safe-words.ts";
import * as shell from "./shell.ts";
import * as crmWrite from "./crm-write.ts";
import * as emptyPopups from "./empty-popups.ts";
import { APPBOOT, AppStore } from "./store.ts";
import { APPBRAND } from "./words.ts";
import { O01MODE } from "./data.ts";
import { readAhead } from "./read-ahead.ts";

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
  data,
  copy,
  flow,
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
window.moonshine = new Proxy(Object.create(null), {
  get: (_, name) => Reflect.get(name in shared ? shared : (modules.find(m => name in m) ?? {}), name),
  // a test may set a shared value (a hand-off one screen leaves another); every other export belongs to its module
  set: (_, name, value) => {
    return Reflect.set(shared, name, value);
  }
});

/* the start read of store.ts: v3/boot, else v3/state (read-ahead.ts) */
const [bootRead, stateRead] = store.startAddresses();
if (bootRead && (await readAhead(bootRead)).status !== 200) await readAhead(stateRead);
dataData.start();
store.start();
/* Welcome: a visitor with no session (the start read of store.ts answered 401) goes to the Welcome page, public/app/welcome/; the one
   place this is decided. With ?nostore=1 (the pages' own sample mode) nothing is read, so nothing is sent. A signed-in visitor who opens
   the Welcome page is sent here by public/app/welcome/welcome.ts (go). */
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
data.start();
// what of the start read failed is said now that the page's mode is known (store.ts badge)
AppStore?.showLine();
// the invented copy of the CRM, read only in the page's own sample mode
if (O01MODE?.mode !== "real") (await import("./copy-sample.ts")).start();
copy.start();
flow.start();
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
/* every "Connect" that stands where a result would be, on any screen */
mountNotConnected({
  redraw: () => kitApp.APP.redraw(),
  say: (message, fallback) => safeWords(message, fallback, APPBOOT?.app?.admin === true)
});
shell.start();
crmWrite.start();
emptyPopups.start();
