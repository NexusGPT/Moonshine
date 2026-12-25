/* The Sequences screen as React draws it: the list, or one sequence, and what lies over them. screen-sequences.ts holds the
   state; every control calls it. */
import { useEffect, useLayoutEffect, useRef } from "react";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { List, ListItem } from "@astryxdesign/core/List";
import type { ScreenView } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { Title } from "../../_kit/react/page.tsx";
import { Sky } from "../../_kit/react/sky.tsx";
import { SEQ } from "../screen-sequences.ts";
import { APPBRAND } from "../words.ts";
import { AddPeople } from "./add.tsx";
import { Preview } from "./editor.tsx";
import { Listed } from "./list.tsx";
import { NewSequence } from "./new.tsx";
import { One } from "./one.tsx";
import { length } from "./parts.tsx";
import "./sequences.css";

/** No sequence yet: what one is, and the starts. screen-sequences.ts opens New sequence on a click of data-sq-new. */
const First = () => (
  <div className="ms-screen o01sq" data-e29-empty="sequences">
    <Sky className="first">
      <Heading level={1}>No sequence yet</Heading>
      <p>
        A sequence is a series of messages that {APPBRAND.name} prepares for you, with a wait between each. It stops for
        a person who replies.
      </p>
      <Card className="o01sq-first">
        <Title>Start from</Title>
        <List hasDividers>
          {SEQ.READY.slice(0, 3).map(r => (
            <ListItem
              key={r.id}
              label={r.name}
              description={r.best}
              endContent={<small>{length(r)}</small>}
              onClick={() => {}}
              data-sq-new=""
              data-sq-pick={r.id}
            />
          ))}
          <ListItem
            label="A blank sequence"
            description="Write every step yourself"
            endContent={<Icon name="arrow-right" />}
            onClick={() => {}}
            data-sq-new=""
            data-sq-pick="blank"
          />
        </List>
      </Card>
    </Sky>
  </div>
);

const Sequences: ScreenView = ({ K, state }) => {
  const s = SEQ.open(K, state),
    { Q } = SEQ,
    one = Q.mode === "list" ? undefined : s,
    top = useRef<HTMLDivElement>(null),
    page = one ? `${one.id} ${Q.mode}` : "list";
  useEffect(SEQ.readAccounts, []);
  /* another page of the screen starts at its top */
  // biome-ignore lint/correctness/useExhaustiveDependencies: `page` is what starts it
  useLayoutEffect(() => {
    top.current?.closest(".scr")?.scrollTo(0, 0);
  }, [page]);
  if (Q.mode === "list" && SEQ.isEmpty(K)) return <First />;
  return (
    <>
      <div ref={top} />
      {one ? <One K={K} s={one} /> : <Listed K={K} beside={s} />}
      {Q.over === "new" ? <NewSequence K={K} /> : null}
      {Q.over === "add" && one ? <AddPeople K={K} s={one} /> : null}
      {Q.over === "preview" && one ? <Preview K={K} s={one} /> : null}
    </>
  );
};

export default Sequences;
