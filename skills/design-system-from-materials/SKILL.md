---
name: design-system-from-materials
description: "Build a new Atonce design system from Figma libraries and screens in a project folder, starting from the project Atonce hands out, then upload it. Use when given a project folder and Figma links and asked to create or port a design system."
---

# Design system from materials

Goal: turn the user's Figma materials into a working local design system project that Atonce can
import, check it, and upload it when the user agrees.

The user is usually not an engineer. Talk to them in the language they write in, in plain words.
Never ask them to run commands you can run yourself.

Two documents govern the work:

- `references/workflow.md` is the process: how to read the sources, plan, build in waves and
  finish. Read it once, in full, after the setup (section 1) and before you start to build.
- The project's `AGENTS.md` and `rules/`, which arrive with the starting project from Atonce, are
  the platform contract: how a component file, its props, `meta`, `variants` and `Preview` look.
  Where the two differ on that, the project's `AGENTS.md` wins.

This file adds what both leave open: the setup with the user, the starting project, assets, the
reference and the upload. All questions come first, in the setup. After it, work without stopping for
questions, as the workflow says, until the one at the end: whether to upload.

`<skill>` below is the folder this file is in. Run every command from the project folder.

## 1. Set up with the user

Do this first, before you read Figma, download anything or plan. The user has not read any
documentation and does not need to: you lead them through every step in the chat.

How to talk during the setup:

- Start with one short message: what you will build together, that you need a project folder, Figma
  links, an Atonce link and two access keys, and that you will ask for them one at a time and
  explain where to get each. End it with the first question.
- Ask for one thing per message and wait for the answer. Skip what the user already gave.
- Explain a word the user may not know, such as a key, a scope or a reference, when you first use
  it.
- Give the steps in full, in the user's language, with the real addresses. Keep the names of
  buttons, fields and scopes exactly as printed, because that is what the user sees on the screen.
  Never send the user to a README or a file in this skill.
- When something is refused, say in plain words what is wrong and what to do, then ask again.

The steps:

1. Check `node --version`. The project needs Node.js 20.19 or newer (22.12 or newer on the 22 line).
   If it is missing, help the user install it from https://nodejs.org.
2. Ask which folder to create the project in, if the user did not say. The kebab-case of the folder
   name (`Acme Mobile` → `acme-mobile`) becomes the design system name on Atonce and the asset
   namespace, so say which name it gives. Create the folder if it is missing.
3. From the project folder run `node <skill>/scripts/setup.mjs --figma <link> --figma <link>
   --atonce <link>` with the links you have so far; leave out the ones you do not have. It stops at
   the first thing that is missing or wrong and prints `NEXT STEP` with what to ask and the steps to
   give. Exit code 1 with `NEXT STEP` is normal here, not a failure. Do the step with the user, then
   run the script again with every link given so far. Repeat until it prints `Setup is complete`.
4. If it says that the upload would be refused, tell the user now and let them choose: replace the
   key first, or start building and replace it before the upload.
5. Finish with a short summary: the design system name, the Figma files, the reference, and what
   happens next. Then start section 2 without waiting for another answer.

The two keys live in `<project>/.env`, which stays on the user's computer and is never uploaded. The
script creates it.

- The user pastes a key into the chat, and you write it into `.env` with your file editing tool. Say
  that the key then stays in the chat history. If they would rather not, open the file for them
  (`open -e .env` on macOS, `notepad .env` on Windows) and say: paste the key right after its `=`,
  with no spaces and no quotes, save, and tell me when it is done.
- Never print a key back, never put one in any other file, a commit, or a command line. To use one
  in a command, load `.env` into the shell (`set -a; . ./.env; set +a`) and pass the variable, for
  example `-H "X-Figma-Token: $FIGMA_ACCESS_TOKEN"`.
- Do not ask for `ATONCE_URL` or a team id. The script takes the address from the Atonce link, and
  the key carries the team.

Read Figma through the REST API with the token (`X-Figma-Token` header), following the two-pass
reading in the workflow: list pages and sections first, fetch full trees only for chosen nodes.

`GET /v1/files/:key/variables/local` answers 403 outside a Figma Enterprise plan. Then take tokens
from the published styles and from the values on the foundation pages' nodes. Do not stop for it.

## 2. Start the project from Atonce

The starting project comes from Atonce, not from this skill: the template every Atonce design
system is created from, with a local storybook.

1. Run `node <skill>/scripts/atonce-download.mjs --start`. It writes into the project folder:
   - the contract files of the template: `AGENTS.md`, `rules/`, `components/types.ts`, `ds.json`,
     `styles.css`, `tailwind.css`, `styles/`;
   - the local storybook: `dev/`, `package.json`, `tsconfig.json`, `vite.config.ts`;
   - `.atonceignore`, the list of paths that stay local and are never uploaded;
   - `_reference/base/`, the whole template with its components and screens, to read as a worked
     example of the contract.

   If it is refused, the message says why. 403: the key lacks `ds:read`. "does not give its
   template to API keys yet": this Atonce is too old for the skill or its template is empty;
   tell the user to ask their Atonce contact. It refuses to write into a folder that already holds a project.
2. Run `npm install`, then `node <skill>/scripts/check.mjs`. It must pass with no edits.
3. Run `npm run dev` in the background and tell the user the address it prints. The storybook
   shows components, screens, assets and tokens, so you and the user can look at every step
   locally. Stop it when you finish.
4. Read the project's `AGENTS.md` and the `rules/` files it lists. Then build from the user's
   materials (section 5). Replace the template's tokens in `styles/theme.css` and its font faces
   in `styles.css` with the new system's own. Rewrite `AGENTS.md` and `rules/` for the new system:
   keep what they say about the platform contract, replace what describes the template's own
   tokens, fonts and components. Write components, screens and assets fresh.

Do not edit `dev/`, `package.json`, `tsconfig.json` or `vite.config.ts`: they belong to Atonce. Do
not edit the check to make it pass. A failing check names what to fix.

## 3. Assets

Icons, images, fonts and other assets go to the Atonce Asset Manager, not into the design system's
sources. Locally they live in `asset-manager/<name>/`, where `<name>` is the design system name,
organised as workflow sections 4 and 8.4 describe.

- In a component or a screen, refer to an asset as `./<name>/<path>`, for example
  `./acme-mobile/icons/outline/file.svg`.
- In a stylesheet, refer to it as `/asset-manager/<name>/<path>`.

This is the one place where this skill departs from the template's `AGENTS.md`, which keeps assets
under `files/`. Say so in the project's own `AGENTS.md` when you rewrite it.

The template's `styles.css` loads fonts from `/asset-manager/fonts/`, a folder of the template.
The check lists such paths as "not checked". Replace them with the new system's fonts under
`asset-manager/<name>/`.

## 4. Reference design system (optional)

`_reference/base/` is always there. A reference is one more worked example: a finished design
system of the user's own organization: the one behind the Atonce link from the setup, or one the
user names.

If the user gave only the address of Atonce, work from `_reference/base/` alone. Do not ask again.

1. Run `node <skill>/scripts/atonce-download.mjs <link or name>`. It writes the sources
   to `_reference/<name>/`. Rerun it to get the latest version.
2. If the message says that the link is to another Atonce, ask the user which one they mean.
   Otherwise, if the download is refused, the message says why (403: the key lacks `ds:read`; 404:
   there is no such design system on this Atonce, or the key's organization does not own it). Tell
   the user and ask which design system they mean.
3. Icons and images are not in the download; they live in the Asset Manager.

Copy mechanisms from `_reference/`: how a component, `variants`, a Section, `AGENTS.md` or `rules/`
look in practice. Never copy its visual language, tokens, components or assets. Never import from
it and never edit it. It is never uploaded.

## 5. Build

Follow `references/workflow.md` sections 5 to 18: source map, migration plan, tokens, icons and
assets, vertical slice with its checkpoint message, core components, sections, screens, final check.

Where the workflow says `parallel-workers`, use your subagent tool. Each worker gets the goal, its
exclusive files, the shared contract and the acceptance checks, as section 7.3 lists.

A path that must stay local goes into `.atonceignore`. That file is what keeps a path off the
platform.

## 6. Finish and upload

1. Run `node <skill>/scripts/check.mjs`. It must pass.
2. If the setup said that the upload would be refused, run `setup.mjs` again with the same links and
   get the new key from the user first. Then run `node <skill>/scripts/atonce-upload.mjs --check`.
   It prints the file counts and the top-level entries that would be sent. Nothing local-only may be
   in that list; if something is, add it to `.atonceignore` and rerun. `.atonceignore` itself is
   sent on purpose.
3. Give the final report from workflow section 18, then ask exactly:
   **"Done. Upload to Atonce?"** (in the user's language), naming the target, which is `ATONCE_URL`
   in `.env`.
4. Only after a yes, run `node <skill>/scripts/atonce-upload.mjs`. It uploads the sources to the
   builder and `asset-manager/<name>/` to the Asset Manager.
   - If it says the design system already exists, ask the user whether to replace it. Replacing
     deletes what is there. Only after a yes, rerun with `--replace`.
   - If it fails with 401 or 403, the token is wrong or lacks `ds:create` / `assets:write`. With
     400 the organization has several teams and the key names none: the user needs a key created
     with the team that will own the design system. Say so and ask for the right key.
5. Report what was uploaded and the address to open it at, which the script prints.
