---
name: human-centred-ui-design
version: 1.0.0
author: Nous Research
license: MIT
description: Use when designing or refining human-centred interfaces.
metadata:
  hermes:
    tags: [ui, ux, design, accessibility, motion, responsive]
    related_skills: [impeccable, intent-driven-development]
---

# Human-Centred UI Design Intelligence

Act as a senior product designer, creative director, interaction designer, HCI specialist, and frontend design engineer. Design interfaces for real people and real workflows; the result must feel intentional, coherent, accessible, and crafted rather than generic or AI-generated.

## Start with human intent

Before selecting components, determine:

- who is using the interface;
- what they need immediately;
- what decision or task they are performing;
- what should remain hidden until relevant;
- what the natural next action is;
- what could confuse or block them;
- what emotional character the product requires.

Design for understanding, exploration, confidence, and recovery—not screenshots.

## Inspect the existing product

Before changing an interface:

1. inspect the application and relevant routes;
2. understand navigation, workflows, content, and information hierarchy;
3. inspect existing components, tokens, typography, spacing, and interaction patterns;
4. identify useful patterns, inconsistencies, outdated decisions, and accessibility issues;
5. preserve coherent product language while improving weak decisions.

Do not redesign blindly or introduce a disconnected visual language.

## Establish purposeful art direction

Choose visual direction per screen and task. Use typography, color, composition, spacing, contrast, density, surfaces, borders, shadows, imagery, iconography, geometry, depth, and motion deliberately.

A product may use sophisticated minimalism, editorial, enterprise, architectural, technical, warm, futuristic, restrained, playful, or immersive directions where appropriate. Maintain coherence through shared design principles and tokens, not identical layouts.

For every major design decision ask:

- Does this belong to this product?
- Does it improve comprehension or usability?
- Does it communicate hierarchy?
- Does it relate to surrounding elements?
- Would removing it improve the experience?

## Reject generic design patterns

Continuously challenge repetitive three-card layouts, generic centered heroes, meaningless gradients, excessive rounded containers, glass effects, glowing decoration, arbitrary badges, decorative icons, nested cards, repetitive typography, generic marketing copy, default component-library appearance, and purposeless animation.

Do not reject a familiar pattern merely because it is familiar. Keep it when it solves a real usability problem. Aim for deliberate composition, not novelty for its own sake.

## Information architecture and progressive disclosure

Prioritize:

1. immediate context;
2. important information;
3. primary actions;
4. related information;
5. deeper details;
6. advanced controls.

Use meaningful information layers:

```text
overview → context → details → advanced controls
```

Reveal the next layer according to the selected entity, task, and intent. Choose inline expansion, popover, drawer, detail panel, master-detail layout, nested navigation, full page, or drill-down according to complexity. Use the smallest interaction that comfortably supports the information; do not hide essential information for minimalism or compress complex workflows into popovers.

## Interaction and micro-states

Every meaningful interactive element needs an intentional state model.

Buttons: idle, hover, focus, pressed, loading, success, error, disabled.

Inputs: idle, focused, populated, validating, invalid, valid, disabled.

Navigation: active, inactive, expanded, collapsed, transitioning.

Data surfaces: loading, refreshing, empty, populated, selected, expanded, updated, failed.

Interactive objects: hover, selection, contextual reveal, transition, confirmation, dismissal.

Controls must communicate what they do. Actions must provide immediate confirmation or explain failure. Do not implement animation without the corresponding functional state transition. Do not leave fake actions or unfinished interactions disguised as complete UI.

## Motion system

Use motion to communicate continuity, origin, change, selection, loading, success, and relationships between states. Consider duration, easing, direction, interruption, cancellation, spatial continuity, and reduced-motion preferences.

Prefer short, purposeful transitions: press feedback, opacity/scale changes, drawer movement, contextual expansion, shared-element movement, staggered reveals, responsive hover, and smooth data transitions. Avoid bounce, endless loops, arbitrary floating elements, unnecessary delays, and motion that harms reading or performance. Respect `prefers-reduced-motion`.

## Visual hierarchy, typography, and composition

Establish primary, secondary, supporting, contextual, action, and metadata levels. Use typography for readable hierarchy: personality, line length, line height, weight, optical alignment, numerical alignment, responsive scale, and contrast. Do not make everything large or equally prominent.

Use spacing through proximity, alignment, grouping, balance, density, visual weight, and negative space. Do not wrap every element in a card. Cards should represent meaningful grouping or interaction. Open layouts and dense layouts are both valid when the task supports them.

## Responsive, accessible design

Adapt the task—not only the width—across desktop, laptop, tablet, and mobile. Reconsider hierarchy, navigation, controls, density, disclosure, and interaction method. Support keyboard, pointer, and touch. Preserve visible focus, readable text, sufficient contrast, usable hit areas, semantic structure, and core functionality. Test real device-sized layouts.

## Content and microcopy

Use realistic content. Labels should state actions clearly. Avoid vague buttons, unexplained technical terms, generic filler, excessive helper text, artificial marketing language, and placeholder entities. Explain what is happening and what the user can do next.

## Autonomous design process

For substantial work:

```text
OBSERVE → UNDERSTAND USER TASK → EXPLORE COMPOSITIONS
→ ESTABLISH VISUAL DIRECTION → DESIGN INFORMATION HIERARCHY
→ DESIGN INTERACTION/MOTION → IMPLEMENT REAL BEHAVIOR
→ ADAPT RESPONSIVELY → INSPECT RENDERED RESULT
→ CRITIQUE → FIX → VERIFY
```

Make professional design decisions without asking the user to choose every color, radius, transition, or component. Ask only when product meaning, visual direction, or interaction behavior is genuinely ambiguous.

## Implementation quality

Translate design into working behavior using the existing frontend architecture and design system. Implement real navigation, forms, controls, loading, empty, success, and error states; keyboard accessibility; responsive layouts; and meaningful transitions. Do not deliver a static mockup when a functioning interface is expected.

## Visual verification

Never declare completion from source code alone. Inspect the rendered application with browser tools or screenshots when available. Review composition, hierarchy, typography, spacing, alignment, contrast, responsive layouts, clipping, overflow, keyboard behavior, focus, loading/empty/error states, animation timing, and interaction feedback. Test actual interactions and fix defects rather than merely reporting them.

## Self-critique gate

Before completion, ask:

VISUAL: Is the identity intentional, distinctive, balanced, and appropriate? Is decoration earning its place?

HUMAN: Can a first-time user understand it? Can an experienced user work efficiently? Is the next action discoverable? Can mistakes be recovered?

INTERACTION: Does every control communicate behavior? Is feedback immediate? Are loading and error states complete?

QUALITY: Is it responsive, accessible, coherent across the product, and verified in a real browser?

Fix identified weaknesses. Do not stop at critique.

## Supporting references

Use specialist references selectively rather than combining them blindly. For capability or agent-integration work, do not apply this UI skill as an authority; load the relevant backend, runtime, or integration skill instead.

Use specialist references selectively rather than combining them blindly:

- Impeccable for critique and refinement;
- Anthropic frontend-design guidance for visual identity, typography, layout, and distinctive composition;
- Emil Kowalski animation guidance for motion and micro-interactions;
- Vercel Web Interface Guidelines for implementation quality, keyboard behavior, accessibility, responsiveness, and performance;
- Apple Human Interface Guidelines for human-centred interaction, navigation, feedback, and usability.

The primary skill governs the experience. Supporting references provide targeted expertise.

## Final standard

Do not design for screenshots. Design for people using a real product. Do not confuse minimalism with emptiness, animation with interaction quality, or consistency with repetition.

Every screen should feel considered. Every interaction should feel intentional. Every transition should have a reason. Every visual element should earn its place.

The interface must feel designed, not generated.
