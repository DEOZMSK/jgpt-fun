# D1 aspectual strength

`d1-bphs26-raman-quarter-v1` is an explicit research convention. It measures the
signed incoming strength of each of the seven classical planets in virupas.
Neither an equivalence to a specific JHora profile nor predictive validity has
been established. The owner can inspect all six terms per target.

## Geometry

Use the complete natal `rashi-whole-sign-v1` chart. An invalid chart or a
different method yields an unavailable result. Measure the **directed** longitude
of the target minus the source modulo 360°. Keep the unrounded degrees. A 270°
separation differs from 90°. The existing whole-sign graha and rashi aspect
tables answer different questions and contribute no extra terms here.

Use [BPHS, R. Santhanam translation, chapter 26, verses 6–12](https://storage.yandexcloud.net/j108/library/hr6fkynz/Maharishi_Parashara_-_Brihat_Parasara_Hora_Sastra_%28Vol._1%29.pdf#page=256).
The ordinary profile interpolates between the following anchors and is zero
outside the active arc.

| Degrees | 30 | 60 | 90 | 120 | 150 | 180 | 300 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Virupas | 0 | 15 | 45 | 30 | 0 | 60 | 0 |

Special curves **replace** the ordinary value. In the table, each band starts
at the stated degree and extends for 30° excluding its right endpoint. The
variable d measures degrees into that band.

| Source | Start of band | Strength |
| --- | --- | --- |
| Saturn | 30, 60, 240, 270 | 2d, 60 − d/2, 30 + d, 60 − 2d respectively |
| Mars | 60, 90, 180, 210 | 15 + 1.5d, 60 − d, 60, 60 − d respectively |
| Jupiter | 90, 120, 210, 240 | 45 + d/2, 60 − d, 45 + d/2, 60 − d respectively |

Jupiter changes abruptly at 150° and 270° under this translation. At
247.89° this gives 52.11 virupas. The fixed-addition convention would give
56.055. See the [worked comparison of the two readings](https://learn.raashiphal.com/strength/naisargika-and-drik-bala/).
A switch to a different curve requires a new method ID and reference tests.

## Weights

Follow the signed quarter rule in [B. V. Raman, Graha and Bhava Balas,
articles 116–120](https://astrojyotish.info/pdf/graha-bhava-balas.pdf#page=91).
The Sun, Mars and Saturn contribute negatively. Jupiter and Venus contribute
positively. For the Moon use the existing Shukla interval from 0° inclusive to
180° exclusive ahead of the Sun as positive, and Krishna as negative. This
version defines adverse association for Mercury as sharing a D1 sign with
any of the negative sources. Other association or combustion rules can differ.
Rahu and Ketu are excluded from the aspect and association calculations.

Sum each source’s signed strength divided by four exactly once. Do not clamp
negative totals to zero. The separate [house rule in article 132 and its
footnote](https://astrojyotish.info/pdf/graha-bhava-balas.pdf#page=102)
assigns Mercury and Jupiter a full positive weight against a house midpoint.
Do not reuse the planetary total for that purpose.
