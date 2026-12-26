# Two relocation windows in the owner workshop

The profile `two-30-day-windows-six-months-v1` is read-only. Select a saved chart, then **Position readings → Planet and house strength → Compare dates**. The control starts on today's UTC date and accepts a different first date and an explicit IANA event zone. It does not parse a local date from a question or assume the birthplace is the destination.

## Coverage

- The first interval covers 30 local dates. The second starts six calendar months after the first start, clamped to the last day of the target month when needed. The gap is independently inspectable. Local ranges use midnight-inclusive, next-midnight-exclusive bounds. The interface shows the last included date. Reject missing, ambiguous and skipped boundary midnights. The time zone affects displayed dates and boundaries, not geocentric positions. This is not a local electional chart.
- The existing owner endpoint supplies complete UTC annual timelines for one or two consecutive years. Only the year, node mode and constant UTC zone are needed. Validate the matching settings, event sequence, year bounds and continuity across the seam. A failed year invalidates the comparison. No defaulting to the first year and no top-N truncation.
- Each range shows the nine initial signs and motion directions. Each ingress or station has the annual source reference, UTC instant, sign, house from natal D1 Lagna and house from the natal Moon. Preserve retrograde re-entry. The engine's event types are sign changes and stations, not all exact-degree aspects. Node modes belong to each saved chart. Paired node events must not be counted as independent evidence.
- Walk the saved Vimshottari and Yogini timelines independently. Use the existing dasha conventions, original period references and all four nested levels. An absent, inconsistent or insufficient timeline gives an unavailable system, never a zero-change result or a substituted system. A segment starts on the first instant of a new path. Simultaneous changes share one row. Counts per level measure changes in period identity, including resets on a parent boundary. They are not additive. A clipped continuation on the next window is not a change. At an exact split the transition belongs to the right side.
- `owner-d1-topics-v3` retains v2 house and ruler selection. The local selector also recognizes collective arudha and karaka requests and labels three pending systems. One event can match a selected house, its ruler, an unambiguous chara karaka or a named planet. Keep it once with all explanations. The optional filter only changes the display. This is an inspection aid, not a best-date score.

## Regression anchors

Use the synthetic Sydney (mean nodes) and Delhi (true nodes) charts in `lib/astrology-timing-comparison.test.ts`. Use 2026-12-26 in Etc/UTC. The first range ends before 2027-01-25, the second starts 2027-06-26 and ends before 2027-07-26. Retain the dates in between.

| Chart | First events | Gap events | Later events | Yogini second-level changes, first / gap / later |
| --- | ---: | ---: | ---: | --- |
| Sydney | 18 | 93 | 19 | 1 / 1 / 0 |
| Delhi | 28 | 137 | 27 | 1 / 1 / 1 |

The same July Mars ingress reaches house 9 and house 10 respectively. Event counts depend on node mode. They cannot rank options or people. The tests also cover simultaneous changes, daylight-saving boundaries, a missing zone, mixed annual results and cancellation.

## Status

The owner can review bhava and graha arudhas and the eight chara karakas. Ashtottari, Chara Dasha and Navamsha Dasha are pending distinct method profiles. A D9 chart is not a Navamsha Dasha timeline. Do not treat chara karakas as a Chara Dasha calculation. Each new system needs a convention, applicability rule, independent reference examples, boundary tests and an explicit unavailable state.

No owner question, new timing report or synthetic result is written to customer chat or storage. Existing chart versions and archived answers are unchanged. Model use requires separate evidence validation.
