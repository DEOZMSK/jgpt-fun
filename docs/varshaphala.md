# Varshaphala in the owner workshop

Open **Varshaphala** beside the dasha controls to find the annual chart covering a local date and time. Entering a time selects a year. The positions and ascendant are always calculated at the return itself. The panel defaults to the birthplace. The optional alternate location is an explicit experiment. It changes the house calculation and local clock, while the geocentric return instant stays fixed for the same year.

Under **Position readings → Planet and house strength → Compare dates**, run the comparison, then **Compare annual charts**. The two windows and gap use the event clock. A chart is shown once per overlapping solar year with its applicable intervals, selected whole-sign houses, rulers and occupants. A return inside the comparison can be expanded to inspect the existing dasha timelines at the crossing. One selected site applies to the entire run. For different sites at different returns, use the single-date view separately at each site.

## Calculation profile

`varshaphala-lahiri-geocentric-whole-sign-v4` uses the return to the saved geocentric sidereal D1 Sun. The reference convention uses birth coordinates as described in [P. V. R. Narasimha Rao, Vedic Astrology, section 27.1, example 118](https://vedicastrologer.org/articles/vedic_astro_textbook.pdf#page=379). Changing the site is a sensitivity check outside that convention.

- Require a consistent v6 Lahiri chart, exact recorded time, the saved node mode and a matching Swiss engine version. Do not use the separate dasha Moon basis.
- Seed the nearest crossing from the signed angular error and a mean 365.25636-day estimate. Require a forward bracket within seven days on either side. Reject the opposite-sign discontinuity. Bisect on the UTC millisecond grid, converting each probe to TT via the existing Swiss time policy. Before 1972 the engine's civil input scale is UT1.
- Return the first grid point at or past the target with the preceding millisecond still below it. Independently solve the next crossing. A year includes its start and excludes the next return. A mean year, leap day adjustment or civil birthday never supplies a boundary.
- Compute the nine positions in TT and the ascendant in UT1. Use whole-sign houses from the return ascendant and classical rulers. Each annual chart has its own positions, separate from the natal D1. Use the complete angle internally. The displayed milliseconds describe numerical resolution only.
- The owner-only same-origin operation receives two UTC bounds, the target Sun, node mode and site coordinates. It accepts at most 216 days in 1900–2100 UTC and returns at most two charts. Original annual boundaries can extend into adjacent years. No profile name, question, full natal record or city string is required. Responses use private no-store. No persistent schema changes or client readings.

## Muntha and its ruler at the return

`muntha-natal-lagna-solar-returns-v1` derives one point for each verified solar year. The chart marks the point as **Mu** in either layout. The table lists its house. Expand **How Muntha was calculated** for the natal baseline and completed years. In a comparison the house links are the intersection of the question's selected house numbers with the ruler's annual house and the houses it rules. Each number is shown once.

- Advance the natal D1 ascendant by one whole sign per completed solar year, starting at zero at birth. For zero-based signs the result is `(natalSign + completed) % 12`. See [Rao §28.1](https://vedicastrologer.org/articles/vedic_astro_textbook.pdf#page=386). Keep the natal degree within that sign at entry as in [K. S. Charak's worked example](https://storage.yandexcloud.net/j108/library/l2nnkwz1/K.S._Charak_-_A_Textbook_of_Varshaphala.pdf#page=107). The display is fixed at the return. It does not interpolate a moving point between returns.
- Only number crossings already solved by the engine. For each endpoint, take the nearest integral count of sidereal years elapsed since birth and require a residual below one day over the supported interval. Zero must match birth exactly. Require consecutive counts. The search estimate cannot choose which side of a crossing an event belongs to. The existing half-open year interval does that.
- Count whole-sign houses from the annual ascendant. Find the sign's classical ruler in the annual positions, including its motion and the houses it rules. Scorpio uses Mars, Aquarius uses Saturn. A change of site can move both houses but keeps the point's sign and ruler for that crossing. The Muntha ruler is one candidate in a separate year-lord selection procedure. See [Rao §28.6, example 120](https://vedicastrologer.org/articles/vedic_astro_textbook.pdf#page=393).
- This view uses the validated saved chart in memory. No birth details or new fields are added to the annual request. The point, ruler and overlapping house links form one observation per year, with no votes or event predictions.

## Mudda Dasha

The owner workshop computes two levels under `mudda-lahiri-natal-moon-solar-arc-v1`. The method is experimental. It follows the solar-day definition in [P. V. R. Narasimha Rao §30.3, table 76](https://vedicastrologer.org/articles/vedic_astro_textbook.pdf#page=411) and the proportional subperiod scheme in [K. S. Charak, chapter V](https://storage.yandexcloud.net/j108/library/l2nnkwz1/K.S._Charak_-_A_Textbook_of_Varshaphala.pdf#page=29).

1. Take the **natal D1 Moon in Lahiri**. Divide its longitude by 40/3 degrees. The integer part is the zero-based nakshatra. Add the completed solar returns already verified for Muntha and reduce modulo nine, starting with Ketu. This choice is separate from the annual Moon convention and the natal engine's True Pushya dasha clock.
2. One solar day means one degree of geocentric sidereal solar motion. Major arcs equal the corresponding Vimshottari years times three. Each full parent starts its subperiods with its own ruler, using the Vimshottari order and proportions out of 120.
3. The fractional part of the natal mansion gives the elapsed share of the first full parent. Construct the complete subperiod grid before clipping at the return. The unused leading portion of that parent closes the cycle. This phase convention preserves 360 degrees and avoids restarting the first subperiod. Recompute the seed at the next return.
4. Find each crossing using the same Swiss Lahiri solver as the solar returns. A uniform time fraction only seeds the search. Every interval includes its start and excludes its end. Preserve the next return as the exact endpoint. Sub-millisecond intervals that collapse at grid resolution are omitted.
5. A single date shows the active pair at the chosen local time. In comparison mode, the two reference instants use noon on each opening date in the event zone when unambiguous. Expand the three clipped lists to inspect every change. The exact times in the year list belong to the annual periods, even when a window cuts them short. The annual houses of the rulers use the selected return coordinates. A repeated ruler is displayed once in the house notes.

The second owner-only POST carries the solar target, first ruler index, elapsed fraction and two or three UTC crossings. It sends no additional location, profile, question, age, birth instant or raw Moon longitude. The server checks the crossings against the ephemeris before solving at most 82 subperiods per year. The workshop binds the returned milliseconds to the exact input, engine and method and checks coverage and plausible solar motion. A failed request leaves the annual chart available without a substitute timeline.

### Reference discrepancy

In [Rao example 122](https://vedicastrologer.org/articles/vedic_astro_textbook.pdf#page=408), 21 years and the printed natal Moon at 29°28′ Sagittarius give Rahu with 42.66° remaining. Adding 42.66 ordinary days to the return lands on July 14, 1993, the listed date. The stated solar arc crosses on July 16 in India. Using the engine Moon yields 42.69528° and also July 16. July 24 falls in Jupiter in both readings. No date offset was applied. This discrepancy and the split-parent subperiod convention still require a matching external reference. Do not infer event certainty from agreement between related clocks.

## Patyayini Dasha

The research profile `patyayini-lahiri-return-interval-v1` derives two levels locally from each validated solar return. It adds no API, natal settings, saved fields or model input.

- Sort the annual longitudes modulo 30° for the seven classical planets and the ascendant. Lagna has its own period. Exclude nodes and retain the raw longitude of retrograde planets. Changing the return site changes Lagna and may change the entire ordering.
- Following [Rao §30.2](https://vedicastrologer.org/articles/vedic_astro_textbook.pdf#page=410), subtract each preceding position, starting at zero. Divide each difference by the largest position to get its share. Subdivide each major period with the same shares in cyclic order starting with that period's lord. There is no natal balance.
- A first position of zero has no time. Equal in-sign positions within floating-point noise (2 × machine epsilon × 360°) leave the order unresolved. Suppress that year's Patyayini and any combined summary that requires it. Keep the annual chart and Mudda. Round cumulative boundaries to milliseconds, skip empty intervals and assign each boundary to the incoming period.
- The primary clock scales elapsed UTC time between successive exact returns. This is a workshop convention. The separate reference clock uses Rao's fixed 365.2425 days from the same start. Check each snapshot against this reference. Stop at its end if it finishes first and always recalculate at the next return. Neither clock measures degrees of solar motion.
- Compare only the primary clock against Mudda. Require complete coverage of both scales, split at every boundary and measure elapsed time. Major, subperiod, exact pair and any common lord are overlapping categories. A lord shared across levels is insufficient for an exact match. A repeated lord within a pair counts once. Agreement measures neither likelihood nor independent evidence.

[Table 75](https://vedicastrologer.org/articles/vedic_astro_textbook.pdf#page=411) provides the rounded angles and period order. The test checks all eight durations at the printed precision and the Mercury period on July 24, 1993. The Sun subperiod is an independent arithmetic check of the stated rule. The Swiss calculation of example 122 reproduces the order and Mercury period with different input angles. No offset or rounding to the textbook was applied.

## Tajika aspects

The owner workshop derives `tajika-lahiri-return-mutual-orb-v1` from a validated annual chart in memory. The seven classical planets give 21 unordered pairs. Each return has its own aspects. Lagna and the nodes retain their dasha roles but have no substitute planet. Changing the return site can change house rulerships and Patyayini. It leaves the geocentric planetary aspects at the same return unchanged.

[Rao §28.2](https://vedicastrologer.org/articles/vedic_astro_textbook.pdf#page=387) uses whole-sign distance. The shorter distance in signs gives conjunction (0), neutral semi-sextile (1), sextile (2), square (3), trine (4), no aspect (5), or opposition (6). Conjunction and opposition are strongly tense, square mildly tense, trine strongly friendly and sextile mildly friendly in this convention. The label describes the aspect alone. Never round the angular distance to the nearest aspect.

- Deviation is the absolute difference between the two in-sign degrees. Sun, Moon, Mars, Mercury, Jupiter, Venus and Saturn have orbs of 15°, 12°, 8°, 7°, 9°, 7° and 9° respectively. Following [Rao §29.2.3](https://vedicastrologer.org/articles/vedic_astro_textbook.pdf#page=399), a mutual contact must be within both orbs, inclusive. We also display the arithmetic mean threshold from [Charak, chapter X](https://storage.yandexcloud.net/j108/library/l2nnkwz1/K.S._Charak_-_A_Textbook_of_Varshaphala.pdf#page=67) as a sensitivity check only. This does not implement all of Charak's yoga criteria.
- Multiply signed in-sign degree difference by signed longitudinal speed difference in the same order. Negative means approaching, positive separating. Exact angle takes precedence over equal rate. Tolerances are 1e-9 degrees and 1e-9 degrees per day. The direction describes motion at the return only. A station or a sign change may intervene. See the separate contact search below.
- For each half-open interval, inspect distinct pairs with one active lord from each dasha. Show changes at both clocks' boundaries, including non-matches. No double counting a shared lord or a reversed pair. Keep the neutral semi-sextile visibly separate. The full chart remains available when either clock is missing. This overlay does not score event dates or alter natal aspects, customer readings or stored data.

The tests include direct and retrograde examples, a sign seam, boundary orbs and all three synthetic returns. A second position one minute later checks the instantaneous direction with the same Swiss ephemeris. It cannot establish an eventual exact contact.

## Ithasala and Eesarpha

The v4 solar-return response retains `tajika-mutual-same-sign-arc-v1` to each annual chart. The owner-only request and storage are unchanged. See [Rao §§29.2.3–4](https://vedicastrologer.org/articles/vedic_astro_textbook.pdf#page=399) including the [station and retrograde examples](https://vedicastrologer.org/articles/vedic_astro_textbook.pdf#page=401). The workshop adopts a conservative operational test for the current motion arc.

- Start at the actual solar return. Within both individual orbs, follow conjunctions, sextiles, squares, trines and oppositions. This profile leaves the neutral 2/12 relationship, 6/8, mean-only pairs and anticipation across signs outside the named results.
- If the in-sign gap is shrinking, seek equality forward (Ithasala). For a widening gap, seek equality backward (Eesarpha). Use measured signed speeds including retrogression. Equality at the return is separate, as are equal rates with a nonzero gap. [Charak's separation rule](https://storage.yandexcloud.net/j108/library/l2nnkwz1/K.S._Charak_-_A_Textbook_of_Varshaphala.pdf#page=71) specifies a lead of at least one degree. Flag smaller return gaps in the separation results without casting a second vote.
- Re-evaluate geocentric Lahiri positions from Swiss TT at each UTC sample. Step six hours for at most 120 days in the selected direction. Bound each step at the first detected individual station, relative speed reversal or sign exit. Search for the angular crossing inside the remaining monotone segment using the original signs, unwrapped past Pisces. Bisect bracketed events to the first millisecond in the search direction. Report the stopping reason and time if no crossing occurs first. A near-coincident boundary within 1e-8 degrees, missing ephemeris or unresolved bracket never counts as a verified contact.
- The search interval and conservative stopping conditions are implementation choices. This is a numerical scan, with no guarantee against multiple unresolved speed reversals inside one step. Precision of the time label does not establish corresponding observational accuracy. The test suite checks all selected arcs in three annual charts at one-hour spacing with the same ephemeris, both sides of crossings, real station cases and synthetic boundaries.
- A verified annual pair keeps its contact instant at the return's time scale. In the date comparison, select pairs linking one active lord from each clock. Add the duration of a slice once if any pair qualifies. Moon and year-lord subsets may overlap. The intervals indicate which lords are active, not the time of the astronomical crossing or a predicted event. Lunar contacts remain available for inspection without changing the Varshesha rule or substituting any lord automatically.

## Nakta and Yamaya

The owner workshop uses `tajika-charak-mediator-orb-v1` for a research view of three classical planets.

- Test each unordered outer pair once per distinct third planet. The outer signs must be adjacent (2/12) or 6/8. An aspect between them outside its orb is insufficient. For each leg require a conjunction, sextile, square, trine or opposition within the **third planet's own orb**. The limits are inclusive. Nodes never participate.
- Use [Charak's traditional order](https://storage.yandexcloud.net/j108/library/l2nnkwz1/K.S._Charak_-_A_Textbook_of_Varshaphala.pdf#page=66) from Moon through Mercury, Venus, Sun, Mars and Jupiter to Saturn. The third body must rank faster than both for [Nakta](https://storage.yandexcloud.net/j108/library/l2nnkwz1/K.S._Charak_-_A_Textbook_of_Varshaphala.pdf#page=72) or slower than both for [Yamaya](https://storage.yandexcloud.net/j108/library/l2nnkwz1/K.S._Charak_-_A_Textbook_of_Varshaphala.pdf#page=74). Flag disagreements with absolute instantaneous speeds. Use signed measured speeds to trace the actual contacts.
- [Balabhadra's Nakta](https://www.wisdomlib.org/hinduism/book/hayanaratna-the-jewel-of-annual-astrology/d/doc1500907.html) and [Yamaya](https://www.wisdomlib.org/hinduism/book/hayanaratna-the-jewel-of-annual-astrology/d/doc1500908.html) illustrate an intermediate degree. The workshop also retains Charak's examples with both approaches or both separations. There is no universal intermediate-degree or double-application filter. The printed X-13 example places Saturn 41′ from the Mercury angle and 8°42′ from the Jupiter angle, both within 9°.
- v4 adds `contacts.mediation` with the method and a canonical array of extra traces. Only compute legs missing from the mutual-orb results. Every pair is traced at most once per year, with the same bounded ephemeris search. Missing, reordered or inconsistent traces fail validation. An explicit unavailable result leaves the pattern visible but unresolved. The original contact list, Saham and Varshesha calculations do not consume the extra traces.
- Distinguish a geometric candidate from two verified contacts, ordered around the solar return. Report past, future, mixed, simultaneous, exact-at-return or incomplete. This checks each leg separately, without claiming uninterrupted transfer across other intervening aspects. A station or ingress time must never be displayed as an exact contact. Retrograde motion remains visible. No automatic strength, combustion judgement or prediction is attached.
- The annual ascendant ruler must be an **endpoint** opposite the ruler of a selected house for the direct question link. Group all houses of that ruler. The mediator's own houses and background pairs remain visible separately.
- For a completed sequence, compare the opposite endpoints across Mudda and Patyayini at either level. Count a shared slice once. Track the subset with the mediator on either clock, excluding gaps and clipping each window to the return year. This comparison is a workshop convention. Do not sum overlapping patterns, treat the clock match as a further independent observation or use it to date an event.

## Varshesha and Panchavargiya Bala

The owner can expand the decision, all seven breakdowns and both annual timelines at a single instant or in a comparison. Since v2 the solar-return response includes a nullable pair of adjacent sunrise and sunset instants to each year. The calculation uses the existing Panchanga convention (Swiss Hindu rising, solar centre without refraction, UT1) at the return coordinates. Day starts at sunrise, night at sunset. A missing bracket or one longer than 24 hours leaves strength and the chart available without a year lord. The date being queried and the display time zone do not set the phase. No additional request or stored field is needed.

### Strength

`tajika-charak-hadda72-v1` follows [K. S. Charak, chapter VI](https://storage.yandexcloud.net/j108/library/l2nnkwz1/K.S._Charak_-_A_Textbook_of_Varshaphala.pdf#page=38) using [Rao table 72](https://vedicastrologer.org/articles/vedic_astro_textbook.pdf#page=390) for all five terms per sign. Use the first lower-inclusive interval containing the longitude. This also fixes the choice of Aquarius terms across editions.

- For each classical planet, use the return sign (30), Hadda (15), Tajika drekkana (10) and D9 (5). In each ten-degree column of the Tajika drekkana table, start Aries at Mars, Sun and Venus respectively and advance one weekday ruler per sign. The natal D3 stays unchanged.
- Multiply those maxima by 1 for own rulership, 3/4 for friendly, 1/2 for neutral and 1/4 for hostile. Compare the planet and the relevant ruler in the annual D1. Whole-sign houses 3/5/9/11 are friendly, 2/6/8/12 neutral and 1/4/7/10 hostile. This uses no planetary orb or natal friendship table.
- Add the shorter angular distance from deepest debilitation divided by nine (0–20). Divide the five-part sum by four. Keep floating-point precision until display. Each test value for Charak's example differs from table VI-10 by less than 0.003 on a 20-point scale. The calculation retains the full arc rather than rounding intermediate sexagesimal values.

### Selection

`varshesha-charak-signs-v1` uses [Charak, chapter VII](https://storage.yandexcloud.net/j108/library/l2nnkwz1/K.S._Charak_-_A_Textbook_of_Varshaphala.pdf#page=47), with explicit sign-level conventions. The five offices are the ruler of the annual Sun sign by day or Moon sign by night, natal ascendant ruler, Muntha ruler, annual ascendant ruler and the day/night Trirashi ruler for the annual ascendant ([Rao table 73](https://vedicastrologer.org/articles/vedic_astro_textbook.pdf#page=392)). A planet can hold multiple offices. Only officeholders compete.

1. Keep friendly and tense sign aspects to the annual ascendant. Choose the strongest eligible candidate. Within 1e-9 point use more offices to break the tie. Leave a partial tie unresolved if that fails. Use the Muntha ruler if there are no qualifying aspects, all candidates are below 5, or all five different officeholders have equal strength and aspect class.
2. Apply [the lunar exceptions](https://storage.yandexcloud.net/j108/library/l2nnkwz1/K.S._Charak_-_A_Textbook_of_Varshaphala.pdf#page=49). The Moon has to be strongest among the officeholders and either rise in Cancer or be Trirashi ruler at night in house 7. The latter is our whole-sign interpretation of full aspect. Otherwise pass to the next eligible planet. With only a restricted Moon or an unresolved lunar substitution, leave the choice open for separate contact analysis.
3. Also show [Rao's selection priority](https://vedicastrologer.org/articles/vedic_astro_textbook.pdf#page=392) over the **same** strengths. Start with friendly aspects, then tense aspects, then strength of at least 15, finally the day/night office. This comparison omits the lunar restriction and uses the same numerical tie rule. It tests another selection policy without duplicating the evidence. Example 120 reproduces the five offices and Mars in house 3, but the Charak-based strength of Mars is about 14.043 versus the printed 13.7. No offset or claim of full numerical equivalence.

For each solar year clip both timelines to the requested half-open intervals. Count the lord at either level once per clock. Intersect the matching segments and join touching spans for shared time, even if the other level changes. Incomplete coverage stays unavailable. Agreement describes elapsed time only. A house linked through occupancy, rulership and Muntha remains a single link.

## Annual sahams

`annual-sahams-rao74-lahiri-v1` derives six points inside the owner workshop from
the same annual Lahiri positions, ascendant and light at the chosen return site.
It requires no additional request. See [Rao §28.8 and table 74](https://vedicastrologer.org/articles/vedic_astro_textbook.pdf#page=394).

| Point | Workshop theme | A | B | Night |
| --- | --- | --- | --- | --- |
| Punya | General context | Moon | Sun | Reverse |
| Karma | Work | Mars | Mercury | Reverse |
| Rajya | Authority | Saturn | Sun | Reverse |
| Paradesa | Foreign travel | H9 | Ruler of H9 | Keep |
| Artha | Money | H2 | Ruler of H2 | Keep |
| Vivaha | Marriage | Venus | Saturn | Reverse |

1. Set C to the annual ascendant. Hn preserves its degree and advances n−1 signs.
   Use classical sign rulers. Without reliable light, show only the two fixed rows.
2. Swap A and B where indicated before testing the arc. Compute A − B + C,
   adding 30° when C falls outside the forward arc B → A. Reduce modulo 360°.
   We include endpoints and treat coincident endpoints as a zero-length arc.
   Derive the whole-sign house and ruler before rounding for display.
3. [Charak, chapter XI, item 30](https://storage.yandexcloud.net/j108/library/l2nnkwz1/K.S._Charak_-_A_Textbook_of_Varshaphala.pdf#page=85)
   retains the daytime order for Vivaha. Show this night variant separately.
   Only the main formula contributes to the ruler list. A different method
   or a small time change near a boundary can change the ruler.
4. Group by ruler within each solar year. Show the ruler's house, any verified
   contact with the annual ascendant ruler at the return and its periods in
   Mudda and Patyayini. Reuse the year-lord timeline when applicable. A contact
   time is relative to the return. Period overlap measures shared clock time.
   Neither dates a move or establishes an outcome.

[Example 121](https://vedicastrologer.org/articles/vedic_astro_textbook.pdf#page=396) gives Artha 212°30′
from the printed operands. The same example recomputed from birth data with
this profile gives about 212.42005°, a difference of −4.8 arcminutes.
We retain the calculated inputs without fitting the result. The day test also
reproduces Punya 15°16′ Leo using [Charak's printed positions](https://storage.yandexcloud.net/j108/library/l2nnkwz1/K.S._Charak_-_A_Textbook_of_Varshaphala.pdf#page=86).
These checks cover arithmetic and selected reference cases. They do not
establish agreement across schools or validate predictions.

## Evidence and limits

The test suite checks both synthetic relocation charts, a leap-day birth, a sub-second split, zero degrees, opposite phase, alternating nodes, site changes and malformed data. It compares TT roots with Swiss `solcross`, a second algorithm on the same ephemeris. In the textbook example the workshop gives 04:41:12.345 IST on 8 March 2000, about 8.7 seconds before the published 04:41:21. The starting solar longitudes also differ. No calibration offset was applied. Independent agreement to the second remains unverified.

The sign and house check in examples 118 and 120 matches the book. After 33 returns the Leo natal ascendant advances to Taurus, house 5 from annual Capricorn. Venus is in house 1. This check does not resolve the time difference above.

Intra-year Muntha progression, automatic lunar substitutions and automatic conclusions remain outside this profile.
