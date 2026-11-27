/**
 * Seeded question bank: GAD (Grundlagen: Algorithmen und Datenstrukturen).
 * OWNER: Teammate D. Content is written by us (no copied lecture material).
 *
 * SERVER-ONLY: contains the key claims (the answers). The UI must get questions
 * from GET /api/questions, which strips them. Never import this from src/components.
 *
 * Keywords drive the offline heuristic grader (DEMO_MODE / fallback):
 *   ≥2 distinct keyword hits → covered, 1 → partial, 0 → missing.
 * Keep keywords lower-case. tests/heuristic.test.ts pins the demo outcomes.
 */
import { QuestionSchema, type Question } from '../types/contracts'

const raw: unknown[] = [
  {
    id: 'sp-dijkstra-pq',
    conceptId: 'shortest-paths',
    conceptName: 'Shortest paths',
    difficulty: 1,
    prompt: 'Why does Dijkstra’s algorithm use a priority queue, and what exactly is it ordered by?',
    keyClaims: [
      {
        id: 'pick-min',
        label: 'Which node Dijkstra processes next',
        text: 'Each step processes the unvisited node with the smallest tentative distance from the source.',
        probe: 'Out of all the nodes you haven’t processed yet, which one does Dijkstra pick next, and why that one?',
        keywords: ['smallest', 'minimum', 'closest', 'lowest', 'extract-min', 'extract min', 'tentative'],
      },
      {
        id: 'pq-efficiency',
        label: 'What the queue buys you',
        text: 'A priority queue makes finding and removing that minimum fast (O(log n)) instead of scanning all nodes (O(n)).',
        probe: 'What would you have to do at every step if you didn’t have a priority queue? What does that cost?',
        keywords: ['log', 'faster', 'efficient', 'scan', 'linear', 'heap', 'o(n)'],
      },
      {
        id: 'pq-key',
        label: 'The priority key',
        text: 'The key is the tentative distance from the source, which is updated (decrease-key) when a shorter path is found, not the weight of a single edge.',
        probe: 'When you insert a node into the queue, which number do you use as its priority, and can that number change later?',
        keywords: ['distance from the source', 'distance from source', 'decrease-key', 'decrease key', 'tentative distance', 'updated', 'relax'],
      },
    ],
    misconceptions: [
      {
        id: 'mc-edge-weight-key',
        text: 'The queue is ordered by individual edge weights (that is Prim’s algorithm, not Dijkstra’s).',
        keywords: ['by edge weight', 'cheapest edge', 'smallest edge', 'lightest edge'],
      },
    ],
    targetsMisconceptions: [],
    examples: [
      { label: 'weak', text: 'It uses a priority queue ordered by the cheapest edge so it always takes the smallest edge next.' },
      {
        label: 'strong',
        text: 'Dijkstra always processes the unvisited node with the smallest tentative distance. A heap makes that extract-min O(log n) instead of a linear scan over all nodes. The key is the tentative distance from the source, and it is updated with decrease-key whenever we relax an edge and find a shorter path.',
      },
    ],
  },
  {
    id: 'sp-dijkstra-negative',
    conceptId: 'shortest-paths',
    conceptName: 'Shortest paths',
    difficulty: 2,
    prompt: 'Why can Dijkstra’s algorithm return wrong distances when the graph has negative edge weights?',
    keyClaims: [
      {
        id: 'greedy-final',
        label: 'How Dijkstra commits to a node',
        text: 'Dijkstra greedily finalizes the unvisited node with the smallest tentative distance and never updates it again.',
        probe: 'Once Dijkstra takes a node out of the queue, does it ever look at that node’s distance again?',
        keywords: ['final', 'settle', 'greedy', 'never update', 'never revisit', 'closest', 'smallest', 'picks', 'visited'],
      },
      {
        id: 'nonneg-safe',
        label: 'Why that is safe without negative edges',
        text: 'With non-negative weights, any other path to that node passes through a node that is at least as far away, so it cannot be shorter.',
        probe: 'Suppose all weights are ≥ 0. Why can no path discovered later ever beat a node that was already finalized?',
        keywords: ['non-negative', 'nonnegative', 'at least as', 'only increase', 'only get longer', 'can’t be shorter', 'cannot be shorter', "can't be shorter", 'never decrease', '≥ 0', '>= 0'],
      },
      {
        id: 'negative-breaks',
        label: 'What a negative edge breaks',
        text: 'A negative edge discovered later can create a shorter path to an already-finalized node, but Dijkstra never corrects it, so the distance is wrong.',
        probe: 'Imagine a node that is already finalized. What could a negative edge that you only reach later do to it?',
        keywords: ['later', 'shorter path', 'already', 'never correct', 'never goes back', 'too late', 'not updated', 'wrong distance'],
      },
    ],
    misconceptions: [
      {
        id: 'mc-infinite-loop',
        text: 'Dijkstra loops forever on negative edges. (It terminates; it just returns wrong distances. Endless improvement is a negative-cycle problem.)',
        keywords: ['loop forever', 'infinite loop', 'loops forever', 'never terminate', 'never ends', 'runs forever'],
      },
      {
        id: 'mc-ok-without-cycles',
        text: 'Negative edges are fine for Dijkstra as long as there is no negative cycle. (That is true for Bellman-Ford, not Dijkstra.)',
        keywords: ['as long as there is no negative cycle', 'only negative cycles', 'only a problem with cycles', 'fine without cycles'],
      },
    ],
    targetsMisconceptions: [],
    examples: [
      {
        label: 'weak',
        text: 'Dijkstra always picks the closest node next. With negative edges it can loop forever because the distances keep decreasing.',
      },
      {
        label: 'strong',
        text: 'Dijkstra settles the node with the smallest tentative distance and never updates it again. That is only safe with non-negative weights: any other path to that node goes through a node that is at least as far away, so it cannot be shorter. A negative edge discovered later can create a shorter path to an already settled node, and Dijkstra never goes back to correct it, so it returns a wrong distance.',
      },
    ],
  },
  {
    id: 'sp-bellman-ford',
    conceptId: 'shortest-paths',
    conceptName: 'Shortest paths',
    difficulty: 3,
    prompt: 'Bellman-Ford handles negative edges. Why does it relax every edge exactly |V|−1 times, and what does it mean if a |V|-th round still improves a distance?',
    keyClaims: [
      {
        id: 'simple-path-length',
        label: 'How long a shortest path can be',
        text: 'Without negative cycles a shortest path is simple, so it has at most |V|−1 edges.',
        probe: 'How many edges can a shortest path have at most if it never repeats a node?',
        keywords: ['simple path', 'at most |v|-1', 'at most |v|−1', 'at most v-1', 'v-1 edges', 'v−1 edges', 'repeat a node', 'no repeated'],
      },
      {
        id: 'round-invariant',
        label: 'What round i guarantees',
        text: 'After round i, every shortest path that uses at most i edges has its correct distance.',
        probe: 'After the first round of relaxing all edges, which distances are guaranteed to be correct? After the second?',
        keywords: ['after round', 'after i', 'i edges', 'after the k', 'k edges', 'one more edge', 'each round'],
      },
      {
        id: 'cycle-detect',
        label: 'What an extra improvement means',
        text: 'If a |V|-th round still lowers a distance, a negative cycle is reachable from the source and shortest paths are undefined.',
        probe: 'All shortest paths should be final after |V|−1 rounds. So what must be true if a distance still drops?',
        keywords: ['negative cycle', 'cycle', 'undefined', 'detect'],
      },
    ],
    misconceptions: [
      {
        id: 'mc-ok-without-cycles',
        text: 'Negative edges are fine for Dijkstra as long as there is no negative cycle. (That is true for Bellman-Ford, not Dijkstra.)',
        keywords: ['dijkstra would also work', 'dijkstra also works'],
      },
    ],
    targetsMisconceptions: ['mc-infinite-loop', 'mc-ok-without-cycles'],
    examples: [
      { label: 'weak', text: 'It needs |V|-1 rounds because there are |V| nodes and you need to visit each one once.' },
      {
        label: 'strong',
        text: 'Without negative cycles a shortest path is a simple path, so it has at most |V|-1 edges. After round i every shortest path using at most i edges is correct, so |V|-1 rounds are enough. If round |V| still improves something, a negative cycle is reachable and shortest paths are undefined, so we detect it.',
      },
    ],
  },
  {
    id: 'hash-load-factor',
    conceptId: 'hashing',
    conceptName: 'Hashing',
    difficulty: 1,
    prompt: 'A hash table with chaining gets slower as you insert more keys. Why, and what do real implementations do about it?',
    keyClaims: [
      {
        id: 'load-factor',
        label: 'The quantity that matters',
        text: 'The load factor α = n/m (keys per bucket) grows as you insert without growing the table.',
        probe: 'What ratio between the number of keys and the number of buckets would you track?',
        keywords: ['load factor', 'n/m', 'alpha', 'α', 'keys per bucket', 'ratio'],
      },
      {
        id: 'chain-length',
        label: 'Why lookups slow down',
        text: 'With a good hash function, the expected chain length is about α, so a lookup costs O(1 + α).',
        probe: 'If a bucket has a chain, what does a lookup have to do with that chain? How long is it on average?',
        keywords: ['chain', 'longer', 'linked list', 'o(1 + α)', 'o(1+α)', 'o(1 + alpha)', 'collision'],
      },
      {
        id: 'resize',
        label: 'The fix',
        text: 'When α passes a threshold the table is resized (typically doubled) and all keys are rehashed; that costs O(n) once but O(1) amortized per insert.',
        probe: 'What could the table do with its own size when it gets too full, and what does that operation cost per insert on average?',
        keywords: ['resize', 'rehash', 'double', 'grow', 'amortized', 'amortised', 'bigger table'],
      },
    ],
    misconceptions: [
      {
        id: 'mc-collisions-when-full',
        text: 'Collisions only happen once the table is full. (By the birthday paradox they start very early.)',
        keywords: ['only when full', 'only when it is full', 'once it is full', 'when the table is full'],
      },
    ],
    targetsMisconceptions: [],
    examples: [
      { label: 'weak', text: 'Collisions only happen when the table is full, then everything is slow.' },
      {
        label: 'strong',
        text: 'The load factor α = n/m grows. Each bucket has a chain of expected length α, so lookups cost O(1 + α) as chains get longer. Implementations resize, usually double the table and rehash every key, when α passes a threshold. That is O(n) once but amortized O(1) per insert.',
      },
    ],
  },
  {
    id: 'hash-tombstone',
    conceptId: 'hashing',
    conceptName: 'Hashing',
    difficulty: 2,
    prompt: 'In open addressing with linear probing, why can’t you just empty a slot when you delete a key?',
    keyClaims: [
      {
        id: 'probe-stops',
        label: 'When a lookup stops',
        text: 'A lookup probes successive slots and stops at the first empty slot, concluding the key is absent.',
        probe: 'Walk me through a lookup with linear probing. When does it decide the key is not in the table?',
        keywords: ['empty slot', 'stops', 'stop at', 'until', 'probe sequence', 'probing'],
      },
      {
        id: 'breaks-chain',
        label: 'What emptying a slot breaks',
        text: 'Emptying a slot can cut the probe sequence, so keys inserted after it in the same run become unfindable.',
        probe: 'Suppose another key was placed after the one you deleted because of a collision. What happens when you look it up now?',
        keywords: ['unfindable', 'stops early', 'further along', 'can’t be found', "can't be found", 'cannot be found', 'not found', 'breaks', 'lost', 'cut'],
      },
      {
        id: 'tombstone',
        label: 'The fix',
        text: 'Mark the slot with a tombstone (“deleted”): lookups skip over it, inserts may reuse it.',
        probe: 'Instead of making the slot empty, what could you write into it so lookups keep going?',
        keywords: ['tombstone', 'deleted marker', 'marker', 'mark it', 'mark as deleted', 'lazy delet', 'skip'],
      },
    ],
    misconceptions: [
      {
        id: 'mc-delete-trivial',
        text: 'Deletion is only a memory question. (The real issue is correctness of later lookups.)',
        keywords: ['free the memory', 'frees memory', 'memory leak'],
      },
    ],
    targetsMisconceptions: ['mc-collisions-when-full'],
    examples: [
      { label: 'weak', text: 'You can, you just have to free the memory of the key.' },
      {
        label: 'strong',
        text: 'A lookup keeps probing until it hits an empty slot and then stops. If you empty a deleted slot, keys that were placed further along the probe sequence become unfindable because the search stops early. Instead you mark the slot with a tombstone: lookups skip it and inserts can reuse it.',
      },
    ],
  },
]

export const QUESTIONS: Question[] = raw.map((q) => QuestionSchema.parse(q))

export function getQuestion(id: string): Question | undefined {
  return QUESTIONS.find((q) => q.id === id)
}
