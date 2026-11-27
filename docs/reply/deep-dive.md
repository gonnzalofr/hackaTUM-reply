# Reply challenge deep dive: AI on Campus (hackaTUM 2026)

> Transcription of [`02_Reply_DeepDive.pdf`](02_Reply_DeepDive.pdf) (34 slides, from the team, 2026-11-27). Slides 7–19 are image-only, so this file is what people and agents can search.
> It repeats the kickoff deck ([`01_HackaTUM_2026_Pitch_Reply.pdf`](01_HackaTUM_2026_Pitch_Reply.pdf)) for the mission, tracks and taglines, and the [challenge page](https://studentclash.reply.com/challenges/AI_on_Campus_DE.html) for levels and criteria. Below is only what those two do not have.

## Prizes and scoring outside the project

| Item | Content |
|---|---|
| Best team prize | A **Claude annual subscription** per member. "A strong idea and a great working prototype are what matter most." |
| Other prizes | Nintendo Switch Lite, Reply backpacks and bottles, a Reply kicker table (slides 11–12, 15, 33) |
| Freebies | T-shirt, tote bag, lanyard and sticker for every member of a team taking the Reply challenge |
| University ranking ("Make your university win") | Best Project 40 · Quiz 25 · Social Battle 20 · "Scroll to Unlock" Treasure Hunt 15 (QR code on slide 13). This ranks universities across the tour, not our project. |
| Case-study unlock | studentclash.reply.com, code `8084` (slide 21) |
| Breakfast event | Thu 2026-12-03, 09:00–11:00, Reply SE, Luise-Ullrich-Straße 14, 80636 München (office visit, recruiters) |

## Technical setup (slides 22–31)

- **Access:** AWS (console and programmatic keys) **and OpenRouter**. Keys and support are at the Reply desk, **Saturday 09:00–20:00**.
- **Rules:** never put AWS keys or secrets in Git. Use services in the team's region. EC2 is limited to small and mid-size instances, **no GPUs**.
- **AI:** Amazon Bedrock (one API to many LLMs, free with the provided credentials; MCP servers via Bedrock AgentCore), Bedrock Studio & Flows (visual, no-code), Bedrock Agent Builder, SageMaker AI notebooks (shared, Git-integrated).
- **Other services named:** EC2, Lambda, Step Functions (chain LLM calls and tools), S3 (plus S3 Vectors for simple RAG), DynamoDB (users, chats, sessions), Secrets Manager, CloudFront, API Gateway (REST and WebSocket), CloudWatch.
- **Examples:** github.com/DataReply/makeathon (copied in [`makeathon/`](makeathon/)).

## Reply team on site

Lucas Buschlinger (Manager), Francesco Mazzini, Stefan Röhrl, Ihab Bouaffar (Senior Consultants), Elham Ahmadloo, Yacine Kanzari, Kristi Balla, Yasin Mahan (Consultants), Nicolas Corpancho (Manager). Recruiting: Veronika Schäffer (Manager), Andrea Karthäuser, Sabrina Mayer, Pierre Mesad. Social: Simone Testa, Daniela Müller.
