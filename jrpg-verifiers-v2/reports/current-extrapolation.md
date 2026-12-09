# Extrapolation queue: Bells of the Black Chrysanthemum

Generated from the template DAG on 2026-12-09T13:36:52.950Z. Work in listed order; blocked tasks consume only verified upstream evidence.

## 1. Staffing and contractor plan (production.staffing)

- Status: partial / required
- Target: docs/27-staffing-and-contractor-plan.md
- Objective: Map JRPG-specific production responsibilities, capability gaps, and decision ownership.

Suggested sections:

- Roles
- Relevant experience
- Ownership
- Hiring order
- Review gates
- Budget assumptions

Acceptance contract:

- At least 1 declared artifact(s) exist and are non-empty.
- Combined text contains at least 300 words.
- Evidence addresses: artist or art director or art.
- Evidence addresses: programmer or engineer or developer or technical.
- Evidence addresses: writer or narrative.
- Evidence addresses: producer or production.

Verified inputs:

- design.vision: docs/01-vision-doc.md (e3323c8af355)
- design.technical-gdd: docs/02-technical-gdd.md (08857e0484e6)
- production.asset-list: docs/06-master-asset-list.md (def209bfb142)

## 2. Final playtests (qa.final-playtests)

- Status: partial / required
- Target: docs/19-human-playtest-protocol.md
- Objective: Collect current-build human evidence for comprehension, balance, accessibility, pacing, and completion.

Suggested sections:

- Build identity
- Participants
- Protocol
- Observations
- Timing
- Defects
- Retest

Acceptance contract:

- At least 2 declared artifact(s) exist and are non-empty.
- Evidence includes: markdown, data.
- Evidence addresses: human.
- Evidence addresses: playtest.
- Evidence addresses: timing or duration.
- Evidence addresses: finding or result.

Verified inputs:

- chapter.content: docs/04-detailed-outline.md (b15388e09b23)
- chapter.content: game/content/campaign.mjs (369716fbb066)
- chapter.content: docs/rendered-route-playtest-evidence.json (bdf021e41dc7)
- chapter.content: game/tests/campaign-content.test.mjs (80bec21ea9eb)

## 3. Release-readiness synthesis (qa.release-readiness)

- Status: partial / required
- Target: docs/11-build-qa-report.md
- Objective: Synthesize human and automated evidence without promoting estimates or stale receipts into release claims.
- Blocked by: qa.final-playtests, production.staffing

Suggested sections:

- Build identity
- Automated verification
- Human evidence
- Accessibility
- Cultural review
- Balance
- Known risks
- Verdict

Acceptance contract:

- At least 3 declared artifact(s) exist and are non-empty.
- Evidence includes: markdown, data, test.
- Evidence addresses: accessibility.
- Evidence addresses: cultural or historical.
- Evidence addresses: balance.
- Evidence addresses: release or readiness.

Verified inputs:

- qa.final-playtests: docs/19-human-playtest-protocol.md (6e4ed6eef3db)
- qa.final-playtests: docs/rendered-route-playtest-evidence.json (bdf021e41dc7)
- production.staffing: docs/00-production-roadmap.md (11c2b07bc4f8)
