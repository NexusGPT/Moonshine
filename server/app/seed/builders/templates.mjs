/* The starter templates: the four cases of docs/FIELD-FACTS.md F, each in Dutch, English and
   French (12 rows). Shape from FIELD-FACTS F: greeting by first name, who writes, why, the client's
   sector (never the client), a request for the CV and the availability. Placeholders in braces are
   filled by the outreach lane: {firstName}, {role}, {sector}, {lastExperience}, {signature}. */

import { row } from "../rows.mjs";

const TEXTS = {
  "specific mission": {
    en: "Hello {firstName},\n\nI am a Business Manager and I am looking for a {role} for a client in {sector}. Your experience at {lastExperience} caught my eye. Would you send me your CV and tell me when you are available? If the timing is not right for you, perhaps you know someone it would suit.\n\n{signature}",
    nl: "Dag {firstName},\n\nIk ben Business Manager en ik zoek een {role} voor een klant in {sector}. Je ervaring bij {lastExperience} viel me op. Stuur je me je cv en laat je me weten wanneer je beschikbaar bent? Past het nu niet, ken je misschien iemand voor wie het wel past.\n\n{signature}",
    fr: "Bonjour {firstName},\n\nJe suis Business Manager et je cherche un profil {role} pour un client du secteur {sector}. Votre expérience chez {lastExperience} a retenu mon attention. Pourriez-vous m'envoyer votre CV et me dire quand vous êtes disponible ? Si le moment ne convient pas, vous connaissez peut-être quelqu'un pour qui il conviendrait.\n\n{signature}"
  },
  "young graduate": {
    en: "Hello {firstName},\n\nCongratulations on your degree. I am a Business Manager and we start young graduates on missions in energy, retail and industry. Would you send me your CV and tell me when you could start?\n\n{signature}",
    nl: "Dag {firstName},\n\nProficiat met je diploma. Ik ben Business Manager en wij laten jonge afgestudeerden starten op opdrachten in energie, retail en industrie. Stuur je me je cv en laat je me weten wanneer je kan starten?\n\n{signature}",
    fr: "Bonjour {firstName},\n\nFélicitations pour votre diplôme. Je suis Business Manager et nous lançons de jeunes diplômés sur des missions dans l'énergie, le retail et l'industrie. Pourriez-vous m'envoyer votre CV et me dire quand vous pourriez commencer ?\n\n{signature}"
  },
  "open to work": {
    en: "Hello {firstName},\n\nI see you are open to new opportunities. I am a Business Manager and I place consultants with clients in energy, retail and industry. Would you send me your CV and tell me what you are looking for?\n\n{signature}",
    nl: "Dag {firstName},\n\nIk zie dat je openstaat voor nieuwe kansen. Ik ben Business Manager en ik plaats consultants bij klanten in energie, retail en industrie. Stuur je me je cv en laat je me weten wat je zoekt?\n\n{signature}",
    fr: "Bonjour {firstName},\n\nJe vois que vous êtes ouvert à de nouvelles opportunités. Je suis Business Manager et je place des consultants chez des clients dans l'énergie, le retail et l'industrie. Pourriez-vous m'envoyer votre CV et me dire ce que vous recherchez ?\n\n{signature}"
  },
  general: {
    en: "Hello {firstName},\n\nI am a Business Manager and I came across your profile. We work with clients in energy, retail and industry. Would you be open to a short call? If so, please send me your CV and your availability.\n\n{signature}",
    nl: "Dag {firstName},\n\nIk ben Business Manager en ik kwam je profiel tegen. Wij werken met klanten in energie, retail en industrie. Sta je open voor een kort gesprek? Stuur me dan je cv en je beschikbaarheid.\n\n{signature}",
    fr: "Bonjour {firstName},\n\nJe suis Business Manager et j'ai vu votre profil. Nous travaillons avec des clients dans l'énergie, le retail et l'industrie. Seriez-vous ouvert à un court appel ? Si oui, envoyez-moi votre CV et vos disponibilités.\n\n{signature}"
  }
};

const slug = (/** @type {string} */ c) => c.replaceAll(" ", "-");
export const templateId = (/** @type {string} */ kase, /** @type {string} */ language) =>
  `tpl-${slug(kase)}-${language}`;

export function starterTemplates() {
  return Object.entries(TEXTS).flatMap(([kase, byLang]) =>
    Object.entries(byLang).map(([language, text]) =>
      row("template", { id: templateId(kase, language), case: kase, language, ownerUnit: null, text, sample: true })
    )
  );
}
