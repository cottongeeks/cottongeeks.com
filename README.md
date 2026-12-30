> [!WARNING]
>
> # This site has moved to [cottongeeks/platform](https://github.com/cottongeeks/platform)
>
> This repository is archived. Make all future changes in the new repository.

Code for https://www.cottongeeks.com

## Dependency upgrades

Every upgrade arrives as a PR, and the CI workflow (format check, lint,
typecheck, test, build) runs on it. Low-risk PRs merge on their own once CI
passes, and the merge deploys the site:

| Source                                    | Auto-merges | Notes                                                            |
| ----------------------------------------- | ----------- | ---------------------------------------------------------------- |
| `deps/upgrades` (npm within major)        | Yes         | Versions must be 3 days old; see `dep-upgrades-check.sh`         |
| Dependabot GitHub Actions                 | Non-major   | Grouped weekly on Thursdays with a 3-day cooldown                |
| `deps/npm-majors` (npm new major version) | No          | Opened even when the build breaks; fix on the branch, then merge |

A PR that fails CI stays open, and the next weekly run updates the same branch.

### Repository setup

Upgrade PRs are opened and merged with a token for the `cottongeeks-deps`
GitHub App, because PRs and merges made with `GITHUB_TOKEN` trigger no
workflows: CI would never run on the PR and the merge would never deploy.

1. Install `cottongeeks-deps` on this repository. It needs Contents, Pull
   requests, and Workflows set to read and write.
2. Store its client ID and private key as both Actions and Dependabot secrets.
   Workflows that Dependabot triggers can read only Dependabot secrets.

   ```sh
   for app in actions dependabot; do
     gh secret set DEPS_APP_CLIENT_ID --app "$app" --body "<client id>"
     gh secret set DEPS_APP_PRIVATE_KEY --app "$app" < path/to/private-key.pem
   done
   ```

3. Allow auto-merge and delete merged branches:

   ```sh
   gh repo edit cottongeeks/cottongeeks.com --enable-auto-merge --delete-branch-on-merge
   ```

4. Require the CI `checks` job on `main`. Repository admins bypass the rule, so
   direct pushes still work. Without a required check, auto-merge would merge
   before CI finishes.

   ```sh
   gh api repos/cottongeeks/cottongeeks.com/rulesets --method POST --input - <<'JSON'
   {
     "name": "require-ci",
     "target": "branch",
     "enforcement": "active",
     "conditions": { "ref_name": { "include": ["~DEFAULT_BRANCH"], "exclude": [] } },
     "bypass_actors": [{ "actor_id": 5, "actor_type": "RepositoryRole", "bypass_mode": "always" }],
     "rules": [{
       "type": "required_status_checks",
       "parameters": {
         "strict_required_status_checks_policy": false,
         "required_status_checks": [{ "context": "checks", "integration_id": 15368 }]
       }
     }]
   }
   JSON
   ```
