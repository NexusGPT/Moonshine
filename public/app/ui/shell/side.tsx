/* The side bar: the brand, the search button, the pages with the clients among them, and the person. On a wide window it is
   Astryx's SideNav, folded to its icons when the person wants; on a phone the same parts stand in a sheet (phone.tsx). */
import type { ReactNode } from "react";
import { SideNav, SideNavItem, SideNavSection } from "@astryxdesign/core/SideNav";
import type { App } from "../../../../src/screen-types.ts";
import { address } from "../../_kit/app.ts";
import { APPMARK } from "../../_kit/brand.ts";
import { Html, Icon } from "../../_kit/react/kit.tsx";
import { O01INBOX } from "../screen-inbox.ts";
import { data } from "../search/state.ts";
import { shared } from "../shared.ts";
import { Account } from "./account.tsx";
import { clients, openCount } from "./clients.ts";
import { collapse, FRAME, show } from "./frame.ts";
import { Clients } from "./tree.tsx";

type Page = { go: string; label: string; icon: string; n?: number };

const inbox = (K: App) =>
  Number(O01INBOX?.waiting?.(K) ?? (data(K).real ? 0 : K.H.inbox_waiting || K.H.replies_waiting)) || 0;

/** the pages of the menu, in their groups; the clients stand before the last one */
export const menu = (K: App): [group: string, pages: Page[]][] => [
  [
    "",
    [
      { go: "o01-home", label: "Home", icon: "house" },
      { go: "o01-dash", label: "Dashboard", icon: "layout-dashboard" }
    ]
  ],
  [
    "Sourcing",
    [
      { go: "o01-needs", label: "Needs", icon: "briefcase", n: openCount(K) },
      { go: "o01-people", label: "People", icon: "users" }
    ]
  ],
  [
    "Outreach",
    [
      { go: "o01-sequences", label: "Sequences", icon: "workflow" },
      { go: "o01-inbox", label: "Inbox", icon: "inbox", n: inbox(K) }
    ]
  ],
  [
    "Setup",
    [
      { go: "o01-connections", label: "Connections", icon: "plug" },
      { go: "o01-team", label: "Team", icon: "users-round" }
    ]
  ]
];

/** the page of the menu the screen belongs to */
export const current = (K: App) => shared.SCREENS?.[K.S.view]?.nav || K.S.view;

function Item({ K, p, rail }: { K: App; p: Page; rail?: boolean }) {
  const on = current(K) === p.go,
    n = p.n ? <span className="cnt">{p.n}</span> : null;
  return (
    <SideNavItem
      className={`ni ${on ? "on" : ""}`}
      data-go={p.go}
      href={address(p.go)}
      label={p.label}
      isSelected={on}
      icon={
        <>
          <Icon name={p.icon} size={16} />
          {rail && p.go === "o01-inbox" ? n : null}
        </>
      }
      endContent={n ?? undefined}
      aria-label={rail && p.n ? `${p.label}, ${p.n}` : undefined}
    />
  );
}

/** what scrolls; `skip` leaves out what a phone has in its bottom bar, and the names of the groups with it */
export function Pages({ K, rail, skip }: { K: App; rail?: boolean; skip?: string[] }) {
  const list = clients(K),
    waits = list.reduce((sum, c) => sum + c.w, 0);
  return (
    <div className="nav">
      {menu(K).map(([group, all]) => {
        const items: ReactNode = all
          .filter(p => !skip?.includes(p.go))
          .map(p => <Item key={p.go} K={K} p={p} rail={rail} />);
        return [
          group !== "Setup" ? null : rail ? (
            <SideNavItem
              key="clients"
              className="ni o01clm"
              label="Clients"
              aria-label={waits ? `Clients, ${waits} waiting` : "Clients"}
              onClick={() => collapse(false)}
              icon={
                <>
                  <Icon name="building-2" />
                  {waits ? <span className="sbt b">{waits}</span> : null}
                </>
              }
            />
          ) : (
            <Clients key="clients" K={K} list={list} />
          ),
          group && !skip ? (
            <SideNavSection key={group} className="grp" title={group}>
              {items}
            </SideNavSection>
          ) : (
            items
          )
        ];
      })}
    </div>
  );
}

export const SearchButton = ({ K }: { K: App }) => (
  <button type="button" className="sfield" aria-label="Search or run" onClick={() => show({ search: true, sheet: "" })}>
    <Icon name="search" />
    <span>Search or run…</span>
    <Html html={K.kbd("mod K")} />
  </button>
);

export function Side({ K }: { K: App }) {
  const rail = FRAME.collapsed;
  return (
    <SideNav
      className="side"
      aria-label="Menu"
      collapsible={{ isCollapsed: rail, hasButton: false }}
      header={
        <div className="brand">
          <Html html={APPMARK.named()} />
          <button
            type="button"
            className="ib"
            data-act="collapse"
            data-tip={`${rail ? "Open" : "Collapse"}  [`}
            aria-label={`${rail ? "Open" : "Collapse"} the menu`}
            aria-expanded={!rail}
          >
            <Icon name="panel-left" />
          </button>
        </div>
      }
      topContent={<SearchButton K={K} />}
      footer={<Account K={K} />}
    >
      <Pages K={K} rail={rail} />
    </SideNav>
  );
}
