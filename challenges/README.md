# Challenges

Reference copies of hackaTUM 2026 challenge material, kept together for reading. Being listed here does not mean we are working on a challenge. Don't edit these files; re-sync them from the source instead.

| Folder | Challenge | Source | Synced |
| --- | --- | --- | --- |
| [huawei/](huawei/) | Huawei: Imagine What's NEXT. An app or system feature for OpenHarmony, HarmonyOS or Oniro | https://github.com/onirodeveloper/hackatum2026-challenge @ `fe23fc7` | 2026-11-27 |
| [reply-ai-on-campus/](reply-ai-on-campus/) | Reply Student Tech Clash: AI on Campus DE. An AI solution for learning, teaching or assessment | https://studentclash.reply.com/challenges/AI_on_Campus_DE.html, the sample repo https://github.com/DataReply/makeathon @ `dfa8820`, Reply's hackaTUM kickoff deck (`01_HackaTUM_2026_Pitch_Reply.pdf`) and challenge deep dive (`02_Reply_DeepDive.pdf`, transcribed in `deep-dive.md`), both from the team | 2026-11-27 |
| [jetbrains-mellum-privacy-gateway/](jetbrains-mellum-privacy-gateway/) | JetBrains: Mellum2 Privacy Gateway. A Docker gateway that masks secrets before code reaches a cloud LLM and restores them afterwards, scored on a hidden benchmark | https://github.com/ksnlk/mellum-privacy-gateway @ `9c4c4c4` | 2026-11-27 |

## Where to start
- **Huawei:** [huawei/huawei-challenge.md](huawei/huawei-challenge.md) covers the brief, requirements, deliverables and rubric (four criteria at 25% each). Setup is in [huawei/README.md](huawei/README.md) and [huawei/FAQ.md](huawei/FAQ.md).
- **Reply:** [reply-ai-on-campus/challenge.md](reply-ai-on-campus/challenge.md) covers the levels, deliverables and criteria (Creativity 40%, Impact 20%, Technical 20%, Presentation 20%). The original page is [challenge-page.html](reply-ai-on-campus/challenge-page.html), and the AWS Bedrock/S3 sample code is in [makeathon/](reply-ai-on-campus/makeathon/). Reply's kickoff deck for this event is [01_HackaTUM_2026_Pitch_Reply.pdf](reply-ai-on-campus/01_HackaTUM_2026_Pitch_Reply.pdf), transcribed in [pitch-deck.md](reply-ai-on-campus/pitch-deck.md) (it has the three track taglines and the Munich dates, Nov 27–29). The PDF inside `makeathon/` is from a different event (TUM.ai Makeathon).
- **JetBrains:** [jetbrains-mellum-privacy-gateway/README.md](jetbrains-mellum-privacy-gateway/README.md) covers the task, rules, scoring (`100 × F1(recall, decoy precision) × integrity`), submission and demo. The starter gateway is in `starter/`, the scorer in `organizers/score.py`, and the dev benchmark (about 240 repos with fake secrets) in `bench/dev/`.

To add a challenge, create `challenges/<sponsor-or-name>/` and add a row above.
