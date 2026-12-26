/* The one "Add to a sequence" of every page: the sequences these people can join, by name, each with how it stands now. */
import { DropdownMenu, type DropdownMenuButtonProps } from "@astryxdesign/core/DropdownMenu";
import type { App, Person } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { O01SEQ } from "../screen-sequences.ts";

type Props = {
  K: App;
  people: Person[];
  onPick: (sequence: { id: string; name: string }) => void;
  button?: Partial<DropdownMenuButtonProps>;
};

export function AddToSequence({ K, people, onPick, button }: Props) {
  const open = O01SEQ.open(people.map(p => p.id));
  return (
    <DropdownMenu
      button={{
        size: "sm",
        variant: "secondary",
        label: "Add to a sequence",
        icon: <Icon name="workflow" />,
        ...button
      }}
      items={
        open.length
          ? open.map(s => ({
              id: s.id,
              label: <span data-sq-into={s.id}>{s.name}</span>,
              description: `${s.state}, ${s.steps}`,
              onClick: () => onPick(s)
            }))
          : [
              {
                label: "No sequence to join: create one",
                icon: <Icon name="plus" />,
                onClick: () => K.go("o01-sequences", "state=new")
              }
            ]
      }
    />
  );
}
