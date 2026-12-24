/* A style may set the app's own CSS variables ("--v"): React's type leaves them out. */
import "react";
declare module "react" {
  interface CSSProperties {
    [variable: `--${string}`]: string | number | undefined;
  }
}
