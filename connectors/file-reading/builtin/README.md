# File reading: built in (`connectors/file-reading/builtin/`)

The text of a PDF, a Word (.docx) or a text file, read inside the app. No key, no sign-in, no outside service: no
file leaves this machine and the connector keeps nothing. Choose it in `moonshine.settings.yaml`:

    connectors:
      file-reading: builtin

## The libraries and their licences

Both are open libraries pinned in the app's `package.json`; nothing is vendored in this folder.

| Library and version | Licence | Reads |
|---|---|---|
| pdfjs-dist 6.5.438 | Apache-2.0 | PDF: the text of each page (its legacy build, which runs in Node without a worker file) |
| mammoth 1.13.1 | BSD-2-Clause | Word (.docx): the text of each paragraph |

The page viewer of the screens has its own browser copy of pdfjs (`public/app/_vendor/pdfjs`, Apache-2.0); this
connector does not use it.

## What it answers

`read({ name, type, base64 })` answers `{ text, pages }`: for a PDF the pages' texts apart by a blank line and the
number of pages; for a Word file the paragraphs apart by a blank line and `pages: null`; for a text file its UTF-8 text
and `pages: null`.

OCR is off, as in the seed's call: a PDF whose pages hold no text (a scan) is refused with the reason `needs-ocr`, and
no file goes to an outside OCR. Every refusal throws `ConnectorError("invalid")` with a `reason`: `bad-request`,
`unsupported`, `empty`, `too-big` (over 10 MB), `unreadable`, `needs-ocr`.

## Prove it

    pnpm run test:connector -- file-reading builtin
    node --test connectors/file-reading/builtin/builtin.test.mjs

The test files of `testfiles/` are invented (`testfiles/make.mjs` makes them; their known texts are in it).
