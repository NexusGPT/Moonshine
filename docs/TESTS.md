_vendor-live/drive-pdl-store.mjs | dropped: needs a vendor key and the vendor's live service; the lane people-search-pdl carries it as a live check
_vendor-live/drive-renidly-full.mjs | dropped: needs a vendor key and the vendor's live service; the lane people-search-renidly carries it as a live check
_vendor-live/drive-renidly-info.mjs | dropped: needs a vendor key and the vendor's live service; the lane people-search-renidly carries it as a live check
_vendor-live/drive-renidly-run.mjs | dropped: needs a vendor key and the vendor's live service; the lane people-search-renidly carries it as a live check
check-copy-client.mjs | green
check-decide-level.mjs | dropped: the word rules are gone; the AI reads each person (public/app/ui/verdicts.test.ts, J12)
check-decide-page.mjs | dropped: the word rules and their formula editor are gone; the AI reads each person (public/app/ui/verdicts.test.ts, J12)
check-decide-r2.mjs | dropped: the word rules are gone; the AI reads each person (public/app/ui/verdicts.test.ts, J12)
check-decide-short.mjs | dropped: the word rules are gone; the AI reads each person (public/app/ui/verdicts.test.ts, J12)
check-decide-year.mjs | dropped: the word rules are gone; the AI reads each person (public/app/ui/verdicts.test.ts, J12)
check-decide.mjs | dropped: the word rules are gone; the AI reads each person (public/app/ui/verdicts.test.ts, J12)
check-full-through.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
check-gate-note.mjs | dropped: the gate note of the full profile is not in Moonshine (no data-sr-gate in public/app/ui; a person who fails a must-have shows the ring tip "Out of the list: fails a must-have" in the table), and the script feeds the answer of a named outside people search
check-open-rule.mjs | green
check-page-store.mjs | dropped: how a stored document is read moved to public/app/ui/store-read.test.ts, which the checks run; the line a failed start read shows is checked by J32 step 1; a visitor with no session is sent to Welcome, checked by J31 step 1
check-password-min.mjs | dropped: checked by server/app/identity/tests/hardening-start.test.ts (the password minimum is 10, enforced by the server at the first account, an invited sign-up and a password change), which the checks run
check-view-uses.mjs | green
drive-ai-sample-line.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-brief-type.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-calib-one.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-client-decides.mjs | dropped: checked by J36 step 6 (the mark is kept on its own contact)
drive-client-logos.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-client-records.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-client-review3.mjs | green
drive-client-tabs.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-client.mjs | dropped: checked by J25 step 2, J25 step 3, J25 step 5 and J25 step 6 (journeys/specs/J25.spec.ts: the way in from the Clients list, the frame with its nine tabs and the Overview tiles, a card unfolded, the pop-up with find, Open the tab and Escape)
drive-clients-read7.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-clients.mjs | dropped: its counts, sorts, find hits and speed lines rest on the seed sample of 1,624 client lines, which this repository does not hold (its sample holds 5 clients); the Clients list itself, its strip of tiles, find box, columns, the count equal to the rows and the panel beside the list are checked by J25 step 1 and J25 step 2 (journeys/specs/J25.spec.ts)
drive-closed-everywhere.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-connections-c.mjs | dropped: checked by J2 step 8 (journeys/specs/J2.spec.ts: a new CRM card waits for its key under Needs attention, a refused key says the connector's reason and connects nothing, the right key connects and the box shows only its last 4 characters, no key in any answer) and J17 step 1 and J17 step 6 (journeys/specs/J17.spec.ts: the head counts the connectors of the settings file with one tile each, Connect opens the connector's own window and Escape closes it, an event of History opens beside the list and Escape closes it); its 390-wide measure (no sideways scroll) is not carried over
drive-connections-cards.mjs | dropped: it checks the Connections cards of named providers (a messaging broker's accounts, a mail provider's status, a named people search's key and credits), which Moonshine does not draw; the neutral Connections screen is checked by J17 step 1 to J17 step 6
drive-connections.mjs | dropped: it checks the Connections cards of named providers (a network signed in through its broker, a mail provider's sign-in page, a people search's credits), which Moonshine does not draw; the neutral Connections screen is checked by J17 step 1 to J17 step 6 and its Team tab by J18 step 7
drive-cost-line.mjs | dropped: it checks the credit lines of two named outside people searches (their prices and answer shapes), which the core does not name
drive-crit-add.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-crit-clear.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-crit-redraft.mjs | dropped: checked by J35 steps 3, 6 and 8
drive-criteria-check.mjs | dropped: the word rules and their formula editor are gone; the AI reads each person (public/app/ui/verdicts.test.ts, J12)
drive-criteria.mjs | dropped: the word rules and their formula editor are gone; the AI reads each person (public/app/ui/verdicts.test.ts, J12)
drive-crm-write.mjs | dropped: checked by J36 steps 7 to 10, and the write route by crm-write.test.ts
drive-dash-names.mjs | dropped: a name that may be cut carries its whole text in its tip, checked by J33 step 3; not carried over: measured layout (which names of 16 and 20 letters show whole at 1280 and 1440, the head's legend and switch, row heights, the room under a card)
drive-dash.mjs | dropped: checked by J19 step 1 (the figures and the Selected panel), J19 step 2 (split per need), J19 step 3 (Escape), J19 step 4 (member row), J19 step 5 (this week), J19 step 6 (one client) and J19 step 7 (kept after reload)
drive-empty-spacing.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-empty-sweep.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-empty-view-2.mjs | green
drive-empty-view-l12-old.mjs | green
drive-empty-view-l12-only.mjs | green
drive-empty-view-l12-settings.mjs | green
drive-empty-view-l13-l15.mjs | green
drive-empty-view.mjs | green
drive-empty.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-file-viewer.mjs | dropped: it reads invented PowerPoint and Word files from journeys/seed-drives/fixtures/viewer/, a folder that is not in the repository; the viewer opened from a person's Files is checked by J26 step 2
drive-found-once.mjs | dropped: the same checks run in found-once.test.ts
drive-found-twins.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-home-first.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-icons.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-inbox-made.mjs | dropped: checked by J32 steps 2, 3 and 5 (a started thread stays with its person in any order of the people, shows under nobody once the person is gone, and opening a page writes nothing) and by public/app/ui/inbox-who.test.ts (the sample's entries, an entry with a place only, a need that is gone), which the checks run
drive-inbox-threads.mjs | dropped: checked by J33 steps 5, 6 and 7 (a colleague's thread read beside one's own, a new thread, the filter by who holds a thread)
drive-inbox.mjs | dropped: checked by J16 step 1 (my turn rows), J16 step 2 (one conversation open), J16 step 3 (U drafts), J16 step 4 (dry-run send, E done), J16 step 5 (add to a need) and J16 step 6 (every conversation)
drive-index.mjs | dropped: checked by J19 step 1 (Dashboard figures), J7 step 7 (next person), J14 step 1 (full profile) and J20 step 6 (person page); its search step feeds the answer of a named outside people search
drive-job-blocks.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-job-width.mjs | green
drive-labels-two.mjs | dropped: checked by J33 step 3 (a client nobody holds) and J33 step 4 (the group labels over the People columns), and by J32 step 1 (the foot of the Clients list when a page of it does not answer)
drive-long-text.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-need-6a.mjs | dropped: checked by J21 step 1 (the four tabs, an empty need's three ways), J21 step 3 (the New client pop-up), J21 step 4 (the Searches tab), J21 step 5 (the funnel folds, a step filters People), J21 step 7 (the People tab) and J21 step 11 (the filled need) (journeys/specs/J21.spec.ts)
drive-need-added-person.mjs | dropped: checked by J37 step 1
drive-need-card.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-need-close.mjs | dropped: closing, its outcome and note, two at once, Undo and Reopen are checked by J34 steps 1 to 4, and the stopped search by J34 step 8
drive-need-criteria.mjs | dropped: the word rules and their formula editor are gone; the AI reads each person (public/app/ui/verdicts.test.ts, J12)
drive-need-crm-fold.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-need-doc.mjs | dropped: checked by J21 step 2, J21 step 8, J21 step 9 and J21 step 10 (journeys/specs/J21.spec.ts: the need document, its criteria with weights that total 100, signed notes, a file added and opened in the viewer, a recording block from the slash menu)
drive-need-found.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-need-panel.mjs | dropped: the panel is checked by J7 step 7, J14 steps 1 and 7, and J22 steps 4 and 5
drive-need-people-identity.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-need-real-people.mjs | dropped: checked by J7 step 4 (journeys/specs/J7.spec.ts: a need of the store that holds 10 people opens and its People table draws a line for each)
drive-need-reasons.mjs | dropped: checked by J22 step 1 to J22 step 6 (the reason pop-up and its Save rule, Skip, a criterion as the reason, the side panel, the profile, the weights that keep 100)
drive-need-search.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-need-starts.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-need-two-tabs.mjs | dropped: checked by J34 step 5 (an older tab never reopens a closed need)
drive-need-way-close.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-need.mjs | dropped: checked by J7 step 4 (columns), J7 step 5 (funnel filter), J7 step 7 (next person) and J8 step 1 to J8 step 12 (hide and move columns, sort, groups, filters, search, empty state, views, set status, CSV)
drive-needs-empty.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-needs-late-card.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-needs-requests.mjs | dropped: starting a need from a request is checked by J35 steps 4 and 5; the paging and the search by open-requests.test.ts
drive-newneed-addwin.mjs | dropped: the word rules and their formula editor are gone; the AI reads each person (public/app/ui/verdicts.test.ts, J12)
drive-newneed-autoread.mjs | dropped: checked by J35 steps 1 and 7
drive-newneed-calib.mjs | dropped: checked by J6 step 5 (the choices at the end of a new need, Calibrate later), J1 step 6 (Calibrate later), and J13 step 1 to J13 step 3 (journeys/specs/J13.spec.ts: two profiles side by side, the current assessment behind its switch, the pick and its reasons, the weights that move with no AI, What Moonshine learned and Use these weights, the choices kept in the need); its other steps measure a dock layout of the seed (640 px, rows under the dock) and ban the word CRM that the screens now say
drive-newneed-jdbox.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-newneed-keywords.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-newneed-notext.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-newneed-reread.mjs | dropped: checked by J35 steps 1 and 2
drive-newneed.mjs | dropped: checked by J6 step 1 to J6 step 8 (journeys/specs/J6.spec.ts: the client cards, a team and a CRM request, the job text with its tabs and name, the criteria with weights that total 100, the choices and Calibrate later, the sources and the runs with Saturday at 12:00, Create, Open the need) and J29 step 6 and J29 step 7 (the prompt and Boolean pop-ups of Or start over from); its other steps place the Criteria step against a drawing (design values 331, 411, 498), open a second app on localhost:5201, and run the first search on one named network only
drive-no-sample.mjs | green
drive-older-tab.mjs | dropped: its part A needs a second app that runs the code of before (OLD_BASE, commit ca6f9135) beside the new one on the same store, which this repository cannot start; its part B (the 426 answer of an older tab) is a step of that same comparison
drive-open-rule-people.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-open-rule-rest.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-people-chips.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-people-copy.mjs | dropped: checked by J24 step 1 to J24 step 6 (journeys/specs/J24.spec.ts: the People page over the CRM copy, its tiles, the find box, a view, the person beside the list, Add to a need, Sync now)
drive-people-r6.mjs | dropped: the People page over the CRM copy, its tiles, the person beside the list and Sync now are checked by J24 step 1 to J24 step 6 (journeys/specs/J24.spec.ts); its other steps check the hint and the CRM-write field of one named network's profile link (Q8, Q9), the import tile against the counts of the seed's invented database (Q7, 372 of 23,553), and judge fixes of padding and position (Q1, Q2, Q5, Q6); its Owner check (Q3) is the app fault drive-people-read8 and drive-review-fix-b keep
drive-people-read8.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-people.mjs | dropped: it checks the old ten-person People page (copy=0, the Client quick filter, the By need view) that Moonshine removed, as J20 step 2 and J20 step 4 sign; the rest is checked by J20 step 5, J20 step 7 to J20 step 11
drive-person-copy.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-person-full.mjs | dropped: it checks the "Get full info" button and its credit for the profile of one named outside people search (the invented profile carries that vendor's name as its source and the steps read that name on screen); the core names no outside people search
drive-place-pick.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-profile.mjs | dropped: checked by J14 step 2 (score tab), J14 step 3 (passages, clear), J14 step 4 (dry-run message), J14 step 5 (note), J14 step 6 (add to the CRM), J14 step 7 (next person) and J22 step 5 (skip with a reason on the profile)
drive-read-search-2.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-read-search.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-review-fix-b.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-run-size.mjs | dropped: it reads the run size through the credit sentence of one named outside people search and the answer shape of another; the core names no outside people search
drive-search-all.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-search-keep.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-search-own.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-search-panel.mjs | dropped: it feeds the answer of one named outside people search (window.O01PDL.apply with its source name) and checks that people search's no-credit sentence; the core names no outside people search
drive-search-screen.mjs | dropped: checked by J9 step 1 to J9 step 9 (journeys/specs/J9.spec.ts: the sentence box, the ways, Run search, the criteria of the new search, the run, its people ranked or the line that leads to the criteria, the need ranked again) and J11 step 1 to J11 step 6 (the searches of the need, the schedule, Run now, the criteria chips and the big table, the person beside it with Add to the need and Skip, what to loosen); 37 of its 46 steps wait for the search box and found-person panel of the seed that the page no longer draws, and others check the mark of one named network and the foot of a paid people search
drive-search-top.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-search-widen.mjs | dropped: the Widen row shows only when one named outside people search says it can widen (widenSupported); the core names no outside people search
drive-search.mjs | dropped: checked by J9 step 1 (the sentence lights its fields), J9 step 2 (the file, back to the sentence), J9 step 6 (run the search) and J10 step 1 to J10 step 6 (the hand-made search, its sections and chips); its other steps read the lists of one named network
drive-searches.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-sequences.mjs | dropped: checked by J15 step 1 to J15 step 9 (list and panel, timeline, step editor, wait of 4 days, dry-run preview, stop a person, ready sequences, checks, start)
drive-service-names.mjs | dropped: checked by J33 steps 1 and 2 (every screen says the service names the settings give, and none of an outside service when they give none)
drive-sidebar.mjs | dropped: checked by J23 step 1 to J23 step 7 (journeys/specs/J23.spec.ts, steps J23#1 to J23#7: client lines, the open need and its four lines, the "+" New need for this client, the top search, the collapsed bar)
drive-signout.mjs | dropped: checked by J31 step 5 to J31 step 7 and J31 step 11 (journeys/specs/J31.spec.ts: the account menu of the person chip by mouse and keyboard, Escape and a click outside, the collapsed side bar, a failing sign-out, a change not saved yet with Stay, the sign-out by keyboard, Welcome after it and after Back, no request leaving the machine); the menu's measured place (6 px above the chip, its width, at three window sizes) is not carried over
drive-similar-pop.mjs | dropped: checked by J30 step 1, J30 step 2, J30 step 3, J30 step 4 and J30 step 5 (journeys/specs/J30.spec.ts: the three ways to give a seed and up to 5 profiles, the parts and their editor, the depth and its pyramid, the cap with the server estimate and the foot, Use this search kept after a reload)
drive-similar-wire.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-small-texts.mjs | dropped: checked by J33 step 3 (the foot of the Clients list, a client page with no client, "In the CRM since", the foot of Contacts) and J33 step 4 (the group labels over the Clients columns); not carried over: measured layout (the Outreach funnel head on Home, the places of the Clients tiles)
drive-small-three.mjs | dropped: the sample marks of "Sends this week" on Team are checked by J33 step 3; the cards of Connections it looked for are no longer drawn (Connections is checked by J2 step 8 and J17); not carried over: measured layout (the Next run card of Searches, the style of the sample mark)
drive-stale-page-need.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-stale-page-real.mjs | dropped: checked by server/app/routes/v3/state-scope.test.ts (two pages over the real route and its 409), journeys/seed-drives/store-merge.test.ts (both add, no growth) and journeys/seed-drives/needs-pointer-property.test.ts (a pointer to a need that is gone names no need), which the checks run
drive-start.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-stored-places.mjs | dropped: checked by J32 steps 3 and 5 (a client's conversations) and J32 steps 4 and 5 (a note of a person's page), with the people in another order and with the person gone, and J32 step 2 (a stored holder who is not the reader is "A colleague")
drive-table-speed.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-team.mjs | dropped: checked by J18 step 1 (figures, member panel), J18 step 2 (keys), J18 step 3 (invite, dry run), J18 step 4 and J18 step 5 (rules of contact, the wait) and J18 step 6 (bring a person back)
drive-tips.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-welcome.mjs | dropped: checked by J31 step 1 to J31 step 4 and J31 step 8 to J31 step 11 (journeys/specs/J31.spec.ts: the five states of Welcome and their words, the faults of the fields, the refusals, the busy button, the first account and its team by keyboard, a session with no team, sign-in again, the invited account with its code, the entrance that runs once, less motion, no outside service named); the brand on Welcome is also J5 step 5; its measured phone layout (390x844) is not carried over
drive-words.mjs | dropped: checked by J33 steps 1 and 2 (every screen says the settings' role and stage words, else the product's own)
drive-writer-wait.mjs | dropped: its steps W1 and W4 compare the waiting scene with a drawing folder (design/boards/32-writer-animation, outside this repository) at the same moments; that folder is not in the repository
drive-years-line.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
drive-yes-reason.mjs | dropped: it clicked the old screens' markup, which the React screens replaced; the journeys walk these pages
found-once.test.ts | green
need-keys-uid.test.ts | green
needs-pointer-property.test.ts | green
reload-all.mjs | dropped: checked by the save-and-reload of J9 step 6, J8 step 9, J12 step 4, J12 step 8, J11 step 2, J14 step 5, J15 step 4, J16 step 4, J17 step 1, J18 step 3, J18 step 5, J19 step 7, J6 step 7, J20 step 8 and J24 step 5
save-check.mjs | dropped: checked by J32 steps 2 and 4 and J16 step 5 (what a page saves is in the database and is read again)
store-gen.test.ts | green
store-merge.test.ts | green
store-savebody.test.ts | green
uid-load.mjs | green
