# Varshaphala in the owner workshop

Open **Varshaphala** beside the dasha controls to find the annual chart covering a local date and time. Entering a time selects a year. The positions and ascendant are always calculated at the return itself. The panel defaults to the birthplace. The optional alternate location is an explicit experiment. It changes the house calculation and local clock, while the geocentric return instant stays fixed for the same year.

Under **Position readings → Planet and house strength → Compare dates**, run the comparison, then **Compare annual charts**. The two windows and gap use the event clock. A chart is shown once per overlapping solar year with its applicable intervals, selected whole-sign houses, rulers and occupants. A return inside the comparison can be expanded to inspect the existing dasha timelines at the crossing. One selected site applies to the entire run. For different sites at different returns, use the single-date view separately at each site.

## Calculation profile

`varshaphala-lahiri-geocentric-whole-sign-v1` uses the return to the saved geocentric sidereal D1 Sun. The reference convention uses birth coordinates as described in [P. V. R. Narasimha Rao, Vedic Astrology, section 27.1, example 118](https://vedicastrologer.org/articles/vedic_astro_textbook.pdf#page=379). Changing the site is a sensitivity check outside that convention.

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

## Evidence and limits

The test suite checks both synthetic relocation charts, a leap-day birth, a sub-second split, zero degrees, opposite phase, alternating nodes, site changes and malformed data. It compares TT roots with Swiss `solcross`, a second algorithm on the same ephemeris. In the textbook example the workshop gives 04:41:12.345 IST on 8 March 2000, about 8.7 seconds before the published 04:41:21. The starting solar longitudes also differ. No calibration offset was applied. Independent agreement to the second remains unverified.

The sign and house check in examples 118 and 120 matches the book. After 33 returns the Leo natal ascendant advances to Taurus, house 5 from annual Capricorn. Venus is in house 1. This check does not resolve the time difference above.

Intra-year progression, Mudda Dasha, Tajika-specific aspects, year-lord selection and automatic conclusions remain outside this profile.
