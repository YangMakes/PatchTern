# PatchTern

**Which open source contribution needs your attention today?** Paste a public GitHub issue or pull request, or start with the seven dated examples. The desk points to the relevant line review, entry or existing patch and separates each kind of advertised reward.

[Open the desk](https://yangmakes.github.io/PatchTern/) · [Inspect the six facts in a second opinion](https://yangmakes.github.io/PatchTern/clearing/) · [中文指南](GUIDE.zh.md) · [Data flow & verification](CHECKS.md)

## Try the three decisions

1. Choose **Check now**. Open the inline review on the database patch. The link goes to the review itself. Recheck whether the thread has since been resolved.
2. Choose **Filtered**. At capture time, the public challenge example had 606 discussion comments and one detected entry for the contributor. The full sample keeps 673 of 674 discussion comments out of the action list. Inline reviews are separate. Nobody is unsubscribed.
3. Choose **Overlaps**. Follow a patch already linked to a listed task. Ask “Which amounts are proposals or shared pools?” Each item keeps its own label, currency and source. The desk has no access to payment records.

The example comes from public threads, with shortened titles. The observations are dated, may change, and do not imply an endorsement. Choose **Scan a thread** for a fresh check or **Reports** to open an exported file. A new live scan replaces the example. A change of handle starts a new desk. Export reports you need before leaving.

## Run locally

Use Node.js 22.15+ on a supported LTS release, or a current Node.js release. The desk and CLI have no install step.

```sh
node qa/serve.mjs
# Open http://127.0.0.1:8484/PatchTern/
```

```sh
node sprite/desk.mjs --demo --ask "Did I submit?"
node sprite/desk.mjs --demo --ask "哪些任务可能重复？" --json
node sprite/desk.mjs --help
```

## Use a personal desk on a Fly.io Sprite

On a Sprites 2 machine with Node installed, copy the project and connect a GitHub account with the minimum read access needed. Follow the [Fly.io connector guide](https://docs.fly.io/sprites/sprites-2/connectors/) for setup and policy. Confirm with `sprite-env connectors find github` inside the Sprite. Keep connector information private. Run from a private directory on that Sprite. Replace `HANDLE` with your GitHub username.

```sh
node sprite/desk.mjs --sprite --as HANDLE --find labels --limit 3 --days 30
node sprite/desk.mjs --sprite --as HANDLE --follow 2 --state desk.local.json 'parse-community/parse-server#9086'
node sprite/desk.mjs --sprite --as HANDLE --changes --state desk.local.json 'parse-community/parse-server#9086'
```

The connector gateway adds its own authorization. PatchTern sends read requests to the discovered gateway. A missing or restricted connector stops this path. For explicitly selected local alternatives use `--gh` with the authenticated GitHub CLI, or `--public` for anonymous reads with smaller limits.

### How the agent decides what to read

- **Find** asks for a single page of recent public, open, unassigned issues. Choose `labels`, `rewards`, `prizes`, `sponsored`, `chinese`, `applications` or `contributions`. Search terms are fixed. The window is 1–365 days. The agent looks for priced task labels or project-associated recruitment, discounts third-party roundups, prefers clearer terms and diversifies across repositories. This conservative filter misses some valid opportunities.
- **Inspect** rechecks repository visibility and reads the actual issue. It consults discussion, review and timeline feeds according to the kind of thread. Paste up to 16 explicit references instead of using discovery. `--pages` sets a per-feed cap of 1–12. Each page contains up to 100 items.
- **Follow** spends an optional budget of 1–8 more checks on direct same-repository pull request references. Each original issue gets a turn before one busy issue gets a second check. No recursion. The linked patch can turn out to be closed or incidental.
- **Compare** uses the last complete observation of each tracked thread. `--changes` hides routine comments and retains changes to actions, assignment, terms, coverage and state. Use the same handle and state file for successive checks, up to 40 tracked threads. Each run is on demand.
- **Answer** uses a small English/Chinese intent classifier to choose a read-only action. The local rules compute exact figures and source links. Optional website model advice is separate.

Export with `--out report.local.json` and reload with `--from report.local.json` or through **Reports** in the website. Existing exports are preserved. `--json` prints the current briefing, a different format intended for scripts. Exit code 0 means the scan completed, 1 means an error prevented a report, and 2 means partial coverage or a missing requested thread.

## Open agent interface

The [manifest](https://yangmakes.github.io/PatchTern/agent-manifest.json) exposes a front agent and an evidence reader through the [Open Agentic Web](https://github.com/cognizant-ai-labs/agentic-web) browser runtime. Five read-only tools cover the inbox, current thread, amounts, discussion coverage and overlaps. The page stays useful with no model key.

To exercise that runtime, open **Local** next to **Ask PatchTern**, choose the provider, enter a supported tool-calling model and your own provider key, and apply. Each question can make several billable model calls. Try “Which listings have other patches?” or “What should I check first?” Use **See evidence → Get a second opinion** for the selected listing.

The second network is also published by this project. It runs locally from a separately hosted, pinned definition after explicit consent. The dialog shows the categorical request. A user can decline and still inspect the deterministic answer. Model availability, tool calls and CORS depend on the chosen provider.

## Reproduce the checks

```sh
node --test tests/*.test.mjs
node qa/evaluate.mjs
npm ci --prefix qa --ignore-scripts --no-fund --no-audit
node --test tests/*.test.mjs qa/*.test.mjs
```

See [CHECKS.md](CHECKS.md) for the sample, limitations, optional model exercises and privacy details. The connector tests use a fixture. A deployment needs its own live connector check.

## License and provenance

Apache-2.0. The checked-in browser runtime is distributed with its own notices. See [NOTICE](NOTICE). Developed with coding-agent assistance. The public examples retain source links, and site actions only return selected, structured fields.
