/* Where each column of a file goes: by its heading in English, French, Dutch, German and Spanish, then by what its values look
   like (an address with @, a LinkedIn address), else nowhere. Each place takes one column, the first that matches. Pure.
   A column that holds a protected part of a person (server/connectors/protected.ts) goes nowhere, whoever asks. */

import type { ImportField } from "../../../../src/contracts/import.ts";
import { isProtectedKey } from "../../../connectors/protected.ts";
import { plain } from "../../crm-copy/common.ts";
import { handleOfValue } from "../../found/identity.ts";

/** Lower case, no accent, letters and digits only: "E-mail (work)" -> "emailwork". */
const keyOf = (heading: string) =>
  plain(heading)
    .replace(/ß/g, "ss")
    .replace(/[^\p{L}\p{N}]/gu, "");

const words = (text: string) => text.split(/\s+/);
/* a line a language: English, French, Dutch, German, Spanish */
const HEADINGS: [ImportField, string[]][] = [
  [
    "firstName",
    words(`firstname givenname forename
      prenom
      voornaam
      vorname
      nombredepila`)
  ],
  [
    "lastName",
    words(`lastname surname familyname
      nomdefamille
      achternaam familienaam
      nachname familienname
      apellido apellidos`)
  ],
  [
    "name",
    words(`fullname contactname candidate candidatename
      nomcomplet nometprenom prenometnom candidat
      volledigenaam kandidaat
      vollstandigername kandidat bewerber
      nombrecompleto nombreyapellidos candidato`)
  ],
  [
    "email",
    words(`email emailaddress mail workemail
      courriel adressemail adresseemail
      emailadres mailadres
      emailadresse mailadresse
      correo correoelectronico`)
  ],
  [
    "linkedin",
    words(`linkedin linkedinurl linkedinprofile profileurl
      profillinkedin lienlinkedin
      linkedinprofiel
      linkedinprofil
      perfillinkedin perfildelinkedin`)
  ],
  [
    "title",
    words(`title jobtitle position role
      poste fonction intituleduposte
      functie functietitel
      berufsbezeichnung stelle
      cargo puesto`)
  ],
  [
    "company",
    words(`company companyname employer currentcompany
      entreprise societe employeur
      bedrijf bedrijfsnaam werkgever
      firma unternehmen arbeitgeber
      empresa compania`)
  ],
  [
    "town",
    words(`city town location
      ville localite lieu
      stad plaats woonplaats
      stadt ort wohnort
      ciudad localidad ubicacion`)
  ],
  ["country", words("country countryregion pays land pais")],
  [
    "phone",
    words(`phone phonenumber mobile mobilephone
      telephone portable numerodetelephone
      telefoon telefoonnummer gsm
      telefon telefonnummer handy mobil
      telefono movil`)
  ],
  [
    "skills",
    words(`skills keyskills
      competences
      vaardigheden
      kenntnisse fahigkeiten
      habilidades competencias`)
  ],
  [
    "noEmail",
    words(`emailoptout optedoutofemail unsubscribed unsubscribedfromallemail donotemail
      noemail noemails optout optedout stopemail stopemails stopmail emailoptedout optoutemail
      desabonne desinscrit nepasenvoyerdemail nepasenvoyerdemails
      pasdemail pasdemails pasdecourriel pasdecourriels refusemail refusemails refusdemail refusdemails refuselesemails
      uitgeschreven geenemail geenemails geenmail geenmails geenmailing afgemeld
      abgemeldet keineemail keineemails keinemail keinemails
      nocorreo dadodebaja sinemail sinemails sincorreo sincorreos noenviaremail noenviarcorreo`)
  ]
];
const FIELD_OF = new Map(HEADINGS.flatMap(([field, keys]) => keys.map(key => [key, field] as const)));
/** Headings that are the whole name, or the last name when another column holds the first. "Nombre" is the other way round. */
const WHOLE_OR_LAST = new Set(["name", "nom", "naam"]);
const WHOLE_OR_FIRST = "nombre";

/* the birth date, the gender and the nationality in the four languages the connectors' list does not have */
const PROTECTED = new Set(
  words(`datedenaissance naissance sexe genre nationalite situationfamiliale
    geboortedatum geslacht nationaliteit burgerlijkestaat
    geburtsdatum geburtstag geschlecht alter staatsangehorigkeit nationalitat familienstand
    fechadenacimiento sexo genero edad nacionalidad estadocivil`)
);
export const isProtectedHeading = (heading: string) => isProtectedKey(heading) || PROTECTED.has(keyOf(heading));

/** The filled values of a column that say what it holds, and how many of them must look the same. */
const LOOKED_AT = 50;
const MOST = 0.8;

/** The addresses with @ of a cell: a cell can hold more than one. */
export const mailsOf = (cell: string) =>
  cell
    .replace(/mailto:/gi, "")
    .split(/[\s<>(),;"]+/)
    .filter(word => /^[^@]+@[^@.]+(\.[^@.]+)+$/.test(word));

/** The name a LinkedIn address ends with. A word alone is none: a column can say "yes" or "-". */
export const handleIn = (cell: string) => (/linkedin\.com\/in\//i.test(cell) ? handleOfValue(cell) : null);

/** How the five languages, and the spreadsheets that speak them, write yes and no. */
const YES = new Set(words("true yes y 1 x oui o vrai ja j waar wahr si s verdadero"));
const NO = new Set(words("false no n 0 non faux nee onwaar nein falsch falso subscribed"));
/** What a cell under "No e-mail" says: nothing when it is empty, no when it is a no we know, else yes: a date, "Opt-out" or a word
    nobody listed. In doubt nobody is written to. */
export const optedOut = (value: string | null) => (value === null ? null : !NO.has(plain(value)));
/** Whether a column says yes or no of each person, about their mail: it may be an opt-out under a heading nobody listed. */
export function saysOfMail(heading: string, cells: string[]) {
  const values = cells.map(plain).filter(Boolean);
  return (
    /mail|courriel|correo|newsletter|opt(ed)?(out|in)|subscri|abonn|abgemeldet|contact/.test(keyOf(heading)) &&
    values.length > 0 &&
    values.every(value => YES.has(value) || NO.has(value))
  );
}

const LOOKS: [ImportField, (cell: string) => boolean][] = [
  ["email", cell => mailsOf(cell).length > 0],
  ["linkedin", cell => handleIn(cell) !== null]
];

/** Where each column goes, or null. `lines`: the cells of each line. */
export function matchColumns(headings: string[], lines: string[][]): (ImportField | null)[] {
  const keys = headings.map(h => (isProtectedHeading(h) ? null : keyOf(h))),
    has = (field: ImportField) => keys.some(key => key !== null && FIELD_OF.get(key) === field),
    first = has("firstName"),
    last = has("lastName"),
    taken = new Set<ImportField>(),
    take = (field: ImportField | undefined) => {
      if (!field || taken.has(field)) return null;
      taken.add(field);
      return field;
    };
  const byHeading = (key: string) => {
    if (WHOLE_OR_LAST.has(key)) return (first || keys.includes(WHOLE_OR_FIRST)) && !last ? "lastName" : "name";
    if (key === WHOLE_OR_FIRST) return last && !first ? "firstName" : "name";
    return FIELD_OF.get(key);
  };
  const to = keys.map(key => (key === null ? null : take(byHeading(key))));
  return to.map((field, at) => {
    if (field || keys[at] === null) return field;
    const values: string[] = [];
    for (const cells of lines) {
      const value = cells[at]?.trim();
      if (value && values.push(value) === LOOKED_AT) break;
    }
    const looks = LOOKS.find(
      ([f, holds]) => !taken.has(f) && values.length > 0 && values.filter(holds).length >= values.length * MOST
    );
    return take(looks?.[0]);
  });
}
