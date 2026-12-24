/* The Team screen as React draws it: the painting with the team and its two parts, the members or the rules of contact, and
   beside them the panel of a member or of a person who is ruled out. screen-team.ts holds the state and the rules. */
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import type { ScreenView } from "../../../../src/screen-types.ts";
import { Head, plus } from "../../_kit/react/page.tsx";
import { Beside } from "../../_kit/react/side.tsx";
import { CREW } from "../screen-team.ts";
import { APPWORDS } from "../words.ts";
import { Invite } from "./invite.tsx";
import { MemberPage, MemberPanel, Question } from "./member.tsx";
import { Members } from "./members.tsx";
import { RuledOut, Rules } from "./rules.tsx";
import "./team.css";

const Team: ScreenView = ({ K, state }) => {
  CREW.follow(K, state);
  const { ui } = CREW,
    ms = CREW.members(K),
    m = ui.sel == null ? null : ms[ui.sel],
    { name, lead } = CREW.head(K, ms),
    open = CREW.data(K).openNeeds().length;
  const windows = (
    <>
      <Invite K={K} ms={ms} />
      <Question />
    </>
  );
  if (m && ui.full)
    return (
      <div className="o01cw">
        <MemberPage K={K} m={m} ms={ms} />
        {windows}
      </div>
    );
  return (
    <div className="o01cw">
      <Beside
        className="o01cw-page"
        side={m ? <MemberPanel K={K} m={m} ms={ms} /> : ui.ro == null ? null : <RuledOut key={ui.ro} K={K} ms={ms} />}
      >
        <Head
          title={!name ? "Your team" : /\bteam$/i.test(name) ? name : `${name} team`}
          said={[lead ? `${APPWORDS.role("lead")} ${lead}` : "", plus(open, "open need")].filter(Boolean).join(" · ")}
        >
          <SegmentedControl label="Part of the team" value={ui.tab} onChange={CREW.tab}>
            <SegmentedControlItem
              value="members"
              label={ms.length ? `Members ${ms.length}` : "Members"}
              data-s-tab="members"
            />
            <SegmentedControlItem value="rules" label="Rules of contact" data-s-tab="rules" />
          </SegmentedControl>
        </Head>
        <div className="ms-page">{ui.tab === "rules" ? <Rules K={K} ms={ms} /> : <Members K={K} ms={ms} />}</div>
      </Beside>
      {windows}
    </div>
  );
};

export default Team;
