# Positional and natural strength

The owner workshop derives two separate quantities from one saved chart set.
It leaves the stored v6 results and engine settings unchanged. Units are
virupas (60 per rupa). The code keeps full precision until display.

## Sthana Bala · `sthana-bphs-d1-maitri-v1`

This method sums five components for each of the seven classical planets.

| Component | Rule |
| --- | --- |
| Uccha | Shorter D1 arc from deep debilitation, divided by three. In Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn order the reference longitudes are 190°, 213°, 118°, 345°, 275°, 177° and 20°. |
| Saptavargaja | Sum the seven contributions in D1, D2, D3, D7, D9, D12 and D30. Use 45 for natal moolatrikona, otherwise 30 for ownership, then 20, 15, 10, 4, 2 in descending order from great friend to great enemy. |
| Ojayugma | Award 15 independently in D1 and D9 for an even-numbered sign of the Moon or Venus, or an odd-numbered sign of the other planets. Aries counts as one. |
| Kendradi | Count whole signs from the D1 ascendant. Award 60 for houses 1, 4, 7, 10, 30 for 2, 5, 8, 11 and 15 for 3, 6, 9, 12. |
| Drekkana | Award 15 if the D1 degree lies in [0°, 10°) for Sun, Mars, Jupiter, [10°, 20°) for Moon, Venus, or [20°, 30°) for Mercury, Saturn. Otherwise award zero. |

The seven-division step reuses [varga strength](varga-strength.md) for the
validated placements and the directed relationship from planet to divisional
sign ruler based on D1. It never adds Vimsopaka or Vaiseshikamsa to the sum.
Moolatrikona uses the existing `rao-seven-planet-d1-moolatrikona-v1`
degree intervals only in D1. The 45-point D1 restriction follows
[B. V. Raman, Graha and Bhava Balas, §30](https://astrojyotish.info/pdf/graha-bhava-balas.pdf#page=28).
The numerical friendship scale follows Santhanam rather than Raman’s
fractional alternative. [Other variants](https://saravali.github.io/astrology/bala_sthana.html)
apply moolatrikona to higher vargas or recompute friendship in each division.
These choices can change totals. No JHora configuration match is assumed.

A missing or invalid D1 disables the report. For any other missing or
unsupported division, the seven-division result and positional total stay
unavailable. D9 also controls availability of Ojayugma. A zero always
represents a computed contribution. Each valid division must carry the
matching project method identifier. The caller supplies one consistent
saved chart set, never a mixture of different births.

## Naisargika Bala · `naisargika-bphs-sevenths-v1`

Multiply 60 by the rank and divide by seven. Saturn, Mars, Mercury, Jupiter,
Venus, Moon and Sun have ranks one through seven respectively. These values
are constant across births and should not count as personal evidence. This
is a distinct component outside the positional total. Neither component
alone represents the entire Shadbala.

## Sources and controls

- R. Santhanam, *Brihat Parasara Hora Sastra*, volume 1,
  [chapter 3, verses 49–50](https://storage.yandexcloud.net/j108/library/hr6fkynz/Maharishi_Parashara_-_Brihat_Parasara_Hora_Sastra_%28Vol._1%29.pdf#page=38),
  [chapter 27, verses 1–6](https://storage.yandexcloud.net/j108/library/hr6fkynz/Maharishi_Parashara_-_Brihat_Parasara_Hora_Sastra_%28Vol._1%29.pdf#page=264)
  and [chapter 27, verse 14](https://storage.yandexcloud.net/j108/library/hr6fkynz/Maharishi_Parashara_-_Brihat_Parasara_Hora_Sastra_%28Vol._1%29.pdf#page=275).
  An additional [reading of the opening verses](https://www.siva.sh/brihat-parashara-hora-shastra/27)
  records the same seven-division points.
- The worked solar example at 342°15′ yields 50.75 virupas for Uccha.
  The tests also cover degree cuts, all houses, incomplete divisions and
  three saved synthetic v6 fixtures. Run
  `node --import tsx --test lib/astrology-sthana-bala.test.ts`.
