# Roles

Each item is one folder `docs/<part>/<item>/` with a README. Owners are from the 2026-11-28 board ([`decisions.md`](decisions.md)); "to confirm" means the collaborator has not finalised it. Deadlines and phase status: [`TASKS.md`](../TASKS.md); tasks per phase: [`phases/`](phases/).

GitHub handles: Gonzalo `gonnzalofr` · Bart `Bartolome978` · Jaime `jaimeb7d`.

## How to tag the owner on an issue
Open the issue in the repo you work in (the collaborator: the collab copy; Gonzalo, Bart, Jaime: `gonnzalofr/hackaTUM-reply`), name the item in the title (for example "visual: slider drifts on resize"), and write the owner's handle in the first line of the body: `@gonnzalofr`. GitHub then notifies them. If an item is unassigned or owned by the collaborator, tag the repo owner (`@gonnzalofr`) and say which item it is. Issues opened in the copy are mirrored one way into `gonnzalofr/hackaTUM-reply` ([`COLLABORATION.md`](COLLABORATION.md)).

## Items
Code folders are the layout on main, described in [architecture](foundation/architecture/README.md). Docs folders are always `docs/<part>/<item>/`.

### Foundation
| Item | Owner | Handle | Code folders |
|---|---|---|---|
| architecture | the collaborator (with Claude) | via the collab copy | `server/` (except `agent/` and `routes` of other items), `shared/core.ts`, `server/db/`, `docker-compose.yml`, `scripts/` (except `scripts/import-collab.sh` and `scripts/mirror-issues.sh`, which belong to Gonzalo with `.github/**` and the branch protection rules) |
| hosting-aws | the collaborator | via the collab copy | `Caddyfile`, `Dockerfile`, `.env.example` |

### Agent harness
| Item | Owner | Handle | Code folders |
|---|---|---|---|
| core-loop | the collaborator (with Claude) | via the collab copy | `server/agent/core/`, `server/agent/shared/`, `server/agent/modes/diagnose/` (the check-in), `shared/modes/diagnose.ts`, `server/llm/` |
| roadmap | the collaborator | via the collab copy | `server/agent/modes/teacher-roadmap/`, `server/agent/shared/roadmap/`, `shared/roadmap.ts`, `shared/modes/teacher-roadmap.ts` |
| knowledge-base | the collaborator (with Claude) | via the collab copy | `server/knowledge/` (the map page `src/features/knowledge/` is planned) |
| visual | Gonzalo | `gonnzalofr` | `server/agent/modes/visual/`, `shared/modes/visual.ts`, `src/features/visual/`, `src/visuals/`, `visuals/`, `public/visuals/`, `tests/visuals.test.ts`, [cookbook](agent-harness/visual/cookbook.md) |
| socratic | Bart | `Bartolome978` | `server/agent/modes/socratic/`, `shared/modes/socratic.ts`, `shared/modes/socratic-authoring.ts`, `src/features/socratic/`, `server/socratic/`, `tests/socratic-*` |
| practice | Jaime | `jaimeb7d` | `server/agent/modes/practice/`, `shared/modes/practice.ts`, `src/features/practice/` |
| teacher-platform | Bart (decided 2026-11-28, about 22:40; each page is built by its lane owner) | `Bartolome978` | `src/features/teacher/`, `src/pages/TeacherPage.tsx`, `src/pages/ProfessorLessonsPage.tsx`, `src/pages/ProfessorNewLessonPage.tsx`, `src/pages/ProfessorReportPage.tsx`, `server/routes/teacher.ts` |
| student-app | the collaborator (with Claude) | via the collab copy | `src/features/student/`, `src/features/session/`, `src/pages/StudentHome.tsx`, `src/pages/LecturePage.tsx`, `server/routes/student.ts` (card registry stays with the collaborator) |
| persona-testing | unassigned | | `scripts/persona-run.ts` (the four hooks: the collaborator) |

### Design
| Item | Owner | Handle | Code folders |
|---|---|---|---|
| design-system | the collaborator | via the collab copy | `src/components/ui/`, `src/components/data/`, `src/components/diagram/`, `src/components/roadmap/`, `src/components/Markdown.tsx`, `src/components/TopBar.tsx`, `src/pages/GalleryPage.tsx`, `src/index.css`, `src/lib/theme*` |
| mascot | Jaime (branding owner) | `jaimeb7d` | `src/components/brand/` (wraps his files in `branding/`) |

### Marketing
| Item | Owner | Handle | Folders |
|---|---|---|---|
| app-structure | Bart (lead) | `Bartolome978` | `docs/marketing/app-structure/` |
| decision-making | Bart (lead) | `Bartolome978` | `docs/marketing/decision-making/` |
| problem-pain | Bart (lead) | `Bartolome978` | `docs/marketing/problem-pain/` |
| demo-video | Jaime | `jaimeb7d` | `docs/marketing/demo-video/`, `demo/` |
| playtests | unassigned | | `docs/marketing/playtests/` |

## Duties on top of an item
| Duty | Owner |
|---|---|
| Pitch speaker(s) | open |
| Live demo driver on stage | open |
| Keeps the time and calls feature freeze | open |

## Team
| Name | Programme (TU/e) |
|---|---|
| Jaime Blanchard | Electrical Engineering |
| Gonzalo Ferrero | Electrical Engineering |
| Bartolomé Lanjarín | Electrical Engineering |
