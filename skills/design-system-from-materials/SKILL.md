---
name: design-system-from-materials
description: "Build a new Atonce design system from Figma libraries and screens in a project folder, then upload it. Use when given a project folder and Figma links and asked to create or port a design system."
---

# Design system from materials

Goal: turn the user's Figma materials into a working local design system project that Atonce can
import, check it, and upload it when the user agrees.

The user is usually not an engineer. Talk to them in the language they write in, in plain words.
Never ask them to run commands you can run yourself.

`references/workflow.md` is the full process and the contract. Read it once, in full, before you
start. This file only adds what the workflow leaves open: the starting project, the reference,
tokens, and upload. Where the workflow says not to stop for questions, the two questions this file
asks (which reference, whether to upload) are the exceptions.

## Inputs

- **Project folder.** The kebab-case of its name (`Acme Mobile` → `acme-mobile`) is the design
  system name on Atonce and the asset namespace. The name needs Latin letters or digits.
- **Figma links.** One or more design system libraries, and the screens to implement.
- **Tokens**, in `<project>/.env` (see below).
- **Reference** (optional). The name of an Atonce design system, or a link to it, to use as a worked
  example. If the user names none, ask which one to use (section 2).

## 1. Create the project from the scaffold

The scaffold is the `scaffold/` folder next to this file. It is a small design system that already
runs: the local tooling (`dev/`, `scripts/`, `vite.config.ts`, `package.json`, `tsconfig.json`), the
checks, a neutral starter theme, one starter icon, the `Icon` component and the `Showcase` tooling
component. It needs Node.js 20.19 or newer (22.12 or newer on the 22 line); check `node --version`
first and tell the user to install Node.js if it is missing or older.

1. Copy everything in `scaffold/`, dotfiles included, into the project folder.
2. In the project folder run `npm install`, then `npm run check`. It must pass with no edits. The
   asset namespace folder is created by the tooling, named after the project folder.
3. Run `npm run dev` in the background and tell the user the address it prints. The showcase shows
   components, screens, assets and tokens, so you and the user can look at every step locally.
   Stop it when you finish.
4. Build from the user's materials (sections 3 and 4 below). Replace the starter theme in
   `styles/theme.css`, keep `Icon` and `Showcase` (`Showcase` must stay labelled `tooling`), and
   write `AGENTS.md`, `rules/`, components, screens and assets fresh.
5. Icons live in family folders, `<namespace>/icons/<family>/`, named in lower-case letters. For
   each family folder `Showcase` needs one prop `<family>Icon?: IconAssetPath`; the check names a
   missing one. Once real icons exist, delete the whole `<namespace>/icons/base/` folder and the
   `baseIcon` prop.

Do not edit the checks to make them pass. A failing check names what to fix.

## 2. Reference design system (optional)

A reference is a finished design system downloaded from Atonce, to read as a worked example. Which
one, first match wins:

1. the one the user names, by name or by a link to it in the product;
2. `ATONCE_REFERENCE_DS` in `.env`;
3. otherwise ask the user once, at the start, in their language: **"Which Atonce design system
   should I use as a reference? Give its name or a link to it, or say none."** It has to be a design
   system their organization owns.

If the answer is none, or the user does not know one, work from `references/workflow.md` and the
scaffold alone. Do not ask again.

1. `ATONCE_URL` and `ATONCE_API_TOKEN` must be set (see Tokens). The key needs the scope `ds:read`.
2. Run `node scripts/atonce-download.mjs <name or link>`, or with no argument for
   `ATONCE_REFERENCE_DS`. It writes the sources to `_reference/<name>/`, which is git-ignored and
   never uploaded. Rerun it to get the latest version.
3. If the download is refused, the message says why (403: the key lacks `ds:read`; 404: there is no
   such design system on `ATONCE_URL`, or the key's organization does not own it). Tell the user
   and ask which design system they mean.
4. Icons and images are not in the download; they live in the Asset Manager.

Copy mechanisms from the reference: how a component, Variants, a Section, `AGENTS.md`, `rules/` or a
check look in practice. Never copy its visual language, tokens, components or assets. Never import
from it and never edit it.

## 3. Tokens

All secrets live in `<project>/.env`, which is git-ignored and never uploaded.

1. If `.env` is missing, copy `.env.example` to `.env`.
2. Check which values are empty. For each one, tell the user in one or two sentences where to get it
   (the comments in `.env.example` say where) and ask them to paste it into the chat or into `.env`.
   If they paste it into the chat, write it into `.env` yourself. If they would rather fill in the
   file, open it for them (`open -e .env` on macOS, `notepad .env` on Windows) and say: paste each
   value right after its `=`, with no spaces and no quotes, save, and tell me when it is done.
3. Never print a token back, never put one in any other file, a commit, or a command line. To use
   one in a command, load `.env` into the shell (`set -a; . ./.env; set +a`) and pass the variable,
   for example `-H "X-Figma-Token: $FIGMA_ACCESS_TOKEN"`.

`FIGMA_ACCESS_TOKEN` is needed before the first Figma read. `ATONCE_URL` and `ATONCE_API_TOKEN` (with
`ds:read`) are needed as soon as a reference is wanted. The upload scopes (`ds:create`,
`assets:write`) are needed only for upload; do not block the build on them, ask when you reach
step 5.

Read Figma through the REST API with the token (`X-Figma-Token` header), following the two-pass
reading in the workflow: list pages and sections first, fetch full trees only for chosen nodes.

`GET /v1/files/:key/variables/local` answers 403 outside a Figma Enterprise plan. Then take tokens
from the published styles and from the values on the foundation pages' nodes. Do not stop for it.

## 4. Build

Follow `references/workflow.md` sections 5 to 18: source map, migration plan, tokens, icons and
assets, vertical slice with its checkpoint message, core components, sections, screens, final check.

Where the workflow says `parallel-workers`, use your subagent tool. Each worker gets the goal, its
exclusive files, the shared contract and the acceptance checks, as section 7.3 lists.

Where the workflow says to mark files with an orange local-only label, add the path to
`.atonceignore` instead. That file is what keeps a path off the platform.

## 5. Finish and upload

1. Run `npm run check`. It must pass.
2. Make sure `ATONCE_URL` and `ATONCE_API_TOKEN` are in `.env`; ask for any that are missing. Then
   run `node scripts/atonce-upload.mjs --check`. It prints the file counts and the top-level
   entries that would be sent. Nothing local-only may be in that list; if something is, add it to
   `.atonceignore` and rerun. `.atonceignore` itself is sent on purpose.
3. Give the final report from workflow section 18, then ask exactly:
   **"Done. Upload to Atonce?"** (in the user's language), naming the target `ATONCE_URL`.
4. Only after a yes, run `node scripts/atonce-upload.mjs`. It uploads sources to the builder and
   the asset namespace folder to the asset manager.
   - If it says the design system already exists, ask the user whether to replace it. Replacing
     deletes what is there. Only after a yes, rerun with `--replace`.
   - If it fails with 401 or 403, the token is wrong or lacks `ds:create` / `assets:write`. With
     400 the organization has several teams and the key names none: the user needs a key created
     with the team that will own the design system. Say so and ask for the right key.
5. Report what was uploaded and the address to open it at, which the script prints.
