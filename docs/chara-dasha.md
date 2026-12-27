# Chara Dasha in the owner workshop

Profile `chara-kn-rao-d1-lahiri-365.24219-two-levels-v1`. Open **Chara Dasha** next to Ashtottari to inspect the sign order and expand a major period. **Compare dates** also shows both sign levels at local moments, period starts and transit events. Stored v6 results and the selected planetary dasha are unchanged. The panel ID already exists in the workspace schema. Nothing is sent to a model.

## Method choices

The period rules follow K. N. Rao, *Predicting Through Jaimini’s Chara Dasha*, chapters 3, 4 and 6. See also the [worked synthetic example and rule tables](https://astromaths.com/learn/chara-dasha). [P. V. R. Narasimha Rao's alternative](https://www.vedicastrologer.org/articles/pp_chara_dasa.pdf) compares the rulers of the ascendant, Sun and Moon signs. We do not combine those starting rules.

1. Use an internally consistent, exact v6 D1 with Lahiri and the saved node mode. No lunar birth balance, fractional first period, Rahu eligibility check or strength-based starting point. Start at birth in the rising sign.
2. The forward counting group is Aries, Taurus, Gemini, Libra, Scorpio and Sagittarius. If the **ninth sign** counted inclusively from the ascendant belongs to that group, progress through the twelve signs forward. Otherwise progress backward.
3. For duration, check the **period sign itself** against the counting group. Count steps in that direction to the sign of its ruler. Zero steps gives twelve years. No adjustments for exaltation or debilitation.
4. Use the classical ruler except for Scorpio (Mars and Ketu) and Aquarius (Saturn and Rahu). A shared destination determines the duration directly. When just one ruler is at home, count to the other. Otherwise compare the numbers of other D1 grahas sharing the two signs, including nodes and excluding the ascendant. The numerical comparison also covers unequal nonempty groups. Break ties by the larger unrounded degree within the sign, without reversing the nodes. A residual tie within 1e-10° at different destinations blocks the timeline. The table preserves both candidates and the decision.
5. For each major period, apply rule 2 again from that sign. Start one step away and close with the major sign. Use twelve equal shares. The profile stops at antardasha. Repeat the complete first cycle once. Outside these two cycles report missing coverage, without extending a period or substituting planetary periods.

The project uses 365.24219 elapsed days per year and rounds cumulative offsets from the parent start to milliseconds. This convention is independent of civil months. Intervals include the left endpoint only. A new parent also resets its subperiod even if the same sign repeats. The standalone tree uses UTC or the fixed birth offset. Use the event's IANA zone for a local departure in the comparison.

## Inspection and checks

A period sign and its three rashi aspects are shown separately. The topic selector supplies whole-sign houses, resolved bhava arudhas and assigned roles from the existing eight-karaka profile. This is a cross-reference to those methods, not a change to their co-lord or node rules. Ambiguous targets are omitted. Repeated signs are grouped. These links are not independent votes or evidence of predictive accuracy.

Tests cover the 86-year first illustration in chapter 6 with sign-only positions and the 85-year synthetic Delhi example linked above, plus all twelve order tables, co-lord exceptions and shared boundaries. In the separate relocation fixtures Sydney changes from Cancer/Scorpio to Cancer/Libra at 2027-02-28T01:25:40.152Z. Delhi stays Virgo/Pisces. Neither example implies the better departure date. A matched JHora comparison and browser interaction checks remain pending.
