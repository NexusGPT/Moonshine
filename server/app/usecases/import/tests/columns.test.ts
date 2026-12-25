/* Where the columns of a file go (columns.ts). Pure, invented data only.
   Run: node --test server/app/usecases/import/tests/columns.test.ts */
import assert from "node:assert/strict";
import { test } from "node:test";
import { isProtectedHeading, mailsOf, matchColumns } from "../columns.ts";

const to = (headings: string[], lines: string[][] = []) => matchColumns(headings, lines);

test("the headings of an export in five languages", () => {
  const all = ["firstName", "lastName", "email", "title", "company", "town", "country", "phone", "skills", "noEmail"];
  for (const headings of [
    "First Name,Last name,E-mail address,Job title,Company,City,Country,Phone number,Skills,Email opt out",
    "Prénom,Nom,Courriel,Poste,Société,Ville,Pays,Téléphone,Compétences,Désabonné",
    "Voornaam,Achternaam,E-mailadres,Functie,Bedrijf,Woonplaats,Land,Telefoon,Vaardigheden,Uitgeschreven",
    "Vorname,Nachname,E-Mail-Adresse,Berufsbezeichnung,Firma,Wohnort,Land,Telefonnummer,Fähigkeiten,Abgemeldet",
    "Nombre,Apellidos,Correo electrónico,Puesto,Compañía,Ciudad,País,Teléfono,Habilidades,Dado de baja"
  ])
    assert.deepEqual(to(headings.split(",")), all, headings);
  assert.deepEqual(to(["Vollständiger Name", "LinkedIn-Profil"]), ["name", "linkedin"]);
});

test('"Nom", "Name", "Naam" and "Nombre" are read beside the other columns', () => {
  assert.deepEqual(to(["Nom", "Ville"]), ["name", "town"]);
  assert.deepEqual(to(["Nom", "Prénom"]), ["lastName", "firstName"]);
  assert.deepEqual(to(["Vorname", "Name"]), ["firstName", "lastName"]);
  assert.deepEqual(to(["Name", "First name", "Last name"]), ["name", "firstName", "lastName"]);
  assert.deepEqual(to(["Nombre", "Ciudad"]), ["name", "town"]);
  assert.deepEqual(to(["Nombre", "Apellidos"]), ["firstName", "lastName"]);
});

test("a column of addresses is found with no heading, or with one nobody knows", () => {
  const lines = [
    ["Ann Oru", "ann@example.com", "https://www.linkedin.com/in/ann-oru", "ask ann@example.com"],
    ["Bo Lim", "", "", "call first"],
    ["Cy Vo", "Cy <cy@example.org>", "linkedin.com/in/cy-vo", "none"]
  ];
  assert.deepEqual(to(["Name", "", "Web", "Note"], lines), ["name", "email", "linkedin", null]);
  assert.deepEqual(to(["Name", "Link"], [["Ann Oru", "https://example.com/ann"]]), ["name", null]);
});

test("two columns for one place: the first takes it, and the second goes nowhere", () => {
  assert.deepEqual(
    to(["Email", "Work email", "Name", "Other"], [["a@example.com", "b@example.com", "Ann Oru", "c@example.com"]]),
    ["email", null, "name", null]
  );
});

test("a protected part of a person goes nowhere", () => {
  for (const heading of ["Date of birth", "Gender", "Date de naissance", "Geslacht", "Geburtsdatum", "Sexo", "Alter"]) {
    assert.ok(isProtectedHeading(heading), heading);
    assert.deepEqual(to([heading], [["ann@example.com"]]), [null], "whatever it holds");
  }
  assert.equal(isProtectedHeading("Language"), false);
});

test("the addresses of a cell", () => {
  assert.deepEqual(mailsOf("ann@example.com; mailto:a.oru@example.org"), ["ann@example.com", "a.oru@example.org"]);
  assert.deepEqual(mailsOf("Ann Oru <ann@example.com>"), ["ann@example.com"]);
  assert.deepEqual(mailsOf("ask Ann @ home, ann@localhost, a@b@example.com"), []);
});
