/**
 * Seeded question bank: GAD (Grundlagen: Algorithmen und Datenstrukturen).
 * OWNER: Teammate D. Content is written by us (no copied lecture material).
 *
 * SERVER-ONLY: contains the key claims (the answers). The UI must get questions
 * from GET /api/questions, which strips them. Never import this from src/components.
 *
 * "Teach Kai" frame: every question opens with Kai, an AI classmate, stating a
 * confidently wrong take (`opening`, which voices the `planted` misconception).
 * The learner has to set Kai straight. `planted.correctedBy` is the key claim
 * whose coverage means Kai's belief is fixed. Probes are written in Kai's voice:
 * curious and a bit lost, never giving the answer.
 *
 * Keywords drive the offline heuristic grader (DEMO_MODE / fallback):
 *   claims: ≥2 distinct keyword hits → covered, 1 → partial, 0 → missing.
 *   misconceptions: any hit in the LATEST answer that is not negated ("doesn't loop forever" is not a hit).
 * Keep keywords lower-case. tests/api.test.ts pins the demo outcomes.
 */
import { QuestionSchema, type Question } from '../types/contracts'

const MC_OK_WITHOUT_CYCLES = {
  id: 'mc-ok-without-cycles',
  text: 'Negative edges are fine for Dijkstra as long as there is no negative cycle.',
  correction: 'That is true for Bellman-Ford, not Dijkstra: a single negative edge can already make Dijkstra return a wrong distance.',
  probe: 'So if my graph has one negative edge but no cycle anywhere, I can safely use Dijkstra? What could still go wrong?',
}

const raw: unknown[] = [
  {
    id: 'sp-dijkstra-pq',
    conceptId: 'shortest-paths',
    conceptName: 'Shortest paths',
    difficulty: 1,
    prompt: 'Why does Dijkstra’s algorithm use a priority queue, and what exactly is it ordered by?',
    opening:
      'Hey, quick GAD check before the exam. Dijkstra’s priority queue is sorted by edge weight, right? It just keeps grabbing the cheapest edge next. That’s the whole trick, isn’t it?',
    planted: { misconceptionId: 'mc-edge-weight-key', correctedBy: 'pq-key' },
    keyClaims: [
      {
        id: 'pick-min',
        label: 'Which node Dijkstra processes next',
        text: 'Each step processes the unvisited node with the smallest tentative distance from the source.',
        probe: 'Okay, so out of all the nodes still waiting, which one does Dijkstra grab next? And why that one?',
        keywords: ['smallest', 'minimum', 'closest', 'lowest', 'extract-min', 'extract min', 'tentative'],
      },
      {
        id: 'pq-efficiency',
        label: 'What the queue buys you',
        text: 'A priority queue makes finding and removing that minimum fast (O(log n)) instead of scanning all nodes (O(n)).',
        probe: 'Couldn’t I just keep the nodes in a normal list instead of a priority queue? What would that cost me at every step?',
        keywords: ['log', 'faster', 'efficient', 'scan', 'linear', 'heap', 'o(n)'],
      },
      {
        id: 'pq-key',
        label: 'The priority key',
        text: 'The key is the tentative distance from the source, which is updated (decrease-key) when a shorter path is found, not the weight of a single edge.',
        probe: 'When I put a node into the queue, which number do I use as its priority? And can that number change later?',
        keywords: ['distance from the source', 'distance from source', 'decrease-key', 'decrease key', 'tentative distance', 'updated', 'relax'],
      },
    ],
    misconceptions: [
      {
        id: 'mc-edge-weight-key',
        text: 'Dijkstra’s queue is ordered by individual edge weights.',
        correction: 'That is Prim’s algorithm. Dijkstra orders nodes by their tentative distance from the source: the length of the whole path, not one edge.',
        probe: 'Hmm, but say the cheapest edge in my queue hangs off a node that is already really far from the start. Is the end of that edge really the next-closest node?',
        keywords: ['by edge weight', 'cheapest edge', 'smallest edge', 'lightest edge'],
      },
    ],
    targetsMisconceptions: [],
    examples: [
      { label: 'weak', text: 'Yes, it is ordered by the cheapest edge, so it always takes the smallest edge next.' },
      {
        label: 'strong',
        text: 'Not quite, it is not ordered by the cheapest edge, that is Prim. Dijkstra always processes the unvisited node with the smallest tentative distance. A heap makes that extract-min O(log n) instead of a linear scan over all nodes. The key is the tentative distance from the source, and it is updated with decrease-key whenever we relax an edge and find a shorter path.',
      },
    ],
  },
  {
    id: 'sp-dijkstra-negative',
    conceptId: 'shortest-paths',
    conceptName: 'Shortest paths',
    difficulty: 2,
    prompt: 'Why can Dijkstra’s algorithm return wrong distances when the graph has negative edge weights?',
    opening:
      'I wrote in my notes that Dijkstra breaks on negative edges because it gets stuck in an infinite loop: the distances just keep going down forever. That’s why we need Bellman-Ford, right?',
    planted: { misconceptionId: 'mc-infinite-loop', correctedBy: 'negative-breaks' },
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
        probe: 'Hmm, but if all weights are ≥ 0, why can’t a path I find later ever beat a node that is already done?',
        keywords: ['non-negative', 'nonnegative', 'at least as', 'only increase', 'only get longer', 'can’t be shorter', 'cannot be shorter', "can't be shorter", 'never decrease', '≥ 0', '>= 0'],
      },
      {
        id: 'negative-breaks',
        label: 'What a negative edge breaks',
        text: 'A negative edge discovered later can create a shorter path to an already-finalized node, but Dijkstra never corrects it, so the distance is wrong.',
        probe: 'So imagine a node that is already done. What could a negative edge that I only reach later do to it?',
        keywords: ['later', 'shorter path', 'already', 'never correct', 'never goes back', 'too late', 'not updated', 'wrong distance'],
      },
    ],
    misconceptions: [
      {
        id: 'mc-infinite-loop',
        text: 'Dijkstra loops forever on negative edges.',
        correction: 'It terminates: every node leaves the queue once. It just returns wrong distances. Endless improvement is a negative-cycle problem.',
        probe: 'Wait, I just ran it on a tiny graph with one negative edge and it stopped after a few steps, but one distance looked off. How can it stop if it loops forever?',
        keywords: ['loop forever', 'infinite loop', 'loops forever', 'never terminate', 'never ends', 'runs forever', 'keep going down forever'],
      },
      {
        ...MC_OK_WITHOUT_CYCLES,
        keywords: ['as long as there is no negative cycle', 'only negative cycles', 'only a problem with cycles', 'fine without cycles'],
      },
    ],
    // Explaining what Dijkstra commits to (a node by its distance) confronts the "it's about edges" belief.
    targetsMisconceptions: ['mc-edge-weight-key'],
    examples: [
      {
        label: 'weak',
        text: 'Yes, Dijkstra always picks the closest node next. With negative edges it can loop forever because the distances keep decreasing.',
      },
      {
        label: 'strong',
        text: 'No, it doesn’t loop forever: it terminates, it just returns a wrong distance. Dijkstra settles the node with the smallest tentative distance and never updates it again. That is only safe with non-negative weights: any other path to that node goes through a node that is at least as far away, so it cannot be shorter. A negative edge discovered later can create a shorter path to an already settled node, and Dijkstra never goes back to correct it.',
      },
    ],
  },
  {
    id: 'sp-bellman-ford',
    conceptId: 'shortest-paths',
    conceptName: 'Shortest paths',
    difficulty: 3,
    prompt: 'Bellman-Ford handles negative edges. Why does it relax every edge exactly |V|−1 times, and what does it mean if a |V|-th round still improves a distance?',
    opening:
      'Bellman-Ford does |V|−1 rounds because each round finalizes one more node, so after |V|−1 rounds every node has been visited once. The extra round at the end is just a safety check, I think?',
    planted: { misconceptionId: 'mc-one-node-per-round', correctedBy: 'round-invariant' },
    keyClaims: [
      {
        id: 'simple-path-length',
        label: 'How long a shortest path can be',
        text: 'Without negative cycles a shortest path is simple, so it has at most |V|−1 edges.',
        probe: 'How many edges can a shortest path have at most, if it never repeats a node?',
        keywords: ['simple path', 'at most |v|-1', 'at most |v|−1', 'at most v-1', 'v-1 edges', 'v−1 edges', 'repeat a node', 'no repeated'],
      },
      {
        id: 'round-invariant',
        label: 'What round i guarantees',
        text: 'After round i, every shortest path that uses at most i edges has its correct distance.',
        probe: 'After the first round of relaxing every edge, which distances can I actually trust? And after the second?',
        keywords: ['after round', 'after i', 'i edges', 'after the k', 'k edges', 'one more edge', 'each round'],
      },
      {
        id: 'cycle-detect',
        label: 'What an extra improvement means',
        text: 'If a |V|-th round still lowers a distance, a negative cycle is reachable from the source and shortest paths are undefined.',
        probe: 'If everything should be final after |V|−1 rounds, what does it mean when a distance still drops in round |V|?',
        keywords: ['negative cycle', 'cycle', 'undefined', 'detect'],
      },
    ],
    misconceptions: [
      {
        id: 'mc-one-node-per-round',
        text: 'Bellman-Ford needs |V|−1 rounds because each round visits or finalizes one node.',
        correction: 'Each round relaxes every edge. After round i, all shortest paths with at most i edges are correct, and a simple shortest path has at most |V|−1 edges.',
        probe: 'But wait, in one round I relax every edge in the whole graph. If a round only handles one node, why would I touch all the edges?',
        keywords: ['visit each', 'one node per round', 'each round visits', 'one node each round', 'each node once', 'one more node', 'finalizes one'],
      },
      { ...MC_OK_WITHOUT_CYCLES, keywords: ['dijkstra would also work', 'dijkstra also works'] },
    ],
    targetsMisconceptions: ['mc-infinite-loop', 'mc-ok-without-cycles'],
    examples: [
      { label: 'weak', text: 'Yes, it needs |V|-1 rounds because there are |V| nodes and you visit each one once.' },
      {
        label: 'strong',
        text: 'No, a round does not handle one node; each round relaxes every edge. Without negative cycles a shortest path is a simple path, so it has at most |V|-1 edges. After round i every shortest path using at most i edges is correct, so |V|-1 rounds are enough. If round |V| still improves something, a negative cycle is reachable and shortest paths are undefined, so we detect it.',
      },
    ],
  },
  {
    id: 'hash-load-factor',
    conceptId: 'hashing',
    conceptName: 'Hashing',
    difficulty: 1,
    prompt: 'A hash table with chaining gets slower as you insert more keys. Why, and what do real implementations do about it?',
    opening:
      'My chained hash table got slow, but it can’t be collisions yet: collisions only happen once the table is full, right? So I’ll just wait until it’s full and then think about it.',
    planted: { misconceptionId: 'mc-collisions-when-full', correctedBy: 'chain-length' },
    keyClaims: [
      {
        id: 'load-factor',
        label: 'The quantity that matters',
        text: 'The load factor α = n/m (keys per bucket) grows as you insert without growing the table.',
        probe: 'Is there some ratio between keys and buckets I should be watching?',
        keywords: ['load factor', 'n/m', 'alpha', 'α', 'keys per bucket', 'ratio'],
      },
      {
        id: 'chain-length',
        label: 'Why lookups slow down',
        text: 'With a good hash function, the expected chain length is about α, so a lookup costs O(1 + α).',
        probe: 'When two keys land in the same bucket, what does a lookup have to do? How much work is that on average?',
        keywords: ['chain', 'longer', 'linked list', 'o(1 + α)', 'o(1+α)', 'o(1 + alpha)', 'collision'],
      },
      {
        id: 'resize',
        label: 'The fix',
        text: 'When α passes a threshold the table is resized (typically doubled) and all keys are rehashed; that costs O(n) once but O(1) amortized per insert.',
        probe: 'So what could the table do about its own size when it gets crowded? Wouldn’t that be super expensive?',
        keywords: ['resize', 'rehash', 'double', 'grow', 'amortized', 'amortised', 'bigger table'],
      },
    ],
    misconceptions: [
      {
        id: 'mc-collisions-when-full',
        text: 'Collisions only happen once the table is full.',
        correction: 'By the birthday paradox they start very early. With chaining, chains grow with the load factor long before anything is “full”.',
        probe: 'But with chaining, can the table even get “full”? Every bucket is a list. So what is happening when two keys land in the same bucket?',
        keywords: ['only when full', 'only when it is full', 'once it is full', 'when the table is full', 'until it is full', 'once the table is full'],
      },
    ],
    targetsMisconceptions: [],
    examples: [
      { label: 'weak', text: 'Yes, collisions only happen when the table is full, then everything is slow.' },
      {
        label: 'strong',
        text: 'No, collisions don’t only happen when the table is full, they start early. The load factor α = n/m grows. Each bucket has a chain of expected length α, so lookups cost O(1 + α) as chains get longer. Implementations resize, usually double the table and rehash every key, when α passes a threshold. That is O(n) once but amortized O(1) per insert.',
      },
    ],
  },
  {
    id: 'hash-tombstone',
    conceptId: 'hashing',
    conceptName: 'Hashing',
    difficulty: 2,
    prompt: 'In open addressing with linear probing, why can’t you just empty a slot when you delete a key?',
    opening:
      'Deleting from a linear-probing table is easy: set the slot back to empty and free the memory. Deletion is really just a memory thing, isn’t it?',
    planted: { misconceptionId: 'mc-delete-trivial', correctedBy: 'breaks-chain' },
    keyClaims: [
      {
        id: 'probe-stops',
        label: 'When a lookup stops',
        text: 'A lookup probes successive slots and stops at the first empty slot, concluding the key is absent.',
        probe: 'Walk me through a lookup with linear probing. When does it decide the key isn’t there?',
        keywords: ['empty slot', 'stops', 'stop at', 'until', 'probe sequence', 'probing'],
      },
      {
        id: 'breaks-chain',
        label: 'What emptying a slot breaks',
        text: 'Emptying a slot can cut the probe sequence, so keys inserted after it in the same run become unfindable.',
        probe: 'Suppose another key got placed after the one I deleted because of a collision. What happens when I look that one up now?',
        keywords: ['unfindable', 'stops early', 'further along', 'can’t be found', "can't be found", 'cannot be found', 'not found', 'breaks', 'lost', 'cut'],
      },
      {
        id: 'tombstone',
        label: 'The fix',
        text: 'Mark the slot with a tombstone (“deleted”): lookups skip over it, inserts may reuse it.',
        probe: 'So if I shouldn’t make the slot empty, what could I write into it instead so lookups keep going?',
        keywords: ['tombstone', 'deleted marker', 'marker', 'mark it', 'mark as deleted', 'lazy delet', 'skip'],
      },
    ],
    misconceptions: [
      {
        id: 'mc-delete-trivial',
        text: 'Deleting a key is only a memory question: just empty the slot.',
        correction: 'The real issue is correctness: lookups stop at the first empty slot, so emptying one can make other keys unfindable.',
        probe: 'Okay, memory freed, slot empty. But now lookups for some other keys say “not there”, and I never deleted those. How is that possible?',
        keywords: ['free the memory', 'frees memory', 'memory leak', 'just a memory', 'just empty the slot', 'set it to empty', 'set the slot back to empty'],
      },
    ],
    targetsMisconceptions: ['mc-collisions-when-full'],
    examples: [
      { label: 'weak', text: 'Yes, you can just set the slot back to empty, you only have to free the memory of the key.' },
      {
        label: 'strong',
        text: 'It’s not just about memory. A lookup keeps probing until it hits an empty slot and then stops. If you empty a deleted slot, keys that were placed further along the probe sequence become unfindable because the search stops early. Instead you mark the slot with a tombstone: lookups skip it and inserts can reuse it.',
      },
    ],
  },
]

export const QUESTIONS: Question[] = raw.map((q) => QuestionSchema.parse(q))

export function getQuestion(id: string): Question | undefined {
  return QUESTIONS.find((q) => q.id === id)
}
