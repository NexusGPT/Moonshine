/* The search box (mod K) and the list of the keyboard shortcuts, as they are drawn. What the box finds is in search.ts. */
import { Fragment, useEffect } from "react";
import { CommandPalette, CommandPaletteInput, useCommandPaletteContext } from "@astryxdesign/core/CommandPalette";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { Layout, LayoutContent } from "@astryxdesign/core/Layout";
import type { App } from "../../../../src/screen-types.ts";
import { APP } from "../../_kit/app.ts";
import { Html, Icon } from "../../_kit/react/kit.tsx";
import { shared } from "../shared.ts";
import { FRAME, show } from "./frame.ts";
import { cut, find, PAGES, type Found } from "./search.ts";
import "./search.css";

let found: Found[] = [];
const source = {
  bootstrap: () => (found = find(APP, "")),
  search: (text: string) => (found = find(APP, text))
};

/** The field. The first line is always the marked one, so Enter opens it. */
function Field({ K }: { K: App }) {
  const box = useCommandPaletteContext(),
    { highlightedIndex = 0, setHighlightedIndex, selectableItems, search = "" } = box ?? {};
  useEffect(() => {
    if (highlightedIndex < 0 && selectableItems?.length) setHighlightedIndex?.(0);
  }, [highlightedIndex, selectableItems, setHighlightedIndex]);
  return (
    <CommandPaletteInput
      id="cmdq"
      label="Search or run"
      placeholder="Search people, or type a command…"
      endContent={<Html html={K.kbd("Esc")} />}
      /* pressed before the list has followed the typing: the first line of what is typed, not of the list still shown */
      onKeyDown={e => {
        if (e.key !== "Enter" || e.nativeEvent.isComposing || highlightedIndex > 0) return;
        e.preventDefault();
        const first = find(K, search)[0];
        if (!first) return;
        box?.onClose();
        first.run();
      }}
    />
  );
}

const Marked = ({ r, q }: { r: Found; q: string }) => (
  <>
    {r.lead}
    {cut(r.label, q).map((piece, i) =>
      // biome-ignore lint/suspicious/noArrayIndexKey: the pieces of one text have no other name
      i % 2 ? <mark key={i}>{piece}</mark> : <Fragment key={i}>{piece}</Fragment>
    )}
  </>
);

function Line({ K, r }: { K: App; r: Found }) {
  const q = useCommandPaletteContext()?.search.trim() ?? "";
  if (r.dot)
    return (
      <span className="co two">
        <span className={`o01cl-d ${r.dot}`} />
        <span className="t">
          <b>
            <Marked r={r} q={q} />
          </b>
          {r.sub ? (
            <small>
              <Marked r={{ ...r, label: r.sub, lead: "" }} q={r.id.startsWith("n:") ? q : ""} />
            </small>
          ) : null}
        </span>
      </span>
    );
  return (
    <span className="co">
      {r.person ? (
        <Html html={K.av(r.person, 22)} />
      ) : (
        <span className="tile sm t-soft">
          <Icon name={r.icon ?? "square"} />
        </span>
      )}
      <span>{r.label}</span>
      {r.person ? <small className="muted">{r.person.current}</small> : null}
      <span className="sp" />
      {r.keys ? <Html html={K.kbd(r.keys)} /> : null}
    </span>
  );
}

export function Search({ K }: { K: App }) {
  return (
    <CommandPalette<Found>
      id="cmd"
      className="ms-search"
      label="Search or run"
      isOpen={FRAME.search}
      onOpenChange={search => show({ search })}
      width={620}
      searchSource={source}
      emptySearchText="Nothing matches."
      input={<Field K={K} />}
      renderItem={r => <Line K={K} r={r} />}
      onValueChange={id => found.find(r => r.id === id)?.run()}
      footer={
        <div className="cf">
          <span>
            <Html html={K.kbd("↑") + K.kbd("↓")} /> move
          </span>
          <span>
            <Html html={K.kbd("↵")} /> run
          </span>
          <span className="sp" />
          <span>
            <Html html={K.kbd("mod K")} /> open anywhere
          </span>
        </div>
      }
    />
  );
}

const HELP = (): [string, [string, string][]][] => [
  [
    "Everywhere",
    [
      ["mod K", "Search and commands"],
      ...PAGES.flatMap(([v, l]): [string, string][] => {
        const title = shared.SCREENS?.[v]?.title;
        return title ? [[`G ${l.toUpperCase()}`, `Go to ${title}`]] : [];
      }),
      ["N", "New need"],
      ["/", "Find a person"],
      ["[", "Collapse the menu"],
      ["?", "This list"],
      ["Esc", "Close what is open"]
    ]
  ],
  [
    "On a person of a need",
    [
      ["J K", "Next and previous person"],
      ["S", "Select"],
      ["X", "Skip"]
    ]
  ],
  [
    "In the Inbox",
    [
      ["J K", "Next and previous conversation"],
      ["/", "Find a person"],
      ["R", "Write a reply"],
      ["U", "Use the draft"],
      ["E", "Done"],
      ["P", "Show the profile"]
    ]
  ]
];

export function Shortcuts({ K }: { K: App }) {
  const close = () => show({ help: false });
  return (
    <Dialog id="help" className="ms-keys" isOpen={FRAME.help} onOpenChange={close} width={640} maxHeight="86vh">
      <Layout
        header={
          <DialogHeader
            title={
              <span className="ms-keys-t">
                <Icon name="keyboard" /> Keyboard shortcuts
              </span>
            }
            onOpenChange={close}
          />
        }
        content={
          <LayoutContent>
            <div className="sg">
              {HELP().map(([title, keys]) => (
                <div key={title}>
                  <h3>{title}</h3>
                  {keys.map(([key, does]) => (
                    <div key={key} className="sr">
                      <span>{does}</span>
                      <Html html={K.kbd(key)} />
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </LayoutContent>
        }
      />
    </Dialog>
  );
}
