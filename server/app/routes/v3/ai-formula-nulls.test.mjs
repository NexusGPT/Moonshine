// The formula writer's real answers carry null for every unused key
// validateProposal removes every
// null key at every depth of proposals and left_out before any check. Fixtures: the task output of the five saved raw
// copied here (invented texts, from plan-v2.md section 5). VALIDATOR_FILE=<absolute path> tests another copy.
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const { validateProposal } = await import(
  pathToFileURL(process.env.VALIDATOR_FILE || path.join(HERE, "_ai-formula.mjs")).href
);

const FIXTURES = {
  "E5": {
    "text": "At least 4 years in IT project management, in which they ran a project budget on their own",
    "kind": null,
    "proposals": 1,
    "left_out": 0,
    "output": {
      "left_out": [],
      "proposals": [
        {
          "name": "4 years in IT project management with own budget",
          "source": "At least 4 years in IT project management, in which they ran a project budget on their own",
          "formula": {
            "mix": null,
            "gate": "all",
            "type": "must",
            "parts": [
              {
                "on": null,
                "ask": null,
                "key": null,
                "min": 4,
                "join": null,
                "kind": "calc",
                "only": null,
                "secs": null,
                "share": null,
                "steps": null,
                "groups": [
                  {
                    "not": null,
                    "words": [
                      "it project management",
                      "project manag",
                      "projectmanag",
                      "gestion de projet",
                      "chef de projet",
                      "projectleid"
                    ]
                  }
                ],
                "levels": null,
                "measure": "years"
              },
              {
                "on": null,
                "ask":
                  "In the roles counted for IT project management, did this person run a project budget on their own?",
                "key": "own-project-budget",
                "min": null,
                "join": null,
                "kind": "read",
                "only": true,
                "secs": ["exp"],
                "share": null,
                "steps": null,
                "groups": null,
                "levels": [
                  {
                    "s": 1,
                    "t": "The roles say nothing about a project budget."
                  },
                  {
                    "s": 5,
                    "t": "The roles mention budget work, but not that the person ran it alone."
                  },
                  {
                    "s": 10,
                    "t": "A role states the person ran a project budget on their own."
                  }
                ],
                "measure": null
              }
            ],
            "rules": null
          }
        }
      ]
    }
  },
  "E6": {
    "text": "8 years in tax advisory required; German is a plus",
    "kind": null,
    "proposals": 2,
    "left_out": 0,
    "output": {
      "left_out": [],
      "proposals": [
        {
          "name": "8 years in tax advisory",
          "source": "8 years in tax advisory required",
          "formula": {
            "mix": null,
            "gate": null,
            "type": "must",
            "parts": [
              {
                "on": null,
                "ask": null,
                "key": null,
                "min": 8,
                "join": null,
                "kind": "calc",
                "only": null,
                "secs": null,
                "share": null,
                "steps": null,
                "groups": [
                  {
                    "not": null,
                    "words": [
                      "tax advisory",
                      "tax advis",
                      "tax consult",
                      "conseil fiscal",
                      "fiscaliste",
                      "fiscaal",
                      "belastingadvi"
                    ]
                  }
                ],
                "levels": null,
                "measure": "years"
              }
            ],
            "rules": null
          }
        },
        {
          "name": "Speaks German",
          "source": "German is a plus",
          "formula": {
            "mix": null,
            "gate": null,
            "type": "nice",
            "parts": [
              {
                "on": null,
                "ask": null,
                "key": null,
                "min": null,
                "join": null,
                "kind": "calc",
                "only": null,
                "secs": ["lang"],
                "share": null,
                "steps": [
                  {
                    "s": 10,
                    "at": 1
                  }
                ],
                "groups": [
                  {
                    "not": null,
                    "words": ["german", "duits", "allemand", "deutsch"]
                  }
                ],
                "levels": null,
                "measure": "flag"
              }
            ],
            "rules": null
          }
        }
      ]
    }
  },
  "E8": {
    "text": "Available to start next month, salary under 70k",
    "kind": null,
    "proposals": 0,
    "left_out": 2,
    "output": {
      "left_out": [
        {
          "reason": "A profile does not show a start date.",
          "source": "Available to start next month"
        },
        {
          "reason": "A profile does not show a salary.",
          "source": "salary under 70k"
        }
      ],
      "proposals": []
    }
  },
  "E9": {
    "text": "Writes clear reports for a board of directors",
    "kind": "must",
    "proposals": 1,
    "left_out": 0,
    "output": {
      "left_out": [],
      "proposals": [
        {
          "name": "Writes reports for a board",
          "source": "Writes clear reports for a board of directors",
          "formula": {
            "mix": null,
            "gate": null,
            "type": "must",
            "parts": [
              {
                "on": null,
                "ask": "Has this person written reports for a board of directors?",
                "key": "board-reporting",
                "min": null,
                "join": null,
                "kind": "read",
                "only": null,
                "secs": ["exp", "about"],
                "share": null,
                "steps": null,
                "groups": null,
                "levels": [
                  {
                    "s": 1,
                    "t": "The profile says nothing about reports for a board."
                  },
                  {
                    "s": 5,
                    "t": "The profile mentions reporting to management, not to a board."
                  },
                  {
                    "s": 10,
                    "t": "A role states the person wrote reports for a board of directors."
                  }
                ],
                "measure": null
              }
            ],
            "rules": null
          }
        }
      ]
    }
  },
  "E10": {
    "text": "Knows two or more of SAP, Coupa and Ariba",
    "kind": "nice",
    "proposals": 1,
    "left_out": 0,
    "output": {
      "left_out": [],
      "proposals": [
        {
          "name": "Knows 2 of SAP, Coupa, Ariba",
          "source": "Knows two or more of SAP, Coupa and Ariba",
          "formula": {
            "mix": null,
            "gate": null,
            "type": "nice",
            "parts": [
              {
                "on": null,
                "ask": null,
                "key": null,
                "min": null,
                "join": null,
                "kind": "calc",
                "only": null,
                "secs": ["skills", "exp"],
                "share": null,
                "steps": [
                  {
                    "s": 5,
                    "at": 1
                  },
                  {
                    "s": 10,
                    "at": 2
                  }
                ],
                "groups": [
                  {
                    "not": null,
                    "words": ["sap"]
                  },
                  {
                    "not": null,
                    "words": ["coupa"]
                  },
                  {
                    "not": null,
                    "words": ["ariba"]
                  }
                ],
                "levels": null,
                "measure": "found"
              }
            ],
            "rules": null
          }
        }
      ]
    }
  }
};
const FILLED_NOT_NULL = {
  "text": "8 years in tax advisory required; German is a plus",
  "kind": null,
  "output": {
    "left_out": [],
    "proposals": [
      {
        "name": "8 years in tax advisory",
        "source": "8 years in tax advisory required",
        "formula": {
          "mix": "avg",
          "gate": "all",
          "type": "must",
          "parts": [
            {
              "on": true,
              "ask": "",
              "key": "",
              "min": 8,
              "join": "and",
              "kind": "calc",
              "only": false,
              "secs": [],
              "share": 0,
              "steps": [],
              "groups": [
                {
                  "not": false,
                  "words": [
                    "tax advisory",
                    "tax advis",
                    "tax consult",
                    "conseil fiscal",
                    "fiscaliste",
                    "fiscaal",
                    "belastingadvi"
                  ]
                }
              ],
              "levels": [],
              "measure": "years"
            }
          ],
          "rules": []
        }
      },
      {
        "name": "Speaks German",
        "source": "German is a plus",
        "formula": {
          "mix": "avg",
          "gate": "all",
          "type": "nice",
          "parts": [
            {
              "on": true,
              "ask": "",
              "key": "",
              "min": 1,
              "join": "and",
              "kind": "calc",
              "only": false,
              "secs": ["lang"],
              "share": 0,
              "steps": [
                {
                  "s": 10,
                  "at": 1
                }
              ],
              "groups": [
                {
                  "not": false,
                  "words": ["german", "duits", "allemand", "deutsch"]
                }
              ],
              "levels": [],
              "measure": "flag"
            }
          ],
          "rules": []
        }
      }
    ]
  }
};
const clone = o => JSON.parse(JSON.stringify(o));
const hasNull = v =>
  v === null || (Array.isArray(v) ? v.some(hasNull) : typeof v === "object" && Object.values(v).some(hasNull));

for (const [id, fx] of Object.entries(FIXTURES)) {
  test(`${id}: the real answer with null keys validates with 0 failed lines (${fx.proposals} proposals, ${fx.left_out} left_out)`, () => {
    const r = validateProposal(clone(fx.output), { text: fx.text, kind: fx.kind });
    assert.equal(r.ok, true, r.fault);
    assert.deepEqual(r.failed, [], JSON.stringify(r.failed.map(f => f.fault)));
    assert.equal(r.proposals.length, fx.proposals);
    assert.equal(r.left_out.length, fx.left_out);
    for (const p of r.proposals) assert.ok(!hasNull(p.formula), `${id}: a null is left in a kept formula`);
  });
}

test("E5 keeps one proposal with a calc part and a read part", () => {
  const fx = FIXTURES.E5;
  const r = validateProposal(clone(fx.output), { text: fx.text, kind: fx.kind });
  assert.deepEqual(
    r.proposals[0].formula.parts.map(p => p.kind),
    ["calc", "read"]
  );
});

test("empty fillers are never treated as absent: the filled answer still fails with 'unknown field'", () => {
  const r = validateProposal(clone(FILLED_NOT_NULL.output), { text: FILLED_NOT_NULL.text, kind: null });
  assert.equal(r.ok, true);
  assert.deepEqual(r.proposals, []);
  assert.equal(r.failed.length, 2);
  assert.ok(
    r.failed.every(f => /unknown field/.test(f.fault)),
    JSON.stringify(r.failed.map(f => f.fault))
  );
});

test("a proposal whose formula is null, or whose part is null, is a failed line with a clear fault, never a crash", () => {
  const fx = FIXTURES.E6;
  const out = clone(fx.output);
  out.proposals[0].formula = null;
  out.proposals[1].formula.parts[0] = null;
  let r;
  assert.doesNotThrow(() => {
    r = validateProposal(out, { text: fx.text, kind: null });
  });
  assert.deepEqual(r.proposals, []);
  assert.equal(r.failed.length, 2);
  assert.match(r.failed[0].fault, /proposals\[0\]\.formula/);
  assert.match(r.failed[1].fault, /parts\[0\]/);
});

test("the caller's answer object is not changed by the null removal", () => {
  const fx = FIXTURES.E6;
  const out = clone(fx.output);
  const before = JSON.stringify(out);
  validateProposal(out, { text: fx.text, kind: null });
  assert.equal(JSON.stringify(out), before);
});
