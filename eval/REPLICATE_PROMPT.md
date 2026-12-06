Two changes to the Design Digest site. Keep the existing checks green (`node --test` and `node scripts/check-public.mjs`).

1. Reports filter status

The Reports panel on the home page should show how a Type or Section filter narrows the list, the same way Library and Liked already show "N of M" while a search or filter is active.

- Add `<p class="show-status" id="reports-status"></p>` in `#panel-reports`, after the filters and before `#reports-list`.
- When both Type and Section are All, the status text is empty.
- When either filter is not All, the text is exactly `${visible} of ${total}` where visible is the number of report cards shown and total is the number of reports loaded. No word "Showing". No count on the tab.
- A filter that matches nothing still shows the empty state, and the status is `0 of N` with that same total.
- Do not add a brand, a Back control, or tab counts. The three tabs stay icon plus label: Reports, Library, Liked. Sign in stays the one pill on the Liked filter row.

2. Copy link on report pieces

On every report page and the weekly page, each piece article gets a control that copies a link to that piece.

- A `<button type="button" class="copy-link" data-code="...">Copy link</button>` inside the article. `data-code` matches the article's `data-code`. One such button per article.
- It is a solid button, not glass (no backdrop-filter, and not in the lens selector).
- Activating it calls `navigator.clipboard.writeText` with `location.origin + location.pathname + '#' + code.toLowerCase()` and sets that article's `.save-msg` text to `Copied`.
- Do not put the control's label into the markdown twin. Edit the HTML, then run `python3 scripts/build-agent-index.py` if a twin would otherwise drift. Each twin still carries its page title and does not gain a "Copy link" line.
- Do not add a Back button. The report top bar stays the three links, with Reports current.

Do the work on this branch and leave the checks passing.
