# Rules references for scoring

Scoring event models should be reviewed against the governing rules and the competition's own playing conditions. The official scoring engine records decisions made by an assigned referee/scorer; it does not decide subjective law questions such as offside, LBW, wide-ball judgement or whether a goal is valid.

## Cricket

- [MCC Laws of Cricket, 2017 Code 4th Edition (2026)](https://www.lords.org/getattachment/f955069b-ddb9-4e8e-9615-41c3071a3446/The-Laws-of-Cricket-2026-submitted-17-4-2026.pdf)
- [MCC explanation of the 2026 edition](https://www.lords.org/lords/news-stories/mcc-announces-new-edition-of-laws-from-1-october-2026)

The 2026 edition took effect on 1 October 2026. The implementation counts six valid deliveries per over; no-balls and wides do not count as valid balls. A no-ball overrides a wide call. The event model supports bat runs, running runs, no-ball/wide penalties, byes, leg-byes, a limited set of dismissals, batter/bowler figures and partnerships. An official supplies judgement for a leg-bye and dismissal; uncommon law exceptions remain unsupported.

## Football

- [IFAB Laws of the Game 2026/27](https://www.theifab.com/documents/)
- [IFAB Law 7: Duration of the Match](https://www.theifab.com/laws/latest/the-duration-of-the-match/)
- [IFAB Law 10: Determining the Outcome of a Match](https://www.theifab.com/laws/latest/determining-the-outcome-of-a-match/)

Competition-defined period durations and substitution limits must be supplied when a match starts. The engine records goals, cards (including a second caution becoming a sending-off), substitutions, clock updates and period transitions. VAR/offside decisions, competition-specific substitution windows, extra-time and penalty-shootout procedures are not implemented.

## Basketball

- [FIBA Official Basketball Rules](https://about.fiba.basketball/en/our-sport/official-basketball-rules)
- [FIBA 2026 rule changes, valid from 1 October 2026](https://assets.fiba.basketball/image/upload/documents-corporate-fiba-official-rules-2026-rule-changes-v1-1-en.pdf)

The first basketball module supports FIBA five-on-five scorekeeping: two-point, three-point and free-throw attempts; quarter clocks; personal-foul totals; and tied-score overtime. An assigned official enters made/missed attempts and foul classifications. The module does not resolve foul penalties, the shot clock, substitutions, 3x3, or the detailed 2026 technical/disruptive/flagrant foul disqualification rules.

## Other implemented scoring modules

- [ITF Rules of Tennis 2026](https://www.itftennis.com/media/7221/2026-rules-of-tennis-english.pdf). Tennis supports standard point/game/set progression, advantage or no-ad games, tie-breaks, configurable set targets and retirement. Doubles are represented as a side. Service order, serve faults, lets, officiating corrections within a point and all sanctioned alternative formats are not modeled.
- [BWF Statutes, Section 4.1 Laws of Badminton](https://corporate.bwfbadminton.com/statutes/). The module defaults to 21-point rally games, win by two, a 30-point cap, best of three games; target, cap and game count may be configured. BWF's approved 3x15 system is not yet effective for international play as of 8 December 2026 (scheduled 4 January 2027); organizers can configure 15-point sets for events that already apply it. Service court/order, faults, intervals and change of ends are outside the score reducer.
- [USA Pickleball Official Rulebook 2026](https://usapickleball.org/rules/). The module defaults to best of three to 11, win by two, with side-out scoring; rally scoring is configurable. Serving position, player rotation, kitchen faults, timeouts and tournament-specific game-count variations are not implemented.
- [FIVB Official Volleyball Rules 2025–2028](https://www.fivb.com/volleyball/the-game/official-volleyball-rules/). The indoor score reducer uses rally scoring, best of five, sets to 25 and a fifth set to 15, always with a two-point lead. Beach volleyball, rotation, line-ups, substitutions, sanctions, timeouts and the 2026 event-specific rule tests are not included.
- [ITTF Handbook / Laws of Table Tennis](https://www.ittf.com/committees/umpires-referees/documents/). Table tennis defaults to games to 11, win by two, best of seven. Service rotation, doubles order, expedite system and team-tie formats are outside the reducer.
- [World Squash rules and resources](https://www.worldsquash.sport/). Squash defaults to point-a-rally games to 11, win by two, best of five. Referee calls, lets/strokes, service and event-specific alternatives are not represented.
- [FIH Rules of Hockey](https://www.fih.ch/hockey-basics/rules/faq/) and [FIH Rules document](https://www.fih.ch/media/13523568/fih-rules-of-hockey-jan2022-final-updated_001.pdf). The field-hockey reducer records goals, cards, four configurable period clocks and draws. Penalty corners/shootouts, substitutions, suspensions, video review, indoor hockey and tournament-specific overtime are not implemented.
- [Asian Kabaddi rules overview](https://asiankabaddi.org/rules/). The Kabaddi module records a limited team-raiding subset: eligible touched defenders, tackles, a manually indicated bonus and all-out points. It does not resolve lobby/baulk-line/bonus conditions, revival order, raid clocks, half durations, reviews or every federation variation. Organizers must apply the governing event rules.
- [World Athletics Competition and Technical Rules](https://worldathletics.org/about-iaaf/documents/book-of-rules). The athletics module accepts official-mark inputs, validity, round and wind metadata and orders best marks for a selected event type. It does not run timing/photo-finish devices, field attempts progression, combined-event points tables, wind/altitude legality, ties, qualification, ratification or World Athletics ranking points. An assigned official supplies valid results.

These sport modules provide event reducers for the stated scoring subset, not complete digital officiating systems. The competition's configuration and assigned official remain authoritative where rules vary. The `Other` catalog entry has no scoring engine.

## Operational boundary

Only accounts assigned as a match referee or scorer can start/score a match. All changes are versioned and idempotent; only assigned referees can correct an existing score event. Results stay `submitted` until an event organizer/admin or assigned referee verifies them. No score is imported from an external live-data provider.
