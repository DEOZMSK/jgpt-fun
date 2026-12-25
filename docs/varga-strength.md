# Divisional strength in the owner workshop

Method `varga-d1-maitri-own-exalted-v1` reads the selected group from one
saved calculation. It uses the seven classical planets. The input must come
from a single chart and profile. The routine validates each required division's
method, ascendant, nine distinct bodies and sign/longitude agreement. It
does not reconstruct missing divisions or verify the provenance of unrelated
files. A missing or invalid required chart is listed in `missing` and leaves
the entire group's `rows` empty. Other groups remain independently usable.

## Vimsopaka Bala

Use the [twenty-point scheme in BPHS, chapter 7](https://nithinpalal.com/granthalaya/horashastra/7).
The table selects one convention for the four groups, including D9 = 2.5
and D12 = 4.5 for Saptavarga. A dash excludes the division.

| Division | Shad | Sapta | Dasha | Shodasha |
| --- | ---: | ---: | ---: | ---: |
| D1 | 6 | 5 | 3 | 3.5 |
| D2 | 2 | 2 | 1.5 | 1 |
| D3 | 4 | 3 | 1.5 | 1 |
| D4 | — | — | — | 0.5 |
| D7 | — | 1 | 1.5 | 0.5 |
| D9 | 5 | 2.5 | 1.5 | 3 |
| D10 | — | — | 1.5 | 0.5 |
| D12 | 2 | 4.5 | 1.5 | 0.5 |
| D16 | — | — | 1.5 | 2 |
| D20, D24, D27, D40, D45 (each) | — | — | — | 0.5 |
| D30 | 1 | 2 | 1.5 | 1 |
| D60 | — | — | 5 | 4 |
| Total | 20 | 20 | 20 | 20 |

For each division, find the planet's sign and classical ruler. The [D1-only
friendship convention](https://vedicmystics.com/2020/06/06/vimsopaka-bala/)
uses `d1-seven-lords-maitri-v1` directed **from the planet to that ruler**.
The raw points are 20 for own, 18 for great friend, 15 for friend, 10 for
neutral, 7 for enemy and 5 for great enemy. Exaltation earns no extra points.
Sum the weight × raw points products, then divide by 20 once. The result
spans 5–20 in this convention. Each detail keeps the division, source
reference, sign, ruler, relationship, raw points and weight.

## Vaiseshikamsa

The second output is an unweighted count of divisions in an own or exalted
sign, following the [sign-based count](https://www.parasara.net/calculators/vimsopaka-bala).
A moolatrikona sign for these seven planets already belongs to this union.
Mercury in Virgo contributes one hit. Divisional degrees are symbolic and do
not replace natal degree-based moolatrikona tests. The laboratory's D2 and
D30 methods stay unchanged, without additional Hora exceptions.

This is a limited dignity count. The broader [BPHS chapter 6](https://nithinpalal.com/granthalaya/horashastra/6)
also discusses angular lords from arudha and factors that can cancel a yoga.
Those extensions, named ranks, and predictive judgments are outside this
method. Both summaries describe the same placements and should never act
as independent confirmations. No match to a particular JHora configuration
is implied. The function does not write to saved charts or call any service.
