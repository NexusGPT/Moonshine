/* What every React screen is laid out with. The screen's own parts stand between these; nothing here knows what it shows. */
import "./page.css";
import type { ComponentProps, ReactNode } from "react";
import { Heading } from "@astryxdesign/core/Heading";
import { Sky } from "./sky.tsx";

/** The painting at the head: the title, what matters in a few words beside it, and the controls of the screen (children). */
export const Head = (props: { title: ReactNode; said?: ReactNode; className?: string; children?: ReactNode }) => (
  <Sky className={`ms-head ${props.className ?? ""}`}>
    <div className="ms-said">
      <Heading level={1}>{props.title}</Heading>
      {props.said ? <p>{props.said}</p> : null}
    </div>
    {props.children ? <div className="ms-bar">{props.children}</div> : null}
  </Sky>
);

/** A page with nothing to show: the painting alone, with why, and what to do. `does` is a row of buttons. */
export const Blank = ({
  title,
  said,
  does,
  children,
  className = "",
  ...rest
}: Omit<ComponentProps<"div">, "title"> & { title: ReactNode; said?: ReactNode; does?: ReactNode }) => (
  <div className={`ms-screen ${className}`} {...rest}>
    <Sky className="first">
      <Heading level={1}>{title}</Heading>
      {said ? <p>{said}</p> : null}
      {does ? <div className="ms-ways">{does}</div> : null}
      {children}
    </Sky>
  </div>
);

/** The heading of a section, a few words beside it and what can be done to it at the end of the line. */
export const Title = ({ children, said, end }: { children: ReactNode; said?: ReactNode; end?: ReactNode }) => (
  <div className="ms-h">
    <Heading level={2}>{children}</Heading>
    {said ? <small>{said}</small> : null}
    {end ? <div className="ms-end">{end}</div> : null}
  </div>
);

/** One figure with its name over it and what it is made of under it; `Figures` holds a few beside each other. */
export const Figure = (props: { name: string; value: ReactNode; quiet?: boolean; children?: ReactNode }) => (
  <div className="ms-fig">
    <span>{props.name}</span>
    <b className={`num ${props.quiet ? "z" : ""}`}>{props.value}</b>
    {props.children}
  </div>
);
export const Figures = ({ children }: { children: ReactNode }) => <div className="ms-figs">{children}</div>;

export const plus = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
