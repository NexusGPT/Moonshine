_vendor-live/drive-pdl-store.mjs | dropped: needs a vendor key and the vendor's live service; the lane people-search-pdl carries it as a live check
_vendor-live/drive-renidly-full.mjs | dropped: needs a vendor key and the vendor's live service; the lane people-search-renidly carries it as a live check
_vendor-live/drive-renidly-info.mjs | dropped: needs a vendor key and the vendor's live service; the lane people-search-renidly carries it as a live check
_vendor-live/drive-renidly-run.mjs | dropped: needs a vendor key and the vendor's live service; the lane people-search-renidly carries it as a live check
check-copy-client.mjs | green
check-decide-level.mjs | green
check-decide-page.mjs | green
check-decide-r2.mjs | green
check-decide-short.mjs | green
check-decide-year.mjs | green
check-decide.mjs | green
check-full-through.mjs | green
check-gate-note.mjs | dropped: the gate note of the full profile is not in Moonshine (no data-sr-gate in public/app/ui; a person who fails a must-have shows the ring tip "Out of the list: fails a must-have" in the table), and the script feeds the answer of a named outside people search
check-open-rule.mjs | green
check-password-min.mjs | green
check-view-uses.mjs | green
drive-brief-type.mjs | green
drive-client-decides.mjs | green
drive-client-logos.mjs | todo: seed-drives-needs-data
drive-client-records.mjs | todo: seed-drives-fixtures
drive-client-review3.mjs | green
drive-client-tabs.mjs | todo: seed-drives-needs-data
drive-client.mjs | dropped: checked by J25 step 2, J25 step 3, J25 step 5 and J25 step 6 (journeys/specs/J25.spec.mjs: the way in from the Clients list, the frame with its nine tabs and the Overview tiles, a card unfolded, the pop-up with find, Open the tab and Escape)
drive-clients-read7.mjs | todo: seed-drives-timeout
drive-clients.mjs | todo: seed-drives-timeout
drive-closed-everywhere.mjs | todo: seed-drives-fixtures: the sample copy answers in the page's sample mode, but the script's sample front opens addresses without nostore=1 over a faked store, so the page runs in real mode and its copy routes are answered 404 by the script; a sample run needs the sample mode and a store at once, which the page never has (K3 sample, setup)
drive-connections-cards.mjs | dropped: it checks the Connections cards of named providers (a messaging broker's accounts, a mail provider's status, a named people search's key and credits), which Moonshine does not draw; the neutral Connections screen is checked by J17 step 1 to J17 step 6
drive-connections.mjs | dropped: it checks the Connections cards of named providers (a network signed in through its broker, a mail provider's sign-in page, a people search's credits), which Moonshine does not draw; the neutral Connections screen is checked by J17 step 1 to J17 step 6 and its Team tab by J18 step 7
drive-cost-line.mjs | dropped: it checks the credit lines of two named outside people searches (their prices and answer shapes), which the core does not name
drive-crit-add.mjs | green
drive-crit-clear.mjs | green
drive-crit-redraft.mjs | green
drive-criteria-check.mjs | green
drive-criteria.mjs | green
drive-crm-write.mjs | green
drive-dash-names.mjs | green
drive-dash.mjs | dropped: checked by J19 step 1 (tiles and the Selected panel), J19 step 2 (split per need, expand), J19 step 3 (Escape), J19 step 4 (member row), J19 step 5 (week and source split), J19 step 6 (edit mode, resize, remove) and J19 step 7 (add Reply rate, kept after reload)
drive-empty-spacing.mjs | todo: seed-drives-timeout: the Clients empty block is fixed (drive-empty-sweep measures it centred at 1280x800); in two runs this script lost its app (connection refused) at the Needs page after the CRM pop-up, before it reached the Clients page
drive-empty-sweep.mjs | green
drive-empty-view.mjs | todo: seed-drives-fixtures
drive-empty.mjs | todo: seed-drives-timeout
drive-file-viewer.mjs | dropped: it reads invented PowerPoint and Word files from journeys/seed-drives/fixtures/viewer/, a folder that is not in the repository; the viewer opened from a person's Files is checked by J26 step 2
drive-found-once.mjs | green
drive-home-first.mjs | green
drive-icons.mjs | green
drive-inbox-made.mjs | todo: seed-drives-fixtures
drive-inbox-threads.mjs | green
drive-inbox.mjs | dropped: checked by J16 step 1 (my turn rows), J16 step 2 (one conversation open), J16 step 3 (U drafts), J16 step 4 (dry-run send, E done), J16 step 5 (add to a need) and J16 step 6 (every conversation)
drive-index.mjs | dropped: checked by J19 step 1 (Dashboard tiles), J7 step 7 (next person), J14 step 1 (full profile) and J20 step 6 (person page); its search step feeds the answer of a named outside people search
drive-job-blocks.mjs | green
drive-job-width.mjs | green
drive-labels-two.mjs | todo: seed-drives-timeout
drive-long-text.mjs | green
drive-need-6a.mjs | dropped: checked by J21 step 1 (the four tabs, an empty need's three ways), J21 step 3 (the New client pop-up), J21 step 4 (the Searches tab), J21 step 5 (the funnel folds, a step filters People), J21 step 7 (the People tab) and J21 step 11 (the filled need) (journeys/specs/J21.spec.mjs)
drive-need-added-person.mjs | green
drive-need-card.mjs | green
drive-need-close.mjs | todo: seed-drives-timeout
drive-need-criteria.mjs | green
drive-need-doc.mjs | dropped: checked by J21 step 2, J21 step 8, J21 step 9 and J21 step 10 (journeys/specs/J21.spec.mjs: the need document, its criteria with weights that total 100, signed notes, a file added and opened in the viewer, a recording block from the slash menu)
drive-need-found.mjs | green
drive-need-panel.mjs | green
drive-need-people-identity.mjs | todo: seed-drives-fixtures
drive-need-real-people.mjs | dropped: checked by J7 step 4 (journeys/specs/J7.spec.mjs: a need of the store that holds 10 people opens and its People table draws a line for each)
drive-need-reasons.mjs | dropped: checked by J22 step 1 to J22 step 6 (the reason pop-up and its Save rule, Skip, a criterion as the reason, the side panel, the profile, the weights that keep 100)
drive-need-search.mjs | green
drive-need-starts.mjs | green
drive-need-two-tabs.mjs | green
drive-need-way-close.mjs | green
drive-need.mjs | dropped: checked by J7 step 4 (columns), J7 step 5 (funnel filter), J7 step 7 (next person) and J8 step 1 to J8 step 12 (hide and move columns, sort, groups, filters, search, empty state, views, set status, CSV)
drive-needs-empty.mjs | green
drive-needs-late-card.mjs | green
drive-needs-requests.mjs | green
drive-newneed-addwin.mjs | green
drive-newneed-autoread.mjs | green
drive-newneed-calib.mjs | todo: seed-drives-timeout
drive-newneed-jdbox.mjs | green
drive-newneed-keywords.mjs | green
drive-newneed-notext.mjs | green
drive-newneed-reread.mjs | green
drive-newneed.mjs | todo: seed-drives-timeout
drive-no-sample.mjs | todo: seed-drives-steps-differ
drive-older-tab.mjs | dropped: its part A needs a second app that runs the code of before (OLD_BASE, commit ca6f9135) beside the new one on the same store, which this repository cannot start; its part B (the 426 answer of an older tab) is a step of that same comparison
drive-open-rule-people.mjs | green
drive-open-rule-rest.mjs | todo: seed-drives-timeout
drive-people-chips.mjs | green
drive-people-copy.mjs | dropped: checked by J24 step 1 to J24 step 6 (journeys/specs/J24.spec.mjs: the People page over the CRM copy, its tiles, the find box, a view, the person beside the list, Add to a need, Sync now)
drive-people-r6.mjs | todo: seed-drives-timeout
drive-people-read8.mjs | todo: app-fault: the sample copy answers (P1, P4, P5 hold); left: P2 the Owner cells of the app's own sample people show the short name ("Aline D.") with the whole name in the tip where the whole name fits (screen-people.js fitChips), and in real mode the seed holds no owner and a running import, so no Owner cell and no CRM time to measure (P2, P3)
drive-people.mjs | dropped: it checks the old ten-person People page (copy=0, the Client quick filter, the By need view) that Moonshine removed, as J20 step 2 and J20 step 4 sign; the rest is checked by J20 step 5, J20 step 7 to J20 step 11
drive-person-copy.mjs | green
drive-person-full.mjs | dropped: it checks the "Get full info" button and its credit for the profile of one named outside people search (the invented profile carries that vendor's name as its source and the steps read that name on screen); the core names no outside people search
drive-place-pick.mjs | todo: app-fault
drive-profile.mjs | dropped: checked by J14 step 2 (score tab), J14 step 3 (passages, clear), J14 step 4 (dry-run message), J14 step 5 (note), J14 step 6 (add to the CRM), J14 step 7 (next person) and J22 step 5 (skip with a reason on the profile)
drive-read-search.mjs | todo: seed-drives-steps-differ
drive-review-fix-b.mjs | todo: seed-drives-timeout
drive-run-size.mjs | dropped: it reads the run size through the credit sentence of one named outside people search and the answer shape of another; the core names no outside people search
drive-search-all.mjs | todo: seed-drives-steps-differ
drive-search-keep.mjs | todo: seed-drives-timing
drive-search-own.mjs | green
drive-search-panel.mjs | dropped: it feeds the answer of one named outside people search (window.O01PDL.apply with its source name) and checks that people search's no-credit sentence; the core names no outside people search
drive-search-screen.mjs | todo: seed-drives-timeout
drive-search-top.mjs | green
drive-search-widen.mjs | dropped: the Widen row shows only when one named outside people search says it can widen (widenSupported); the core names no outside people search
drive-search.mjs | dropped: checked by J9 step 1 (the sentence lights its fields), J9 step 2 (the file, back to the sentence), J9 step 6 (run the search) and J10 step 1 to J10 step 6 (the hand-made search, its sections and chips); its other steps read the lists of one named network
drive-searches.mjs | green
drive-sequences.mjs | dropped: checked by J15 step 1 to J15 step 9 (list and panel, timeline, step editor, wait of 4 days, dry-run preview, stop a person, ready sequences, checks, start)
drive-service-names.mjs | green
drive-sidebar.mjs | dropped: checked by J23 step 1 to J23 step 7 (journeys/specs/J23.spec.mjs, steps J23#1 to J23#7: client lines, the open need and its four lines, the "+" New need for this client, the top search, the collapsed bar)
drive-signout.mjs | green
drive-similar-pop.mjs | dropped: checked by J30 step 1, J30 step 2, J30 step 3, J30 step 4 and J30 step 5 (journeys/specs/J30.spec.mjs: the three ways to give a seed and up to 5 profiles, the parts and their editor, the depth and its pyramid, the cap with the server estimate and the foot, Use this search kept after a reload)
drive-similar-wire.mjs | green
drive-small-texts.mjs | todo: app-fault: the sample copy answers and the client page reads (S5, S6 hold on Brivane Group); left at 1280x800 only: S2c the Town item of the Clients Columns menu cannot be clicked (not visible in the menu), S7 real the tiles strip of the Clients page is 97 px high, not 83.3
drive-small-three.mjs | green
drive-stale-page-need.mjs | green
drive-stale-page-real.mjs | green
drive-start.mjs | todo: app-fault: one blocking request at the start of Clients, Needs and a need; People keeps a second one, the copy check (GET /api/v3/copy), because its first paint depends on it and the start read does not carry the copy's counts; so S1 and S4 fail on People only
drive-stored-places.mjs | todo: seed-drives-fixtures
drive-table-speed.mjs | todo: seed-drives-timing
drive-team.mjs | dropped: checked by J18 step 1 (figures, member panel), J18 step 2 (keys), J18 step 3 (invite, dry run), J18 step 4 and J18 step 5 (rules of contact, the wait) and J18 step 6 (bring a person back)
drive-tips.mjs | todo: seed-drives-timeout
drive-welcome.mjs | green
drive-words.mjs | green
drive-writer-wait.mjs | dropped: its steps W1 and W4 compare the waiting scene with a drawing folder (design/boards/32-writer-animation, outside this repository) at the same moments; that folder is not in the repository
drive-years-line.mjs | green
drive-yes-reason.mjs | green
found-once.test.mjs | green
need-keys-uid.test.mjs | green
needs-pointer-property.test.mjs | green
reload-all.mjs | dropped: checked by the save-and-reload of J9 step 6, J8 step 9, J12 step 4, J12 step 8, J11 step 2, J14 step 5, J15 step 4, J16 step 4, J17 step 1, J18 step 3, J18 step 5, J19 step 7, J6 step 7, J20 step 8 and J24 step 5
save-check.mjs | green
store-gen.test.mjs | green
store-merge.test.mjs | green
store-savebody.test.mjs | green
uid-load.mjs | green
