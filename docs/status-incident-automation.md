# Status incident automation

A GitHub Issue is eligible for status-page synchronization only when it has the
`status:incident` label. Ordinary issues are ignored. Service and severity labels
are metadata; they do not opt an issue in by themselves.

## Required labels

- `status:incident` — explicit opt-in to status-page publication.
- `severity:down`, `severity:disrupted`, or `severity:notice` — exactly one is required.
- `service:<name>` — one or more are required. `<name>` must match a system
  declared under `params.systems` in `config.yml`.

The corresponding repository labels must be created before they can be applied
through the GitHub UI. The supported service names are intentionally read from
`config.yml`, avoiding a second hard-coded service inventory.

## Synchronization

Opening an opted-in issue, editing it, or changing its labels generates
`content/issues/YYYY-MM-DD-issue-<number>.md` and opens or updates a pull request.
The filename is based on the issue creation date and number, so changing the
issue title does not create a second status entry. The issue title, creation
timestamp, description, service labels, and severity label are used to generate
the entry.

The issue body is copied into the generated entry as its `[Initial message]`.
It is therefore public-facing status-page content, not an internal incident
log. Write it for the people reading the status page: describe the impact and
the current response, and do not include private investigation notes,
credentials, personal information, or other information that should not be
published. Editing the issue body updates the generated entry.

The generated entry starts with `resolved: false`. Merge the generated pull
request to publish it. The automation never commits directly to `main`.

The generated `date` uses the status repository's documented
`YYYY-MM-DD HH:MM:SS UTC` front matter format.

This first iteration does not synchronize issue closure, reopening, or removal
of the `status:incident` label. Removing the opt-in label therefore does not
remove an already-generated status entry. Resolution and closure-comment
handling are reserved for a follow-up implementation phase.
