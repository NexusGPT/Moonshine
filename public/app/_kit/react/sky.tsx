/* The painting at the head of a React screen: the screen's title and its controls stand on it. */
import "./sky.css";
import type { ReactNode } from "react";
import { APPBRAND } from "../../ui/words.ts";

/** an agency that gives the app its own name gets its own colour, not Moonshine's painting */
const own = () => APPBRAND.name !== "Moonshine";

/* asked for with the code of the screen, not once the page is drawn: the painting and its typeface are there from the start */
if (!own()) new Image().src = new URL("./moonrise.webp", import.meta.url).href;
document.fonts.load('500 22px "EB Garamond"');

export const Sky = ({ className, children }: { className: string; children: ReactNode }) => (
  <header className={`ms-sky ${own() ? "own" : ""} ${className}`}>{children}</header>
);
