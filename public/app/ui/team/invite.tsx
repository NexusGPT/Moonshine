/* The invitation of a member: who, the role and the needs to share; beside it what the member does first and the rules they follow. */
import { Button } from "@astryxdesign/core/Button";
import { CheckboxList, CheckboxListItem } from "@astryxdesign/core/CheckboxList";
import { RadioList, RadioListItem } from "@astryxdesign/core/RadioList";
import { TextInput } from "@astryxdesign/core/TextInput";
import type { App } from "../../../../src/screen-types.ts";
import { Faces, Icon } from "../../_kit/react/kit.tsx";
import { Window } from "../../_kit/react/window.tsx";
import { Logo } from "../need-parts.tsx";
import { CREW, type MemberRow } from "../screen-team.ts";
import { APPBRAND, APPWORDS } from "../words.ts";

const { ui, set } = CREW;
const DOES: { [role: string]: string } = {
  recruiter: "Runs needs, searches and sequences",
  lead: "Also changes the team and its rules"
};

export function Invite({ K, ms }: { K: App; ms: MemberRow[] }) {
  const v = ui.invite;
  if (!v) return null;
  const close = () => set({ invite: null }),
    change = (to: Partial<typeof v>) => set({ invite: { ...v, ...to } }),
    { lim, who } = CREW.R;
  return (
    <Window
      title={`Invite a member to ${CREW.head(K, ms).name}`}
      width={820}
      purpose="form"
      onClose={close}
      data-tm-invite-form=""
      footer={
        <>
          {CREW.signedIn() ? null : <small>Dry run: {APPBRAND.name} sends nothing for real.</small>}
          <span className="ms-end">
            <Button variant="secondary" label="Cancel" onClick={close} />
            <Button
              variant="primary"
              label="Send the invitation"
              icon={<Icon name="send" />}
              isDisabled={!CREW.mailOk()}
              isLoading={ui.inviting}
              tooltip={CREW.mailOk() ? undefined : "Type the work email to send"}
              onClick={CREW.send}
              data-s-send=""
            />
          </span>
        </>
      }
    >
      <div className="o01cw-form">
        <div>
          <TextInput
            type="email"
            label="Work email"
            placeholder="person2@example.com"
            startIcon={<Icon name="mail" />}
            hasAutoFocus={new URLSearchParams(location.search).get("still") !== "1"}
            value={v.mail}
            onChange={mail => change({ mail })}
            onEnter={CREW.send}
            data-s-mail=""
          />
          <RadioList label="Role" size="sm" value={v.role} onChange={role => change({ role })} data-tm-roles="">
            {CREW.ROLES.map((r, i) => (
              <RadioListItem key={r} value={r} label={APPWORDS.role(r)} description={DOES[r]} data-s-role={i} />
            ))}
          </RadioList>
          <CheckboxList
            label="Needs to share"
            density="compact"
            hasDividers
            value={v.share.map(String)}
            onChange={share => change({ share: share.map(Number) })}
          >
            {CREW.data(K)
              .openNeeds()
              .map(({ n }) => (
                <CheckboxListItem
                  key={n.i}
                  value={String(n.i)}
                  label={
                    <span className="ms-who">
                      <Logo K={K} n={n} size="sm" />
                      <span>
                        {n.need}
                        <small>
                          {n.client} · {n.clientTeam}
                        </small>
                      </span>
                    </span>
                  }
                  endContent={<Faces who={n.own || []} size={20} />}
                  data-s-share={n.i}
                />
              ))}
          </CheckboxList>
        </div>
        <div className="o01cw-first-day">
          <b>On the first sign-in</b>
          <ol>
            {CREW.ACC.map(([name], i) => (
              <li key={name}>
                Connect {name}
                <small>
                  {i === 1 ? "Only with a seat for paid messages" : "Sends go from the member's own account"}
                </small>
              </li>
            ))}
          </ol>
          <b>Rules the member follows</b>
          <ul>
            <li>
              {lim.inv} invitations, {lim.msg} messages a day
            </li>
            <li>Second contact after {CREW.waitOf()} days</li>
            <li>{CREW.clientList(K).length} clients ruled out</li>
            <li>{CREW.WHO[who][0]}</li>
          </ul>
        </div>
      </div>
    </Window>
  );
}
