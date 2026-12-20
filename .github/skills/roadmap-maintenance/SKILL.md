---
name: roadmap-maintenance
description: "Maintain PokeFrontier roadmap status after code changes. Use for updating COMPATIBILITY_STATUS.md or other roadmap/checklist files, marking completed, partial, or open work, and verifying implementation evidence."
argument-hint: "Describe the completed or partial change to reconcile with the roadmap"
user-invocable: true
disable-model-invocation: false
---

# Roadmap Maintenance

## When to Use

Use this skill after implementation or verification work that could change roadmap status, including bug fixes, client mods, server features, protocol updates, tests, and documentation changes.

## Status Rules

- `[x]` means the implementation is complete and verified by relevant tests or reproducible evidence.
- Leave an item open (`[ ]`) when behavior is only intended, partly implemented, blocked, or not yet tested.
- Use wording that distinguishes partial work clearly, such as **Partially implemented** or **Remaining**.
- Do not infer completion from compilation, a clean diff, or one passing unit test alone.
- Prefer removing speculative claims and preserving precise technical facts.

## Procedure

1. **Identify the roadmap source**
   - Locate the relevant roadmap or status section in `COMPATIBILITY_STATUS.md` and project-specific planning files.
   - Search for the feature, protocol name, endpoint, mod, or old bug description.
   - Also inspect nearby tests and changelog entries.

2. **Group changes into roadmap items**
   - One roadmap item should represent one independently verifiable outcome.
   - Separate completed substeps from remaining work.
   - If no existing item matches, add a new roadmap item in the correct phase or category.

3. **Verify before changing status**
   - Run the narrowest relevant test suite or focused test.
   - Check static/lint errors for changed source files.
   - Use logs or a reproducible browser/server check for runtime behavior.
   - For client changes, verify that source edits went through `mods/` and that generated assets were not edited directly.

4. **Apply status conservatively**
   - Check `[x]` only for items with completed implementation and verification.
   - For partial work, leave the parent/open item unchecked and add a concise note describing what works and what remains.
   - Do not mark dependent or adjacent items complete unless each was independently validated.
   - Record known limitations, skipped environments, or residual risks.

5. **Keep evidence and wording synchronized**
   - Update the item with concrete protocol names, endpoints, file areas, or behaviors.
   - Avoid inventing test coverage or claiming full cross-platform verification.
   - If documentation has a second feature list or status table, update only claims that are contradicted or made complete by the evidence.

6. **Review the final diff**
   - Confirm every checked item corresponds to a real change and a passing/relevant validation.
   - Confirm partial items are visibly open or explicitly labeled.
   - Review whitespace and nested checklist indentation.
   - Summarize validation and remaining risks in the result.

## Completion Check

Before finishing, confirm:

- [ ] All requested changes were mapped to the roadmap.
- [ ] Every `[x]` is supported by verification.
- [ ] Partial, blocked, and untested work remains open or clearly labeled.
- [ ] Roadmap wording matches the implementation and tests.
- [ ] No generated client asset was modified directly.
- [ ] The final diff contains no unrelated edits.
