---
name: design-system-from-materials
description: "Build a new Atonce design system from Figma libraries and screens in a project folder, starting from the starter template Atonce hands out, then upload it. Use when given a project folder and Figma links and asked to create or port a design system."
---

# Design system from materials

Goal: turn the user's Figma materials into a working local design system project that Atonce can
import, check it, and upload it when the user agrees.

The user is usually not an engineer. Talk to them in the language they write in, in plain words.
Never ask them to run commands you can run yourself.

`references/workflow.md` governs the work: the process (how to read the sources, plan, build in
waves and finish) and the platform contract (how a component file, its props, `meta`, `variants`
and `Preview` look). Read it once, in full, after the setup (section 1) and before you start to
build.

This file adds what it leaves open: the setup with the user, the starting project, assets, the
reference and the upload. All questions come first, in the setup. After it, work without stopping
for questions, as the workflow says, until the two at the end: whether to upload, and whether to
upload the assets too.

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
- Never repeat a key in a message, not even a part of it and not even a refused one. Say "the
  Figma key" or "the Atonce key".

The steps:

1. Check `node --version`. The project needs Node.js 20.19 or newer (22.12 or newer on the 22 line).
   If it is missing, help the user install it from https://nodejs.org.
2. Ask which folder to create the project in, if the user did not say. The kebab-case of the folder
   name (`Acme Mobile` → `acme-mobile`) becomes the design system name on Atonce and the asset
   namespace, so say which name it gives. Create the folder if it is missing.

   If you were started in a different folder and that folder is a design system project of its own
   (it has a `ds.json`), its rules were loaded into this conversation and are not the rules of the
   new project. Say so, and ask the user to open you in the new project folder and repeat the
   request there. If they would rather continue here, continue, and do not follow that folder's
   `AGENTS.md` or read its files.
3. From the project folder run

   ```sh
   node <skill>/scripts/setup.mjs --figma <link> --figma <link> --atonce <link>
   ```

   with the links you have so far; leave out the ones you do not have. Run it before you ask the
   user for any key. It looks for the two keys itself, in `<project>/.env` and then in your shell
   environment, checks each one it finds with Figma or Atonce, and prints where each one came from.
   It never prints a key. It stops at the first thing that is missing or wrong and prints
   `NEXT STEP` with what to ask and the steps to give. Exit code 1 with `NEXT STEP` is normal here,
   not a failure.
4. Read the whole output. If it has a line that starts with `ASK THE USER`, do that line first,
   before `NEXT STEP` and before any other command. It means that a key the user did not give you
   was found in your environment and that it works. Tell the user which key it is (the Figma key or
   the Atonce key), that it was already in the environment of this session, and that it works. Ask
   whether to use it, and wait for the answer. If the line names both keys, ask one question about
   both.
   - Yes: go on. The line is printed on every run; do not ask again.
   - No: ask for the key to use and take it as step 7 says.
5. Do what `NEXT STEP` says with the user, then run the command of step 3 again with every link
   given so far. Repeat steps 3 to 5 until it prints `Setup is complete`.
6. When `NEXT STEP` says that a key is missing, do not give the steps to create one yet. First ask
   the user whether they already have that key. Then:
   - It is saved in a file: ask for the path of the file, and run the setup with `--keys` added:

     ```sh
     node <skill>/scripts/setup.mjs --figma <link> --atonce <link> --keys "<path of the file>"
     ```

     The script reads `FIGMA_ACCESS_TOKEN` and `ATONCE_API_TOKEN` from that file and copies each
     one that works into `<project>/.env`. If the file has `ATONCE_URL` too, the script knows the
     address of Atonce from it, and `NEXT STEP` asks only about a reference design system. Do not
     open the file and do not copy a key from it by hand. Keep `--keys` in the command on every
     later run, until a message says to run without it.
   - They have the key at hand: take it as step 7 says.
   - They have none: give them the steps the script printed, then take the key as step 7 says.
7. To take a key from the user: they paste it into the chat, and you write it into
   `<project>/.env` with your file editing tool. Say that the key then stays in the chat history.
   If they would rather not, open the file for them (`open -e .env` on macOS, `notepad .env` on
   Windows) and say: paste the key right after its `=`, with no spaces and no quotes, save, and
   tell me when it is done. Then run the setup again.
8. When `NEXT STEP` says that a key is refused, it also says where that key came from: the
   project's `.env`, the shell environment, or the file given with `--keys`. Tell the user which
   key is refused and where it was found. A refused key from the environment or from their file is
   not a reason to create a new one: ask whether they have another one first, as the message says.
9. If it says that the upload would be refused, tell the user now and let them choose: replace the
   key first, or start building and replace it before the upload. If it says that the key cannot
   upload assets, there is a third way: upload the design system without its assets at the end.
   Remember the answer for section 6.
10. When the setup is complete, the script prints the commands to run next, in order. With a
    reference there are two: the project start (section 2) and the reference download (section 4).
    Run each of them where its section says, and run both.
11. Finish with a short summary: the design system name, the Figma files, the reference, and what
    happens next. Then start section 2 without waiting for another answer.

Where a key comes from. The script takes each key from the first place that has it: the file
given with `--keys`, then `<project>/.env`, then your shell environment. So a key saved in
`<project>/.env` is used instead of an old one exported in the shell.

- `<project>/.env` stays on the user's computer and is never uploaded. The script creates it. It is
  the only file you or the script write a key to.
- Never put a key in any other file, a commit, or a command line. To use one
  in a command, load `.env` into the shell (`set -a; . ./.env; set +a`) and pass the variable, for
  example `-H "X-Figma-Token: $FIGMA_ACCESS_TOKEN"`.
- Do not ask for `ATONCE_URL` or a team id. The script takes the address from the Atonce link, or
  from the file given with `--keys` or the shell when there is no link yet, and the key carries
  the team.

Read Figma through the REST API with the token (`X-Figma-Token` header), following the two-pass
reading in the workflow: list pages and sections first, fetch full trees only for chosen nodes.
For the node a component or a screen is built from, use `figma-node.mjs` (section 5): it reads the
token itself and keeps the node on disk.

`GET /v1/files/:key/variables/local` answers 403 outside a Figma Enterprise plan. Then take tokens
from the published styles and from the values on the foundation pages' nodes. Do not stop for it.

## 2. Start the project from Atonce

The starting project comes from Atonce, not from this skill: the starter template of a new design
system. It holds no components, no screens and no rules. The new system gets all of them from the
user's materials.

1. Run `node <skill>/scripts/atonce-download.mjs --start`, the first command the setup printed. It
   writes into the project folder:
   - the starter files: `ds.json`, `tailwind.css`, `styles.css`, `styles/theme.css` with a few
     placeholder tokens, `themes.json`, `resolutions.json`, and the inspector vocabulary
     `components/types.ts`;
   - the local storybook: `dev/`, `package.json`, `tsconfig.json`, `vite.config.ts`;
   - `.atonceignore`, the list of paths that stay local and are never uploaded.

   If it is refused, the message says why. 403: the key lacks `ds:read`. "does not hand out the
   starter template yet": this Atonce is too old for the skill; tell the user to ask their Atonce
   contact. It refuses to write into a folder that already holds a project.
2. Run `npm install`, then `node <skill>/scripts/check.mjs`. It must pass with no edits. Then list
   `components/`: only `types.ts` belongs there. An older Atonce also sends `Icon.tsx`,
   `icon-types.ts` and `Showcase.tsx`. If any of them is there, delete it now and run the check
   again. They are placeholders of the old starter template, not a part of the new system. Never
   keep, edit or copy them.
3. Run `npm run dev` in the background and tell the user the address it prints. The storybook
   shows components, screens, assets and tokens, so you and the user can look at every step
   locally. Stop it when you finish.
4. If the setup named a reference, download it now, as section 4 says. If it named none, skip
   section 4.
5. Build from the user's materials (section 5). Replace the placeholder tokens in
   `styles/theme.css` with the new system's own, as workflow section 8.3 shows. An older Atonce
   sends more placeholders there: replace them all. Write every component yourself, to the contract
   and the worked example in workflow section 13. The first component is the `Icon`. With a
   reference, port the reference's Icon, as section 4 says. Without one, write it to the rules in
   workflow section 13, "The Icon component". Write `AGENTS.md` and `rules/` for the new system, as
   workflow section 8.1 says: nothing arrives with the starter template.

Do not edit `dev/`, `package.json`, `tsconfig.json` or `vite.config.ts`: they belong to Atonce. Do
not edit the check to make it pass. A failing check names what to fix.

## 3. Assets

Icons, images, fonts and other assets go to the Atonce Asset Manager, not into the design system's
sources. Locally they live in `asset-manager/<name>/`, where `<name>` is the design system name,
organised as workflow sections 4 and 8.4 describe.

- In a component or a screen, refer to an asset as `./<name>/<path>`, for example
  `./acme-mobile/icons/outline/file.svg`.
- In a stylesheet, refer to it as `/asset-manager/<name>/<path>`.

Say so in the project's own `AGENTS.md`. The check lists a path outside `asset-manager/<name>/` as
"not checked": such a file is not uploaded with the design system, so move it inside.

When the icons come as one file per size (`bell-16.svg`, `bell-20.svg`), show each file at the size
in its name. Give the system's `Icon` only the sizes the materials have. The check fails when a
file of one size is shown at another size that has a file of its own.

## 4. Reference design system (optional)

A reference is a worked example: a finished design system of the user's own organization. There is
one when the Atonce link from the setup was a link to a design system: the setup then prints
`the reference is "<name>"` and, at the end, the command that downloads it.

If the setup printed `there is no reference`, work without one: the workflow is enough. Its
section 13 holds the component contract, a worked example and the rules for the Icon. Do not ask
for one.

1. Run the second command the setup printed: `node <skill>/scripts/atonce-download.mjs "<name>"`.
   The user's link works in place of the name. It writes the sources to `_reference/<name>/`.
   Rerun it to get the latest version.
2. If the message says that the link is to another Atonce, ask the user which one they mean.
   Otherwise, if the download is refused, the message says why (403: the key lacks `ds:read`; 404:
   there is no such design system on this Atonce, or the key's organization does not own it). Tell
   the user and ask which design system they mean.
3. Icons and images are not in the download; they live in the Asset Manager.

Copy mechanisms from `_reference/`: how a component, `variants`, a Section, `AGENTS.md` or `rules/`
look in practice. Never copy its visual language, tokens, components or assets. Never import from
it and never edit it. It is never uploaded.

The Icon is the one component you take from the reference. Do this before you write any component:

1. Find it: list `_reference/<name>/components/` and look for the files with `icon` in the name.
   Read the Icon component in full, with the files it imports.
2. Copy it to `components/` of the project, with the files it imports. Keep every prop it has and
   the way it loads and colours a file. Do not rewrite it and do not drop a prop.
3. Change only what belongs to the other system. The asset paths become paths of the new system,
   `./<new name>/...`. The sizes become the sizes the new materials draw icons in. The tones become
   the new system's tokens.
4. Check the result against "These rules always hold" in workflow section 13, "The Icon component",
   and fix what breaks them.

If the reference has no Icon component, or has several icon components and no shared one, write the
Icon to the rules in workflow section 13 instead.

## 5. Build

Follow `references/workflow.md` sections 5 to 18: source map, migration plan, tokens, icons and
assets, vertical slice with its checkpoint message, core components, sections, screens, final check.

The only sources are the user's Figma files, the starter template, the reference in `_reference/`
and the assets in `asset-manager/<name>/`. Never read or copy from another project on the computer,
even one that looks like an earlier version of the same design system, unless the user names it as
a source.

Before you write or change a component or a screen, save the Figma node it is built from:

```bash
node <skill>/scripts/figma-node.mjs components/Button.tsx "<file link>?node-id=<node id>"
node <skill>/scripts/figma-node.mjs Home.tsx "<file link>?node-id=<node id>"
```

The link is the Figma file link with the id of the node, as Figma copies it for a selected frame;
`12:345` and `12-345` both work. Several links may follow one file. The script saves the node under
`_figma/` and prints its outline: every layer with its size, position, layout, colours and type.
Build the file from that outline. A screenshot shows how the result should look; it does not give
sizes, colours or structure, so it is never the only source. Run the script with the file alone to
print a saved outline again, for example after the conversation was shortened.

A component with no node of its own, such as a layout primitive, is recorded with
`node <skill>/scripts/figma-node.mjs components/Group.tsx --none "<why>"`. A screen always has a
node. The check fails for a component or a screen with no saved node.

Where the workflow says `parallel-workers`, use your subagent tool. Each worker gets the goal, its
exclusive files, the shared contract and the acceptance checks, as section 7.3 lists, and for each
of its files the Figma node link to save or the path of the outline already saved in `_figma/`.

A path that must stay local goes into `.atonceignore`. That file is what keeps a path off the
platform.

## 6. Finish and upload

1. Run `node <skill>/scripts/check.mjs`. It must pass.
2. If the setup said that the upload would be refused, or the user chose to replace a key that
   cannot upload assets, run `setup.mjs` again with the same links and get the new key from the
   user first. Then run `node <skill>/scripts/atonce-upload.mjs --check`. It prints how many source
   files and how many asset files there are, and the top-level entries that would be sent. Nothing
   local-only may be in that list; if something is, add it to `.atonceignore` and rerun.
   `.atonceignore` itself is sent on purpose.
3. Give the final report from workflow section 18, then ask exactly:
   **"Done. Upload to Atonce?"** (in the user's language), naming the target, which is `ATONCE_URL`
   in `.env`.
4. After a yes, if the project has assets, ask about them as a question of its own and wait for the
   answer. Never decide it for the user. Say how many asset files there are (icons, images, fonts)
   and give the two ways:
   - upload them to the Asset Manager together with the design system;
   - upload the design system without them. The files stay in `asset-manager/<name>/` on the
     user's computer, and on Atonce every icon, image and font that comes from them shows empty
     until they are in the Asset Manager.

   If the key cannot upload assets, say that the first way needs a new key.
5. Run `node <skill>/scripts/atonce-upload.mjs --assets` or `node <skill>/scripts/atonce-upload.mjs
   --no-assets`, as the user answered. It uploads the sources to the builder and, with `--assets`,
   `asset-manager/<name>/` to the Asset Manager. When the project has assets it refuses to run
   without one of the two flags. A project with no assets needs neither flag.
   - If it says the design system already exists, ask the user whether to replace it. Replacing
     deletes what is there. Only after a yes, rerun with `--replace` added.
   - If it fails with 401 or 403, the token is wrong or lacks `ds:create` / `assets:write`. With
     400 the organization has several teams and the key names none: the user needs a key created
     with the team that will own the design system. Say so and ask for the right key.
   - If it says that the design system is uploaded but its assets are not, tell the user both
     facts and the reason it printed. Once the cause is fixed, rerun with `--replace --assets`.
6. Report what was uploaded, whether the assets went with it, and the address to open it at, which
   the script prints.
