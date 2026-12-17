# design-system-from-materials

Builds a design system from Figma libraries and example screens in a folder on your computer, checks
it, and uploads it to Atonce when you agree. The starting project comes from Atonce: the agent
downloads the template every Atonce design system is created from, together with a local storybook.

## What to give the agent

```text
Use the design-system-from-materials skill from https://github.com/atonce-one/atonce-skills

Project folder: ~/Atonce/Acme Mobile
Design system: <Figma link>
Screens: <Figma link>
Reference: <link to one of your design systems in Atonce>
```

The design system is named after the project folder, in lower case with dashes: `Acme Mobile`
becomes `acme-mobile`. The folder name needs Latin letters or digits.

Your computer needs [Node.js](https://nodejs.org) 20.19 or newer. The agent checks this and tells
you if it is missing.

The reference is one of your finished Atonce design systems: open it in the browser and copy the
link. The agent downloads it as a worked example and learns from the link where your Atonce is. It
has to be a design system that your organization owns. If you have none, give the address you open
Atonce at instead, and the agent works from the Atonce template alone.

A new project runs locally from the first minute: the agent starts `npm run dev` and gives you an
address where you can look at components, screens, assets and tokens as they appear.

Your Atonce has to be recent enough to hand its template to an API key. If it is not, the agent
says so at the first step; ask your Atonce contact.

## Access

The agent needs the values below. They live in a file named `.env` inside the project folder. That
file stays on your computer: it is never committed and never uploaded. How to fill it in is described
[below](#fill-in-the-env-file).

| Variable | What it is |
|---|---|
| `FIGMA_ACCESS_TOKEN` | A Figma personal access token. Figma → Settings → Security → Personal access tokens. Read access to file content is enough. |
| `ATONCE_API_TOKEN` | An Atonce organization API key. See below. |
| `ATONCE_REFERENCE_DS` | A link to one of your design systems in Atonce, copied from the browser. Optional if you paste the link into the chat. |

Both tokens are needed from the start: the Atonce key to download the starting project, the Figma
token to read your materials. The upload at the end uses the same Atonce key.

### Fill in the `.env` file

`.env` is a plain text file with one `NAME=value` line for each value. Filled in, it looks like this
(the values here are made up):

```text
FIGMA_ACCESS_TOKEN=figd_Ab12Cd34Ef56
ATONCE_API_TOKEN=atn_Ab12Cd34Ef56
ATONCE_REFERENCE_DS=https://atonce.example.com/builder/acme-mobile
```

Paste each value right after its `=`. No spaces, no quotes, one value on a line. The agent adds one
more line, `ATONCE_URL`, with the address it took from your link.

**The easy way: let the agent open the file.**

1. Tell the agent: `Create the .env file and open it for me`. It creates the file with the names
   already in it, each with a note on where to get the value, and opens it in a text editor.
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

The agent uses one organization API key, to download the starting project and to upload the
result. A key belongs to the organization it was created in, and the design system is uploaded into
that organization. Inside the organization it goes to the team
the key was created with, or to the organization's only team.

The key needs these scopes:

| Scope | What it is used for | Who can grant it |
|---|---|---|
| `ds:read` | Downloads the starting project, and a reference design system if you use one. | Any organization admin |
| `ds:create` | Creates the design system from the project files, or replaces one the organization already owns. | The Atonce team |
| `assets:write` | Uploads the icons, images and fonts to the Asset Manager. | Any organization admin |

`ds:create` is granted only by the Atonce team, so ask your Atonce contact to create the key for
your organization. Whoever creates the key does this:

1. Switch to the organization that will own the design system and open
   `/profile/organization` on your Atonce.
2. In **API keys** press **Create key**, give it a name, and tick `ds:read`, `ds:create` and
   `assets:write`. If the organization has several teams, choose the team that will own the design
   system.
3. Copy the key at once and pass it on. It starts with `atn_` and is shown only one time.

A key can be revoked on the same page when the work is done.

### If the upload is refused

| Answer | Meaning |
|---|---|
| 401 | The key is wrong, revoked or expired. |
| 403 | The key lacks `ds:create` or `assets:write`. |
| 400 | The organization has several teams and the key names none. Ask for a key created with the team that will own the design system. |
| 413 | The sources are over the size limit. Add what should stay local to `.atonceignore`. |

If a download is refused: 401 means the key is wrong and 403 means it lacks `ds:read`. For a
reference, 404 means there is no design system with that name on your Atonce or the key's
organization does not own it. For the starting project, 404 means this Atonce does not hand its
template to API keys yet.

## What is in this folder

- `SKILL.md` and `references/workflow.md` — the instructions for the agent.
- `scripts/` — the tools the agent runs from the project folder. They need only Node.js.
  - `atonce-download.mjs` — starts the project from the Atonce template and its storybook, and
    downloads a reference design system into `_reference/`.
  - `check.mjs` — checks the project before upload: every asset a source refers to exists, asset
    files are safe, every component has a description and labels, variants are literal, and the
    project type-checks and builds.
  - `atonce-upload.mjs` — uploads the sources and the assets.

There is no project template in this skill. What a new project starts with is decided by Atonce.

## What is in the project folder

| Path | What it is | Uploaded |
|---|---|---|
| `components/`, root `.tsx` screens, `styles/`, `styles.css`, `tailwind.css`, `ds.json`, `AGENTS.md`, `rules/` | The design system. | Yes, to the builder |
| `asset-manager/<name>/` | Its icons, images and fonts. | Yes, to the Asset Manager |
| `dev/`, `package.json`, `tsconfig.json`, `vite.config.ts` | The local storybook from Atonce. | No |
| `_reference/` | The Atonce template and any reference design system, to read. | No |
| `.env` | Your tokens. | No |
| `.atonceignore` | The list of paths that are never uploaded. | Yes |
