# Two relocation windows in the owner workshop

The profile `two-30-day-windows-six-months-v4` is read-only. Select a saved chart, then **Position readings → Planet and house strength → Compare dates**. The control starts on today's date in the event zone (initially Etc/UTC). Choose a city or enter the IANA zone directly. Editing a date pins it across zone changes. It does not parse a local date from a question or assume the birthplace is the destination.

## Coverage

For Nakta and Yamaya, the owner summary counts each exact contact by pair
within one solar return and lists shared contacts. It separates incomplete
patterns from those with both contacts. A complete pattern is linked to the
question only when the annual ascendant ruler is one endpoint and the other
rules a selected house. Other complete patterns remain background. Reusing
a contact in another pattern adds no new contact.

- The first interval covers 30 local dates. The second starts six calendar months after the first start, clamped to the last day of the target month when needed. The gap is independently inspectable. Local ranges use midnight-inclusive, next-midnight-exclusive bounds. The interface shows the last included date. Reject missing, ambiguous and skipped boundary midnights. The time zone affects displayed dates and boundaries, not geocentric positions. This is not a local electional chart.
- The existing owner endpoint supplies complete UTC annual timelines for one or two consecutive years. Only the year, node mode and constant UTC zone are needed for each annual request. Validate the matching settings, event sequence, year bounds and continuity across the seam. A failed year invalidates the comparison. No defaulting to the first year and no top-N truncation.
- Each range shows the nine initial signs and motion directions. Each ingress or station has the annual source reference, UTC instant, sign, house from natal D1 Lagna and house from the natal Moon. Preserve retrograde re-entry. The engine's event types are sign changes and stations, not all exact-degree aspects. Node modes belong to each saved chart. Paired node events must not be counted as independent evidence.
- Walk the saved Vimshottari and Yogini timelines independently. Use the existing dasha conventions, original period references and all four nested levels. An absent, inconsistent or insufficient timeline gives an unavailable system, never a zero-change result or a substituted system. A segment starts on the first instant of a new path. Simultaneous changes share one row. Counts per level measure changes in period identity, including resets on a parent boundary. They are not additive. A clipped continuation on the next window is not a change. At an exact split the transition belongs to the right side.
- [Conditional Ashtottari](ashtottari.md) adds a third timeline only after the natal Rahu check. The owner sees the decision even on excluded charts. The event clock, lunar rows and period table use the same intervals. A repeated period lord is shown once with all its levels, natal house and links to the question.
- [Chara Dasha](chara-dasha.md) is a separate two-level sign timeline. Original periods, local moments and transit rows refer to the same boundaries. Each distinct sign links to the selected D1 houses, arudhas and karakas directly and by rashi drishti.
- [Navamsha Dasha](navamsha-dasha.md) uses two levels of D9 signs with selected D9 houses, arudhas and D1 roles located in D9. A shared Chara and Navamsha boundary is a single instant.
- [Varshaphala](varshaphala.md) can be calculated on demand for the same interval. The return site is independent of the event clock. The event clock still determines local comparison windows. Mudda and [Patyayini](varshaphala.md#patyayini-dasha) periods use the event time zone here. Compare the two local noons, then expand each window or gap for every change. The agreement summary uses elapsed milliseconds across full windows including DST and splits at returns. Each listed match shows Patyayini first. Open a single chart to check an exact departure time.
- [Tajika aspects](varshaphala.md#tajika-aspects) stay fixed within each solar year. The owner can trace which annual links join the active Patyayini and Mudda lords at each instant and throughout all three windows.
- [Varshesha](varshaphala.md#varshesha-and-panchavargiya-bala) uses the return site's day or night. The owner can check the primary and alternative choices and inspect the primary lord's actual intervals in Mudda, Patyayini and both together.
- [Ithasala and Eesarpha](varshaphala.md#ithasala-and-eesarpha) check exact angles before a boundary or reversal. The panel keeps angular contact times separate from the duration of the active annual period pairs.
- `owner-d1-topics-v17` retains v2 house and ruler selection. The local selector also recognizes collective arudha and karaka requests, lunar timing terms, Ashtottari, Chara Dasha, Navamsha Dasha, solar returns, Muntha, its ruler, Mudda Dasha, Patyayini Dasha, Tajika aspects, Ithasala, Eesarpha, Nakta, Yamaya, Varshesha and Panchavargiya Bala. One event can match a selected house, its ruler, an unambiguous chara karaka or a named planet. Keep it once with all explanations. The optional filter only changes the display. This is an inspection aid, not a best-date score.
- [Mediated pairs](varshaphala.md#nakta-and-yamaya) use the same two clocks only for complete contact sequences. An interval with all three bodies active belongs to the outer pair's total. Compare patterns individually, since shared contacts can produce overlapping intervals.
- Named sahams and references to travel abroad prompt a solar-return check. The [saham view](varshaphala.md#annual-sahams) highlights question themes. A local move alone does not imply foreign travel. This is keyword selection confined to the workshop.

## Local moments and lunar rules

Use the departure zone for leaving and the arrival zone for arriving. These are different events. Re-run the comparison when changing zone. Each card initially shows noon on its first day as an example. Change either clock independently, without another calculation request. A gap in the local clock has no result. A repeated time shows both UTC instants with their offsets and periods. Dates are civil dates, not sunrise days. City search uses the existing private places endpoint. The geographic label sets the zone only. These geocentric rules require no coordinates, sunrise, local ascendant or topocentric parallax.

- `lahiri-geocentric-lunar-track-v1` requests only the outer UTC bounds through the owner-only calculation route, operation `lunar-track`. Maximum 216 elapsed days within 1900–2100 UTC. For each six-hour bracket evaluate Swiss Lahiri positions in TT, then bisect changes of the Moon's 27 equal sectors and of Sun–Moon elongation halves on the UTC millisecond grid. Waxing starts at 0° inclusive, waning at 180° inclusive. Solver resolution is not an accuracy guarantee.
- Combine with the original Moon sign ingresses. Only at 0°, 120° and 240° do the two grids share a physical boundary. Require agreement within 200 ms and retain the annual ingress timestamp. Split on every other nakshatra, sign and paksha boundary and on the two window edges. A missing or contradictory lunar track disables only this addition. No natal data is sent to obtain the lunar track.
- `nava-tara-inclusive-27-v1` counts 1–27 forward from the unrounded **D1 Lahiri Moon**, including the birth star. This is independent of the geometric True Pushya dasha basis. Subtract one, divide by nine and take the quotient plus one as the cycle and the remainder plus one as the Tara. The table is the same relation as Tara Bala. `tara-bala-24689-v1` selects rows 2, 4, 6, 8, 9 in each cycle. No remedies, pada exceptions or overrides by cycle. See [Tara Bala conventions](https://navapanchangam.com/learn/muhurtha_rules/tara-bala-nine-taras) and [B. V. Raman on the cycle variants](https://ved.bz/_jyotish/books/muhurtha.html).
- `chandra-bala-six-v1` uses the transit sign in positions 1, 3, 6, 7, 10, 11 from the natal Moon, counting inclusively. `chandra-bala-paksha-259-4812-v1` separately marks positions 2, 5, 9 when waxing and 4, 8, 12 when waning. Keep the eighth out of the base set even where the phase variant includes it. See [the six-sign rule](https://navapanchangam.com/learn/muhurtha_rules/chandra-bala) and [the paksha extension](https://www.mypanchang.com/newsite/interpret.php).

The two durations are disjoint elapsed times in a window when Tara Bala coincides with either the base rule or only the extension. They do not count independent indicators, rank outcomes or imply a recommendation. The event list gives the lunar context at a transit or dasha start. A lunar row can span multiple dasha changes. Its opening path is a snapshot. Use the clock or the original period timeline for changes inside it.

## Regression anchors

Use the synthetic Sydney (mean nodes) and Delhi (true nodes) charts in `lib/astrology-timing-comparison.test.ts`. Use 2026-12-26 in Etc/UTC. The first range ends before 2027-01-25, the second starts 2027-06-26 and ends before 2027-07-26. Retain the dates in between.

| Chart | First events | Gap events | Later events | Yogini second-level changes, first / gap / later |
| --- | ---: | ---: | ---: | --- |
| Sydney | 18 | 93 | 19 | 1 / 1 / 0 |
| Delhi | 28 | 137 | 27 | 1 / 1 / 1 |

The same July Mars ingress reaches house 9 and house 10 respectively. Event counts depend on node mode. They cannot rank options or people. The tests also cover simultaneous changes, daylight-saving boundaries, a missing zone, mixed annual results and cancellation.

The original UTC range contains 209 star changes and 14 phase changes. The merged lunar rows number 42, 210 and 43 after clipping. The two synthetic local runs use Sydney and Delhi as example event locations only. On June 26, 2027 the Moon enters Pisces at about 07:22:30 UTC, 17:22:30 in Sydney and 12:52:30 in Delhi. Purva Bhadrapada persists across the ingress. Both examples lose the phase-only extension at that instant. Cross-checks use another solver with the same ephemeris. Independent professional verification is pending.

## Status

The owner can review bhava and graha arudhas and the eight chara karakas. The question selector distinguishes a request for D9 from one for Navamsha Dasha and a request for chara karakas from one for Chara Dasha. Each new system needs a convention, applicability rule, independent reference examples, boundary tests and an explicit unavailable state.

No owner question, new timing report or synthetic result is written to customer chat or storage. Existing chart versions and archived answers are unchanged. Model use requires separate evidence validation.
