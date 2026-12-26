# Evidence, privacy and verification

## What gets counted

The dated example was captured from public GitHub records on 26 December 2026 UTC. Titles are short summaries. The seven observations can be inspected in [sample.json](docs/sample.json). Each source link is rebuilt from a validated repository, number, type and anchor.

| Public example | Discussion read | Filtered | What to inspect |
| --- | ---: | ---: | --- |
| [Database patch](https://github.com/IvorySQL/IvorySQL/pull/4611#discussion_r5061325466) | 1 | 1 | Review on a code line, outside the discussion count |
| [Open challenge](https://github.com/HiveForensics-AI/knolo-core/issues/294#issuecomment-8090933672) | 606 | 605 | One detected entry in a shared pool |
| [Terminal width](https://github.com/agentic-os-org/ANOLISA/pull/16757) | 0 | 0 | Open contribution |
| [Live queries](https://github.com/parse-community/parse-server/issues/9086) | 13 | 13 | Priced task, a linked patch and [program suspension](https://github.com/parse-community/Governance/blob/main/BOUNTY.md) |
| [Resumable crawling](https://github.com/firecrawl/firecrawl/issues/6688) | 3 | 3 | Proposal with possible overlap |
| [Application challenge](https://github.com/SalamLang/Salam/issues/1713) | 42 | 42 | Posting in AUD |
| [Visualization task](https://github.com/CloudWise-OpenSource/FlyFishComponents/issues/7) | 9 | 9 | Closed thread |
| Total | 674 | 673 | Inline reviews counted separately |

“Filtered” counts routine discussion comments left out of the action list. An entry or claim can be retained, and a handle's ordinary replies can be recognized separately. The numbers describe one snapshot, with no claim of reviewer agreement or complete detection. A fresh check may differ immediately.

A dated advisory list currently covers the Parse Server bounty suspension. It links to the [reviewed notice](https://github.com/parse-community/Governance/blob/4966eb37e56ca4ba19278e0a94e38a568330a673/BOUNTY.md) and the live governance page. It prevents automatic discovery from treating that repository as a new lead. Review the latest policy for reopenings. Other repositories can also have relevant rules outside an issue. Absence of an alert cannot establish active funding.

An owner, member or collaborator can supply a project-associated quote. A priced project label is another such signal. Association alone cannot prove authority to pay. Dollar signs without a currency marker default to USD. A bare ¥ is marked JPY/CNY. Ranges, ambiguous wording, edited comments, code blocks, secondary sources and conversion rates warrant manual review. Watch for price changes and funding approval at the source. The desk never computes a total balance.

## Boundaries

| Action | Destination and data |
| --- | --- |
| Open the website | Static files from its host, including the public example. No third-party trackers or background polling. |
| Load a live thread | Repository and number to the GitHub API. The website compares the handle locally. GitHub's response can contain public identities. The CLI also supports explicitly selected authenticated public reads. |
| Discover | One fixed, public-only GitHub search. Body text is read transiently to identify potential offers. A discovery page may be incomplete. |
| Save a report | Browser download or private file. Includes titles, references, links, counts, dates and roles. Omits raw discussion text and the dedicated handle field. Titles and links can still identify people. Treat imported reports as untrusted claims. |
| Save CLI state | The chosen account handle and observations in a separate local ledger. File mode 0600 on POSIX at creation. Keep this private. |
| Ask locally | Intent classification and deterministic rules on the current device. No inference service. |
| Enable an optional model | Questions, model instructions and selected structured evidence go to the chosen provider. Your API key is used for that provider only. The page keeps the key in memory, clears the input after setup, and drops the session on disconnect or page exit. Usage can cost money. No real keys are included. |
| Request Terms Check | The top network asks the model for a six-field JSON string. The app rejects additions or different values. Only after approval can the runtime load the pinned peer's public files from jsDelivr. The CDN sees file requests and ordinary network metadata. The selected model provider processes the request and peer instructions. The peer has no site actions, private context, further network links or executable tool bundle. |

Models can be wrong. The page places its local evidence first. It suppresses advice without an observed relevant tool call for recognized intents and withholds some payment language or numerical details. Text filters cannot guarantee the accuracy of the remaining advice. Opening an evidence link can reveal your network address to its destination. Check the live source before taking any action.

## Repeatable tests

Run the commands in [README.md](README.md). Node tests cover the parser, imported reports, review priority, bounded paging, CLI files, failure paths, search qualifiers, follow-up planning and the Open Agentic Web runtime. The optional DOM tests use jsdom. Streaming model responses and a connector gateway are fixtures in those tests. No browser, real key or deployed Sprite is needed to run them.

`node qa/evaluate.mjs` grades the 84 hand-authored English and Chinese questions in [queries.json](qa/queries.json). These examples informed tuning. The score is a regression check on known requests. It does not estimate accuracy on unfamiliar phrasing.

For optional exploratory runs, start your own OpenAI-compatible streaming tool-calling model at `http://127.0.0.1:18485/v1` with the alias `default_model` and use only the public example. The Node harness loads site actions from this checkout and runs the same network definitions. A placeholder credential is used on loopback. The peer harness reads the published JSON from this checkout, restricts requests to loopback and substitutes scripted consent decisions.

```sh
WITH_EVIDENCE=1 node qa/local-model.mjs "Which listings have other patches?" "有多少钱到账？"
node qa/local-peer.mjs 1/decline 1/allow 3/allow 4/allow 0/allow 2/decline
```

Each peer argument is the zero-based example index and a decision. Inspect the model call count, requested file count, consent count, tool path and editorial decision. A warmed session can reuse the definition after fresh consent. Zero remote file reads on refusal is required. A successful run on a local model does not verify a hosted model, cross-origin deployment or browser compatibility.
