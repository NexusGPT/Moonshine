/* Moonshine's look as an Astryx theme: every value reads a token of _kit/base.css, so a component drawn by Astryx and one
   drawn by the older screens stay one product, and the brand colour of the settings (_kit/brand.ts) reaches both while
   the page runs. The app is light only. */
import { defineTheme } from "@astryxdesign/core/theme";

const pill = (tone: string) => ({
  backgroundColor: `var(--${tone}-soft)`,
  color: `var(--${tone})`,
  borderColor: `var(--${tone}-line)`
});

export const theme = defineTheme({
  name: "moonshine",
  tokens: {
    "--font-family-body": "var(--font)",
    "--font-family-heading": "var(--font)",
    "--font-size-xs": "11.5px",
    "--font-size-sm": "12px",
    "--font-size-base": "13px",
    "--text-body-size": "13px",
    "--text-label-size": "12.5px",
    "--text-supporting-size": "11.5px",
    "--text-heading-1-size": "21px",
    "--text-heading-1-weight": "650",
    "--text-heading-3-size": "13.5px",
    "--text-heading-3-weight": "600",
    "--color-accent": "var(--blue)",
    "--color-accent-muted": "var(--blue-soft)",
    "--color-on-accent": "#fff",
    "--color-text-accent": "var(--blue-ink)",
    "--color-icon-accent": "var(--blue)",
    "--color-text-primary": "var(--text)",
    "--color-text-secondary": "var(--sub)",
    "--color-icon-primary": "var(--text)",
    "--color-icon-secondary": "var(--sub)",
    "--color-background-body": "var(--canvas)",
    "--color-background-surface": "#fff",
    "--color-background-card": "#fff",
    "--color-background-popover": "#fff",
    "--color-background-muted": "var(--inset)",
    "--color-border": "var(--line)",
    "--color-border-emphasized": "#cfd5dc",
    "--color-border-control": "var(--line)",
    "--color-success": "var(--good)",
    "--color-success-muted": "var(--good-soft)",
    "--color-warning": "var(--warn)",
    "--color-warning-muted": "var(--warn-soft)",
    "--color-error": "var(--bad)",
    "--color-error-muted": "var(--bad-soft)",
    "--size-element-sm": "28px",
    "--size-element-md": "32px",
    "--radius-inner": "7px",
    "--radius-element": "9px",
    "--radius-container": "var(--r)",
    "--shadow-low": "var(--sh-xs)",
    "--shadow-med": "var(--sh)",
    "--shadow-high": "var(--sh-lg)"
  },
  components: {
    button: {
      base: { fontWeight: "500", letterSpacing: "0" },
      "variant:secondary": {
        backgroundColor: "#fff",
        borderWidth: "1px",
        borderStyle: "solid",
        borderColor: "var(--line)",
        boxShadow: "var(--sh-xs)"
      }
    },
    badge: {
      base: {
        height: "21px",
        borderRadius: "var(--pill-r)",
        borderWidth: "1px",
        borderStyle: "solid",
        fontSize: "11.5px",
        fontWeight: "500"
      },
      "variant:neutral": {
        backgroundColor: "var(--inset)",
        color: "var(--sub)",
        borderColor: "var(--line)"
      },
      "variant:info": { ...pill("blue"), color: "var(--blue-ink)" },
      "variant:success": pill("good"),
      "variant:warning": pill("warn"),
      "variant:error": pill("bad"),
      "variant:cyan": { backgroundColor: "#e6f6fc", color: "#0b6f95", borderColor: "#c4e8f6" }
    },
    selector: {
      "variant:secondary": {
        backgroundColor: "#fff",
        borderWidth: "1px",
        borderStyle: "solid",
        borderColor: "var(--line)",
        boxShadow: "var(--sh-xs)"
      }
    },
    "kbd-key": {
      base: {
        minWidth: "18px",
        height: "18px",
        backgroundColor: "#fafbfc",
        borderWidth: "1px",
        borderStyle: "solid",
        borderColor: "var(--line)",
        borderRadius: "5px",
        color: "var(--sub)",
        fontSize: "10.5px"
      }
    },
    "segmented-control": { base: { backgroundColor: "var(--inset)" } }
  },
  /* a finger needs a taller control: the app's own phone layout starts at the same width */
  adaptations: {
    widthBreakpoints: { md: 761 },
    rules: [
      {
        when: { width: { below: "md" } },
        value: { tokens: { "--size-element-sm": "40px", "--size-element-md": "44px" } }
      }
    ]
  }
});
