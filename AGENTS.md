# New Year School Discotheque

## Agent skills

### Issue tracker

Issues and specifications are tracked in GitHub Issues for `leberamai/new-year-school-discotheque`.
See [docs/agents/issue-tracker.md](docs/agents/issue-tracker.md).

### Triage labels

Use the standard five Matt Pocock triage labels.
See [docs/agents/triage-labels.md](docs/agents/triage-labels.md).

### Domain docs

This project uses a single-context domain model.
See [docs/agents/domain.md](docs/agents/domain.md).

### Local hall references

For hall layout and camera work, read `private/references/README.md` when available. Keep private reference material out of Git and the published game. The build must work without the private directory.

### Approved characters

Use `private/characters/approved/` as the local source for characters ready for placement in the Assembly Hall. Only after the user approves a character or revision, copy its balanced GLB there as `student_NN_woman.glb`, `student_NN_man.glb` or `DJ.glb`. The DJ is separate. Assign each new student the next number in a single sequence across both sexes, starting at 01. Check working files and approved models before assigning a number. Keep that ID across revisions, source files, profiles and previews. Only working copies have quality suffixes such as `-balanced`.

Keep approved copies independent of working files so rebuilding a model leaves the approved version unchanged. Keep bases, drafts, previews and other quality levels outside this folder. The game must still build without `private/`.
