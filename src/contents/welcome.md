---
title: Welcome to Docs
description: How to add and organise documents on this page.
category: General
date: 2026-12-18
tags: [guide]
---

Every markdown file in `src/contents` shows up here for signed-in team members.

## Adding a document

1. Create a `.md` file in `src/contents` (or a sub-folder, which becomes its category).
2. Optionally start it with frontmatter:

```yaml
---
title: Brand voice
description: How we write captions and scripts.
category: Brand        # category filter (defaults to the folder name)
date: 2026-12-18       # newest docs are listed first
tags: [brand, writing]
draft: false           # true hides the doc
---
```

3. Commit and deploy. The doc appears on the Docs page, where you can search, filter by category, sort, and switch between grid and list view.

## What markdown is supported

Headings, lists, **bold**, _italics_, `code`, tables, task lists and links all work.
Link to another doc with its file path, for example `[Brand voice](brand/voice.md)`.

| Feature | Supported |
| --- | --- |
| Tables | Yes |
| Task lists | Yes |
| Raw HTML | Shown as text |

- [x] Markdown files in `src/contents`
- [ ] Your first document

Files and folders that start with `_` or `.` are ignored. Delete this file once you have your own docs.
