/* The two drawings of Home: the people selected in each of the last weeks, and the funnel of the needs shown. */
import { Badge } from "@astryxdesign/core/Badge";
import { ClickableCard } from "@astryxdesign/core/ClickableCard";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import type { App, Need, Needs } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { Title, plus } from "../../_kit/react/page.tsx";
import { Ribbon } from "../need-parts.tsx";
import * as home from "../screen-home.ts";
import { APPSERVICE, APPWORDS } from "../words.ts";

const Legend = ({ of }: { of: { name: string; col: string }[] }) => (
  <span className="o01hm-leg">
    {of.map(l => (
      <span key={l.name}>
        <i style={{ background: l.col }} />
        {l.name}
      </span>
    ))}
  </span>
);

export function Weeks({ K, X }: { K: App; X: Needs }) {
  const w = home.weeks(X);
  return (
    <section className="o01hm-weeks">
      <Title
        end={
          w ? (
            <SegmentedControl
              label="Period"
              size="sm"
              value={String(w.days)}
              onChange={d => home.choose(K, { days: +d })}
            >
              <SegmentedControlItem value="7" label="1 week" data-s-days="7" />
              <SegmentedControlItem value="30" label="4 weeks" data-s-days="30" />
            </SegmentedControl>
          ) : null
        }
      >
        People selected per week
      </Title>
      {w ? (
        <>
          <div className="o01hm-sum">
            <b className="num">{w.now}</b>
            <span>in the last {w.days === 7 ? "week" : "4 weeks"}</span>
            {w.more == null ? null : (
              <Badge
                variant={w.more > 0 ? "success" : "neutral"}
                label={`${w.more > 0 ? "+" : ""}${w.more}%`}
                icon={<Icon name={w.more < 0 ? "trending-down" : "trending-up"} size={12} />}
              />
            )}
            <small>
              {w.before} in the {w.days === 7 ? "week" : "4 weeks"} before
            </small>
            <Legend
              of={[
                { name: APPSERVICE.searchHead, col: "var(--c0)" },
                { name: "CRM", col: "var(--c1)" }
              ]}
            />
          </div>
          <div className="o01hm-bars">
            {w.all.map((x, i) => (
              <span
                key={x.day}
                className={i < w.from ? "past" : ""}
                data-tip={`Week of ${x.day}: ${x.search} from ${APPSERVICE.search}, ${x.crm} from the CRM`}
              >
                <b className={`num ${x.n ? "" : "z"}`}>{x.n}</b>
                <span style={{ "--v": x.n / w.top }}>
                  <i style={{ flexGrow: x.crm, background: "var(--c1)" }} />
                  <i style={{ flexGrow: x.search, background: "var(--c0)" }} />
                </span>
                <small>{x.day}</small>
              </span>
            ))}
          </div>
        </>
      ) : (
        <p className="o01hm-none">
          {home.filtered()
            ? "No person selected in these needs in the last eight weeks."
            : "No person selected yet. The weeks fill in as people are selected in a need."}
        </p>
      )}
    </section>
  );
}

export function Funnel({ K, ns }: { K: App; ns: Need[] }) {
  const c = home.reachedBy(K, ns),
    layers = home.layers(K, ns);
  return (
    <section className="o01hm-funnel">
      <Title said={ns.length ? plus(ns.length, "open need") : null} end={ns.length ? <Legend of={layers} /> : null}>
        Outreach funnel
      </Title>
      {ns.length ? (
        <>
          <div className="o01hm-six">
            <Ribbon layers={layers} look={{ h: 150, pad: 0.1 }} />
            {c.map((v, i) => (
              <ClickableCard
                key={APPWORDS.KEYS[i]}
                variant="transparent"
                padding={0}
                className="o01hm-open o01hm-step"
                label={`${APPWORDS.short(i)}: ${v}`}
                style={{ "--v": c[0] ? Math.min(1, v / c[0]) : 0 }}
                data-go="o01-people"
                data-arg={`step=${APPWORDS.KEYS[i].toLowerCase()}`}
              >
                <span>{APPWORDS.short(i)}</span>
                <b className={`num o01hm-fig ${v ? "" : "z"}`}>{v}</b>
                <small>{i && c[i - 1] ? `${Math.round((100 * v) / c[i - 1])}%` : "\u00a0"}</small>
              </ClickableCard>
            ))}
          </div>
          <small>A percent is the share of the step before</small>
        </>
      ) : (
        <p className="o01hm-none">The funnel follows the people of the open needs.</p>
      )}
    </section>
  );
}
