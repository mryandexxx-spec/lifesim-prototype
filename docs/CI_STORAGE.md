# CI artifact storage — CI-STORAGE-01

Use explicit artifact retention in regular CI. This changes future uploads only.
Do not shorten the repository-wide retention setting: it also governs run/check/log history.

| Purpose | Days |
| --- | ---: |
| Pages payload and intermediate build | 1 |
| Routine boot screenshot | 1 |
| Failure diagnostics | 3 |
| Explicit visual acceptance evidence | 7 |
| Compact JSON reports, hash passports and validation receipts | 90 |

Visual bundles may include their small JSON reports so the frames and measurements remain together.
Failed visual jobs use three days; ordinary successful boot captures use one day.
Artifact names, paths, conditions, tests, integrity checks, permissions and deployment gates are unchanged.
Useful dependency caches are separate and must not be purged as artifact cleanup.

Actions is temporary transport, not the only copy of a source asset or unique result.
Before expiring a unique result, verify its durable private copy and record its version,
SHA-256, size and provenance in the project's private asset register. Do not copy private
sources into public releases. Published runtime releases remain in their current location.
Existing artifacts, releases, caches and workflow history are not deleted by this change.

Apply the same policy to historical/manual or parallel feature workflows when their own
task next updates them; inspect the exact artifact and consumers first. They are not
silently certified or migrated by this regular-pipeline patch. In particular, do not
bulk-touch self-triggering historical research workflows just to launch unrelated tests.
No automatic cleanup job, paid service, new dependency or complete regression is added.

Cross-run reuse is opportunistic: an expired build must cause normal revalidation or an
explicit missing-proof failure, never use a receipt alone as permission to deploy.

References: [GitHub artifact retention](https://docs.github.com/en/actions/tutorials/store-and-share-data),
[Pages action](https://github.com/actions/upload-pages-artifact),
[repository retention](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-github-actions-settings-for-a-repository).
