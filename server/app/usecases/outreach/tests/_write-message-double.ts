/* The runner of the AI step write-message for the outreach and sequences tests: write-step.ts runs the step through
   server/ai/step.ts runStep (the step's folder ai-steps/write-message/) with this invented connector in place of the
   runner. It answers in the asked language, from the template, with the signature, and records every request
   (`calls[i].input`: the step's input; `calls[i].raw`: that input as JSON; `calls[i].prompt`: the folder's prompt).
   No model, no address, no port. close() puts the settings' runner back. */

import { runStep } from "../../../../ai/step.ts";
import { useStepRunner } from "../write-step.ts";

const HELLO = { en: "Hello", fr: "Bonjour", nl: "Hallo" };
const ASK = {
  en: "I am a Business Manager and I have a mission that matches your profile. Would you send me your CV and your availability?",
  fr: "Je suis Business Manager et j'ai une mission qui correspond à votre profil. Pourriez-vous m'envoyer votre CV et vos disponibilités ?",
  nl: "Ik ben Business Manager en ik heb een opdracht die bij uw profiel past. Wilt u mij uw cv en uw beschikbaarheid sturen?"
};

export async function startWriteMessageDouble({
  dropSignature = false,
  answerLanguage = null,
  sample = false,
  output = null
} = {}) {
  const calls: { step: unknown; prompt: unknown; input: { language: string }; raw: string }[] = [];
  const connector = {
    run: async ({ step, prompt, input }) => {
      calls.push({ step, prompt, input, raw: JSON.stringify({ input }) });
      if (output) return { output, sample };
      const lang = answerLanguage ?? input.language;
      const text = `${HELLO[lang]} ${input.person.firstName},\n\n${ASK[lang]}${dropSignature ? "" : `\n\n${input.signature}`}`;
      return { output: { language: lang, subject: null, text }, sample };
    }
  };
  useStepRunner((step, input) => runStep(step, input, { settings: null, connector }));
  return {
    calls,
    close: async () => {
      useStepRunner();
    }
  };
}
