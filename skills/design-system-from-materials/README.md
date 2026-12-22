# design-system-from-materials

Builds a design system from Figma libraries and example screens in a folder on your computer, checks
it, and uploads it to Atonce when you agree. The starting project comes from Atonce: the agent
downloads the starter template of a new design system, which is a handful of files and a local
storybook, with nothing of any existing design system in it.

## How to start

Tell the agent:

```text
Use the design-system-from-materials skill from https://github.com/atonce-one/atonce-skills
```

It leads you through the setup in the chat, one question at a time, and checks every answer before
it starts to work. You do not have to prepare anything or read further. It asks for:

1. a folder for the project. The design system is named after it: `Acme Mobile` becomes
   `acme-mobile`;
2. the Figma links: the design system and the screens to build;
3. a link to one of your Atonce design systems, to use as a worked example, or the address you open
   Atonce at if you have none;
4. a Figma access token and an Atonce API key. It tells you where to create each one.

If you have some of this at hand, put it in the first message and the agent skips those questions.

A new project runs locally from the first minute: the agent starts `npm run dev` and gives you an
address where you can look at components, screens, assets and tokens as they appear.

The rest of this page is for people who want the details.

## Access

The two keys live in a file named `.env` inside the project folder. That file stays on your
computer: it is never committed and never uploaded. You can paste the keys into the chat, or ask the
agent to open the file so that they do not pass through the chat. Keys are passwords: do not send the
file to anyone, and revoke a key that got out.

If you already have the keys, say so. The agent can take them from a file you name, where they are
saved as `FIGMA_ACCESS_TOKEN=...` and `ATONCE_API_TOKEN=...`, and it copies the ones that work into
the project's `.env`. The same file can hold the address of your Atonce as `ATONCE_URL=...`. If the keys are already in the agent's environment, it tells you that it found
them and asks before it uses them. A key in the project's `.env` is used instead of one in the
environment.

The Figma token needs to read file content, nothing else.

### The Atonce API token

The agent uses one organization API key, to download the starting project and to upload the
result. A key belongs to the organization it was created in, and the design system is uploaded into
that organization. Inside the organization it goes to the team
the key was created with, or to the organization's only team.

The key needs these scopes:

| Scope | What it is used for | Who can grant it |
|---|---|---|
| `ds:read` | Downloads the starting project, and a reference design system if you use one. | Any organization admin |
| `ds:create` | Creates the design system from the project files, or replaces one the organization already owns. | The Atonce team |
| `assets:write` | Uploads the icons, images and fonts to the Asset Manager. Not needed if you upload the design system without its assets. | Any organization admin |

`ds:create` is granted only by the Atonce team, so ask your Atonce contact to create the key for
your organization. Whoever creates the key does this:

1. Switch to the organization that will own the design system and open
   `/profile/organization` on your Atonce.
2. In **API keys** press **Create key**, give it a name, and tick `ds:read`, `ds:create` and
   `assets:write`. The **Team** field appears once `ds:create` is ticked. If the organization has
   several teams, choose the team that will own the design system: with **No team** the upload is
   refused.
3. Copy the key at once and pass it on. It starts with `atn_` and is shown only one time.

A key can be revoked on the same page when the work is done.

### If the upload is refused

| Answer | Meaning |
|---|---|
| 401 | The key is wrong, revoked or expired. |
| 403 | The key lacks `ds:create` or `assets:write`. Without `assets:write` the design system can still be uploaded without its assets. |
| 400 | The organization has several teams and the key names none. Ask for a key created with the team that will own the design system. |
| 413 | The sources are over the size limit. Add what should stay local to `.atonceignore`. |

If a download is refused: 401 means the key is wrong and 403 means it lacks `ds:read`. For a
reference, 404 means there is no design system with that name on your Atonce or the key's
organization does not own it. For the starting project, 404 means this Atonce is too old to hand
out the starter template.

### Assets at the upload

Before it uploads, the agent asks whether to send the assets (icons, images, fonts) to the Asset
Manager too. You can upload the design system without them: the files stay in `asset-manager/` on
your computer, and on Atonce what uses them shows empty until they are in the Asset Manager.

## What is in this folder

- `SKILL.md` and `references/workflow.md` — the instructions for the agent.
- `scripts/` — the tools the agent runs from the project folder. They need only Node.js.
  - `setup.mjs` — checks before the work starts that the links open and the keys have every right the
    job needs, and says what to ask for next. It changes nothing on Figma or Atonce.
  - `atonce-download.mjs` — starts the project from the starter template Atonce hands out, and downloads a
    reference design system into `_reference/`.
  - `figma-node.mjs` — saves the Figma node a component or a screen is built from into `_figma/` and
    prints its sizes, layout, colours and type.
  - `check.mjs` — checks the project before upload: every asset a source refers to exists, asset
    files are safe, every component has a description and labels, variants are literal, icon files
    are shown at the size they are drawn for, every component and screen has its Figma node saved,
    and the project type-checks and builds.
  - `atonce-upload.mjs` — uploads the sources and, if you say so, the assets.

There is no project template in this skill. What a new project starts with is decided by Atonce.

## What is in the project folder

| Path | What it is | Uploaded |
|---|---|---|
| `components/`, root `.tsx` screens, `styles/`, `styles.css`, `tailwind.css`, `ds.json`, `themes.json`, `resolutions.json`, `AGENTS.md`, `rules/` | The design system. | Yes, to the builder |
| `asset-manager/<name>/` | Its icons, images and fonts. | To the Asset Manager, if you say so |
| `dev/`, `package.json`, `tsconfig.json`, `vite.config.ts` | The local storybook from Atonce. | No |
| `_reference/` | A reference design system, if you gave one, to read. | No |
| `_figma/` | The Figma nodes the components and screens are built from. | No |
| `.env` | Your tokens. | No |
| `.atonceignore` | The list of paths that are never uploaded. | Yes |
