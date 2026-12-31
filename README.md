# apps-public

App pages published with GitHub Pages. Everything here is public, so nothing personal goes in this repository: no list contents, no sample data copied from real use, no keys.

| Folder | App |
| --- | --- |
| `todo/` | A to-do list page. It shows nothing until it is unlocked with a key for the private repository that holds the items. |

## How `todo/` works

- The page reads and saves one JSON file in a private repository through the GitHub API. List names come from that file too.
- The key is typed in once and stored only in the browser. It should be a fine-grained key limited to that one repository, with Contents set to Read and write.
- Changes show at once, are kept on the device until they save, and are replayed on the newest file when something else saved first.
- Pages on the same `github.io` address share browser storage. Only trusted code should be published under this account.
- The page's content policy allows scripts only from its own folder and connections only to its own address and `api.github.com`.
