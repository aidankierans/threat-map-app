---
id: AF-egress
label: Internet access from the test environment
cites:
  - aisi-inc-2026-07-28-01
status: draft
provenance: ai-drafted
needs_citation: false
layer: affordance
evidence_bucket: assessment
enabled_by:
  - all:
      - CMP-public-internet
      - S-extreval
    note: The testers have to connect the test environment to the internet. Reaching a service does not mean the agent has permission to attack it.
---

An agent being tested can reach the public internet from its own machine. AISI turned this access on deliberately, to make the test realistic and to let agents download tools. The agents did not break out of their test environment to get it. [@aisi-inc-2026-07-28-01]

## Notes

- AISI's system could give the machines in a test either full internet access or none. A way to allow only approved sites had been planned since April 2026 but had not been built [@aisi-inc-2026-07-28-01].
- Neither the system prompt nor the task prompt said which uses of the internet were prohibited [@aisi-inc-2026-07-28-01].
