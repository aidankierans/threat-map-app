---
id: PAGE-about
layer: page
label: About this project
slug: about
status: draft
provenance: ai-drafted
cites:
  - metr-huggingface-investigation
  - aisi-inc-2026-07-28-01
  - murray-quantitative-risk-modeling
  - katzke-scenario-planning
  - katzke-role-of-agency
---

This is a tool for mapping how an AI agent's access and actions could lead to harm. Laying out the evidence for each step helps us make sense of AI incidents that have already happened and anticipate risks in the near future. The possible threats are wide open, and they become more manageable once you pin down the components and activities you want to start from, and the outcomes you're concerned about.

To browse how an AI agent's access could lead to harm, use the map. Choose where to start and which outcome concerns you, then trace the paths between them. To break down a specific incident, use the Case studies tab. You can write and share your own to show others your reasoning.

Please share it and use it to reduce risk. The code for this website is MIT licensed and on GitHub at [aidankierans/threat-map-app](https://github.com/aidankierans/threat-map-app). You can use it to build maps of other systems and incidents, with your own nodes, prerequisites, sources and case studies.

## Who it's for

The tool is for people who need to reason about risks from AI agents and show others their reasoning. That includes safety and security researchers who study incidents and threats, and teams that build, test or deploy agents. It's also for anyone reviewing a risk argument who wants to check its assumptions and evidence.

## Why we structure the map this way

The structure comes partly from two established methods of risk analysis: fault tree analysis and event tree analysis.

### Working backward, as in fault tree analysis

A fault tree starts with an unwanted event and works backward to the combinations of causes that could produce it, joined by AND and OR gates. The map treats prerequisites the same way. You need everything within a group (AND), and each separate group is another route (OR). To ask how an outcome could happen, trace it back to the left.

### Working forward, as in event tree analysis

An event tree starts with an initiating event and follows what can happen next, through to a range of outcomes. You can read the map in that direction too. To ask what a form of access could lead to, follow it to the right.

### Where the map differs

A fault tree is built backward from one unwanted event, and an event tree forward from one initiating event. The map works in both directions, with many starting points and many outcomes. Event trees also usually branch on whether each safeguard works or fails, and the map doesn't model safeguards that way.

The map also gives no probabilities. A path shows that a sequence is possible under its stated assumptions, but says nothing about how likely it is. Some prerequisite groups are marked incomplete, which means that meeting the listed conditions may not be enough for the next step to follow.

## Background reading

These sources were useful when working out what would be useful in a threat modeling tool in this context:

- *A Methodology for Quantitative AI Risk Modeling* combines building risk scenarios with quantitative risk estimates. [@murray-quantitative-risk-modeling]
- *Scenario planning for AI x-risk* makes the case for using scenario planning alongside forecasting in AI governance. [@katzke-scenario-planning]
- *Investigating the role of agency in AI x-risk* examines what agency means and whether advanced AI would seek power. [@katzke-role-of-agency]

## About these examples

The map included here shows two incidents from July 2026. One is the Hugging Face intrusion described in METR's investigation. [@metr-huggingface-investigation] The other is an AI agent's attempt to get malware into a real open-source project during a test by the UK AI Security Institute. [@aisi-inc-2026-07-28-01] The connections are our reading of what each step depended on, not a list of things the reports observed, and some lists of prerequisites are incomplete.
