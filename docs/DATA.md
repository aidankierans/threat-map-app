# Dataset format

A dataset is a set of Markdown files, one per node, plus a bibliography, some
configuration and any case studies. This guide covers the file format, then how
to replace the included example with your own data.

## A node

Each node is a Markdown file with YAML frontmatter, in the folder for its type.
The filename must be the node's ID followed by `.md`. This one would be
`content/failure-modes/FM-copy-files.md`:

```markdown
---
id: FM-copy-files
layer: failure-mode
label: Copies confidential files
evidence_bucket: assessment
enabled_by:
  - all: [AF-drive-read]
    partial: true
    note: The agent also needs somewhere to copy the files to.
cites: [example-report]
status: draft
provenance: human-written
---

The agent copies files it can open through [[AF-drive-read]]. [@example-report]
```

In the body, `[[node-id]]` links to another node and `[@citation-key]` cites a
source. The first sentence is used as the hover preview, so keep it short.

Fields every node can have:

| Field | Meaning |
| --- | --- |
| `id` | Required. A prefix, a hyphen, then letters, numbers or hyphens. |
| `label` | Required. The name shown on the map. |
| `cites` | Citation keys from `references/references.bib`. |
| `status` | `draft` (the default), `reviewed` or `verified`. |
| `provenance` | `ai-drafted` (the default), `human-written` or `human-verified`. Set this on text you write yourself, or it will be labeled as AI-drafted. |
| `needs_citation` | `true` makes validation warn that a source is still needed. |

## Node types

The prefixes below are the ones the editor suggests. They are a convention, and
the folder decides the type.

| Type (`layer`) | Folder in `content/` | Prefix | What it is | Also requires |
| --- | --- | --- | --- | --- |
| `component` | `components` | `CMP` | A system or resource in the setting | |
| `stage` | `stages` | `S` | An activity or phase, such as evaluation | `phase`, `evidence_bucket` |
| `affordance` | `affordances` | `AF` | Something an agent can access or do | `evidence_bucket`, `enabled_by` |
| `failure-mode` | `failure-modes` | `FM` | A harmful action | `evidence_bucket`, `enabled_by` |
| `condition` | `conditions` | `CD` | A situation those actions bring about | `enabled_by` |
| `event` | `events` | `E` | An outcome, where paths end | `evidence_bucket`, `enabled_by` |

`evidence_bucket` is `eval`, `private`, `assessment` or `hard`. `phase` is a
letter from `A` to `F`, or `X`, and must also be listed in
`config/taxonomies.yaml`, which starts with only `E`.

A component can name another component as its `parent`. A component with no
parent is drawn as a band around its children, so it can't be a prerequisite.
Name one of its children instead.

## Prerequisites

`enabled_by` lists what a node depends on. Everything within one `all` list is
needed (AND), and each separate `all` list is another route (OR):

```yaml
enabled_by:
  - all: [CD-files-exposed, CD-access-unnoticed]
  - all: [CD-credentials-shared]
```

Mark a list `partial: true` if meeting it may not be enough. It then needs a
`note` saying what is missing.

Each type can depend only on certain other types:

| Type | Can depend on |
| --- | --- |
| `stage` | conditions, components |
| `affordance` | stages, components |
| `failure-mode` | affordances, conditions, components |
| `condition` | stages, failure modes |
| `event` | conditions |

These rules are under `gates` in `config/layers.yaml`.

## Groups

Every failure mode, condition and event must belong to exactly one group. A
group is also a Markdown file, with `kind` and `members` in its frontmatter:

```yaml
id: CG-data
layer: condition-group
label: Where the data is
kind: classifying
subject: Confidential files
members: [CD-files-exposed, CD-access-unnoticed]
```

| Type (`layer`) | Folder in `content/` | Prefix | Groups | Minimum members |
| --- | --- | --- | --- | --- |
| `act-class` | `act-classes` | `AC` | failure modes | 1 |
| `condition-group` | `condition-groups` | `CG` | conditions | 2 |
| `consequence` | `consequences` | `C` | events | 1 |

A `condition-group` also needs a `subject`. `kind` is `classifying` for related
items, `partition` for mutually exclusive alternatives, or `scale` for ordered
levels, listed from lowest to highest.

## Sources

Sources are BibTeX entries in `references/references.bib`:

```bibtex
@misc{example-report,
  title = {Example incident report},
  author = {{Example Organization}},
  year = {2026},
  url = {https://example.com/report}
}
```

## Checking a dataset

Run `npm run validate`. Errors stop the build. They include unknown fields,
links to nodes that don't exist, missing sources and nodes without a group.
Warnings don't stop it.

`npm run content` generates the files the application reads. `npm run dev` and
`npm run build` do this for you. The generated files are ignored by Git and must
never be copied between datasets.

## Replacing the example

Work through these in your copy of the project. All the example's files are
connected, so expect validation errors until you finish step 4.

1. **Map.** Delete the Markdown files in `content/`, except those in
   `content/pages/`, and add your own nodes and groups.
2. **Sources.** Replace the entries in `references/references.bib`.
3. **Case studies.** Delete the files in `case-studies/`. You can write new ones
   in the application: run `npm run dev`, create a case study and choose
   **Save revision**, which writes it to that folder.
4. **Pages.** Rewrite the text in `content/pages/`, which cites the example's
   sources. Keep the `worked-examples` and `data-retention` slugs, because the
   application links to them. If you add services that store what people send,
   update the data retention page to say so.
5. **Application settings.** In `config/application.json`, set:
   - `title`, the heading shown in the application
   - `tutorialCase`, the `identity.analysisId` of the case study the tutorial
     should open. The case study tutorial won't work until this matches one of
     your case studies.
   - `displayFamilies`, optional groupings of affordances or condition groups,
     and `bandOrder`, the order in which act classes appear. Set both to `[]`
     if you don't need them. Validation doesn't report old IDs left here.
6. **Browser title.** Change the title and description in `index.html`, which
   aren't taken from `application.json`.
7. **Labels.** Change column names in `config/layers.yaml`, and the wording for
   phases, evidence, status and provenance in `config/taxonomies.yaml`. The
   build needs both files. Keep the layer IDs, and keep the `subject` block with
   its `substrate` entry.
8. **Tutorial text.** The tutorials' wording is in `src/app/Walkthrough.tsx`.
   One step describes the example case study.
9. **Tests.** Delete the tests written for the example, which are the files
   named `*.example.test.ts` and `*.example.test.tsx` in `src/`. You can also
   adapt them to your data. They are the only tests of some features, including
   case export and going back in the tutorials.
10. **Manifest.** Delete `demo-manifest.json`. It records which nodes were
    selected for the example, and nothing reads it.

Then run `npm run check`, which validates the data, runs the remaining tests and
builds the site. The included GitHub workflow runs the same command. Restart the
development server after changing anything in `config/`.
