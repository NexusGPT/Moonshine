/* Recorded replies of the People Data Labs connector: the person records the stand-in (../lib/stand-in.mjs) answers,
   written by hand in the vendor's record shape (lower case, as the vendor answers). Invented data: every person is one
   of sample/invented-names.json "people", every company and school one of its "names" (recorded/names.json lists them
   for scripts/check-invented.mjs). Nothing here was recorded from a live call. The private part (gender, birth date,
   e-mail, phone) is the vendor's withheld mark `true`: no value of it is kept. */

const withheld = {
  sex: true,
  birth_year: true,
  birth_date: true,
  work_email: true,
  personal_emails: true,
  mobile_phone: true,
  phone_numbers: true
};

const job = (
  /** @type {string} */ title,
  /** @type {string} */ role,
  /** @type {string | null} */ sub_role,
  /** @type {string[]} */ levels,
  /** @type {string} */ company,
  /** @type {string} */ size,
  /** @type {string} */ industry,
  /** @type {string} */ start_date,
  /** @type {string} */ location
) => ({
  company: { name: company, size, industry },
  title: { name: title, role, sub_role, levels },
  start_date,
  end_date: null,
  is_primary: true,
  location_names: [location],
  summary: null
});
const past = (
  /** @type {string} */ title,
  /** @type {string} */ company,
  /** @type {string} */ start_date,
  /** @type {string} */ end_date
) => ({
  company: { name: company, size: null, industry: null },
  title: { name: title, role: null, sub_role: null, levels: [] },
  start_date,
  end_date,
  is_primary: false,
  location_names: [],
  summary: null
});
const school = (
  /** @type {string} */ name,
  /** @type {string[]} */ degrees,
  /** @type {string[]} */ majors,
  /** @type {string} */ start_date,
  /** @type {string} */ end_date
) => ({
  school: { name, type: "post-secondary institution" },
  degrees,
  majors,
  start_date,
  end_date
});
const lang = (/** @type {string[]} */ ...names) => names.map(name => ({ name, proficiency: null }));

/** @typedef {{ location_name: string, country: string, continent: string, summary?: string, skills: string[], languages: ReturnType<typeof lang>,
      experience: [ReturnType<typeof job>, ...ReturnType<typeof past>[]], education: ReturnType<typeof school>[] }} Given */
function person(/** @type {number} */ n, /** @type {string} */ full_name, /** @type {Given} */ p) {
  const [first_name, last_name] = full_name.split(" ");
  const current = p.experience[0];
  return {
    id: `inv-pdl-${String(n).padStart(4, "0")}`,
    full_name,
    first_name,
    last_name,
    job_title: current.title.name,
    job_title_role: current.title.role,
    job_title_sub_role: current.title.sub_role,
    job_title_levels: current.title.levels,
    job_company_name: current.company.name,
    job_company_size: current.company.size,
    job_company_industry: current.company.industry,
    job_start_date: current.start_date,
    industry: current.company.industry,
    location_name: p.location_name,
    location_locality: p.location_name.split(", ")[0],
    location_country: p.country,
    location_continent: p.continent,
    linkedin_url: null,
    summary: p.summary ?? null,
    skills: p.skills,
    languages: p.languages,
    experience: p.experience,
    education: p.education,
    ...withheld
  };
}

export default [
  person(1, "ysolde vantreck", {
    location_name: "ghent, east flanders, belgium",
    country: "belgium",
    continent: "europe",
    summary: "invented planner of rail works",
    skills: ["planning", "scheduling", "critical path"],
    languages: lang("english", "dutch"),
    experience: [
      job(
        "planner",
        "operations",
        "project_management",
        ["senior"],
        "brivane",
        "51-200",
        "construction",
        "2019-03",
        "ghent, east flanders, belgium"
      ),
      past("assistant planner", "talmerei", "2015", "2019-02")
    ],
    education: [school("lumenhal", ["masters"], ["civil engineering"], "2010", "2015")]
  }),
  person(2, "corwin halbeck", {
    location_name: "antwerp, antwerp, belgium",
    country: "belgium",
    continent: "europe",
    skills: ["planning", "cost control"],
    languages: lang("dutch", "english", "french"),
    experience: [
      job(
        "senior planner",
        "operations",
        "project_management",
        ["senior"],
        "talmerei",
        "201-500",
        "civil engineering",
        "2017-09",
        "antwerp, antwerp, belgium"
      )
    ],
    education: [school("ostrelle", ["bachelors"], ["construction management"], "2008", "2012")]
  }),
  person(3, "neliah brustor", {
    location_name: "nairobi, nairobi county, kenya",
    country: "kenya",
    continent: "africa",
    skills: ["guest service", "team leading"],
    languages: lang("english", "swahili"),
    experience: [
      job(
        "restaurant manager",
        "operations",
        null,
        ["manager"],
        "kadenwyck",
        "11-50",
        "hospitality",
        "2021-01",
        "nairobi, nairobi county, kenya"
      )
    ],
    education: []
  }),
  person(4, "tobiah quellmar", {
    location_name: "lyon, auvergne-rhone-alpes, france",
    country: "france",
    continent: "europe",
    skills: ["audit", "accounting"],
    languages: lang("french", "english"),
    experience: [
      job(
        "accountant",
        "finance",
        "accounting",
        ["entry"],
        "ostrelle",
        "11-50",
        "accounting",
        "2023-06",
        "lyon, auvergne-rhone-alpes, france"
      )
    ],
    education: [school("sorrelune", ["bachelors"], ["accounting"], "2019", "2023")]
  }),
  person(5, "saskia ondervel", {
    location_name: "rotterdam, south holland, netherlands",
    country: "netherlands",
    continent: "europe",
    skills: ["volunteering", "planning"],
    languages: lang("dutch", "english"),
    experience: [
      job(
        "volunteer planner",
        "operations",
        null,
        ["unpaid"],
        "sorrelune",
        "1-10",
        "non-profit organization management",
        "2024-02",
        "rotterdam, south holland, netherlands"
      )
    ],
    education: []
  }),
  person(6, "elric mavendor", {
    location_name: "johannesburg, gauteng, south africa",
    country: "south africa",
    continent: "africa",
    skills: ["cost engineering", "estimating"],
    languages: lang("english", "afrikaans"),
    experience: [
      job(
        "cost engineer",
        "engineering",
        "mechanical",
        ["senior"],
        "lumenhal",
        "1001-5000",
        "mechanical or industrial engineering",
        "2016-04",
        "johannesburg, gauteng, south africa"
      )
    ],
    education: [school("kadenwyck", ["masters"], ["mechanical engineering"], "2009", "2014")]
  }),
  person(7, "liora penhallow", {
    location_name: "madrid, madrid, spain",
    country: "spain",
    continent: "europe",
    skills: ["software", "testing"],
    languages: lang("spanish", "english"),
    experience: [
      job(
        "software engineer",
        "engineering",
        "software",
        ["senior"],
        "ibervane",
        "501-1000",
        "computer software",
        "2020-10",
        "madrid, madrid, spain"
      )
    ],
    education: [school("ibervane", ["masters"], ["computer science"], "2013", "2018")]
  }),
  person(8, "dariusz feltrane", {
    location_name: "warsaw, mazowieckie, poland",
    country: "poland",
    continent: "europe",
    skills: ["site planning", "logistics"],
    languages: lang("polish", "english"),
    experience: [
      job(
        "site planner",
        "operations",
        "logistics",
        ["manager"],
        "brivane group",
        "5001-10000",
        "construction",
        "2018-05",
        "warsaw, mazowieckie, poland"
      ),
      past("planner", "brivane", "2012-01", "2018-04")
    ],
    education: [school("talmerei", ["bachelors"], ["logistics"], "2007", "2011")]
  })
];
