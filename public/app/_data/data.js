import { shared } from "../ui/shared.js";

/** @type {number} */
export let DATA_VERSION;

/** What this file did when the page loaded: main.js calls it once, in the page's order. */
export function start() {
  shared.DATA = {
    "note":
      "Sample data: every person, company, school and client below is invented for the product demo. Scores, stages, campaign counts and account states are illustrative.",
    "need": {
      "title": "Contract & Claims Manager",
      "client": "Northvale Grid",
      "unit": "Grid Projects",
      "deadline": "11 December",
      "limit": "2 profiles at most",
      "received": "1 December",
      "text":
        "Northvale Grid is looking for a Contract & Claims Manager for its grid infrastructure projects. Master in a technical, commercial or legal field, or equivalent by experience. At least five years of experience in contract management, claims management, commercial project management or procurement work."
    },
    "criteria": [
      {
        "id": "c1",
        "kind": "must",
        "factor": "Studies",
        "label": "Master in a technical, commercial or legal field, or equivalent by experience",
        "short": "Master or equivalent"
      },
      {
        "id": "c2",
        "kind": "must",
        "factor": "Experience",
        "label":
          "At least 5 years in contract management, claim management, commercial project management or procurement",
        "short": "5 years contract or claim"
      },
      {
        "id": "c3",
        "kind": "nice",
        "factor": "Sector",
        "label": "Infrastructure projects",
        "short": "Infrastructure projects"
      },
      {
        "id": "c4",
        "kind": "nice",
        "factor": "Languages",
        "label": "French and Dutch (assumption: the need names no language)",
        "short": "French and Dutch"
      }
    ],
    "people": [
      {
        "id": "sample-1",
        "name": "Thibault Marlière",
        "headline": "Contract Manager",
        "location": "Leuven, Flemish Region, Belgium",
        "picture": null,
        "linkedin": "https://www.linkedin.com/in/sample-1",
        "open_to_work": false,
        "summary":
          "Contract manager with twenty years in telecom networks for business clients. I work in Dutch, French and English. Led the price negotiation with the main suppliers. I turn agreements into clear obligations that teams can follow. Calm under pressure, precise on paper, practical on the ground. I like to sit between the client, the suppliers and the engineers. Recent focus: change control and supplier performance.",
        "positions": [
          {
            "title": "Contract Manager",
            "company": "Brightmoor Systems",
            "industry": "Information Technology & Services",
            "from": 2022,
            "to": "now",
            "location": "Brussels, Belgium",
            "description":
              "Rolled out telecom network infrastructure for business clients. Ran the weekly planning with the site and finance teams."
          },
          {
            "title": "Sales Manager BeLux",
            "company": "Kestrel Telecom",
            "industry": "Telecommunications",
            "from": 2020,
            "to": 2022,
            "location": "Antwerp, Belgium",
            "description":
              "Kept the cost reports and the risk register up to date. Reported progress and budget to the steering committee every month. Built the templates and checklists the team still uses. Prepared the monthly forecast and explained each gap. Set up the supplier review and its scorecard. Worked with legal, finance and operations on open points. Coached two junior colleagues. Ran the weekly planning with the site and finance teams."
          },
          {
            "title": "Contract Manager Team Leader",
            "company": "Veldmark Systems",
            "industry": "Information Technology & Services",
            "from": 2019,
            "to": 2020,
            "location": "Ghent, Belgium",
            "description":
              "Rolled out telecom network infrastructure for business clients. Reported progress and budget to the steering committee every month. Built the templates and checklists the team still uses. Prepared the monthly forecast and explained each gap. Set up the supplier review and its scorecard. Worked with legal, finance and operations on open points. Coached two junior colleagues."
          },
          {
            "title": "Contract Manager",
            "company": "Orvane Telecom",
            "industry": "Telecommunications",
            "from": 2015,
            "to": 2019,
            "location": "Leuven, Belgium",
            "description":
              "Rolled out telecom network infrastructure for business clients. Built the templates and checklists the team still uses."
          },
          {
            "title": "Vendor & Contract Management",
            "company": "Tidewell Systems",
            "industry": "Information Technology & Services",
            "from": 2014,
            "to": 2014,
            "location": "Namur, Belgium",
            "description": ""
          },
          {
            "title": "Seller of Residential & Investment Apartments in Brussels area",
            "company": "Corvex Estates",
            "industry": "Real Estate",
            "from": 2013,
            "to": 2014,
            "location": "Charleroi, Belgium",
            "description": ""
          },
          {
            "title": "Contract Manager",
            "company": "Ardenvale Telecom",
            "industry": "Telecommunications",
            "from": 2008,
            "to": 2013,
            "location": "Mons, Belgium",
            "description":
              "Rolled out telecom network infrastructure for business clients. Worked with legal, finance and operations on open points. Coached two junior colleagues. Ran the weekly planning with the site and finance teams. Kept the cost reports and the risk register up to date. Reported progress and budget to the steering committee every month. Built the templates and checklists the team still uses."
          },
          {
            "title": "Benelux Product Manager Data",
            "company": "Quillon Telecom",
            "industry": "Telecommunications",
            "from": 2005,
            "to": 2008,
            "location": "",
            "description":
              "Coached two junior colleagues. Ran the weekly planning with the site and finance teams. Kept the cost reports and the risk register up to date. Reported progress and budget to the steering committee every month. Built the templates and checklists the team still uses. Prepared the monthly forecast and explained each gap. Set up the supplier review and its scorecard. Worked with legal, finance and operations on open points."
          }
        ],
        "education": [
          {
            "degree": "Master's degree",
            "field": "Economics & Finance",
            "school": "Lindhaven University",
            "from": 1990,
            "to": 1997
          },
          { "degree": "", "field": "", "school": "Meuse School of Engineering", "from": 1990, "to": 1997 },
          {
            "degree": "Licentiate degree",
            "field": "Latin - Math - English",
            "school": "Brabant Institute of Management",
            "from": 1982,
            "to": 1989
          }
        ],
        "languages": [
          { "name": "Dutch", "level": "PROFESSIONAL_WORKING" },
          { "name": "English", "level": "FULL_PROFESSIONAL" },
          { "name": "French", "level": "NATIVE_OR_BILINGUAL" },
          { "name": "German", "level": "ELEMENTARY" }
        ],
        "certifications": [],
        "skills": [
          "Telecommunications",
          "Managed Services",
          "MPLS",
          "Strategy",
          "Service Delivery",
          "Unified Communications",
          "Product Management",
          "Service Management",
          "Pre-sales",
          "Solution Selling"
        ],
        "source": "Sample profile, invented for the demo",
        "years_total": 21,
        "evaluation": [
          {
            "criterion": "c1",
            "status": "met",
            "evidence": "Master's degree in Economics & Finance, Lindhaven University."
          },
          {
            "criterion": "c2",
            "status": "met",
            "evidence": "14.5 years in roles with contract or claim work; now Contract Manager at Brightmoor Systems."
          },
          {
            "criterion": "c3",
            "status": "met",
            "evidence": "14 years in roles on infrastructure or construction projects."
          },
          { "criterion": "c4", "status": "met", "evidence": "French and Dutch both listed on the profile." }
        ],
        "score": 100,
        "reason": "14.5 years in roles with contract or claim work; now Contract Manager at Brightmoor Systems.",
        "to_check": [],
        "current": "Contract Manager at Brightmoor Systems",
        "img": null,
        "initials": "TM",
        "rank": 1,
        "stage": "Interview",
        "kept": true,
        "short": "Thibault Marlière"
      },
      {
        "id": "sample-2",
        "name": "Pascal Hennebert",
        "headline": "Contract Manager",
        "location": "Namur, Walloon Region, Belgium",
        "picture": null,
        "linkedin": "https://www.linkedin.com/in/sample-2",
        "open_to_work": false,
        "summary":
          "Buyer and contract manager with a long career in purchasing categories. Led the price negotiation with the main suppliers. I turn agreements into clear obligations that teams can follow. Calm under pressure, precise on paper, practical on the ground. I like to sit between the client, the suppliers and the engineers. Recent focus: change control and supplier performance.",
        "positions": [
          {
            "title": "Contract Manager",
            "company": "Sablonne Travel",
            "industry": "Leisure, Travel & Tourism",
            "from": 2024,
            "to": "now",
            "location": "Antwerp, Belgium",
            "description":
              "Kept the cost reports and the risk register up to date. Reported progress and budget to the steering committee every month. Built the templates and checklists the team still uses. Prepared the monthly forecast and explained each gap. Set up the supplier review and its scorecard. Worked with legal, finance and operations on open points. Coached two junior colleagues. Ran the weekly planning with the site and finance teams."
          },
          {
            "title": "Senior Project Manager",
            "company": "Lindhaven Public Works Agency",
            "industry": "Government Administration",
            "from": 2023,
            "to": 2024,
            "location": "Ghent, Belgium",
            "description":
              "Followed public construction works for the regional administration. Reported progress and budget to the steering committee every month. Built the templates and checklists the team still uses. Prepared the monthly forecast and explained each gap. Set up the supplier review and its scorecard. Worked with legal, finance and operations on open points. Coached two junior colleagues."
          },
          {
            "title": "Purchasing Manager",
            "company": "Marlowe Aero",
            "industry": "Aviation & Aerospace",
            "from": 2019,
            "to": 2023,
            "location": "Leuven, Belgium",
            "description":
              "Managed the supplier contracts of the category, from tender to renewal. Ran the procurement of services for the sites. Built the templates and checklists the team still uses. Prepared the monthly forecast and explained each gap. Set up the supplier review and its scorecard. Worked with legal, finance and operations on open points. Coached two junior colleagues. Ran the weekly planning with the site and finance teams."
          },
          {
            "title": "Purchasing Manager",
            "company": "Redfern Group",
            "industry": "",
            "from": 2018,
            "to": 2019,
            "location": "Namur, Belgium",
            "description":
              "Managed the supplier contracts of the category, from tender to renewal. Prepared the monthly forecast and explained each gap. Set up the supplier review and its scorecard. Worked with legal, finance and operations on open points. Coached two junior colleagues. Ran the weekly planning with the site and finance teams. Kept the cost reports and the risk register up to date."
          },
          {
            "title": "Ass. Dir. Global Category Leader",
            "company": "Halcyon Pharma",
            "industry": "Pharmaceuticals",
            "from": 2012,
            "to": 2018,
            "location": "Charleroi, Belgium",
            "description":
              "Set up the supplier review and its scorecard. Worked with legal, finance and operations on open points. Coached two junior colleagues. Ran the weekly planning with the site and finance teams. Kept the cost reports and the risk register up to date. Reported progress and budget to the steering committee every month. Built the templates and checklists the team still uses. Prepared the monthly forecast and explained each gap."
          },
          {
            "title": "Global Category Manager",
            "company": "Ostwind Finance",
            "industry": "Financial Services",
            "from": 1999,
            "to": 2012,
            "location": "Mons, Belgium",
            "description":
              "Worked with legal, finance and operations on open points. Coached two junior colleagues. Ran the weekly planning with the site and finance teams. Kept the cost reports and the risk register up to date. Reported progress and budget to the steering committee every month. Built the templates and checklists the team still uses. Prepared the monthly forecast and explained each gap."
          },
          {
            "title": "Site Purchasing Manager",
            "company": "Peregrine Group",
            "industry": "",
            "from": 1998,
            "to": 1999,
            "location": "Mechelen, Belgium",
            "description":
              "Coached two junior colleagues. Ran the weekly planning with the site and finance teams. Kept the cost reports and the risk register up to date. Reported progress and budget to the steering committee every month. Built the templates and checklists the team still uses. Prepared the monthly forecast and explained each gap."
          },
          {
            "title": "Project Manager",
            "company": "Vantor Group",
            "industry": "",
            "from": 1996,
            "to": 1997,
            "location": "Liège, Belgium",
            "description":
              "Followed public construction works for the regional administration. Ran the weekly planning with the site and finance teams. Kept the cost reports and the risk register up to date. Reported progress and budget to the steering committee every month."
          }
        ],
        "education": [
          {
            "degree": "Engineer",
            "field": "Construction",
            "school": "Meuse School of Engineering",
            "from": 1986,
            "to": 1992
          },
          {
            "degree": "",
            "field": "Management Strategique des Achats",
            "school": "Brabant Institute of Management",
            "from": 2010,
            "to": 2010
          },
          {
            "degree": "License",
            "field": "License en Management",
            "school": "Scheldt University of Applied Sciences",
            "from": 2006,
            "to": 2007
          },
          {
            "degree": "Technician",
            "field": "Electronic",
            "school": "Ardenvale Business School",
            "from": 1980,
            "to": 1986
          },
          { "degree": "", "field": "", "school": "Northgate Technical College", "from": 1978, "to": 1980 },
          { "degree": "", "field": "", "school": "Sonian Faculty of Law", "from": 1974, "to": 1978 }
        ],
        "languages": [
          { "name": "English", "level": "FULL_PROFESSIONAL" },
          { "name": "French", "level": "NATIVE_OR_BILINGUAL" },
          { "name": "Italian", "level": "NATIVE_OR_BILINGUAL" }
        ],
        "certifications": [],
        "skills": [
          "Purchase Management",
          "Investment Strategies",
          "Large Budget Management",
          "Senior Stakeholder Management",
          "Leadership d’équipe",
          "Team Leadership",
          "Business Process Improvement",
          "Leadership",
          "Business Intelligence (BI)",
          "Engineering"
        ],
        "source": "Sample profile, invented for the demo",
        "years_total": 30,
        "evaluation": [
          { "criterion": "c1", "status": "met", "evidence": "Engineer in Construction, Meuse School of Engineering." },
          {
            "criterion": "c2",
            "status": "met",
            "evidence": "7 years in roles with contract or claim work; now Contract Manager at Sablonne Travel."
          },
          {
            "criterion": "c3",
            "status": "not_stated",
            "evidence":
              "Two years on public construction works (regional administration, early project role); no larger infrastructure project."
          },
          { "criterion": "c4", "status": "not_stated", "evidence": "French listed; Dutch not listed." }
        ],
        "score": 95,
        "reason": "7 years in roles with contract or claim work; now Contract Manager at Sablonne Travel.",
        "to_check": ["French and Dutch"],
        "current": "Contract Manager at Sablonne Travel",
        "img": null,
        "initials": "PH",
        "rank": 2,
        "stage": "contacted",
        "kept": true,
        "short": "Pascal Hennebert"
      },
      {
        "id": "sample-3",
        "name": "Yanis Benaouda",
        "headline": "Contract Manager",
        "location": "Brussels, Brussels Region, Belgium",
        "picture": null,
        "linkedin": "https://www.linkedin.com/in/sample-3",
        "open_to_work": false,
        "summary": "",
        "positions": [
          {
            "title": "Contract Manager",
            "company": "Helix Biologics",
            "industry": "Construction",
            "from": 2023,
            "to": "now",
            "location": "Milan, Italy",
            "description":
              "Worked on rail and metro infrastructure projects. Prepared and defended claim files. Reported progress and budget to the steering committee every month."
          },
          {
            "title": "Contract Manager",
            "company": "Brecken Build",
            "industry": "Construction",
            "from": 2023,
            "to": 2023,
            "location": "Lyon, France",
            "description":
              "Worked on rail and metro infrastructure projects. Priced each variation with the site team. Built the templates and checklists the team still uses."
          },
          {
            "title": "Contract Manager",
            "company": "Calderon Build",
            "industry": "Construction",
            "from": 2022,
            "to": 2023,
            "location": "Lyon, France",
            "description":
              "Worked on rail and metro infrastructure projects. Handled each dispute file with the legal team. Prepared the monthly forecast and explained each gap."
          },
          {
            "title": "Contract Engineer",
            "company": "Elmstead Systems",
            "industry": "Construction",
            "from": 2019,
            "to": 2022,
            "location": "Lyon, France",
            "description":
              "Worked on energy infrastructure projects under EPC terms. Set up the supplier review and its scorecard."
          },
          {
            "title": "Risk & Opportunities Engineer",
            "company": "Norrevik Energy",
            "industry": "Renewables & Environment",
            "from": 2018,
            "to": 2018,
            "location": "Lyon, France",
            "description":
              "Worked on energy infrastructure projects under EPC terms. Worked with legal, finance and operations on open points."
          },
          {
            "title": "Site Engineer",
            "company": "Solvane Build",
            "industry": "Construction",
            "from": 2017,
            "to": 2017,
            "location": "Lyon, France",
            "description": "Worked on rail and metro infrastructure projects. Coached two junior colleagues."
          },
          {
            "title": "Earthworks studies and construction site engineer",
            "company": "Tremont Build",
            "industry": "Construction",
            "from": 2015,
            "to": 2015,
            "location": "Lyon, France",
            "description":
              "Worked on rail and metro infrastructure projects. Ran the weekly planning with the site and finance teams."
          }
        ],
        "education": [
          {
            "degree": "Mastère Spécialisé / Advanced Master",
            "field": "Génie Civil des Grands Ouvrages pour l'Énergie / Civil Engineering of large energy structures",
            "school": "Brabant Institute of Management",
            "from": 2017,
            "to": 2018
          },
          {
            "degree": "Mastère Spécialisé / Advanced Master",
            "field": "Génie Civil des Grands Ouvrages pour l'Énergie / Civil Engineering of large energy structures ",
            "school": "Scheldt University of Applied Sciences",
            "from": 2017,
            "to": 2018
          },
          {
            "degree": "Diplôme d'ingénieur / Engineering  degree ",
            "field": "Génie Civil / Civil Engineering",
            "school": "Ardenvale Business School",
            "from": 2016,
            "to": 2017
          },
          {
            "degree": "Diplôme d'ingénieur / Engineering degree ",
            "field": "Génie Civil / Civil Engineering ",
            "school": "Northgate Technical College",
            "from": 2014,
            "to": 2017
          },
          {
            "degree": "",
            "field": "Advanced Mathematics, Physics and Chemical",
            "school": "Sonian Faculty of Law",
            "from": 2012,
            "to": 2014
          }
        ],
        "languages": [
          { "name": "Anglais", "level": "FULL_PROFESSIONAL" },
          { "name": "Arabic", "level": "NATIVE_OR_BILINGUAL" },
          { "name": "Espagnol", "level": "PROFESSIONAL_WORKING" },
          { "name": "Français", "level": "NATIVE_OR_BILINGUAL" }
        ],
        "certifications": [],
        "skills": [],
        "source": "Sample profile, invented for the demo",
        "years_total": 11,
        "evaluation": [
          {
            "criterion": "c1",
            "status": "met",
            "evidence":
              "Mastère Spécialisé / Advanced Master in Génie Civil des Grands Ouvrages pour l'Énergie / Civil Engineering of large energy structures, Brabant Institute of Management."
          },
          {
            "criterion": "c2",
            "status": "met",
            "evidence": "7 years in roles with contract or claim work; now Contract Manager at Helix Biologics."
          },
          {
            "criterion": "c3",
            "status": "met",
            "evidence": "8.5 years in roles on infrastructure or construction projects."
          },
          { "criterion": "c4", "status": "not_stated", "evidence": "French listed; Dutch not listed." }
        ],
        "score": 95,
        "reason": "7 years in roles with contract or claim work; now Contract Manager at Helix Biologics.",
        "to_check": ["French and Dutch"],
        "current": "Contract Manager at Helix Biologics",
        "img": null,
        "initials": "YB",
        "rank": 3,
        "stage": null,
        "kept": false,
        "short": "Yanis Benaouda"
      },
      {
        "id": "sample-4",
        "name": "Matteo Corradini",
        "headline":
          "Contract and Claim Manager | contracts, claims and suppliers | renewables & environment and chemicals",
        "location": "Antwerp, Flemish Region, Belgium",
        "picture": null,
        "linkedin": "https://www.linkedin.com/in/sample-4",
        "open_to_work": false,
        "summary":
          "Contract and claim manager on energy plants under EPC terms for fifteen years. I turn agreements into clear obligations that teams can follow. Calm under pressure, precise on paper, practical on the ground. I like to sit between the client, the suppliers and the engineers. Recent focus: change control and supplier performance.",
        "positions": [
          {
            "title": "Contract and Claim Manager",
            "company": "Wexbridge Energy",
            "industry": "Renewables & Environment",
            "from": 2024,
            "to": "now",
            "location": "Leuven, Belgium",
            "description":
              "Worked on energy infrastructure projects under EPC terms. Handled each dispute file with the legal team. Built the templates and checklists the team still uses. Prepared the monthly forecast and explained each gap. Set up the supplier review and its scorecard. Worked with legal, finance and operations on open points. Coached two junior colleagues. Ran the weekly planning with the site and finance teams."
          },
          {
            "title": "Contract and Claim Manager",
            "company": "Aldermoor Chemicals",
            "industry": "Chemicals",
            "from": 2023,
            "to": 2024,
            "location": "Namur, Belgium",
            "description":
              "Worked on energy infrastructure projects under EPC terms. Priced each variation with the site team. Prepared the monthly forecast and explained each gap. Set up the supplier review and its scorecard. Worked with legal, finance and operations on open points. Coached two junior colleagues. Ran the weekly planning with the site and finance teams. Kept the cost reports and the risk register up to date. Reported progress and budget to the steering committee every month."
          },
          {
            "title": "Contract Manager",
            "company": "Bellcastle Engineering",
            "industry": "Industrial Automation",
            "from": 2023,
            "to": 2023,
            "location": "Lyon, France",
            "description":
              "Worked on energy infrastructure projects under EPC terms. Set up the supplier review and its scorecard. Worked with legal, finance and operations on open points. Coached two junior colleagues. Ran the weekly planning with the site and finance teams. Kept the cost reports and the risk register up to date. Reported progress and budget to the steering committee every month."
          },
          {
            "title": "Contract Manager",
            "company": "Cobalt Reach Group",
            "industry": "",
            "from": 2017,
            "to": 2023,
            "location": "Milan, Italy",
            "description":
              "Worked on energy infrastructure projects under EPC terms. Reached a settlement on open files without going to court. Worked with legal, finance and operations on open points. Coached two junior colleagues. Ran the weekly planning with the site and finance teams. Kept the cost reports and the risk register up to date. Reported progress and budget to the steering committee every month."
          },
          {
            "title": "Jr. Contract Manager",
            "company": "Dunmere Group",
            "industry": "",
            "from": 2011,
            "to": 2017,
            "location": "Milan, Italy",
            "description":
              "Worked on energy infrastructure projects under EPC terms. Led the price negotiation with the main suppliers. Coached two junior colleagues. Ran the weekly planning with the site and finance teams. Kept the cost reports and the risk register up to date. Reported progress and budget to the steering committee every month. Built the templates and checklists the team still uses. Prepared the monthly forecast and explained each gap."
          }
        ],
        "education": [
          {
            "degree": "Postgraduate Course, International Commercial Arbitration",
            "field": "International Business/Trade/Commerce",
            "school": "Scheldt University of Applied Sciences",
            "from": 2026,
            "to": null
          },
          {
            "degree": "SCQF 11, Co-operative Contracts in the Oil and Gas Industry",
            "field": "",
            "school": "Ardenvale Business School",
            "from": 2025,
            "to": 2026
          },
          {
            "degree": "Advanced Master's Degree in Contract, claim and delay management in construction works.",
            "field": "",
            "school": "Northgate Technical College",
            "from": 2021,
            "to": 2022
          },
          {
            "degree": "Postgraduate Degree - SCQF 11",
            "field": "Risk Allocation in Oilfield Service Contracts",
            "school": "Sonian Faculty of Law",
            "from": 2024,
            "to": 2024
          },
          {
            "degree": "Laurea a ciclo unico in giurisprudenza",
            "field": "Diritto",
            "school": "Vesdre Polytechnic",
            "from": null,
            "to": 2021
          },
          {
            "degree": "Certificate",
            "field": "Construction Management",
            "school": "Kestrel Graduate School",
            "from": 2022,
            "to": 2022
          }
        ],
        "languages": [
          { "name": "French", "level": "FULL_PROFESSIONAL" },
          { "name": "English", "level": "FULL_PROFESSIONAL" },
          { "name": "Italian", "level": "NATIVE_OR_BILINGUAL" },
          { "name": "Portuguese", "level": "ELEMENTARY" },
          { "name": "Romanian", "level": "NATIVE_OR_BILINGUAL" },
          { "name": "Spanish", "level": "LIMITED_WORKING" }
        ],
        "certifications": [
          { "name": "Facility Management Professional", "by": "Workplace Management Guild" },
          { "name": "Negotiation Essentials", "by": "Lindhaven University" },
          { "name": "Project Risk Basics", "by": "Project Practice Council" },
          { "name": "Contract Management Practitioner", "by": "Institute of Contract Practice" },
          { "name": "Safety for Site Supervisors", "by": "Site Safety Board" }
        ],
        "skills": [
          "Enforcement of Arbitral Awards",
          "Arbitrato internazionale",
          "Training",
          "Diritto contrattuale",
          "Team leadership",
          "Strategia d'impresa",
          "Pianificazione dei costi",
          "Ingegneria civile",
          "Ingegneria",
          "Occupational Safety and Health Administration (OSHA)"
        ],
        "source": "Sample profile, invented for the demo",
        "years_total": 15,
        "evaluation": [
          {
            "criterion": "c1",
            "status": "met",
            "evidence":
              "Postgraduate Course, International Commercial Arbitration in International Business/Trade/Commerce, Scheldt University of Applied Sciences."
          },
          {
            "criterion": "c2",
            "status": "met",
            "evidence":
              "15 years in roles with contract or claim work; now Contract and Claim Manager at Wexbridge Energy."
          },
          {
            "criterion": "c3",
            "status": "met",
            "evidence": "15 years in roles on infrastructure or construction projects."
          },
          { "criterion": "c4", "status": "not_stated", "evidence": "French listed; Dutch not listed." }
        ],
        "score": 95,
        "reason": "15 years in roles with contract or claim work; now Contract and Claim Manager at Wexbridge Energy.",
        "to_check": ["French and Dutch"],
        "current": "Contract and Claim Manager at Wexbridge Energy",
        "img": null,
        "initials": "MC",
        "rank": 4,
        "stage": "replied",
        "kept": true,
        "short": "Matteo Corradini"
      },
      {
        "id": "sample-5",
        "name": "Wout Van Steenkiste",
        "headline": "HSE Contract Manager",
        "location": "Ghent, Flemish Region, Belgium",
        "picture": null,
        "linkedin": "https://www.linkedin.com/in/sample-5",
        "open_to_work": false,
        "summary":
          "Facility and safety manager, recently moved into a contract role. I work in Dutch and French. I turn agreements into clear obligations that teams can follow. Calm under pressure, precise on paper, practical on the ground. I like to sit between the client, the suppliers and the engineers. Recent focus: change control and supplier performance.",
        "positions": [
          {
            "title": "HSE Contract Manager",
            "company": "Everholt Facility Services",
            "industry": "Facilities Services",
            "from": 2026,
            "to": "now",
            "location": "Namur, Belgium",
            "description": ""
          },
          {
            "title": "Contract Manager",
            "company": "Everholt Facility Services",
            "industry": "Facilities Services",
            "from": 2025,
            "to": "now",
            "location": "Charleroi, Belgium",
            "description":
              "Ran the procurement of services for the sites. Set up the supplier review and its scorecard. Worked with legal, finance and operations on open points. Coached two junior colleagues. Ran the weekly planning with the site and finance teams. Kept the cost reports and the risk register up to date. Reported progress and budget to the steering committee every month. Built the templates and checklists the team still uses."
          },
          {
            "title": "Facility & Project Manager BeLux",
            "company": "Fennick Retail",
            "industry": "Retail",
            "from": 2024,
            "to": 2025,
            "location": "Mons, Belgium",
            "description":
              "Worked with legal, finance and operations on open points. Coached two junior colleagues. Ran the weekly planning with the site and finance teams. Kept the cost reports and the risk register up to date. Reported progress and budget to the steering committee every month. Built the templates and checklists the team still uses. Prepared the monthly forecast and explained each gap."
          },
          {
            "title": "Facility Manager Belgium & The Netherlands",
            "company": "Brightmoor Foods",
            "industry": "Food Production",
            "from": 2023,
            "to": 2024,
            "location": "Mechelen, Belgium",
            "description":
              "Coached two junior colleagues. Ran the weekly planning with the site and finance teams. Kept the cost reports and the risk register up to date. Reported progress and budget to the steering committee every month. Built the templates and checklists the team still uses. Prepared the monthly forecast and explained each gap. Set up the supplier review and its scorecard. Worked with legal, finance and operations on open points."
          },
          {
            "title": "Environment, Health and Safety Manager",
            "company": "Kestrel Foods",
            "industry": "Food Production",
            "from": 2020,
            "to": 2023,
            "location": "Liège, Belgium",
            "description": ""
          },
          {
            "title": "Facility & Project Manager",
            "company": "Kestrel Foods",
            "industry": "Food Production",
            "from": 2019,
            "to": 2023,
            "location": "Hasselt, Belgium",
            "description":
              "Led the construction projects of the production sites. Kept the cost reports and the risk register up to date. Reported progress and budget to the steering committee every month. Built the templates and checklists the team still uses. Prepared the monthly forecast and explained each gap. Set up the supplier review and its scorecard. Worked with legal, finance and operations on open points. Coached two junior colleagues."
          },
          {
            "title": "Asset Manager",
            "company": "Veldmark Estates",
            "industry": "Real Estate",
            "from": 2018,
            "to": 2019,
            "location": "Brussels, Belgium",
            "description": ""
          },
          {
            "title": "Facility Manager",
            "company": "Veldmark Estates",
            "industry": "Real Estate",
            "from": 2014,
            "to": 2018,
            "location": "Antwerp, Belgium",
            "description":
              "Built the templates and checklists the team still uses. Prepared the monthly forecast and explained each gap. Set up the supplier review and its scorecard. Worked with legal, finance and operations on open points. Coached two junior colleagues. Ran the weekly planning with the site and finance teams. Kept the cost reports and the risk register up to date. Reported progress and budget to the steering committee every month."
          }
        ],
        "education": [
          {
            "degree": "Real Estate Development and Construction",
            "field": "Real Estate Development",
            "school": "Ardenvale Business School",
            "from": 2013,
            "to": 2014
          },
          {
            "degree": "European Master",
            "field": "Facility and Real Estate Management",
            "school": "Northgate Technical College",
            "from": 2012,
            "to": 2013
          },
          {
            "degree": "Bachelor's Degree",
            "field": "Facility Management - specialization: Real Estate Management",
            "school": "Sonian Faculty of Law",
            "from": 2009,
            "to": 2012
          },
          {
            "degree": "Secundairy Education",
            "field": "Technical Science - Techniek en Wetenschappen",
            "school": "Vesdre Polytechnic",
            "from": 2006,
            "to": 2008
          }
        ],
        "languages": [
          { "name": "Deutsch", "level": "ELEMENTARY" },
          { "name": "English", "level": "FULL_PROFESSIONAL" },
          { "name": "Français", "level": "PROFESSIONAL_WORKING" },
          { "name": "Nederlands", "level": "NATIVE_OR_BILINGUAL" }
        ],
        "certifications": [
          { "name": "Negotiation Essentials", "by": "Lindhaven University" },
          { "name": "Project Risk Basics", "by": "Project Practice Council" },
          { "name": "Contract Management Practitioner", "by": "Institute of Contract Practice" },
          { "name": "Safety for Site Supervisors", "by": "Site Safety Board" },
          { "name": "Claims and Delay Analysis", "by": "Construction Claims Academy" },
          { "name": "Facility Management Professional", "by": "Workplace Management Guild" }
        ],
        "skills": [
          "Cooling System",
          "HVAC",
          "Veiligheidsmanagementsystemen",
          "Veiligheidsoperaties",
          "Veiligheidsopleidingen",
          "Persoonlijke veiligheid",
          "Kwaliteit, gezondheid, veiligheid en milieu (QHSE)",
          "Gezondheid en veiligheid",
          "Elektriciteit",
          "Grondverzet"
        ],
        "source": "Sample profile, invented for the demo",
        "years_total": 12,
        "evaluation": [
          {
            "criterion": "c1",
            "status": "met",
            "evidence":
              "Real Estate Development and Construction in Real Estate Development, Ardenvale Business School."
          },
          {
            "criterion": "c2",
            "status": "not_met",
            "evidence":
              "1.5 years in contract roles (Contract Manager since 2025, HSE Contract Manager since 2026); the facility, project and safety roles before hold no contract or claim work: short of the 5 asked."
          },
          {
            "criterion": "c3",
            "status": "not_stated",
            "evidence": "Four years leading the construction projects of production sites; no infrastructure project."
          },
          { "criterion": "c4", "status": "met", "evidence": "French and Dutch both listed on the profile." }
        ],
        "score": 86,
        "reason":
          "1.5 years in contract roles (Contract Manager since 2025, HSE Contract Manager since 2026); the facility, project and safety roles before hold no contract or claim work: short of the 5 asked.",
        "to_check": ["5 years contract or claim"],
        "current": "HSE Contract Manager at Everholt Facility Services",
        "img": null,
        "initials": "WS",
        "rank": 5,
        "stage": null,
        "kept": false,
        "short": "Wout Van Steenkiste"
      },
      {
        "id": "sample-6",
        "name": "Selin Aydemir",
        "headline":
          "Contract Manager Commercial | contracts, claims and suppliers | information technology & services and construction",
        "location": "Mechelen, Flemish Region, Belgium",
        "picture": null,
        "linkedin": "https://www.linkedin.com/in/sample-6",
        "open_to_work": false,
        "summary":
          "Lawyer turned contract manager, with ten years in building companies. I work in English and French. I turn agreements into clear obligations that teams can follow. Calm under pressure, precise on paper, practical on the ground. I like to sit between the client, the suppliers and the engineers. Recent focus: change control and supplier performance.",
        "positions": [
          {
            "title": "Contract Manager Commercial",
            "company": "Orvane Systems",
            "industry": "Information Technology & Services",
            "from": 2026,
            "to": "now",
            "location": "Charleroi, Belgium",
            "description": ""
          },
          {
            "title": "Contract Manager",
            "company": "Orvane Systems",
            "industry": "Information Technology & Services",
            "from": 2026,
            "to": 2026,
            "location": "Mons, Belgium",
            "description": ""
          },
          {
            "title": "MBA Intern",
            "company": "Tidewell Build",
            "industry": "Construction",
            "from": 2025,
            "to": 2025,
            "location": "Vienna, Austria",
            "description": ""
          },
          {
            "title": "MBA Intern",
            "company": "Corvex Energy",
            "industry": "Utilities",
            "from": 2025,
            "to": 2025,
            "location": "Vienna, Austria",
            "description": ""
          },
          {
            "title": "Managing Legal Counsel",
            "company": "Ardenvale Build",
            "industry": "Construction",
            "from": 2020,
            "to": 2024,
            "location": "Izmir, Turkey",
            "description":
              "Drafted and reviewed the group's contracts with clients, subcontractors and suppliers. Kept the cost reports and the risk register up to date."
          },
          {
            "title": "In-house Lawyer",
            "company": "Quillon Build",
            "industry": "Construction",
            "from": 2015,
            "to": 2020,
            "location": "",
            "description":
              "Drafted and reviewed the group's contracts with clients, subcontractors and suppliers. Reported progress and budget to the steering committee every month."
          },
          {
            "title": "Summer Intern",
            "company": "Sablonne Legal",
            "industry": "Law Practice",
            "from": 2014,
            "to": 2014,
            "location": "Izmir, Turkey",
            "description": ""
          },
          {
            "title": "Summer Intern",
            "company": "Lindhaven Build",
            "industry": "Construction",
            "from": 2013,
            "to": 2013,
            "location": "Izmir, Turkey",
            "description": ""
          }
        ],
        "education": [
          {
            "degree": "Master of Business Administration - MBA",
            "field": "",
            "school": "Northgate Technical College",
            "from": 2024,
            "to": 2025
          },
          { "degree": "", "field": "PhD, Commercial Law", "school": "Sonian Faculty of Law", "from": 2015, "to": 2022 },
          {
            "degree": "",
            "field": "Bachelor of Law (LLB), Law",
            "school": "Vesdre Polytechnic",
            "from": 2011,
            "to": 2015
          },
          { "degree": "", "field": "", "school": "Kestrel Graduate School", "from": 2009, "to": 2011 },
          { "degree": "High School", "field": "", "school": "Old Harbour Lyceum", "from": 2007, "to": 2011 }
        ],
        "languages": [],
        "certifications": [],
        "skills": [
          "Contract Drafting",
          "Corporate Law",
          "Contract Management",
          "International Arbitration",
          "Construction",
          "Corporate Governance",
          "Legal Advice",
          "Civil Litigation",
          "Legal Writing",
          "Legal Research"
        ],
        "source": "Sample profile, invented for the demo",
        "years_total": 13,
        "evaluation": [
          {
            "criterion": "c1",
            "status": "met",
            "evidence": "Master of Business Administration - MBA, Northgate Technical College."
          },
          {
            "criterion": "c2",
            "status": "probable",
            "evidence":
              "9.5 years in roles with contract or claim work; now Contract Manager Commercial at Orvane Systems."
          },
          {
            "criterion": "c3",
            "status": "met",
            "evidence": "10 years in roles on infrastructure or construction projects."
          },
          { "criterion": "c4", "status": "not_stated", "evidence": "French named in the About; Dutch not stated." }
        ],
        "score": 78,
        "reason": "9.5 years in roles with contract or claim work; now Contract Manager Commercial at Orvane Systems.",
        "to_check": ["5 years contract or claim", "French and Dutch"],
        "current": "Contract Manager Commercial at Orvane Systems",
        "img": null,
        "initials": "SA",
        "rank": 6,
        "stage": "contacted",
        "kept": true,
        "short": "Selin Aydemir"
      },
      {
        "id": "sample-7",
        "name": "Ludo Verbrugghe",
        "headline": "Contract Manager",
        "location": "Brussels, Brussels Region, Belgium",
        "picture": null,
        "linkedin": "https://www.linkedin.com/in/sample-7",
        "open_to_work": false,
        "summary":
          "Engineer and key account manager who moved into contract work. I work in Dutch and English. Led the price negotiation with the main suppliers. I turn agreements into clear obligations that teams can follow. Calm under pressure, precise on paper, practical on the ground. I like to sit between the client, the suppliers and the engineers. Recent focus: change control and supplier performance.",
        "positions": [
          {
            "title": "Contract Manager",
            "company": "Marlowe Build",
            "industry": "Construction",
            "from": 2026,
            "to": "now",
            "location": "Mons, Belgium",
            "description": ""
          },
          {
            "title": "Ing. Project Support Advisor",
            "company": "Redfern Engineering",
            "industry": "Mechanical Or Industrial Engineering",
            "from": 2020,
            "to": 2025,
            "location": "Mechelen, Belgium",
            "description":
              "Managed the service contracts of the sites: cleaning, catering, security and maintenance. Ran the procurement of services for the sites. Coached two junior colleagues."
          },
          {
            "title": "Service Manager",
            "company": "Halcyon Build",
            "industry": "Construction",
            "from": 2020,
            "to": 2020,
            "location": "Liège, Belgium",
            "description": ""
          },
          {
            "title": "Key Account Manager",
            "company": "Ostwind Group",
            "industry": "",
            "from": 1991,
            "to": 2020,
            "location": "Hasselt, Belgium",
            "description":
              "Kept the cost reports and the risk register up to date. Reported progress and budget to the steering committee every month. Built the templates and checklists the team still uses. Prepared the monthly forecast and explained each gap. Set up the supplier review and its scorecard. Worked with legal, finance and operations on open points. Coached two junior colleagues. Ran the weekly planning with the site and finance teams."
          },
          {
            "title": "Key Account Manager",
            "company": "Peregrine Brands",
            "industry": "Consumer Goods",
            "from": 1991,
            "to": 2020,
            "location": "Brussels, Belgium",
            "description":
              "Reported progress and budget to the steering committee every month. Built the templates and checklists the team still uses. Prepared the monthly forecast and explained each gap. Set up the supplier review and its scorecard. Worked with legal, finance and operations on open points. Coached two junior colleagues. Ran the weekly planning with the site and finance teams."
          },
          {
            "title": "Key Account Manager & Assistent Projects",
            "company": "Vantor Engineering",
            "industry": "Industrial Automation",
            "from": 2019,
            "to": 2019,
            "location": "Antwerp, Belgium",
            "description": ""
          },
          {
            "title": "Key Account Manager",
            "company": "Zellandt Brands",
            "industry": "Consumer Goods",
            "from": 1991,
            "to": 2019,
            "location": "Ghent, Belgium",
            "description":
              "Prepared the monthly forecast and explained each gap. Set up the supplier review and its scorecard. Worked with legal, finance and operations on open points. Coached two junior colleagues. Ran the weekly planning with the site and finance teams. Kept the cost reports and the risk register up to date. Reported progress and budget to the steering committee every month. Built the templates and checklists the team still uses."
          },
          {
            "title": "Key Account Manager + Product Manager Industrial Burners",
            "company": "Zellandt Brands",
            "industry": "Consumer Goods",
            "from": 1991,
            "to": 2019,
            "location": "Leuven, Belgium",
            "description": ""
          }
        ],
        "education": [
          {
            "degree": "Masters",
            "field": "Industrieel Ingenieur Elektromechanica",
            "school": "Meuse School of Engineering",
            "from": 1983,
            "to": 1988
          }
        ],
        "languages": [],
        "certifications": [],
        "skills": [
          "Service Manager HVAC",
          "Energiemanagement",
          "sanitair warmwater productie",
          "Warmtepompen",
          "Business Development",
          "Projectmanagement",
          "Verkoopmanagement",
          "Key Account Development",
          "Sales",
          "Onderhandelen"
        ],
        "source": "Sample profile, invented for the demo",
        "years_total": 35,
        "evaluation": [
          {
            "criterion": "c1",
            "status": "met",
            "evidence": "Masters in Industrieel Ingenieur Elektromechanica, Meuse School of Engineering."
          },
          {
            "criterion": "c2",
            "status": "probable",
            "evidence": "5.5 years in roles with contract or claim work; now Contract Manager at Marlowe Build."
          },
          {
            "criterion": "c3",
            "status": "not_stated",
            "evidence":
              "One year in building roles (current role, a service role in 2020); no infrastructure project named."
          },
          { "criterion": "c4", "status": "not_stated", "evidence": "Dutch named in the About; French not stated." }
        ],
        "score": 78,
        "reason": "5.5 years in roles with contract or claim work; now Contract Manager at Marlowe Build.",
        "to_check": ["5 years contract or claim", "French and Dutch"],
        "current": "Contract Manager at Marlowe Build",
        "img": null,
        "initials": "LV",
        "rank": 7,
        "stage": "sourced",
        "kept": true,
        "short": "Ludo Verbrugghe"
      },
      {
        "id": "sample-8",
        "name": "Annelies Moerman",
        "headline":
          "Contract Manager Facility Management | contracts, claims and suppliers | financial services and airlines/aviation",
        "location": "Wavre, Walloon Region, Belgium",
        "picture": null,
        "linkedin": "https://www.linkedin.com/in/sample-8",
        "open_to_work": false,
        "summary":
          "Facility contract manager for offices and airports. I work in Dutch, French and English. Led the price negotiation with the main suppliers. I turn agreements into clear obligations that teams can follow. Calm under pressure, precise on paper, practical on the ground. I like to sit between the client, the suppliers and the engineers. Recent focus: change control and supplier performance.",
        "positions": [
          {
            "title": "Contract Manager Facility Management",
            "company": "Brecken Finance",
            "industry": "Financial Services",
            "from": 2023,
            "to": "now",
            "location": "Milan, Italy",
            "description":
              "Ran the procurement of services for the sites. Coached two junior colleagues. Ran the weekly planning with the site and finance teams. Kept the cost reports and the risk register up to date. Reported progress and budget to the steering committee every month. Built the templates and checklists the team still uses. Prepared the monthly forecast and explained each gap. Set up the supplier review and its scorecard."
          },
          {
            "title": "Senior Facility Manager",
            "company": "Calderon Aero",
            "industry": "Airlines/Aviation",
            "from": 2021,
            "to": 2022,
            "location": "Liège, Belgium",
            "description":
              "Ran the weekly planning with the site and finance teams. Kept the cost reports and the risk register up to date. Reported progress and budget to the steering committee every month. Built the templates and checklists the team still uses. Prepared the monthly forecast and explained each gap. Set up the supplier review and its scorecard. Worked with legal, finance and operations on open points. Coached two junior colleagues."
          },
          {
            "title": "Facilities Management Specialist",
            "company": "Elmstead Engineering",
            "industry": "Machinery",
            "from": 2021,
            "to": 2022,
            "location": "Hasselt, Belgium",
            "description":
              "Kept the cost reports and the risk register up to date. Reported progress and budget to the steering committee every month. Built the templates and checklists the team still uses. Prepared the monthly forecast and explained each gap. Set up the supplier review and its scorecard. Worked with legal, finance and operations on open points. Coached two junior colleagues."
          },
          {
            "title": "Site Manager Facilities & Bid writer",
            "company": "Norrevik Systems",
            "industry": "Information Technology & Services",
            "from": 2019,
            "to": 2020,
            "location": "Brussels, Belgium",
            "description":
              "Reported progress and budget to the steering committee every month. Built the templates and checklists the team still uses. Prepared the monthly forecast and explained each gap. Set up the supplier review and its scorecard. Worked with legal, finance and operations on open points. Coached two junior colleagues. Ran the weekly planning with the site and finance teams."
          },
          {
            "title": "Facilities Manager",
            "company": "Solvane Estates",
            "industry": "Real Estate",
            "from": 2016,
            "to": 2018,
            "location": "Antwerp, Belgium",
            "description":
              "Managed the service contracts of the sites: cleaning, catering, security and maintenance. Built the templates and checklists the team still uses. Prepared the monthly forecast and explained each gap. Set up the supplier review and its scorecard. Worked with legal, finance and operations on open points. Coached two junior colleagues. Ran the weekly planning with the site and finance teams. Kept the cost reports and the risk register up to date."
          },
          {
            "title": "Contract Manager Industrial Cleaning",
            "company": "Tremont Build",
            "industry": "Construction",
            "from": 2014,
            "to": 2015,
            "location": "Ghent, Belgium",
            "description":
              "Prepared the monthly forecast and explained each gap. Set up the supplier review and its scorecard. Worked with legal, finance and operations on open points. Coached two junior colleagues. Ran the weekly planning with the site and finance teams. Kept the cost reports and the risk register up to date. Reported progress and budget to the steering committee every month. Built the templates and checklists the team still uses."
          },
          {
            "title": "Senior Property Manager",
            "company": "Wexbridge Estates",
            "industry": "Real Estate",
            "from": 2011,
            "to": 2013,
            "location": "Leuven, Belgium",
            "description":
              "Set up the supplier review and its scorecard. Worked with legal, finance and operations on open points. Coached two junior colleagues. Ran the weekly planning with the site and finance teams. Kept the cost reports and the risk register up to date. Reported progress and budget to the steering committee every month. Built the templates and checklists the team still uses. Prepared the monthly forecast and explained each gap."
          },
          {
            "title": "Consultant Facility Management",
            "company": "Aldermoor Systems",
            "industry": "Information Technology & Services",
            "from": 2008,
            "to": 2011,
            "location": "Namur, Belgium",
            "description":
              "Worked with legal, finance and operations on open points. Coached two junior colleagues. Ran the weekly planning with the site and finance teams. Kept the cost reports and the risk register up to date. Reported progress and budget to the steering committee every month. Built the templates and checklists the team still uses. Prepared the monthly forecast and explained each gap."
          }
        ],
        "education": [
          {
            "degree": "Bachelor's Degree",
            "field": "Business Organisation & languages",
            "school": "Vesdre Polytechnic",
            "from": 1986,
            "to": 1988
          }
        ],
        "languages": [
          { "name": "Dutch", "level": "NATIVE_OR_BILINGUAL" },
          { "name": "English", "level": "FULL_PROFESSIONAL" },
          { "name": "French", "level": "NATIVE_OR_BILINGUAL" }
        ],
        "certifications": [
          { "name": "Safety for Site Supervisors", "by": "Site Safety Board" },
          { "name": "Claims and Delay Analysis", "by": "Construction Claims Academy" },
          { "name": "Facility Management Professional", "by": "Workplace Management Guild" },
          { "name": "Negotiation Essentials", "by": "Lindhaven University" },
          { "name": "Project Risk Basics", "by": "Project Practice Council" },
          { "name": "Contract Management Practitioner", "by": "Institute of Contract Practice" }
        ],
        "skills": [
          "Process Optimization",
          "Change Management",
          "Sustainability",
          "HSE Compliance",
          "Team Leadership",
          "Stakeholder Management",
          "Workplace management",
          "Tender Writing",
          "Relocation projects",
          "Property Management"
        ],
        "source": "Sample profile, invented for the demo",
        "years_total": 18,
        "evaluation": [
          {
            "criterion": "c1",
            "status": "probable",
            "evidence": "Studies at Vesdre Polytechnic; 18 years of practice may count as equivalent."
          },
          {
            "criterion": "c2",
            "status": "probable",
            "evidence":
              "6 years in roles with contract or claim work; now Contract Manager Facility Management at Brecken Finance."
          },
          {
            "criterion": "c3",
            "status": "not_stated",
            "evidence": "One year in a building company (industrial cleaning); no infrastructure project named."
          },
          { "criterion": "c4", "status": "met", "evidence": "French and Dutch both listed on the profile." }
        ],
        "score": 72,
        "reason":
          "6 years in roles with contract or claim work; now Contract Manager Facility Management at Brecken Finance.",
        "to_check": ["Master or equivalent", "5 years contract or claim"],
        "current": "Contract Manager Facility Management at Brecken Finance",
        "img": null,
        "initials": "AM",
        "rank": 8,
        "stage": null,
        "kept": false,
        "short": "Annelies Moerman"
      },
      {
        "id": "sample-9",
        "name": "Camille Vandenhove",
        "headline": "Project Contract Manager",
        "location": "Liège, Walloon Region, Belgium",
        "picture": null,
        "linkedin": "https://www.linkedin.com/in/sample-9",
        "open_to_work": false,
        "summary":
          "Young contract manager with a business background. I work in French and English. I turn agreements into clear obligations that teams can follow. Calm under pressure, precise on paper, practical on the ground. I like to sit between the client, the suppliers and the engineers.",
        "positions": [
          {
            "title": "Project Contract Manager",
            "company": "Fresco Market Group",
            "industry": "Automotive",
            "from": 2026,
            "to": "now",
            "location": "Liège, Belgium",
            "description": ""
          },
          {
            "title": "Framework Contract Manager",
            "company": "Cobalt Reach Systems",
            "industry": "Information Technology & Services",
            "from": 2023,
            "to": 2026,
            "location": "Hasselt, Belgium",
            "description":
              "Covered the framework for the IT infrastructure of a public body. Ran the procurement of services for the sites. Kept the cost reports and the risk register up to date."
          },
          {
            "title": "Project Manager",
            "company": "Dunmere Consulting",
            "industry": "Management Consulting",
            "from": 2022,
            "to": 2023,
            "location": "Brussels, Belgium",
            "description":
              "Led the price negotiation with the main suppliers. Reported progress and budget to the steering committee every month."
          },
          {
            "title": "Co-Founder",
            "company": "Everholt Foods",
            "industry": "Food Production",
            "from": 2021,
            "to": 2022,
            "location": "Antwerp, Belgium",
            "description":
              "Reached a settlement on open files without going to court. Built the templates and checklists the team still uses."
          },
          {
            "title": "Salesperson",
            "company": "Fennick Group",
            "industry": "",
            "from": 2018,
            "to": 2022,
            "location": "Ghent, Belgium",
            "description":
              "Handled each dispute file with the legal team. Prepared the monthly forecast and explained each gap."
          },
          {
            "title": "Community Manager",
            "company": "Brightmoor Foods",
            "industry": "Wine & Spirits",
            "from": 2021,
            "to": 2021,
            "location": "Leuven, Belgium",
            "description":
              "Set up the supplier review and its scorecard. Worked with legal, finance and operations on open points."
          }
        ],
        "education": [
          {
            "degree": "Major",
            "field": "Entrepreneurship/Entrepreneurial Studies",
            "school": "Kestrel Graduate School",
            "from": 2019,
            "to": 2021
          },
          {
            "degree": "Master's degree",
            "field": "Management Science",
            "school": "Old Harbour Lyceum",
            "from": 2019,
            "to": 2021
          },
          {
            "degree": "Bachelor's degree",
            "field": "Economics and Management, Management Option",
            "school": "Lindhaven University",
            "from": 2016,
            "to": 2019
          },
          {
            "degree": "Secondary Education",
            "field": "",
            "school": "Meuse School of Engineering",
            "from": 2010,
            "to": 2016
          }
        ],
        "languages": [],
        "certifications": [],
        "skills": ["Entrepreneurship", "Leadership", "Management", "English", "Teamwork", "Public Speaking"],
        "source": "Sample profile, invented for the demo",
        "years_total": 8,
        "evaluation": [
          {
            "criterion": "c1",
            "status": "met",
            "evidence": "Major in Entrepreneurship/Entrepreneurial Studies, Kestrel Graduate School."
          },
          {
            "criterion": "c2",
            "status": "not_met",
            "evidence":
              "3.5 years in contract roles (Framework Contract Manager since 2023, Project Contract Manager since 2026): short of the 5 asked."
          },
          {
            "criterion": "c3",
            "status": "not_stated",
            "evidence": "Three years on the framework for the IT infrastructure of a public body; no build project."
          },
          { "criterion": "c4", "status": "not_stated", "evidence": "French named in the About; Dutch not stated." }
        ],
        "score": 65,
        "reason":
          "3.5 years in contract roles (Framework Contract Manager since 2023, Project Contract Manager since 2026): short of the 5 asked.",
        "to_check": ["5 years contract or claim", "Infrastructure projects", "French and Dutch"],
        "current": "Project Contract Manager at Fresco Market Group",
        "img": null,
        "initials": "CV",
        "rank": 9,
        "stage": null,
        "kept": false,
        "short": "Camille Vandenhove"
      },
      {
        "id": "sample-10",
        "name": "Bram Lenaerts",
        "headline": "Sales Manager Contract Manufacturing",
        "location": "Hasselt, Flemish Region, Belgium",
        "picture": null,
        "linkedin": "https://www.linkedin.com/in/sample-10",
        "open_to_work": false,
        "summary":
          "Sales manager for food and consumer brands. I work in French and English. Led the price negotiation with the main suppliers. I turn agreements into clear obligations that teams can follow. Calm under pressure, precise on paper, practical on the ground. I like to sit between the client, the suppliers and the engineers. Recent focus: change control and supplier performance.",
        "positions": [
          {
            "title": "Sales Manager Contract Manufacturing",
            "company": "Kestrel Foods",
            "industry": "Food & Beverages",
            "from": 2023,
            "to": "now",
            "location": "",
            "description":
              "Kept the cost reports and the risk register up to date. Reported progress and budget to the steering committee every month. Built the templates and checklists the team still uses. Prepared the monthly forecast and explained each gap. Set up the supplier review and its scorecard. Worked with legal, finance and operations on open points. Coached two junior colleagues. Ran the weekly planning with the site and finance teams."
          },
          {
            "title": "International Key Account Manager Sports Nutrtion",
            "company": "Veldmark Health",
            "industry": "Health, Wellness & Fitness",
            "from": 2017,
            "to": 2023,
            "location": "Brussels, Belgium",
            "description":
              "Agreed the yearly supply contracts of the key accounts. Reported progress and budget to the steering committee every month. Built the templates and checklists the team still uses. Prepared the monthly forecast and explained each gap. Set up the supplier review and its scorecard. Worked with legal, finance and operations on open points. Coached two junior colleagues."
          },
          {
            "title": "Key Account Manager Laundry & Home Care",
            "company": "Orvane Brands",
            "industry": "Consumer Goods",
            "from": 2014,
            "to": 2017,
            "location": "Antwerp, Belgium",
            "description":
              "Built the templates and checklists the team still uses. Prepared the monthly forecast and explained each gap. Set up the supplier review and its scorecard. Worked with legal, finance and operations on open points. Coached two junior colleagues. Ran the weekly planning with the site and finance teams."
          },
          {
            "title": "Sales Representative Hyper & Supermarkets",
            "company": "Tidewell Brands",
            "industry": "Consumer Goods",
            "from": 2014,
            "to": 2014,
            "location": "Ghent, Belgium",
            "description": ""
          },
          {
            "title": "Olympic Venue Operations Activator",
            "company": "Tidewell Brands",
            "industry": "Consumer Goods",
            "from": 2012,
            "to": 2012,
            "location": "Leeds, United Kingdom",
            "description":
              "Set up the supplier review and its scorecard. Worked with legal, finance and operations on open points. Coached two junior colleagues. Ran the weekly planning with the site and finance teams. Kept the cost reports and the risk register up to date. Reported progress and budget to the steering committee every month. Built the templates and checklists the team still uses."
          },
          {
            "title": "Sales Rep Wholesalers",
            "company": "Tidewell Brands",
            "industry": "Consumer Goods",
            "from": 2012,
            "to": 2014,
            "location": "Namur, Belgium",
            "description":
              "Sold building materials to construction wholesalers. Worked with legal, finance and operations on open points. Coached two junior colleagues. Ran the weekly planning with the site and finance teams. Kept the cost reports and the risk register up to date. Reported progress and budget to the steering committee every month. Built the templates and checklists the team still uses."
          },
          {
            "title": "Sales representative",
            "company": "Tidewell Brands",
            "industry": "Consumer Goods",
            "from": 2009,
            "to": 2012,
            "location": "",
            "description":
              "Coached two junior colleagues. Ran the weekly planning with the site and finance teams. Kept the cost reports and the risk register up to date. Reported progress and budget to the steering committee every month. Built the templates and checklists the team still uses. Prepared the monthly forecast and explained each gap. Set up the supplier review and its scorecard. Worked with legal, finance and operations on open points."
          },
          {
            "title": "Junior Manager",
            "company": "Corvex Retail",
            "industry": "Retail",
            "from": 2009,
            "to": 2009,
            "location": "",
            "description":
              "Ran the weekly planning with the site and finance teams. Kept the cost reports and the risk register up to date. Reported progress and budget to the steering committee every month. Built the templates and checklists the team still uses. Prepared the monthly forecast and explained each gap. Set up the supplier review and its scorecard. Worked with legal, finance and operations on open points."
          }
        ],
        "education": [
          {
            "degree": "Master",
            "field": "Commercial Engineer (Economics, Marketing)",
            "school": "Old Harbour Lyceum",
            "from": 2002,
            "to": 2008
          }
        ],
        "languages": [],
        "certifications": [],
        "skills": [
          "Long-term Care",
          "Customer Relationship Management (CRM)",
          "Key Account Development",
          "Project Management",
          "Pricing Strategy",
          "Sales",
          "Dutch",
          "French",
          "FMCG",
          "English"
        ],
        "source": "Sample profile, invented for the demo",
        "years_total": 17,
        "evaluation": [
          {
            "criterion": "c1",
            "status": "met",
            "evidence": "Master in Commercial Engineer (Economics, Marketing), Old Harbour Lyceum."
          },
          {
            "criterion": "c2",
            "status": "probable",
            "evidence":
              "9 years in roles with contract or claim work; now Sales Manager Contract Manufacturing at Kestrel Foods."
          },
          {
            "criterion": "c3",
            "status": "not_stated",
            "evidence": "Two years selling to construction wholesalers; no infrastructure project."
          },
          {
            "criterion": "c4",
            "status": "not_stated",
            "evidence":
              "French named in the About; Dutch appears only among the skills, which this criterion does not read."
          }
        ],
        "score": 65,
        "reason":
          "9 years in roles with contract or claim work; now Sales Manager Contract Manufacturing at Kestrel Foods.",
        "to_check": ["5 years contract or claim", "Infrastructure projects", "French and Dutch"],
        "current": "Sales Manager Contract Manufacturing at Kestrel Foods",
        "img": null,
        "initials": "BL",
        "rank": 10,
        "stage": null,
        "kept": false,
        "short": "Bram Lenaerts"
      }
    ],
    "factors": [
      { "name": "Experience in contracts and claims", "level": "Critical" },
      { "name": "Sector: infrastructure and energy", "level": "Important" },
      { "name": "Languages", "level": "Important" },
      { "name": "Studies", "level": "Minor" },
      { "name": "Location", "level": "Minor" },
      { "name": "Certifications", "level": "Ignored" }
    ],
    "home": {
      "credits": { "left": 109, "of": 150, "used": 41 },
      "member": "Lena",
      "week": { "interviews_done": 1, "interviews_target": 5 },
      "replies_waiting": 1,
      "inbox_waiting": 8,
      "followups_due": 2,
      "new_people": 5,
      "campaigns": [
        {
          "need": "Contract & Claims Manager",
          "client": "Northvale Grid",
          "found": 10,
          "new": 5,
          "kept": 5,
          "contacted": 4,
          "replied": 2,
          "interview": 1,
          "last_run": "today 07:00",
          "state": "running"
        },
        {
          "need": "Loyalty Program Manager",
          "client": "Fresco Market Group",
          "found": 24,
          "new": 0,
          "kept": 7,
          "contacted": 5,
          "replied": 2,
          "interview": 0,
          "last_run": "today 07:00",
          "state": "running"
        },
        {
          "need": "Validation Engineer",
          "client": "Helix Biologics",
          "found": 31,
          "new": 0,
          "kept": 4,
          "contacted": 4,
          "replied": 1,
          "interview": 0,
          "last_run": "yesterday 07:00",
          "state": "paused"
        }
      ],
      "accounts": [
        { "name": "LinkedIn", "state": "connected", "detail": "with Sales Navigator, last sync 4 min ago" },
        { "name": "LinkedIn Recruiter", "state": "connected", "detail": "stopped 09:12, signed in again 09:20" },
        { "name": "Outlook", "state": "connected", "detail": "last sync 1 min ago" }
      ]
    }
  };
  DATA_VERSION = 2;
}
