/* A screen drawn by React inside the page's #view, beside the screens that return their HTML as text. app.ts opens one
   when the person moves to it, draws it again on each K.redraw() and closes it before the next screen draws. */
import { createElement, type ComponentProps } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { Theme } from "@astryxdesign/core/theme";
import type { App, ScreenView } from "../../../../src/screen-types.ts";
import { theme } from "./theme.ts";

export type OpenView = { draw(K: App, state: string): void; close(): void };

/** Opens `View` in `box`. A draw keeps what React holds: the text being typed, the focus, an open menu. */
export function openView(box: HTMLElement, View: ScreenView): OpenView {
  box.classList.add("ms-react");
  const root = createRoot(box);
  return {
    /* drawn before it returns, as a text screen is: the code that asks for a redraw reads the page on its next line */
    draw(K, state) {
      const page: ComponentProps<typeof Theme> = { theme, mode: "light", children: createElement(View, { K, state }) };
      flushSync(() => root.render(createElement(Theme, page)));
    },
    close: () => root.unmount()
  };
}
