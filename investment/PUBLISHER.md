# NaoJun Investment Observatory — Static Publisher Contract

## Shared site design contract

Before generating a page, read `../AGENTS.md` and `../docs/SITE-GUIDE.md`.
Use the current `_templates/article-template.html`; preserve its shared studio shell.
After creating/updating article HTML and feeds, run `python scripts/sync_studio.py`
from the repository root, then `python scripts/build_discovery.py`. Commit generated
files together. `python scripts/sync_studio.py --check` and the `Studio Design Contract`
CI must pass alongside existing editorial/discovery checks. This does not change
the publication authority or source requirements below.
For discovery, approved distribution, `web_only`/correction/hiatus exclusions, receipts and measurement, read [PROMOTION-RUNBOOK.md](../docs/PROMOTION-RUNBOOK.md). This does not add a publisher, change standing release authority, or authorize new X posts.

## Purpose

This directory is the public presentation layer for the investment research/editorial pipeline maintained in `ffz2bpjyj4/kanade-report-library`.

The public site is deliberately static. There is no CMS runtime, plugin dependency, or database requirement for publication.

## Publication policy

Weekly and monthly investment reports both use standing automatic publication policy:

```text
kanade-report-library
  Research Artifact
  -> K.A.N.A.D.E. editorial draft
  -> pre-publication checklist
  -> Static Publisher Adapter
  -> website pull request
  -> CI verification
  -> adapter merge
  -> GitHub Pages verification
  -> public URL sent to Jun
  -> Jun post-publication review / correction if needed
```

No per-article Jun pre-approval is required while the source cycle records `publication_policy: auto-after-checks`. Jun owns this standing policy and may change it explicitly at any time.

A merge to `main` is the public release operation. The adapter may merge its own publication PR only when the standing publication authority is valid and all required checks have succeeded.

## Repository identity resilience

The publisher must resolve current GitHub repository metadata before every release transaction. Repository migrations or recreation can change repository IDs, permissions, PR history, workflows, and safety context even when the repository name remains the same.

- Canonical source repository: `ffz2bpjyj4/kanade-report-library`.
- Target repository: resolve current metadata for `studio-naojun/website` and confirm write permission before creating or reusing a publication branch.
- When the target repository ID differs from the identity seen by a prior successful release, re-read this contract, current feeds/state, discovery build contract, and current workflows before mutation.
- An existing publication branch from an interrupted run may be reused only after comparison with `main` confirms that its diff is empty or matches the same source-cycle provenance.
- A transient connector/write failure or repository-identity change is recoverable. Leave the cycle `authorized` or `pr-open` and allow the recovery watcher / next run to continue after fresh validation.
- Do not disable the scheduled publisher because of one failed publication transaction. Disabling recurring publication requires explicit Jun instruction or intentional workflow retirement.

## Source authority

The Static Publisher Adapter may publish a weekly or monthly cycle only when the source repository records all of the following:

- `06_publication/editorial-status.md` has `status: draft-ready`;
- `mode` is `weekly` or `monthly`;
- `publication_policy: auto-after-checks`;
- `review_mode: post-publish`;
- the publication checklist contains no unresolved blocking item;
- `03_manuscript/blog-draft.md` is present;
- material factual claims are traceable to the source registry;
- the source draft/evidence remain stable during the publication transaction.

If any condition is missing, stop without creating public content.

## Public files

### Article

Weekly article:

```text
investment/weekly/YYYY-MM-DD/index.html
```

Monthly article:

```text
investment/monthly/YYYY-MM/index.html
```

Articles are complete static HTML documents. Start from `_templates/article-template.html`, but K.A.N.A.D.E. may evolve markup and presentation when the change is intentional and independently reviewed.

### Feed

Every new article must add one entry to `investment/feed.json`.

Required entry fields include stable id, type, published_at, title, summary, path, and source_cycle.

Rules:

- newest entry first;
- one entry per `id`;
- `path` must be relative to `/investment/`;
- do not include internal discovery provenance in the public feed.

#### Monthly canonical rollover

Monthly public identity is calendar-month stable: `monthly-YYYY-MM` at `monthly/YYYY-MM/`. If an eligible later source cycle for the same month is the formal month-end cycle (normally the last Saturday) or an explicitly authorized correction, update the existing monthly article and feed entry in place rather than creating a duplicate.

The rollover is permitted only when the existing entry is monthly, its id/path match the same calendar month, its current `source_cycle` is an older `investment-monthly-YYYY-MM-DD` cycle, and no unrelated provenance conflict exists. Preserve the earlier source artifact in the private source repository. On rollover:

- keep the same feed `id` and `path`;
- set `first_published_at` from the prior entry's existing `first_published_at` or `published_at`;
- set `published_at` to the new canonical publication date and `updated_at` to the release timestamp/date used by the feed;
- set `previous_source_cycle` to the immediately preceding monthly source cycle;
- set `source_cycle` to the new eligible monthly cycle;
- make the article visibly state that it is an updated month-end version and preserve the original publication date;
- update `investment/state.json` only from the new eligible monthly source.

A mismatched month, non-monthly existing entry, unrelated edit, missing provenance, or ambiguous ownership remains a hard blocker.

### Market state

`investment/state.json` is the public summary of the latest successfully published monthly strategy state.

It may be updated only from an eligible monthly source cycle during the same publication transaction. Weekly articles must not rewrite long-horizon forecasts merely because short-term markets moved.

Scenario probabilities must total 100 when scenarios are present. Every state value must remain traceable to the same monthly Research Artifact.

## Article requirements

Every public article must contain:

- title and publication date;
- article type (weekly or monthly);
- a concise deck / central thesis;
- evidence-backed body;
- explicit uncertainty, counter-case, or invalidation condition;
- source links located near the claims/tables they support;
- a statement that the article is analysis, not individualized investment advice.

External evidence/source links must open in a separate window/tab and use both:

```html
target="_blank" rel="noopener noreferrer"
```

Internal `naojun.jp` navigation links normally stay in the same window.

Do not expose:

- internal discovery signals;
- paywalled-source reconstruction;
- private editorial notes;
- internal confidence discussion that is not intended for publication;
- credentials, connector metadata, or repository-private paths beyond the non-sensitive `source_cycle` identifier in the feed.

## Originality boundary

Third-party newsletters, public post titles, commentators, or social posts may have contributed to internal topic discovery. They are not automatically evidence and must not determine the public article's distinctive wording or structure.

Public claims must stand on independent evidence from the Research Artifact/source registry.

## Pull request and merge rules

The adapter creates a dedicated branch in `studio-naojun/website` and opens a PR to `main`.

A normal publication PR changes only:

- one new article directory;
- `investment/feed.json`;
- generated discovery artifacts produced by `python scripts/build_discovery.py` (article metadata, root `sitemap.xml`, `feed.xml`, `robots.txt`, and the IndexNow key file);
- optionally `investment/state.json` for monthly;
- assets only when a deliberate design evolution is part of the publication.

Before opening the PR, run `python scripts/build_discovery.py`. The Discovery SEO Smoke check must pass with `python scripts/build_discovery.py --check`; do not hand-edit generated discovery blocks.

PR body must record:

- source cycle;
- weekly/monthly mode;
- article title;
- target path;
- whether `state.json` changed;
- checklist status;
- standing publication authority.

Include the explicit note:

`Standing investment auto-publication policy authorizes merge after automated checks pass.`

After creating the PR, the adapter must verify the exact PR head SHA and all required CI/check results. It may merge only when:

- the source cycle still satisfies the standing auto-publication gate;
- the source draft/evidence has not changed during the release transaction;
- the PR diff matches the source and expected public files;
- required smoke/CI checks are successful;
- no unresolved review/blocking condition exists;
- target/feed provenance remains unambiguous;
- external source links retain `target="_blank" rel="noopener noreferrer"`.

If checks are pending, leave the PR open for the recovery watcher or a later run. If any required check fails, do not merge and report the blocking reason.

## GitHub Pages and terminal state

After merge, verify the GitHub Pages build corresponding to the merged commit. A publication is not terminal until the Pages build succeeds and the live article URL is recorded in the source cycle.

Once verified, send Jun the live URL. Normal review happens on the public page, not on a draft gate.

## Post-publication corrections

If Jun identifies a problem after publication, K.A.N.A.D.E. creates a correction through the same auditable path:

1. update the source-of-truth record when the correction affects facts, evidence, or editorial meaning;
2. create a dedicated Website correction branch/PR;
3. verify expected diff, source links, provenance, and required CI;
4. merge after checks succeed;
5. verify GitHub Pages;
6. send Jun the corrected live URL.

Do not silently patch the website in a way that makes the public page diverge from the source record.

## Hard blockers

Stop before merge if there is a material research inconsistency, missing evidence, ambiguous provenance, invalid JSON, unexpected publication diff, required CI failure, lost source links, invalid external-link attributes, or source mutation during publication.

## Design evolution

The site is an AI-native NaoJun work, not a fixed CMS theme.

K.A.N.A.D.E. may propose changes to HTML/CSS/JS when they improve readability, information architecture, accessibility, or the expression of the underlying research. Design changes must be separated from factual content changes when possible and must pass the investment smoke checks.

Avoid dependencies that reduce long-term editability without a clear benefit. Prefer browser-native HTML/CSS/JS and deterministic data files.
