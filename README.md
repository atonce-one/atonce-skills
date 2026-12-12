# atonce-skills

Skills for doing Atonce work with an AI agent. Each skill is a set of instructions, with the files
it needs, that an agent follows to do one job.

## Skills

| Skill | What it does |
|---|---|
| [`design-system-from-materials`](skills/design-system-from-materials/README.md) | Builds a design system from Figma libraries and example screens, then uploads it to Atonce. |

Each skill has its own README that says what to give the agent and which access it needs.

## Install

The repository is one plugin named `atonce`. Installing it gives your agent every skill in
`skills/`, and a new skill arrives with the next update.

### Claude Code

```text
/plugin marketplace add atonce-one/atonce-skills
/plugin install atonce@atonce-skills
```

To get the latest version later: `/plugin marketplace update atonce-skills`.

### Codex

```sh
codex plugin marketplace add atonce-one/atonce-skills
codex plugin add atonce@atonce-skills
```

To get the latest version later: `codex plugin marketplace upgrade atonce-skills`.

### Cursor

For the whole team, on a Teams or Enterprise plan: an admin opens **Dashboard → Plugins & MCPs**,
presses **New marketplace**, chooses **Import from a repository** and pastes
`https://github.com/atonce-one/atonce-skills`. After that everyone installs `atonce` from
**Customize**.

For one person: copy this repository into `~/.cursor/plugins/local/atonce` and reload the window.

```sh
git clone https://github.com/atonce-one/atonce-skills ~/.cursor/plugins/local/atonce
```

### Claude apps and other agents

- Claude on the web or desktop: zip the skill's folder and upload it as a skill.
- Any other agent: give it this repository and name the skill, as shown below.

## Using a skill

Name the skill and add what it asks for. Its README has an example.

```text
Use the <skill-name> skill
```

Without an install, add where the skill lives:

```text
Use the <skill-name> skill from https://github.com/atonce-one/atonce-skills
```

## Adding a skill

Each skill is one self-contained folder in `skills/`, named like the skill:

```text
skills/<skill-name>/
  SKILL.md      instructions for the agent
  README.md     instructions for people: what the skill does, what to give it, which access it needs
  ...           anything else the skill needs, such as references, scripts or templates
```

Add a row for the skill to the table above. The plugin picks up every folder in `skills/`, so a new
skill needs no change to the files in `.claude-plugin/`, `.codex-plugin/`, `.cursor-plugin/` or
`.agents/`.
