/* The person at the foot of the side bar. With a session in the page (the store's start read named a person) it is a button
   that opens the account menu above it; with none (a test opening, the store off) it is plain. */
import { useEffect, useRef, useState } from "react";
import { DropdownMenu, DropdownMenuItem } from "@astryxdesign/core/DropdownMenu";
import type { App } from "../../../../src/screen-types.ts";
import { Icon } from "../../_kit/react/kit.tsx";
import { DEMO_URL } from "../demo.ts";
import { data } from "../search/state.ts";
import { AppStore } from "../store.ts";
import { signOut } from "./sign-out.ts";
import { who } from "./who.ts";

export function Account({ K, wide }: { K: App; wide?: boolean }) {
  const { name, sub } = who(K, data(K).real),
    [open, setOpen] = useState(false),
    [step, setStep] = useState<"" | "going" | "unsaved">(""),
    first = useRef<HTMLDivElement>(null),
    signedIn = AppStore && !AppStore.off ? AppStore.me() : null;
  /* the menu says something new: the focus goes to its first line */
  useEffect(() => {
    if (step) first.current?.focus();
  }, [step]);
  const chip = (
    <>
      <span className="av self" data-me-ini="">
        {(name[0] ?? "?").toUpperCase()}
      </span>
      <span className="t">
        <b data-me-name="">{name}</b>
        <small data-me-sub="" title={sub}>
          {sub}
        </small>
      </span>
    </>
  );
  if (!signedIn) return <div className="me plain">{chip}</div>;
  const leave = async (force: boolean) => {
    setStep("going");
    const how = await signOut(force);
    if (how === "left") return;
    setStep(how === "unsaved" ? "unsaved" : "");
    if (how === "failed") {
      setOpen(false);
      K.toast("Sign-out did not work. Try again.");
    }
  };
  return (
    <DropdownMenu
      className="me-menu"
      placement="above"
      menuWidth={wide ? undefined : 220}
      isMenuOpen={open}
      onOpenChange={on => {
        if (step === "going") return;
        setOpen(on);
        if (!on) setStep("");
      }}
      header={
        <div className="me-mh">
          <b>{name}</b>
          <small title={signedIn.email}>{signedIn.email}</small>
          {step === "unsaved" ? (
            <span className="ns" role="alert">
              A change is not saved yet.
            </span>
          ) : null}
        </div>
      }
      renderTrigger={trigger => (
        <button {...trigger} type="button" className="me" data-me-menu="" aria-label={`Account of ${name}`}>
          {chip}
          <Icon name="chevrons-up-down" />
        </button>
      )}
    >
      {step === "going" ? (
        <DropdownMenuItem
          ref={first}
          icon={<Icon name="loader-circle" className="spin" />}
          label="Signing out"
          hasCloseOnSelect={false}
          aria-busy
          data-me-going=""
        />
      ) : step === "unsaved" ? (
        <>
          <DropdownMenuItem ref={first} label="Stay" data-me-stay="" />
          <DropdownMenuItem
            label="Sign out anyway"
            hasCloseOnSelect={false}
            onClick={() => leave(true)}
            data-me-anyway=""
          />
        </>
      ) : (
        <>
          <DropdownMenuItem
            icon={<Icon name="flask-conical" />}
            label="Explore the demo"
            href={DEMO_URL}
            data-me-demo=""
          />
          <DropdownMenuItem
            icon={<Icon name="log-out" />}
            label="Sign out"
            hasCloseOnSelect={false}
            onClick={() => leave(false)}
            data-me-out=""
          />
        </>
      )}
    </DropdownMenu>
  );
}
