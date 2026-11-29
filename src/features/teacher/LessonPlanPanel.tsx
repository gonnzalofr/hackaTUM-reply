/**
 * The professor's lesson plan authoring UI (`server/routes/lesson-plan.ts`, #59):
 * Suggest concepts from slides -> choose/reorder 3–5 concepts -> generate/edit/rewrite/confirm questions -> approve & publish.
 * Respects public-demo read-only mode and the server-side demo lecture approval lock (`lecture-precalc-1`).
 */
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react'
import { useState } from 'react'
import {
  MAX_CONCEPTS,
  MAX_QUESTIONS_PER_CONCEPT,
  MIN_CONCEPTS,
  MIN_QUESTIONS_PER_CONCEPT,
  type ChooseConcepts,
  type LessonPlan,
  type LessonPlanResponse,
  type PlanConcept,
  type PlanQuestion,
  type TeacherQuestion,
} from '@shared/modes/socratic-authoring'
import { Markdown } from '@/components/Markdown'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Tag } from '@/components/ui/chip'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { useAsync } from '@/lib/use-async'
import { cn } from '@/lib/utils'
import {
  addLessonPlanQuestion,
  approveLessonPlan,
  chooseLessonPlanConcepts,
  confirmLessonPlanQuestion,
  deleteLessonPlanQuestion,
  generateLessonPlanQuestions,
  getLessonPlan,
  rewriteLessonPlanQuestion,
  suggestLessonPlan,
  updateLessonPlanQuestion,
} from './lessonPlanApi'

const DEMO_LECTURE_ID = 'lecture-precalc-1'

interface DraftConceptItem {
  id?: string
  name: string
  keyIdea?: string
  source: 'ai' | 'teacher'
  misconceptions?: PlanConcept['misconceptions']
}

function toDraftItems(concepts: readonly PlanConcept[]): DraftConceptItem[] {
  return concepts.map((c) => ({
    id: c.id,
    name: c.name,
    keyIdea: c.keyIdea,
    source: c.source,
    misconceptions: c.misconceptions,
  }))
}

function conceptsChanged(draft: readonly DraftConceptItem[], saved: readonly PlanConcept[]): boolean {
  if (draft.length !== saved.length) return true
  return draft.some((item, i) => item.id !== saved[i].id || item.name.trim() !== saved[i].name.trim())
}

interface QuestionEditorState {
  stem: string
  options: Array<{ text: string; correct: boolean; misconceptionId: string }>
  explanation: string
}

function emptyEditor(): QuestionEditorState {
  return {
    stem: '',
    options: [
      { text: '', correct: true, misconceptionId: '' },
      { text: '', correct: false, misconceptionId: '' },
      { text: '', correct: false, misconceptionId: '' },
      { text: '', correct: false, misconceptionId: '' },
    ],
    explanation: '',
  }
}

function editorFromQuestion(q: PlanQuestion): QuestionEditorState {
  return {
    stem: q.stem,
    options: q.options.map((o) => ({
      text: o.text,
      correct: o.correct,
      misconceptionId: o.misconceptionId ?? '',
    })),
    explanation: q.explanation,
  }
}

function toTeacherQuestion(editor: QuestionEditorState): TeacherQuestion | null {
  const stem = editor.stem.trim()
  if (!stem) return null
  const filled = editor.options
    .map((o) => ({
      text: o.text.trim(),
      correct: o.correct,
      misconceptionId: o.correct ? null : o.misconceptionId || null,
    }))
    .filter((o) => o.text.length > 0)
  if (filled.length < 3 || filled.length > 4) return null
  if (filled.filter((o) => o.correct).length !== 1) return null
  const explanation = editor.explanation.trim()
  return {
    stem,
    options: filled,
    ...(explanation ? { explanation } : {}),
  }
}

export interface LessonPlanViewProps {
  lectureId: string
  data?: LessonPlanResponse | null
  loading?: boolean
  error?: string | null
  actionError?: string | null
  busyAction?: string | null
  readOnly?: boolean
  onSuggest?: () => void
  onSaveConcepts?: (body: ChooseConcepts) => void
  onGenerateQuestions?: () => void
  onAddQuestion?: (conceptId: string, body: TeacherQuestion) => Promise<boolean>
  onUpdateQuestion?: (questionId: string, body: TeacherQuestion) => Promise<boolean>
  onDeleteQuestion?: (questionId: string) => void
  onRewriteQuestion?: (questionId: string, instruction: string) => Promise<boolean>
  onConfirmQuestion?: (questionId: string) => void
  onApprove?: () => void
}

/** Pure presentational lesson-plan authoring view (directly testable across draft, locked, and flagged states). */
export function LessonPlanView({
  lectureId,
  data,
  loading,
  error,
  actionError,
  busyAction = null,
  readOnly = false,
  onSuggest,
  onSaveConcepts,
  onGenerateQuestions,
  onAddQuestion,
  onUpdateQuestion,
  onDeleteQuestion,
  onRewriteQuestion,
  onConfirmQuestion,
  onApprove,
}: LessonPlanViewProps) {
  const plan: LessonPlan | null = data?.plan ?? null
  const blockers = data?.blockers ?? []
  const busy = busyAction !== null
  const disabled = readOnly || busy
  const demoLocked =
    lectureId === DEMO_LECTURE_ID ||
    blockers.some((b) => b.toLowerCase().includes('demo lecture') && b.toLowerCase().includes('locked'))

  const [draftEdit, setDraftEdit] = useState<{ forPlan: LessonPlan | null; items: DraftConceptItem[] } | null>(null)
  const draftConcepts = draftEdit && draftEdit.forPlan === plan ? draftEdit.items : plan ? toDraftItems(plan.concepts) : []
  const setDraftConcepts = (next: DraftConceptItem[] | ((prev: DraftConceptItem[]) => DraftConceptItem[])) => {
    const resolved = typeof next === 'function' ? next(draftConcepts) : next
    setDraftEdit({ forPlan: plan, items: resolved })
  }
  const [customConcept, setCustomConcept] = useState('')
  const [addingConceptId, setAddingConceptId] = useState<string | null>(null)
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null)
  const [rewritingQuestionId, setRewritingQuestionId] = useState<string | null>(null)
  const [rewriteInstruction, setRewriteInstruction] = useState('')
  const [editor, setEditor] = useState<QuestionEditorState>(emptyEditor)
  const [formError, setFormError] = useState<string | null>(null)

  if (loading) {
    return (
      <Card className="gap-3 p-5" aria-label="Lesson plan">
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-4 w-80" />
        <Skeleton className="h-24 w-full" />
      </Card>
    )
  }

  if (error) {
    return (
      <Card className="gap-2 p-5" aria-label="Lesson plan">
        <h2 className="text-base font-semibold text-foreground">Lesson plan</h2>
        <p role="alert" className="text-sm text-destructive-foreground">
          Could not load the lesson plan: {error}
        </p>
      </Card>
    )
  }

  const chosenIds = new Set(draftConcepts.map((c) => c.id).filter(Boolean))
  const availableSuggestions = (plan?.suggestions ?? []).filter((s) => !chosenIds.has(s.id))
  const dirtyConcepts = plan ? conceptsChanged(draftConcepts, plan.concepts) : draftConcepts.length > 0
  const conceptCountValid = draftConcepts.length >= MIN_CONCEPTS && draftConcepts.length <= MAX_CONCEPTS
  const hasMissingQuestions =
    plan !== null &&
    plan.concepts.length >= MIN_CONCEPTS &&
    plan.concepts.some((c) => !plan.questions.some((q) => q.conceptId === c.id))
  const canApprove = !disabled && plan !== null && blockers.length === 0 && !dirtyConcepts

  function moveConcept(index: number, delta: -1 | 1) {
    const target = index + delta
    if (target < 0 || target >= draftConcepts.length) return
    const next = [...draftConcepts]
    ;[next[index], next[target]] = [next[target], next[index]]
    setDraftConcepts(next)
  }

  function removeDraftConcept(index: number) {
    setDraftConcepts((prev) => prev.filter((_, i) => i !== index))
  }

  function addSuggestion(suggestion: PlanConcept) {
    if (draftConcepts.length >= MAX_CONCEPTS) return
    setDraftConcepts((prev) => [...prev, { id: suggestion.id, name: suggestion.name, keyIdea: suggestion.keyIdea, source: suggestion.source, misconceptions: suggestion.misconceptions }])
  }

  function addCustomConcept() {
    const name = customConcept.trim()
    if (!name || draftConcepts.length >= MAX_CONCEPTS) return
    setDraftConcepts((prev) => [...prev, { name, source: 'teacher' }])
    setCustomConcept('')
  }

  function submitConcepts() {
    if (!conceptCountValid || !onSaveConcepts) return
    onSaveConcepts({
      concepts: draftConcepts.map((c) => ({
        ...(c.id ? { id: c.id } : {}),
        name: c.name.trim(),
      })),
    })
  }

  async function submitNewQuestion(conceptId: string) {
    setFormError(null)
    const parsed = toTeacherQuestion(editor)
    if (!parsed) {
      setFormError('Enter a question stem, 3–4 non-empty options, and mark exactly one option as correct.')
      return
    }
    if (!onAddQuestion) return
    const ok = await onAddQuestion(conceptId, parsed)
    if (ok) {
      setAddingConceptId(null)
      setEditor(emptyEditor())
    }
  }

  async function submitEditQuestion(questionId: string) {
    setFormError(null)
    const parsed = toTeacherQuestion(editor)
    if (!parsed) {
      setFormError('Enter a question stem, 3–4 non-empty options, and mark exactly one option as correct.')
      return
    }
    if (!onUpdateQuestion) return
    const ok = await onUpdateQuestion(questionId, parsed)
    if (ok) {
      setEditingQuestionId(null)
      setEditor(emptyEditor())
    }
  }

  async function submitRewrite(questionId: string) {
    const instruction = rewriteInstruction.trim()
    if (!instruction || !onRewriteQuestion) return
    const ok = await onRewriteQuestion(questionId, instruction)
    if (ok) {
      setRewritingQuestionId(null)
      setRewriteInstruction('')
    }
  }

  return (
    <section aria-label="Lesson plan" className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold text-foreground">Lesson plan</h2>
            {demoLocked && (
              <Badge variant="warning" size="sm">
                <Lock aria-hidden />
                Demo lecture locked
              </Badge>
            )}
            {plan?.approvedAt && (
              <Badge variant={plan.dirty ? 'warning' : 'success'} size="sm">
                <CheckCircle2 aria-hidden />
                {plan.dirty ? 'Draft changes pending approval' : 'Approved'}
              </Badge>
            )}
            {readOnly && (
              <Badge variant="secondary" size="sm">
                Read-only demo
              </Badge>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            Draft {MIN_CONCEPTS}–{MAX_CONCEPTS} concepts from your lecture slides, review blind-checked Socratic questions, and approve to publish to students.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={plan ? 'secondary' : 'primary'}
            size="md"
            disabled={disabled}
            loading={busyAction === 'suggest'}
            onClick={onSuggest}
          >
            <Sparkles aria-hidden />
            {plan ? 'Re-suggest concepts' : 'Suggest concepts from slides'}
          </Button>
          {hasMissingQuestions && (
            <Button
              variant="secondary"
              size="md"
              disabled={disabled || dirtyConcepts}
              loading={busyAction === 'questions'}
              onClick={onGenerateQuestions}
            >
              <Wand2 aria-hidden />
              Generate missing questions
            </Button>
          )}
          {plan && (
            <Button
              variant="primary"
              size="md"
              disabled={!canApprove}
              loading={busyAction === 'approve'}
              onClick={onApprove}
            >
              <Check aria-hidden />
              Approve &amp; publish
            </Button>
          )}
        </div>
      </div>

      {demoLocked && (
        <div
          role="note"
          className="flex items-start gap-2.5 rounded-lg bg-warning/8 p-3 text-xs text-warning-foreground surface-ring dark:bg-warning/16"
        >
          <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span>
            This is the demo lecture: it is locked so its curated questions, roadmap, and simulated class remain intact. You can still draft and review a plan here, or switch to Lecture 2 to test approval.
          </span>
        </div>
      )}

      {actionError && (
        <div role="alert" className="rounded-lg bg-destructive/8 p-3 text-sm text-destructive-foreground surface-ring dark:bg-destructive/16">
          {actionError}
        </div>
      )}

      {plan && blockers.length > 0 && (
        <Card className="gap-2 p-4" aria-label="Approval blockers">
          <div className="flex items-center gap-2 text-sm font-semibold text-warning-foreground">
            <AlertTriangle className="size-4 shrink-0" aria-hidden />
            <span>Before approving ({blockers.length})</span>
          </div>
          <ul className="list-disc space-y-1 pl-5 text-xs text-text-secondary">
            {blockers.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </Card>
      )}

      {!plan && draftConcepts.length === 0 ? (
        <Card className="gap-3 p-6">
          <h3 className="text-base font-semibold text-foreground">No lesson plan draft yet</h3>
          <p className="text-sm text-muted-foreground">
            Let the AI propose key concepts from the lecture's slides and textbook pages, or add {MIN_CONCEPTS}–{MAX_CONCEPTS} concept names manually below.
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <div className="min-w-56 flex-1">
              <Input
                value={customConcept}
                disabled={disabled}
                placeholder="Type a concept name (e.g. Average rate of change)"
                aria-label="New concept name"
                onChange={(e) => setCustomConcept(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    addCustomConcept()
                  }
                }}
              />
            </div>
            <Button variant="secondary" size="md" disabled={disabled || !customConcept.trim()} onClick={addCustomConcept}>
              <Plus aria-hidden />
              Add concept
            </Button>
          </div>
        </Card>
      ) : (
        <>
          <Card className="gap-4 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-foreground">
                  1. Concepts in teaching order ({draftConcepts.length}/{MAX_CONCEPTS})
                </h3>
                <p className="text-xs text-muted-foreground">
                  Choose {MIN_CONCEPTS} to {MAX_CONCEPTS} concepts. Saving publishes them into the draft and fills key ideas for newly typed concepts.
                </p>
              </div>
              {dirtyConcepts && (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={disabled || !conceptCountValid}
                  loading={busyAction === 'concepts'}
                  onClick={submitConcepts}
                >
                  Save concepts
                </Button>
              )}
            </div>

            {!conceptCountValid && (
              <p className="text-xs text-warning-foreground">
                Select between {MIN_CONCEPTS} and {MAX_CONCEPTS} concepts to save.
              </p>
            )}

            <ol className="space-y-2">
              {draftConcepts.map((c, idx) => (
                <li key={c.id ?? `draft-${idx}-${c.name}`} className="rounded-lg bg-card p-3 surface-ring">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="tabular font-mono text-xs text-muted-foreground">{idx + 1}.</span>
                        <span className="text-sm font-medium text-foreground">{c.name}</span>
                        <Tag>{c.source === 'ai' ? 'AI' : 'Teacher'}</Tag>
                      </div>
                      {c.keyIdea && <p className="text-xs text-text-secondary">{c.keyIdea}</p>}
                      {c.misconceptions && c.misconceptions.length > 0 && (
                        <p className="text-xs text-muted-foreground">
                          {c.misconceptions.length} tracked misconception{c.misconceptions.length === 1 ? '' : 's'}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        disabled={disabled || idx === 0}
                        aria-label={`Move ${c.name} up`}
                        onClick={() => moveConcept(idx, -1)}
                      >
                        <ArrowUp />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        disabled={disabled || idx === draftConcepts.length - 1}
                        aria-label={`Move ${c.name} down`}
                        onClick={() => moveConcept(idx, 1)}
                      >
                        <ArrowDown />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        disabled={disabled}
                        aria-label={`Remove ${c.name}`}
                        onClick={() => removeDraftConcept(idx)}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </div>
                </li>
              ))}
            </ol>

            {availableSuggestions.length > 0 && draftConcepts.length < MAX_CONCEPTS && (
              <div className="space-y-2 border-t border-border pt-3">
                <p className="text-xs font-medium text-muted-foreground">More AI-suggested concepts</p>
                <div className="flex flex-wrap gap-2">
                  {availableSuggestions.map((s) => (
                    <Button key={s.id} variant="secondary" size="xs" disabled={disabled} onClick={() => addSuggestion(s)}>
                      <Plus aria-hidden />
                      {s.name}
                    </Button>
                  ))}
                </div>
              </div>
            )}

            {draftConcepts.length < MAX_CONCEPTS && (
              <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                <div className="min-w-52 flex-1">
                  <Input
                    size="sm"
                    value={customConcept}
                    disabled={disabled}
                    placeholder="Add a custom concept…"
                    aria-label="Custom concept name"
                    onChange={(e) => setCustomConcept(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        addCustomConcept()
                      }
                    }}
                  />
                </div>
                <Button variant="secondary" size="sm" disabled={disabled || !customConcept.trim()} onClick={addCustomConcept}>
                  <Plus aria-hidden />
                  Add
                </Button>
              </div>
            )}
          </Card>

          {plan && plan.concepts.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-foreground">2. Foundational questions by concept</h3>
                  <p className="text-xs text-muted-foreground">
                    Each concept requires {MIN_QUESTIONS_PER_CONCEPT}–{MAX_QUESTIONS_PER_CONCEPT} multiple-choice questions verified by a blind solver.
                  </p>
                </div>
              </div>

              {plan.concepts.map((concept) => {
                const questions = plan.questions.filter((q) => q.conceptId === concept.id)
                const canAddMore = questions.length < MAX_QUESTIONS_PER_CONCEPT
                const isAddingHere = addingConceptId === concept.id

                return (
                  <Card key={concept.id} className="gap-3 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-sm font-semibold text-foreground">{concept.name}</h4>
                          <Badge variant={questions.length >= MIN_QUESTIONS_PER_CONCEPT ? 'success' : 'warning'} size="sm">
                            {questions.length} / {MIN_QUESTIONS_PER_CONCEPT}–{MAX_QUESTIONS_PER_CONCEPT} questions
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground">{concept.keyIdea}</p>
                      </div>
                      {canAddMore && !isAddingHere && (
                        <Button
                          variant="secondary"
                          size="xs"
                          disabled={disabled}
                          onClick={() => {
                            setEditingQuestionId(null)
                            setRewritingQuestionId(null)
                            setFormError(null)
                            setEditor(emptyEditor())
                            setAddingConceptId(concept.id)
                          }}
                        >
                          <Plus aria-hidden />
                          Add question
                        </Button>
                      )}
                    </div>

                    {questions.length === 0 ? (
                      <p className="rounded-lg bg-card px-3 py-2.5 text-xs text-muted-foreground surface-ring">
                        No questions yet. Use "Generate missing questions" above or add your own.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {questions.map((q) => {
                          const isEditing = editingQuestionId === q.id
                          const isRewriting = rewritingQuestionId === q.id
                          return (
                            <div key={q.id} className="space-y-2.5 rounded-lg bg-card p-3.5 surface-ring">
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <Badge
                                    variant={q.check.status === 'passed' ? 'success' : q.check.status === 'confirmed' ? 'info' : 'warning'}
                                    size="sm"
                                  >
                                    {q.check.status === 'passed'
                                      ? 'Solver verified'
                                      : q.check.status === 'confirmed'
                                        ? 'Confirmed'
                                        : 'Flagged for review'}
                                  </Badge>
                                  <Tag>{q.source === 'ai' ? 'AI draft' : 'Teacher'}</Tag>
                                  <Tag>Difficulty {q.difficulty}/10</Tag>
                                </div>
                                <div className="flex flex-wrap items-center gap-1">
                                  {q.check.status === 'flagged' && (
                                    <Button
                                      variant="secondary"
                                      size="xs"
                                      disabled={disabled}
                                      loading={busyAction === `confirm:${q.id}`}
                                      onClick={() => onConfirmQuestion?.(q.id)}
                                    >
                                      <Check aria-hidden />
                                      Confirm
                                    </Button>
                                  )}
                                  <Button
                                    variant="ghost"
                                    size="xs"
                                    disabled={disabled}
                                    onClick={() => {
                                      setAddingConceptId(null)
                                      setRewritingQuestionId(null)
                                      setFormError(null)
                                      if (isEditing) {
                                        setEditingQuestionId(null)
                                      } else {
                                        setEditor(editorFromQuestion(q))
                                        setEditingQuestionId(q.id)
                                      }
                                    }}
                                  >
                                    <Pencil aria-hidden />
                                    Edit
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="xs"
                                    disabled={disabled}
                                    onClick={() => {
                                      setAddingConceptId(null)
                                      setEditingQuestionId(null)
                                      setRewriteInstruction('')
                                      setRewritingQuestionId(isRewriting ? null : q.id)
                                    }}
                                  >
                                    <RefreshCw aria-hidden />
                                    Rewrite
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon-sm"
                                    disabled={disabled}
                                    loading={busyAction === `delete:${q.id}`}
                                    aria-label="Delete question"
                                    onClick={() => onDeleteQuestion?.(q.id)}
                                  >
                                    <Trash2 />
                                  </Button>
                                </div>
                              </div>

                              {q.check.status === 'flagged' && q.check.note && (
                                <p className="rounded-md bg-warning/8 px-2.5 py-1.5 text-xs text-warning-foreground surface-ring dark:bg-warning/16">
                                  {q.check.note}
                                </p>
                              )}

                              {isEditing ? (
                                <QuestionEditorForm
                                  concept={concept}
                                  editor={editor}
                                  error={formError}
                                  saving={busyAction === `edit:${q.id}`}
                                  onChange={setEditor}
                                  onCancel={() => setEditingQuestionId(null)}
                                  onSubmit={() => void submitEditQuestion(q.id)}
                                />
                              ) : (
                                <>
                                  <Markdown className="text-sm font-medium text-foreground">{q.stem}</Markdown>
                                  <ul className="space-y-1.5">
                                    {q.options.map((o) => (
                                      <li key={o.id} className="flex flex-wrap items-baseline gap-2 text-xs text-text-secondary">
                                        <Badge variant={o.correct ? 'success' : 'secondary'} size="sm">
                                          {o.correct ? `${o.id} · Correct` : o.id}
                                        </Badge>
                                        <Markdown keepInlineMath className="min-w-0 text-foreground">{o.text}</Markdown>
                                        {!o.correct && o.misconceptionId && <Tag>{o.misconceptionId}</Tag>}
                                      </li>
                                    ))}
                                  </ul>
                                  {q.explanation && (
                                    <div className="flex flex-wrap items-baseline gap-1 text-xs text-muted-foreground">
                                      <span>Explanation:</span>
                                      <Markdown className="min-w-0 text-muted-foreground">{q.explanation}</Markdown>
                                    </div>
                                  )}
                                </>
                              )}

                              {isRewriting && (
                                <div className="space-y-2 border-t border-border pt-2.5">
                                  <Input
                                    size="sm"
                                    value={rewriteInstruction}
                                    disabled={disabled}
                                    placeholder="Describe how the AI should rewrite this question…"
                                    aria-label="Rewrite instruction"
                                    onChange={(e) => setRewriteInstruction(e.target.value)}
                                  />
                                  <div className="flex items-center gap-2">
                                    <Button
                                      variant="secondary"
                                      size="xs"
                                      disabled={disabled || !rewriteInstruction.trim()}
                                      loading={busyAction === `rewrite:${q.id}`}
                                      onClick={() => void submitRewrite(q.id)}
                                    >
                                      Rewrite with AI
                                    </Button>
                                    <Button variant="ghost" size="xs" onClick={() => setRewritingQuestionId(null)}>
                                      Cancel
                                    </Button>
                                  </div>
                                </div>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    )}

                    {isAddingHere && (
                      <div className="rounded-lg bg-card p-3.5 surface-ring">
                        <p className="mb-2 text-xs font-semibold text-foreground">New question for {concept.name}</p>
                        <QuestionEditorForm
                          concept={concept}
                          editor={editor}
                          error={formError}
                          saving={busyAction === `add:${concept.id}`}
                          onChange={setEditor}
                          onCancel={() => setAddingConceptId(null)}
                          onSubmit={() => void submitNewQuestion(concept.id)}
                        />
                      </div>
                    )}
                  </Card>
                )
              })}
            </div>
          )}
        </>
      )}
    </section>
  )
}

function QuestionEditorForm({
  concept,
  editor,
  error,
  saving,
  onChange,
  onCancel,
  onSubmit,
}: {
  concept: PlanConcept
  editor: QuestionEditorState
  error: string | null
  saving: boolean
  onChange: (next: QuestionEditorState) => void
  onCancel: () => void
  onSubmit: () => void
}) {
  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <label className="text-xs font-medium text-muted-foreground">Question stem</label>
        <Textarea
          size="sm"
          value={editor.stem}
          placeholder="Write the question stem (LaTeX supported)…"
          onChange={(e) => onChange({ ...editor, stem: e.target.value })}
        />
      </div>

      <div className="space-y-2">
        <label className="text-xs font-medium text-muted-foreground">Options (3–4 options, pick one correct)</label>
        {editor.options.map((opt, idx) => (
          <div key={idx} className="grid grid-cols-1 gap-2 sm:grid-cols-[auto_1fr_minmax(0,11rem)] sm:items-center">
            <Button
              variant="secondary"
              size="xs"
              className={cn('justify-center', opt.correct && 'bg-selected text-foreground')}
              aria-pressed={opt.correct}
              onClick={() =>
                onChange({
                  ...editor,
                  options: editor.options.map((o, i) => ({
                    ...o,
                    correct: i === idx,
                    misconceptionId: i === idx ? '' : o.misconceptionId,
                  })),
                })
              }
            >
              {'ABCD'[idx]} {opt.correct ? 'Correct' : 'Wrong'}
            </Button>
            <Input
              size="sm"
              value={opt.text}
              placeholder={`Option ${'ABCD'[idx]}${idx === 3 ? ' (optional)' : ''}`}
              onChange={(e) =>
                onChange({
                  ...editor,
                  options: editor.options.map((o, i) => (i === idx ? { ...o, text: e.target.value } : o)),
                })
              }
            />
            {!opt.correct ? (
              <select
                aria-label={`Misconception for option ${'ABCD'[idx]}`}
                value={opt.misconceptionId}
                onChange={(e) =>
                  onChange({
                    ...editor,
                    options: editor.options.map((o, i) => (i === idx ? { ...o, misconceptionId: e.target.value } : o)),
                  })
                }
                className="h-7.5 rounded-lg border border-input bg-background px-2 text-xs text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/24 dark:bg-input/32"
              >
                <option value="">Auto-label misconception</option>
                {concept.misconceptions.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.id}
                  </option>
                ))}
              </select>
            ) : (
              <span className="text-xs text-muted-foreground">Answer key</span>
            )}
          </div>
        ))}
      </div>

      <div className="space-y-1">
        <label className="text-xs font-medium text-muted-foreground">Explanation (optional, shown only after a right answer)</label>
        <Textarea
          size="sm"
          value={editor.explanation}
          placeholder="Why the correct answer holds…"
          onChange={(e) => onChange({ ...editor, explanation: e.target.value })}
        />
      </div>

      {error && (
        <p role="alert" className="text-xs text-destructive-foreground">
          {error}
        </p>
      )}

      <div className="flex items-center gap-2">
        <Button variant="secondary" size="sm" loading={saving} onClick={onSubmit}>
          Save question
        </Button>
        <Button variant="ghost" size="sm" disabled={saving} onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  )
}

export function LessonPlanPanel({ lectureId, readOnly = false }: { lectureId: string; readOnly?: boolean }) {
  const { data: fetched, error, loading } = useAsync((signal) => getLessonPlan(lectureId, signal), lectureId)
  const [override, setOverride] = useState<{ lectureId: string; response: LessonPlanResponse } | null>(null)
  const [busyAction, setBusyAction] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const current = override && override.lectureId === lectureId ? override.response : fetched

  async function runAction(key: string, fn: () => Promise<LessonPlanResponse>): Promise<boolean> {
    setBusyAction(key)
    setActionError(null)
    try {
      const response = await fn()
      setOverride({ lectureId, response })
      return true
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err))
      return false
    } finally {
      setBusyAction(null)
    }
  }

  return (
    <LessonPlanView
      lectureId={lectureId}
      data={current}
      loading={loading}
      error={error}
      actionError={actionError}
      busyAction={busyAction}
      readOnly={readOnly}
      onSuggest={() => void runAction('suggest', () => suggestLessonPlan(lectureId))}
      onSaveConcepts={(body) => void runAction('concepts', () => chooseLessonPlanConcepts(lectureId, body))}
      onGenerateQuestions={() => void runAction('questions', () => generateLessonPlanQuestions(lectureId))}
      onAddQuestion={(conceptId, body) => runAction(`add:${conceptId}`, () => addLessonPlanQuestion(lectureId, conceptId, body))}
      onUpdateQuestion={(questionId, body) => runAction(`edit:${questionId}`, () => updateLessonPlanQuestion(lectureId, questionId, body))}
      onDeleteQuestion={(questionId) => void runAction(`delete:${questionId}`, () => deleteLessonPlanQuestion(lectureId, questionId))}
      onRewriteQuestion={(questionId, instruction) =>
        runAction(`rewrite:${questionId}`, () => rewriteLessonPlanQuestion(lectureId, questionId, instruction))
      }
      onConfirmQuestion={(questionId) => void runAction(`confirm:${questionId}`, () => confirmLessonPlanQuestion(lectureId, questionId))}
      onApprove={() => void runAction('approve', () => approveLessonPlan(lectureId))}
    />
  )
}
