# Media protection for project photos/videos

Owner directive, 2026-12-15: make project media hard to save, and make any saved
copy traceable to ONE+. Display stays pixel-clean (no visible watermark on the site).
This document is the test matrix and the rollback reference (ops rule ق25).

## What is deployed in this PR

1. **Interaction blocking (already partly live, extended here)**
   - `contextmenu` and `dragstart` are prevented on `.project-gallery`, `.project-hero-img`,
     `.work-media`, `.work-grid` (site.js, delegated so JS-injected work cards are covered).
   - Video players on project pages get `controlsList="nodownload noremoteplayback"`.
   - NEW: `-webkit-touch-callout: none; user-select: none` on the same selectors (site.css),
     which removes the iOS long-press "Save image" callout.

2. **Invisible forensic watermark on repo-hosted project images**
   - `scripts/watermark.py` embeds `ONE+ Events | oneplusevents.com | 2026` into
     mid-frequency DCT coefficients of the luma channel of every `assets/img/project-*.jpg`
     (two coefficients per 8x8 block, ~34x redundancy). PSNR vs originals ~41 dB: invisible.
   - Verify any suspected copy: `python3 scripts/watermark.py verify <file.jpg>`
     prints VERIFIED with the payload when the mark is present.

## Test matrix

| Save method | Result |
|---|---|
| Right-click → Save image (desktop) | BLOCKED (contextmenu prevented) |
| Drag image to desktop/tab | BLOCKED (dragstart prevented) |
| iOS long-press → Save to Photos | BLOCKED (-webkit-touch-callout: none) |
| Video player ⋮ → Download | BLOCKED (controlsList=nodownload) |
| Saved copy traced to ONE+ | YES (forensic mark, survives JPEG re-save down to ~q80) |
| Direct URL fetch of the file | IMPOSSIBLE on static hosting (same bytes must render) |
| DevTools / Network tab extraction | IMPOSSIBLE client-side |
| Screenshot / screen recording | IMPOSSIBLE (mark does not survive; no tech can prevent) |
| Hotlinking from another site | NOT BLOCKED (needs Cloudflare rule; deferred) |

## Deferred (owner decision 2026-12-15: "current level is enough for now")

- Cloudflare Worker to serve clean bytes in-page and watermarked bytes on direct
  file access + hotlink rules. Site is already behind Cloudflare; needs the owner's
  Cloudflare login.
- Forensic marks on media.oneplusevents.com-hosted galleries/videos (workflow-synced
  assets; touching them is a workflow change).
- Watermarking the Saif & Samra media (lands with PR #23; apply this script to its
  assets after that merge).

## Rollback

`git revert` this PR's merge commit. Originals are in git history
(`git show HEAD~1:assets/img/<file>`). Removing the CSS block restores iOS long-press.
