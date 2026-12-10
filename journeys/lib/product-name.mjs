/* productName(): the product's name of the settings of the repository the journeys run on (product.name of
   moonshine.settings.yaml, or of the file MOONSHINE_SETTINGS names), read the way the server reads it. A test builds
   the words a page writes with the product's name from it, so the same test holds on a renamed copy. */
import { productName as fromSettings } from "../../server/settings/load.mjs";

export const productName = () => fromSettings();
