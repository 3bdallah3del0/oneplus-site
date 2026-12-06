#!/usr/bin/env python3
"""
Lightweight SEO/structure gate for ONE+ Events site PRs.

Checks only the .html files CHANGED in this PR (vs. the base branch), not the
whole repo -- so it gates new/modified pages without failing on pre-existing
issues elsewhere in the site. Exits non-zero (fails the GitHub Actions job)
on any hard-fail check.

Usage: python3 pr_seo_check.py <base-ref> <head-ref>
"""
import subprocess
import sys
import re

def changed_html_files(base_ref, head_ref):
    out = subprocess.run(
        ["git", "diff", "--name-only", "--diff-filter=ACM", f"{base_ref}...{head_ref}"],
        capture_output=True, text=True, check=True,
    ).stdout
    return [f for f in out.splitlines() if f.endswith(".html")]

def check_file(path):
    errors = []
    warnings = []
    try:
        with open(path, encoding="utf-8") as f:
            html = f.read()
    except FileNotFoundError:
        return errors, warnings  # file was deleted in this PR, nothing to check

    # Pages that are intentionally de-indexed (redirect stubs) are exempt from
    # most checks -- that IS their correct state.
    is_noindex = bool(re.search(r'name="robots"[^>]*content="[^"]*noindex', html))

    if "<title>" not in html or re.search(r"<title>\s*</title>", html):
        errors.append("missing or empty <title>")

    if not is_noindex:
        m = re.search(r'<meta name="description" content="([^"]*)"', html)
        if not m:
            errors.append('missing <meta name="description">')
        elif len(m.group(1).strip()) < 20:
            warnings.append("meta description looks too short (<20 chars)")

        if '<link rel="canonical"' not in html:
            errors.append('missing <link rel="canonical">')

    # lang/dir consistency
    lang_m = re.search(r'<html lang="(ar|en)"\s+dir="(rtl|ltr)"', html)
    if lang_m:
        lang, direction = lang_m.groups()
        expected = "rtl" if lang == "ar" else "ltr"
        if direction != expected:
            errors.append(f"lang=\"{lang}\" but dir=\"{direction}\" (expected {expected})")
    else:
        warnings.append('could not find a <html lang="ar|en" dir="rtl|ltr"> tag to check')

    return errors, warnings

def main():
    if len(sys.argv) != 3:
        print("usage: pr_seo_check.py <base-ref> <head-ref>", file=sys.stderr)
        sys.exit(2)
    base_ref, head_ref = sys.argv[1], sys.argv[2]

    files = changed_html_files(base_ref, head_ref)
    if not files:
        print("No changed .html files in this PR -- nothing to check.")
        return

    had_error = False
    for path in files:
        errors, warnings = check_file(path)
        if errors or warnings:
            print(f"\n{path}:")
        for e in errors:
            print(f"  FAIL: {e}")
            had_error = True
        for w in warnings:
            print(f"  WARN: {w}")
        if not errors and not warnings:
            print(f"{path}: OK")

    if had_error:
        print("\nSEO/structure check FAILED.")
        sys.exit(1)
    print("\nSEO/structure check passed.")

if __name__ == "__main__":
    main()
