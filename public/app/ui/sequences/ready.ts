/* What a sequence is made of, and the ready sequences a member starts from. SAMPLE texts, invented, each with its variables. */
import type { APPSERVICE } from "../words.ts";

/** one timed step of a sequence */
export type Step = {
  ch: string;
  d: number;
  b: string;
  subj?: string;
  ok?: boolean;
  ai?: boolean;
  cond?: string;
  send?: string;
};
/** a ready sequence */
export type Ready = {
  id: string;
  name: string;
  ic: string;
  best: string;
  rate: number;
  steps: Step[];
};
export type Channel = {
  /** its whole name, its short one and the word for it inside a sentence */
  l: string;
  s: string;
  word: string;
  ic: string;
  from: string;
  /** the longest text the service takes; a mail has none */
  max?: number;
  subj?: boolean;
};

/** The channels, the variables and the ready sequences, with the names the settings give the services and the start of the sending hours. */
export function readySequences(
  service: Pick<typeof APPSERVICE, "email" | "emailHead" | "network" | "networkHead">,
  start: string
) {
  const channels: { [ch: string]: Channel } = {
    inv: {
      l: `${service.networkHead} invitation`,
      s: "Invitation",
      word: "invitation",
      ic: "user-plus",
      from: "LinkedIn",
      max: 300
    },
    msg: {
      l: `${service.networkHead} message`,
      s: "Message",
      word: `${service.networkHead} message`,
      ic: "message-square",
      from: "LinkedIn",
      max: 1900
    },
    inm: {
      l: "Paid message",
      s: "Paid message",
      word: "paid message",
      ic: "mail-plus",
      from: "LinkedIn Recruiter",
      max: 1900,
      subj: true
    },
    out: {
      l: service.email === "e-mail" ? "Email" : `Email from ${service.email}`,
      s: "Email",
      word: "email",
      ic: "mail",
      from: "Outlook",
      subj: true
    }
  };
  const variables: { [key: string]: string } = {
    first: "First name",
    company: "Current company",
    role: "Current role",
    title: "Title of the need",
    sector: "Sector of the client",
    me: "Your first name"
  };
  const texts: { [text: string]: string } = {
    inv1: "Hello {first}, I am looking for a {title}, and your work at {company} fits well. Can we connect?",
    msg1: "Thank you for connecting, {first}.\nThe role is {title}, and I would like to tell you more.\nWould you send me your CV and the date you are free? A call of 15 minutes also works.\n{me}",
    out1s: "{title}: would it interest you?",
    out1:
      "Hello {first},\nI wrote to you on " +
      service.network +
      "\u0020about a {title} role.\nYour work as {role} at {company} matches what the team asks for.\nCould you send me your CV and the date you are free?\nBest regards,\n{me}",
    msg2: "{first}, a short follow-up on my message. Is it the timing, or the role? One line is enough, and I stop here.",
    inm1s: "A {title} role",
    inm1: "Hello {first},\nOne of our clients looks for a {title}.\nYour experience at {company} is close to what they need. Are you open to a short call?\n{me}",
    inm2: "{first}, I come back once on my message. If the timing is wrong, tell me when to write again.",
    out2s: "Following up: {title}",
    out2: "Hello {first},\nA short follow-up on my email about the {title} role. Would you like to hear more?\n{me}",
    gr1: "Hello {first}, congratulations on your degree. We are looking for a {title}, and I would like to tell you about it. Can we connect?",
    gr2: "Thank you, {first}. Shall I send you the details of the {title} role?",
    gr3: "{first}, a short follow-up on my message. Would you like to hear more about the role?",
    ow1: "Hello {first}, I saw that you are open to new roles. One of our clients looks for a {title}. Interested in the details?",
    ow2: "{first}, a short follow-up on my message. Shall I tell you more, yes or no?"
  };
  /** what the sample's own sequences say. Kept word for word: a real installation tells by it a sample sequence nobody touched, and hides it */
  const sampleTexts: { [text: string]: string } = {
    inv1: "Hello {first}, I am Business Manager at our firm. We look for a {title} on {sector} projects in Belgium, and your work at {company} fits well. Can we connect?",
    msg1: "Thank you for connecting, {first}.\nThe assignment: {title} on {sector} works, contracts and claims, start in January, French and Dutch.\nWould you send me your CV and your availability? A call of 15 minutes this week also works.\n{me}",
    out1s: "{title} on {sector} works, start in January",
    out1:
      "Hello {first},\nI wrote to you on " +
      service.network +
      " last week. In short: a {title} assignment on {sector} works in Belgium, 12 months, start in January.\nYour years as {role} at {company} match what the team asks for.\nCould you send me your CV and the date you are free?\nBest regards,\n{me}",
    msg2: "{first}, a short follow-up on my message. Is it the timing, or the role? One line is enough, and I stop here.",
    inm1s: "A {title} role on {sector} works",
    inm1: "Hello {first},\nI am Business Manager at a consulting firm in Brussels. A client in {sector} looks for a {title} for 12 months.\nYour experience at {company} is close to what they need. Are you open to a short call this week?\n{me}",
    inm2: "{first}, I come back once on my message. If the timing is wrong, tell me when to write again.",
    out2s: "Following up: {title}",
    out2: "Hello {first},\nA short follow-up on my email. The client meets candidates next week. Should I keep a place for you?\n{me}",
    gr1: "Hello {first}, congratulations on your degree. Our firm starts young engineers on {sector} projects every quarter. Can we connect?",
    gr2: "Thank you, {first}. Our next start is in February: training, then a first project in {sector}. Would you like the details?",
    gr3: "{first}, the places for February close on 20 December. Should I send the form?",
    ow1: "Hello {first}, I saw that you are open to new roles. A client in {sector} looks for a {title} now. Interested in the details?",
    ow2: "{first}, the client decides this week. Shall I send your profile, yes or no?"
  };
  const st = (ch: string, d: number, b: string, x: Partial<Step> = {}) => ({ ch, d, b, ...x });
  const ready: Ready[] = [
    {
      id: "r1",
      name: "Specific mission",
      ic: "target",
      best: "A client need with a precise profile. Warm first, email last.",
      rate: 24,
      steps: [
        st("inv", 0, "inv1", { send: start }),
        st("msg", 3, "msg1", { cond: "Once the invitation is accepted" }),
        st("out", 4, "out1", { subj: "out1s" }),
        st("msg", 7, "msg2")
      ]
    },
    {
      id: "r2",
      name: "Young graduate",
      ic: "graduation-cap",
      best: "People out of school in the last two years. Short and friendly.",
      rate: 31,
      steps: [
        st("inv", 0, "gr1"),
        st("msg", 3, "gr2", { cond: "Once the invitation is accepted" }),
        st("msg", 5, "gr3")
      ]
    },
    {
      id: "r3",
      name: "Open to work",
      ic: "zap",
      best: "People who say they look. Fast, two touches, no email.",
      rate: 38,
      steps: [st("msg", 0, "ow1"), st("msg", 3, "ow2")]
    },
    {
      id: "r4",
      name: "General screening",
      ic: "list-checks",
      best: "A pool with no client yet. Find who is free in the next months.",
      rate: 17,
      steps: [
        st("inv", 0, "inv1"),
        st("msg", 4, "msg1", { cond: "Once the invitation is accepted" }),
        st("msg", 7, "msg2")
      ]
    },
    {
      id: "r5",
      name: "Paid message first",
      ic: "mail-plus",
      best: "Senior people who do not accept invitations. Uses paid message credits.",
      rate: 21,
      steps: [
        st("inm", 0, "inm1", { subj: "inm1s" }),
        st("out", 5, "out1", { subj: "out1s" }),
        st("inm", 7, "inm2", { subj: "inm1s" })
      ]
    },
    {
      id: "r6",
      name: `${service.emailHead} only`,
      ic: "mail",
      best: "People you know already, with an email in the CRM.",
      rate: 14,
      steps: [st("out", 0, "out1", { subj: "out1s" }), st("out", 4, "out2", { subj: "out2s" })]
    }
  ];
  return { channels, variables, texts, sampleTexts, ready };
}
