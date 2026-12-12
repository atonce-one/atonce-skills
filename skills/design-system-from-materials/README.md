# design-system-from-materials

Builds a design system from Figma libraries and example screens in a folder on your computer, checks
it, and uploads it to Atonce when you agree.

## What to give the agent

```text
Use the design-system-from-materials skill from https://github.com/atonce-one/atonce-skills

Project folder: ~/Atonce/Acme Mobile
Design system: <Figma link>
Screens: <Figma link>
```

The design system is named after the project folder, in lower case with dashes: `Acme Mobile`
becomes `acme-mobile`. The folder name needs Latin letters or digits.

Your computer needs [Node.js](https://nodejs.org) 20.19 or newer. The agent checks this and tells
you if it is missing.

To give the agent a finished Atonce design system as a worked example, add a line such as
`Reference: <design system name or link>`. It has to be a design system that your organization
owns. The agent downloads the latest version of it. If you name none, the agent asks which design
system to use; answer `none` to work from the skill's own instructions alone.

A new project runs locally from the first minute: the agent starts `npm run dev` and gives you an
address where you can look at components, screens, assets and tokens as they appear.

## Access

The agent needs the values below. They live in a file named `.env` inside the project folder. That
file stays on your computer: it is never committed and never uploaded. How to fill it in is described
[below](#fill-in-the-env-file).

| Variable | What it is |
|---|---|
| `FIGMA_ACCESS_TOKEN` | A Figma personal access token. Figma → Settings → Security → Personal access tokens. Read access to file content is enough. |
| `ATONCE_URL` | The address you open Atonce at in your browser, without a trailing slash. |
| `ATONCE_API_TOKEN` | An Atonce organization API key. See below. |
| `ATONCE_REFERENCE_DS` | Optional. The name of, or a link to, an Atonce design system to download as a reference. Only needed if you use one. |

The Figma token is needed from the start. `ATONCE_URL` and `ATONCE_API_TOKEN` are needed as soon as
you use a reference, and for the upload at the end.

### Fill in the `.env` file

`.env` is a plain text file with one `NAME=value` line for each value. Filled in, it looks like this
(the values here are made up):

```text
FIGMA_ACCESS_TOKEN=figd_Ab12Cd34Ef56
ATONCE_URL=https://atonce.example.com
ATONCE_API_TOKEN=atn_Ab12Cd34Ef56
```

Paste each value right after its `=`. No spaces, no quotes, one value on a line.

**The easy way: let the agent open the file.**

1. Tell the agent: `Create the .env file and open it for me`. It creates the file with the names
   already in it and opens it in a text editor.
2. Paste each value after its `=`.
3. Save (Cmd+S on a Mac, Ctrl+S on Windows) and close the window.
4. Tell the agent that the file is ready.

You can also paste the values into the chat and the agent writes the file for you. The tokens then
pass through the chat.

**By hand on a Mac.**

1. Open TextEdit and choose **Format → Make Plain Text**.
2. Copy the example above into the window and replace the made-up values with yours.
3. Choose **File → Save**. Type `.env` as the name, pick the project folder, untick
   **If no extension is provided, use ".txt"**, and press **Save**.
4. The Mac warns that names that begin with a dot are reserved for the system. Choose **Use "."**.
5. Finder hides files whose names begin with a dot. Press Cmd+Shift+. in the project folder to see
   the file.

**By hand on Windows.**

1. Open Notepad, copy the example above into the window and replace the made-up values with yours.
2. Choose **File → Save as**. Pick the project folder, set **Save as type** to **All files**, type
   `.env` as the file name, and press **Save**.
3. If the file is named `.env.txt`, turn on **View → Show → File name extensions** in File Explorer
   and remove `.txt` from the name.

Tokens are passwords. Do not send the file to anyone, and revoke a token that got out.

### The Atonce API token

The upload uses an organization API key. A key belongs to the organization it was created in, and
the design system is uploaded into that organization. Inside the organization it goes to the team
the key was created with, or to the organization's only team.

The key needs these scopes:

| Scope | What it is used for | Who can grant it |
|---|---|---|
| `ds:create` | Creates the design system from the project files, or replaces one the organization already owns. | The Atonce team |
| `assets:write` | Uploads the icons, images and fonts to the Asset Manager. | Any organization admin |
| `ds:read` | Downloads a reference design system. Needed only if you use one. | Any organization admin |

`ds:create` is granted only by the Atonce team, so ask your Atonce contact to create the key for
your organization. For a reference alone, `ds:read` is enough and any admin of your organization can
create the key. Whoever creates the key does this:

1. Switch to the organization that will own the design system and open
   `<ATONCE_URL>/profile/organization`.
2. In **API keys** press **Create key**, give it a name, and tick `ds:create`, `assets:write` and,
   if you use a reference, `ds:read`. If the organization has several teams, choose the team that
   will own the design system.
3. Copy the key at once and pass it on. It starts with `atn_` and is shown only one time.

A key can be revoked on the same page when the work is done.

### If the upload is refused

| Answer | Meaning |
|---|---|
| 401 | The key is wrong, revoked or expired. |
| 403 | The key lacks `ds:create` or `assets:write`. |
| 400 | The organization has several teams and the key names none. Ask for a key created with the team that will own the design system. |
| 413 | The sources are over the size limit. Add what should stay local to `.atonceignore`. |

If the reference download is refused: 401 means the key is wrong, 403 means it lacks `ds:read`, and 404
means there is no design system with that name on `ATONCE_URL` or the key's organization does not
own it.

## What is in this folder

- `SKILL.md` and `references/workflow.md` — the instructions for the agent.
- `scaffold/` — the starting point of every design system project. Copied into the project folder,
  it installs, passes its checks and runs with `npm run dev` without any edits.
  - `components/`, `styles/`, `styles.css`, `themes.json`, `resolutions.json`, `ds.json` — a neutral
    starter design system: a plain theme, the `Icon` component and the `Showcase` tooling component.
  - `dev/` — the local showcase.
  - `scripts/` — the checks, `atonce-upload.mjs` (uploads the project) and `atonce-download.mjs`
    (downloads a reference design system into `_reference/`).
  - `package.json`, `tsconfig.json`, `vite.config.ts` — the local tooling.
  - `.atonceignore` — the list of paths that stay local and are never uploaded: the tooling and
    `_reference/`.
  - `.env.example` — the values the agent asks you for.
