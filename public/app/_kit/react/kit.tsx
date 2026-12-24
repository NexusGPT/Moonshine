/* The small parts every React screen shares: the app's icons, the logos drawn as text by the older code, a count that
   runs up, the team's faces and a person's score. Everything else a screen needs comes from Astryx. */
import "@astryxdesign/core/astryx.css";
import "./kit.css";
import { createElement, memo, useLayoutEffect, useRef } from "react";
import { Avatar } from "@astryxdesign/core/Avatar";
import { AvatarGroup } from "@astryxdesign/core/AvatarGroup";
import { Button, type ButtonProps } from "@astryxdesign/core/Button";
import type { Member, Person } from "../../../../src/screen-types.ts";

/** "file-check-2" as the icon set names it: FileCheck2 */
const pascal = (name: string) => name.replace(/(?:^|-)(\w)/g, (_, c: string) => c.toUpperCase());

/** One icon of the app's set (_vendor/lucide.min.js), drawn by React: K.icons() replaces its own <i>, which React cannot follow. */
export function Icon({ name, size = 14, className = "" }: { name: string; size?: number; className?: string }) {
  const parts = window.lucide?.icons?.[pascal(name)]?.[2] ?? [];
  return (
    <svg
      className={`ic ${className}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {parts.map(([tag, attrs]) => createElement(tag, { ...attrs, key: JSON.stringify(attrs) }))}
    </svg>
  );
}

/** HTML made by the older code, with its own escaping (a client's logo, a person's picture, the ribbon). Drawn again only when it changes. */
export const Html = memo(function Html({ html, className = "ms-html" }: { html: string; className?: string }) {
  // biome-ignore lint/security/noDangerouslySetInnerHtml: the app's own parts, which escape every value they draw
  return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
});

/** A button that looks like what it holds: a figure, a person, a word of a sentence. `label` is what a screen reader says. */
export const Press = ({ className = "", ...rest }: Omit<ButtonProps, "variant">) => (
  <Button {...rest} variant="ghost" className={`ms-press ${className}`} />
);

/** A figure that runs up from 0 when the screen opens and each time `run` changes. */
export function Count({ n, run }: { n: number; run: number }) {
  const el = useRef<HTMLElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `run` starts it again
  useLayoutEffect(() => {
    const text = el.current?.firstChild;
    const still =
      document.documentElement.classList.contains("still") || matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!text || still || !n) return;
    const t0 = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const f = Math.min(1, Math.max(0, now - t0) / 520);
      text.nodeValue = String(Math.round(n * (1 - (1 - f) ** 3)));
      if (f < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [n, run]);
  return (
    <b className="num" ref={el}>
      {n}
    </b>
  );
}

export function Face({ who, size = 24 }: { who: Member; size?: 20 | 24 | 28 | 36 }) {
  return <Avatar name={who.n} size={size} tooltip={false} className={who.me ? "ms-me" : ""} data-tip={who.n} />;
}

export function Faces({ who, size = 24 }: { who: Member[]; size?: 20 | 24 }) {
  if (!who.length) return null;
  return (
    <AvatarGroup size={size} aria-label={who.map(b => b.n).join(", ")}>
      {who.map(b => (
        <Face key={b.n} who={b} size={size} />
      ))}
    </AvatarGroup>
  );
}

/** A person's score as a ring; nothing for a person who has none yet. */
export function Score({ of: p, size = 28 }: { of: Person; size?: number }) {
  if (p.score == null) return null;
  return (
    <span className="ring" style={{ "--s": `${size}px`, "--v": p.score }} data-tip={`Score ${p.score} of 100`}>
      <b>{p.score}</b>
    </span>
  );
}
