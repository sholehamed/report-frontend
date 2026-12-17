# RPT-38L — conditional formatting of expression results

Pair backend PR #186, head 8e0fa5e9ff4ea951e2e39ea75fad749d43bd7f24.
A definition can select a verified boolean result in its program, one of four
fixed semantic colors and the calculated cell or result row. The UI prevents
conflicting whole-row rules; changing the condition type or deleting it clears
dependent styles. Validate the canonical response and include formats in save
comparison and baseline validation. Apply the fixed palette only when an
authorized boolean result is true, in draft and saved previews. Cell tone wins
over row tone; false and NULL stay unchanged. No arbitrary CSS or client
formula evaluation. Old reports and feature defaults are unchanged.

Regression tests exercise invalid references/tones, response substitution,
draft editing and clearing, DOM true/false/null rendering, and the existing
actual Angular/HTTP/SQL lifecycle with formatting authored via the dropdowns.
CI pending; merge only after both exact-head paired PRs pass. Ordinary table
cells, visual layout widgets, and export format rendering are separate work.
