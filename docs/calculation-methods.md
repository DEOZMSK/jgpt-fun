# Calculation baseline

The source manifest records hashes of all mathematical modules in the initial
2026-09-29 laboratory baseline. The control fixtures use synthetic birth details.

Preserved method identifier: `global-jyotish-geometric-dasha-v6`. This legacy
identifier is retained for result compatibility. Natal charts use Lahiri,
whole-sign houses and an explicit mean/true node selection. Dashas use a separate
geometric Swiss True Pushya Moon (mode 29), civil-as-UT with Swiss Delta T once.
Vimshottari uses 365.24219-day years; Yogini uses 365.25. Twenty named varga methods
and IANA/civil time handling are preserved. Full Jagannatha Hora parity is pending.

`lib/lab-baseline.test.ts` compares three synthetic birth calculations and a transit,
including alternating node settings in one process. Numeric tolerance is 1e-8 in
stored units; timestamps and methods match exactly. Node/ICU/tz metadata are
recorded but may differ across operating systems.

Record changes to mathematical methods with explicit versions and control tests.
Saved results keep their original version and are never silently replaced.

## Derived D1 checks in the owner workshop

`d1-seven-lords-maitri-v1` reads the complete natal `rashi-whole-sign-v1` chart.
It uses seven classical rulers from the existing sign dignity table. Paka Lagna
is the sign of the ascendant ruler. Parivartana requires two distinct rulers
occupying each other's signs. Emit one pair, with both occupied houses. A
longer dispositor cycle is not a pair. No classification or auspiciousness
is inferred. The directional Maitri table combines a natural score of −1, 0
or +1 with +1 for inclusive offsets 2, 3, 4, 10, 11, 12 and −1 otherwise.
The resulting five categories describe the relation only. They do not measure
aggregate strength. See P.V.R. Narasimha Rao, [tables 7–8](https://www.vedicastrologer.org/articles/vedic_astro_textbook.pdf#page=49),
[section 7.3.5](https://www.vedicastrologer.org/articles/vedic_astro_textbook.pdf#page=83)
and [the exchange example](https://www.vedicastrologer.org/articles/vedic_astro_textbook.pdf#page=143).

`owner-d1-topics-v17` is a bilingual rule-based selector. It maps work
to 10/AmK, home to 4, income to 2, partnership to 7/12/DK, education to 4/5
and self to 1/AK. It selects the associated bhava arudhas, exchanges involving
selected houses and directed links among distinct rulers. Arudha co-lords and
karaka ties keep their original conventions. Timing requires a separate check.
Nava Tara, Tara Bala, Chandra Bala, Ashtottari, Chara Dasha and Navamsha Dasha queries also prompt for event timing.
[Varshaphala](varshaphala.md) uses a separate Lahiri solar return for each overlapping year.
[Six annual sahams](varshaphala.md#annual-sahams) show the topic, formula, distance to a sign boundary and shared rulers in the owner view.
[Nakta and Yamaya](varshaphala.md#nakta-and-yamaya) separate the geometry of a third planet from exact contact times and a link to the annual ascendant ruler.
The owner can inspect Muntha and its classical ruler at each return under
`muntha-natal-lagna-solar-returns-v1`. This is one annual reference.
[Annual Mudda Dasha](varshaphala.md#mudda-dasha) uses the natal D1 Moon
in Lahiri for the opening balance and actual solar motion for the clock.
[Patyayini Dasha](varshaphala.md#patyayini-dasha) partitions the return year by
annual in-sign degree gaps and offers a fixed-year reference. The owner can compare
major and subperiods across both clocks without counting them as independent evidence.
[Tajika aspects](varshaphala.md#tajika-aspects) compare annual planetary pairs at the
return with the active lords of both annual dashas at the event time.
[Ithasala and Eesarpha](varshaphala.md#ithasala-and-eesarpha) check each eligible pair
against the ephemeris and expose interruptions and lunar cases to the owner.
[Varshesha](varshaphala.md#varshesha-and-panchavargiya-bala) adds the annual
five-part strengths, day/night offices and year ruler coverage in both clocks.
The natal Vimshottari and Yogini settings are unchanged.
Editing the workshop question stays local. A submitted owner chat question
uses the same topic rules as the workshop. Fresh owner comparisons use this
selection too. A comparison of an archived answer reads its original inputs.
Ordinary accounts retain their existing tool selection. Both chat paths now
screen recognized unsupported methods, unresolved times, overly broad explicit
requests and missing period or event coverage before reserving an attempt.
For example, Navamsha is D9, while a request for Navamsha Dasha stops for
clarification. A customer follow-up cannot inherit an owner selection.

The server selects D1 and up to four divisions. Work uses D10, housing D4,
money D2, relationships D9, education D24 and children D7. Explicit divisions
take priority. A time-specific topic can add current Vimshottari, Yogini
and one geocentric transit snapshot. Explicit timing tools take priority.
A single snapshot cannot represent a requested interval. Recognized unsupported
methods, ambiguous dates, missing coverage and oversized selections return
clarification before quota reservation and inference. English and Russian
rules are finite and can miss paraphrases.

Requests naming two different calendar windows or conflicting UTC offsets
and time zones require clarification. In a combined instant snapshot both
period systems use the transit engine's whole-second UTC instant. A
period-only query preserves millisecond precision. The original request time
remains in the receipt. Previously saved snapshots are never recalculated.

The provider sees the original question, existing conversation context and
selected evidence. No model call plans the tools. New private owner receipts
bind the selection and its method versions to the source snapshot. The owner
can distinguish supplied tables from individually cited rows. Supplementary
D1 rulers, arudhas and karakas stay in that private audit, outside the provider
payload and citation list. Ties are left unresolved. Historical answers retain
their original format and checksum.

### Related sources in owner readings

New owner selections record `owner-source-groups-v1` in the bound snapshot.
Each supplied row keeps its citation ID. A second, local-to-the-request label
groups divisions of one natal body, both ends of the node axis, or the
period paths at one instant derived from the birth Moon. Transit positions
are separate from natal positions. In the annual event table the body or axis,
UTC instant and event type must all match. Different labels do not establish
independence. There is no vote total, confidence score or ranking.

The owner can trace related citations back to the original claim numbers
and rows. The private view groups house rulerships and assigned karakas by
D1 body. It compares own signs, exaltations and falls across the selected
divisions using the existing seven-planet sign rules. One row can have two
attributes. An own or exalted placement alongside a fall is mixed, regardless
of how often one side recurs. Other signs, unassigned roles and missing
levels do not count against a reading. Period lords are compared only across
matching levels at the same instant. Differences describe the clocks and
do not predict contrary events.

Only the group labels accompany the original facts in the model input.
The owner chat screens explicit claims of independent corroboration in
English and Russian. This limited wording check cannot validate a free-text
interpretation. Earlier receipts carry no inferred grouping.

For a verified owner receipt with group labels, the review compares references
per claim. For a mixed body, a cited side can have a counterpoint in the same
claim, elsewhere in the response or nowhere. An unused contrast is separate.
Neutral signs provide no directional evidence. The review lists selected
topic charts without a direct citation and flags a timing selection without
any dated reference. Four distinct references cannot cover four subject
charts plus timing. The review never demands extra references, changes a
saved answer or triggers another request.

In the owner lab, free review of the two synthetic relocation cases first
rechecks saved evidence and chart-specific aliases. It then pairs conclusions
by group, compares the referenced labels without regard to order, and finds
shared eight-word runs or equal shorter passages outside the question.
Only the first match per passage is displayed. Matching or different wording
does not establish whether the interpretation follows from the calculation.
The lab has its own fixed instant and protocol, separate from the two local
midnight controls in the owner chat tests.

The [owner strength profile](workshop-strength.md) explains the six planetary
components, house strengths, aspects, temporal limits, related divisional
measures and the handling of overlapping evidence.

The [owner timing comparison](timing-comparison.md) applies those roles to two
30-day windows and the intervening dates. [Ashtottari](ashtottari.md) adds
a conditional third planetary timeline. [Chara Dasha](chara-dasha.md) uses two
levels of D1 signs and a separate co-lord algorithm. [Navamsha Dasha](navamsha-dasha.md)
uses two levels of D9 signs with seven classical rulers. Each timeline is distinct
from the underlying chart and natal chara karaka ranks.
