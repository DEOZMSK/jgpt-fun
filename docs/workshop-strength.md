# Owner workshop strength profile

The Position readings panel derives `workshop-six-strengths-v1` from the **same saved chart** as the rest of the workshop. It never mutates v6, recalculates the birth instant, fetches a reading, calls a model, alters an archived answer or writes question text to storage. Changing the visible divisional chart does not move the natal reference. A mismatched physical D1 blocks the report. Incompatible divisions cannot contribute. All scores use unrounded coordinates. Rounding to two decimals only occurs for display.

This is a named research profile. A match with a particular JHora build, personal configuration or other school has not been established. No predictive or probabilistic interpretation is attached to a score.

## Selection

`owner-d1-topics-v2` extends the topic filters with explicit house numbers, seven named planets, direct strength requests and their Russian equivalents. House topics select their classical rulers and unambiguously assigned classical karakas. A tied karaka is shown as unresolved. The same planet selected through several routes is displayed once. An empty query opens the full collection. Unsupported text does not mean that a requested combination is absent. Date handling remains separate.

A user studying work and relocation can open the relevant houses, inspect their rulers and distinguish a full planetary aspect from a small signed partial aspect. The source chart and the method define the evidence. The owner must review method disagreements before relying on the results.

## Seven planets

One rupa is 60 virupas. Each total requires all six components and is unavailable if any component is missing. The units do not represent independent predictions. In particular, the solar and lunar motion rules reuse temporal terms, as prescribed by this convention.

- [Sthana and Naisargika](sthana-bala.md) contribute separately. Sthana includes all five subcomponents. The grouped [Vimsopaka and Vaiseshikamsa](varga-strength.md) display is separate from both. Its group selection never affects the totals.
- [Drik](drik-bala.md) uses directed angular strengths. Keep the signed result. The full sign aspects use a separate discrete method and are never added. The selected Jupiter profile uses 60 minus degrees in the fourth and eighth 30° bands. Some [other readings of verse 26.12](https://vedicpupil.in/library/books/brihat-parashara-hora-shastra/chapter-26) subtract twice those degrees. Do not mix the curves.
- `dig-lahiri-usno-meridian-v1` takes the smaller arc from the weakest direction divided by three. The weakest points are the IC for Sun/Mars, MC for Moon/Venus, descendant for Mercury/Jupiter and ascendant for Saturn. MC is an approximation using [USNO apparent sidereal time](https://aa.usno.navy.mil/faq/GAST) from saved UT1 and TT, east longitude, obliquity and saved Lahiri ayanamsha. Compare with the actual Swiss MC independently. No change to house assignments.
- `kala-mean-noon-raman-hora-khanda-v1` uses the temporal rules below.
- `cheshta-jpl-mean-kendra-v1` uses Ayana for Sun and Paksha for Moon. For the other five use the short arc between the fast apex and the circular midpoint of mean and actual longitudes divided by three. See [Raman, articles 99–107](https://astrojyotish.info/pdf/graha-bhava-balas.pdf#page=80). In place of historical printed mean-motion tables we use approximate mean longitudes L from [JPL table 1](https://ssd.jpl.nasa.gov/planets/approx_pos.html), TT centuries and the mean Lahiri offset at J2000 from Swiss. Only the mean proxies use this fixed frame. For Mars, Jupiter and Saturn the apex is the mean Sun, approximated by the Earth-Moon barycenter plus 180°. For Mercury and Venus swap the mean and apex roles. This approximation does not alter any Swiss placement. No extrapolation outside 1800–2050.

[Baladi](https://vedic.astra-house.com/techniques/baladi-avastha/) uses five half-open 6° bands in natal D1, reversed in even signs, method `baladi-six-degree-v1`. [Ishta and Kashta](https://astrojyotish.info/pdf/graha-bhava-balas.pdf#page=108) use the geometric means of Uccha and Cheshta and of their complements to 60 respectively. These diagnostics have no weight in the six-part sum.

## Temporal terms

Follow the stated variant of [BPHS chapter 27](https://vedicpupil.in/library/books/brihat-parashara-hora-shastra/chapter-27). Use the saved solar-day interval from Hindu sunrise up to, but excluding, the next sunrise, with one intervening sunset. A missing or irregular pair does not produce a total. Use UT1 boundaries, never the current offset or browser timezone.

| Term | Rule |
| --- | --- |
| Nata / Unnata | Local mean solar hours from noon times five in absolute value for Moon, Mars and Saturn. Mercury 60, others the complement to 60. |
| Paksha | Undoubled smaller Sun–Moon angle divided by three for Moon, Mercury, Venus and Jupiter, complement for the rest. |
| Tribhaga | Divide day and night separately into thirds. Day lords Mercury, Sun, Saturn. Night lords Moon, Venus, Mars. Jupiter always 60. |
| Abda / Masa / Vara | [Raman's abbreviated epoch](https://astrojyotish.info/pdf/graha-bhava-balas.pdf#page=50) of Wednesday, 2 May 1827. Weekday of the onset of the current 360-day and 30-day blocks and weekday of the sunrise date. Award 15, 30, 45 respectively. |
| Hora | 24 equal parts between successive sunrises. Start with the weekday lord and advance through Saturn, Jupiter, Mars, Sun, Venus, Mercury, Moon. Award 60. |
| Ayana | Fold tropical longitude to the quadrant, interpolate increments of 45, 33 and 12 across successive 30° segments. Add the result to 90 or subtract it, then divide by three. Mercury always adds. Moon and Saturn add in the southern half, others in the northern half. No doubling. |
| Yuddha | If two non-luminary classical planets lie within 1° inclusive, their winner cannot be verified from this record. Withhold their temporal and overall totals and dependent house totals. Never infer the winner from rounded longitudes. |

## Houses

`bhava-whole-sign-lagna-degree-v1` uses the house ruler's six-part total plus directional strength and the signed degree contributions toward the reference point. We project the exact rising degree into each whole sign, a product convention distinct from Sripati cusps. Use [Raman's four groups and house weights](https://astrojyotish.info/pdf/graha-bhava-balas.pdf#page=101). The weak house is 1 for Scorpio, 4 for Aries, Taurus, Leo and 255°–285° excluding the upper bound, 10 for Cancer, Pisces and late Capricorn, and 7 otherwise. Multiply the shorter distance in houses from the weak house by 10. Jupiter and Mercury contribute full positive strength. Other contributions use signed quarters.

Unreduced SAV is the sum of seven BAV entries for that sign. It contributes no extra term to Bhava Bala. Rashi aspects count each qualifying source sign once including unoccupied signs. Full planetary aspects list only actual sources. These are separate observations and are never added as votes.

## Review protocol

Reproduce the same work question for the synthetic Sydney and Delhi profiles in the tests. House 10 receives no full graha aspect in Sydney and Saturn's seventh in Delhi. Their unreduced SAV values are 25 and 32. Check all terms, including unavailable labels, before drawing any comparison. A live interpretation would require a separate quality review. Do not change public answers or price rules as a side effect.
