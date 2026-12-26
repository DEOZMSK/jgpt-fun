# Conditional Ashtottari Dasha in the owner workshop

Profile `ashtottari-rao39-rahu-pushya-v6-next-365.24219-v1` is a read-only research calculation. Select **Ashtottari Dasha** next to **Yogini Dasha** or inspect the [timing comparison](timing-comparison.md). A selection here never rewrites the saved dasha system, answers, birth data or settings. Older results need recalculation with v6. Missing or inconsistent inputs leave this system unavailable.

## Which charts qualify

Use [Rao, Vedic Astrology, chapter 17, §17.2.3, view 2](https://www.vedicastrologer.org/articles/vedic_astro_textbook.pdf#page=239) and the [conditional dasha table](https://www.vedicastrologer.org/articles/pp_cond_dasas.pdf#page=2). In the natal Lahiri D1 find the classical ruler of the rising sign and the sign it occupies. Count inclusively from that sign to Rahu, preserving the chart's mean or true node. Allow 1, 4, 5, 7, 9 or 10. Always exclude Rahu in the rising sign itself, even when the count would qualify. There is no Ketu substitution.

The separate daylight variant accepts daytime births with a waning Moon or night births with a waxing Moon. Determine daylight from the saved sunrise day and its intervening sunset, with sunset belonging to night. Use natal tithi indices 0–14 for waxing. Without adequate solar events this diagnostic is unavailable. It never overrides the Rahu test. Applying the system universally, taking the union of schools or requiring both conditions would yield different results.

## Period construction

- Use the v6 geometric Swiss True Pushya Moon for the birth balance and the saved D1 for eligibility. The workshop adopts 365.24219 days per year. These are project choices. Neither changes the existing Yogini or Vimshottari method.
- Use the eight contiguous longitude arcs in §17.2.1, table 39. Each row is start-inclusive and ends at the next row. Rahu continues across 0°. This profile follows the printed boundaries with no separate Abhijit insertion. In particular Saturn spans 40°. Do not divide the zodiac into eight equal arcs or restart the balance at each star.

| Lord | Start | Years |
| --- | ---: | ---: |
| Sun | 66°40′ | 6 |
| Moon | 120° | 15 |
| Mars | 160° | 8 |
| Mercury | 213°20′ | 17 |
| Saturn | 253°20′ | 10 |
| Jupiter | 293°20′ | 19 |
| Rahu | 333°20′ | 12 |
| Venus | 26°40′ | 21 |

Elapsed time is the fraction traversed across the entire arc multiplied by its duration. Round to milliseconds inside the original interval. Keep the whole first period, including the part before birth, so its children retain the correct phase. Walk the 108-year cycle until at least 120 years of coverage. Queries before birth or outside available coverage return unavailable.

Follow §17.2.2 for antardashas. The **next** lord starts, the parent's lord ends, and each share is its years divided by 108. Round cumulative endpoints from the parent start to avoid gaps. Applying the same order recursively to levels 3 and 4 is an experimental extension. At a boundary the new path owns the instant. A simultaneous change has one row. Repeated lords share one natal position. No counting these as independent confirmations.

## Reproduction

Run `lib/astrology-ashtottari.test.ts` and `lib/astrology-timing-comparison.test.ts` with the project's test command. For the two synthetic charts, Sydney is excluded at 12 from Saturn and Delhi qualifies at 10 from Jupiter. The daylight variant reverses both decisions. In Delhi, Jupiter/Venus covers both local noons on 2026-12-26 and 2027-06-26. Only the experimental levels distinguish them. The third level changes on 2027-05-21 at 02:31:29.366 UTC. The tests check millisecond ownership, not observational accuracy.

Independent comparison against a JHora configuration with matching node, Moon, year, arc and subdivision settings is still pending. This profile supplies no customer readings, scores, predictions or automatic scheduling.
