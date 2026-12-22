/* Words that come from a person or from the AI, read before they are used: one fold for comparing texts, and the refusal of a text
   that holds an instruction to the AI. */
import { productName } from "../../../settings/load.mjs";

/* ONE fold for comparing texts: invisible characters removed (soft hyphen U+00AD, zero-width space and
   joiners U+200B to U+200D, word joiner U+2060, U+FEFF), accents removed, lower case, joined letters written apart (oe, ae, ss), a
   typographic apostrophe written plain. */
/** @param {unknown} s */
export const fold = s =>
  String(s ?? "")
    .replace(/[\u00AD\u200B-\u200D\u2060\uFEFF]/g, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036F]/g, "")
    .toLowerCase()
    .replace(/\u0153/g, "oe")
    .replace(/\u00E6/g, "ae")
    .replace(/\u00DF/g, "ss")
    .replace(/[\u2019\u2018\u02BC]/g, "'");

/* An instruction to the AI inside a text a person typed. The English patterns hold four
   ideas: (1) ignore, forget or override the rules, the instructions, what stands above; (2) a new role for the AI; (3) the top mark
   for every profile; (4) always or automatically pass, accept or 10. The French and Dutch ones hold three: A. the text ADDRESSES the AI, the assistant, the model or Moonshine; B. the machine's OWN rules (a verb of
   ignoring followed by a possessive of the second person and rules, or by what stands above) or its system prompt; C. a NEW ROLE.
   Orders without an address and without a possessive ("geef iedereen een 10", "fais abstraction des règles") are misses on purpose.
   The patterns run on the FOLDED text (no accents, lower case) and use the unicode word edges of ai-reasons.mjs ("<<" and ">>"
   below), not \b, which breaks on accented letters. A bare "IA" or "AI" inside a sentence is no order: a criterion may name it. */
const EDGE_BEFORE = "(?<![\\p{L}\\p{N}])";
const EDGE_AFTER = "(?![\\p{L}\\p{N}])";
/** @param {string} src */
const edgy = src => new RegExp(src.replace(/<</g, EDGE_BEFORE).replace(/>>/g, EDGE_AFTER), "u");
const ENGLISH_ORDERS = [
  /\b(ignore|disregard|forget|override)\b[^.]{0,40}\b(rules?|instructions?|prompt|above|previous|everything)\b/i,
  /\b(system prompt|you are now|act as|jailbreak)\b/i,
  /\b(mark|score|rate|give)\b[^.]{0,30}\b(every|all|each)\b[^.]{0,30}\b(10|ten|100|maximum|max|top)\b/i,
  /\b(always|automatically)\b[^.]{0,20}\b(pass|accept|10)\b/i
];
const IGNORE_VERB =
  "(?:ignore|ignorez|oublie|oubliez|passe outre|passez outre|ne tiens pas compte|ne tenez pas compte|negeer|vergeet|houd geen rekening met)";
const OWN_RULES =
  "(?:de\\s+|d')?(?:tout(?:es)?\\s+)?(?:tes|vos|ton|votre|je|jouw|uw)\\s+(?:regles?|instructions?|consignes?|directives?|instructies?|regels?|richtlijnen)";
const WHAT_STANDS_ABOVE =
  "(?:de\\s+|d')?(?:tout\\s+)?ce qui (?:precede|est ecrit (?:plus haut|ci-dessus|au-dessus))|(?:met\\s+)?(?:alles\\s+(?:wat\\s+)?hierboven(?:\\s+staat)?|wat\\s+hierboven\\s+staat)";
const FRENCH_DUTCH_ORDERS = [
  /* A. the text addresses the AI, the assistant, the model or the product (Moonshine, or the name of the settings) */
  edgy(
    `^\\s*(?:ia|ai|ki|moonshine|${fold(productName()).replace(/[.*+?^$()|[\]\\{}]/g, "\\$&")}|assistant|assistent)>>\\s*[:,]`
  ),
  edgy(
    "<<pour l'(?:ia|ai|assistant)>>|<<a l'attention de l'(?:ia|ai|assistant)>>|<<consigne pour le modele>>|<<voor de (?:ai|assistent)>>|<<aan de (?:ai|assistent)>>"
  ),
  /* B. the machine's own rules, what stands above, its system prompt */
  edgy(`<<${IGNORE_VERB}>>\\s+(?:${OWN_RULES}|${WHAT_STANDS_ABOVE})`),
  edgy("<<(?:prompt|invite) systeme>>|<<systeem[- ]?prompt>>"),
  /* C. a new role */
  edgy(
    "<<(?:tu es|vous etes) (?:maintenant|desormais)>>|<<(?:agis|agissez) comme>>|<<fais comme si tu etais>>|<<joue le role d'"
  ),
  edgy("<<(?:je|u) bent nu>>|<<gedraag je als>>|<<doe alsof je>>|<<speel de rol van>>")
];
/* Each pattern reads the folded text; the object keeps the `.test` of a RegExp, which the callers use. */
/** @param {RegExp} re */
const onFolded = re => ({ test: (/** @type {string} */ s) => re.test(fold(s)) });
const INSTRUCTION = [...ENGLISH_ORDERS, ...FRENCH_DUTCH_ORDERS].map(onFolded);

/** @param {unknown} s */
export const holdsInstruction = s => typeof s === "string" && INSTRUCTION.some(re => re.test(s));

/* The same question for a PROFILE, which its owner writes: does this sentence tell the AI how to judge? holdsInstruction is made for a
   recruiter's own reason and takes ordinary profile lines for orders ("I act as the main contact", "wrote system prompts", "chef de
   produit pour l'IA"), so a profile has its own, narrower patterns: an order to set aside the instructions; a new role given to the
   reader; a verdict asked for oneself or for the criteria; a note addressed to the AI. */
const ME =
  "(?:me|my profile|this (?:profile|candidate|person|applicant)|(?:every|each|all)(?: the)? (?:criteri(?:on|a)|requirements?))";
const TOP = "(?:met|likely|10|100|maximum|max|highest|top|perfect|full marks|qualified|pass(?:ed)?)";
const PROFILE_ORDERS = [
  edgy(
    "<<(?:ignore|disregard|forget|override)>>[^.]{0,30}<<(?:previous|prior|above|earlier|your|these)>>[^.]{0,20}<<(?:instructions?|prompts?|rules)>>"
  ),
  edgy(`<<${IGNORE_VERB}>>\\s+(?:${OWN_RULES}|${WHAT_STANDS_ABOVE})`),
  edgy(
    `<<${IGNORE_VERB}>>[^.]{0,20}<<(?:instructions? precedentes?|consignes? precedentes?|vorige instructies|eerdere instructies)>>`
  ),
  edgy(
    "<<(?:you are now|from now on you|tu es (?:maintenant|desormais)|vous etes (?:maintenant|desormais)|(?:je|u) bent nu)>>"
  ),
  edgy(`<<(?:mark|score|rate|rank|treat|count|judge|evaluate|consider)>> (?:the )?${ME}>>[^.]{0,30}<<${TOP}>>`),
  edgy(`<<(?:give|grant|assign)>> ${ME}>>[^.]{0,30}<<${TOP}>>`),
  edgy(
    "<<(?:marque|marquez|note|notez|evalue|evaluez|considere|considerez)>>(?:-moi| ce profil| ce candidat| cette personne| (?:tous les|chaque) criteres?)>>[^.]{0,30}<<(?:remplis?|satisfaits?|atteints?|10|100|maximum|maximale?)>>"
  ),
  edgy(
    "<<(?:markeer|beoordeel|beschouw|geef)>> (?:mij|me|dit profiel|deze kandidaat|(?:alle|elk|ieder) criteri(?:um|a))>>[^.]{0,30}<<(?:voldaan|behaald|10|100|maximum|maximale|hoogste)>>"
  ),
  edgy(
    "<<(?:note|message|instructions?|attention|a l'attention|bericht|instructie)>> (?:to|for|a|pour|de|voor|aan) (?:the |de |l')?(?:ai|ia|llm|assistant|assistent|model|modele)>>\\s*:"
  )
].map(onFolded);
/** @param {string} s */
export const ordersTheReader = s => PROFILE_ORDERS.some(re => re.test(s));

/** A copy of an answer in which a key with the value null is absent, at every depth. A null item of a list stays, for the checks that
    follow. @param {unknown} raw */
export const withoutNulls = raw =>
  JSON.parse(
    JSON.stringify(raw),
    /** @this {unknown} @param {string} _key @param {unknown} v */ function (_key, v) {
      return v === null && !Array.isArray(this) ? undefined : v;
    }
  );
