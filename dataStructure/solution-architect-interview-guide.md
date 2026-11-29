# Data Structures for Solution Architect Interviews

> A practical revision guide for choosing data structures in real systems. Keep answers short: explain the workload, choice, cost, and production trade-off.

## A Simple Answer Framework

For any data-structure question, answer these in order:

1. **Workload:** What operations dominate: lookup, ordered range, updates, priority, prefix, or traversal?
2. **Constraints:** How much data, how fast must it respond, and where does it live: process memory, shared cache, or durable storage?
3. **Choice:** Name the structure and the invariant that makes it fit.
4. **Trade-off:** State time and space costs, including whether they are average, worst-case, or amortized.
5. **Production:** Explain concurrency, persistence, distribution, failure, or stale-data behavior when relevant.

**Short answer template:** “For [dominant operation], I’d use [structure] because [invariant/cost]. It costs [space or slower operation]. In production I’d also handle [scale, concurrency, durability, or failure].”

## Quick Selection Guide

| Need | Start with | Practical trade-off |
|---|---|---|
| Index-based reads and sequential scans | Array / dynamic array | Fast indexed access and good locality; front or middle edits shift elements. |
| Exact lookup by key or membership | Hash map / set | Expected `O(1)` in memory; uses extra space, has no sorted range order, and is not shared across processes. |
| FIFO work in one process | Queue / deque | Use a head index or deque; repeated JavaScript `shift()` can cost `O(n)`. |
| Durable asynchronous work | Message broker / persistent queue | A process-local queue loses work on restart; define retries, ordering, deduplication, and backpressure. |
| Most-recently-used eviction | Hash map + doubly linked list | Average `O(1)` lookup and recency changes; capacity, TTL, concurrency, and persistence are separate concerns. |
| Repeated minimum/maximum or Top K | Heap / priority queue | Root peek `O(1)`, insert/remove `O(log n)`; arbitrary search is `O(n)`. |
| Ordered lookup and range scans | Balanced tree or database index | Ordered operations; actual database index type and costs depend on the engine. |
| Prefix search | Trie or search index | Trie lookup is `O(L)` for key length `L`, but can use substantial memory. |
| Relationships and paths | Graph, usually adjacency list | `O(V+E)` traversal; bound traversal depth and account for distributed storage. |
| Static range sums | Prefix sums | Build `O(n)`, query `O(1)`; updates are expensive. |
| Frequently updated range aggregates | Fenwick / segment tree | Typically `O(log n)` updates and queries; more implementation complexity. |
| Approximate membership before expensive storage lookup | Bloom filter | Saves lookups; false positives are possible, so confirm against the source of truth. |
| Dense set of bounded integer IDs | Bitset / bitmap | Very compact; only fits a known, bounded domain. |

## Practical Interview Questions

| Question | Short answer |
|---|---|
| How do you choose a data structure? | Start from the dominant operations, then check volume, latency, ordering, update rate, memory, and durability requirements. |
| Is `O(1)` lookup always fast in production? | No. It describes an in-memory operation; network, serialization, contention, and storage latency still matter. |
| Array or linked list for frequent inserts? | A list helps only when the target position/node is already known; arrays often win in practice through locality and lower allocation overhead. |
| Why is linked-list deletion not always `O(1)`? | Rewiring a known node is constant-time; finding the node or predecessor can take `O(n)`. |
| How would you implement an LRU cache? | Combine a map from key to node with a doubly linked list ordered by recency. |
| Is an LRU cache a complete distributed cache design? | No. Add shared storage, invalidation, TTL, capacity policy, concurrency control, and failure behavior as required. |
| How would you find the Top K items in a stream? | Keep a min-heap of size `k`: `O(n log k)` time and `O(k)` memory; define how distributed results are merged. |
| How would you schedule the next due task? | Use a min-heap by due time; use durable storage or a broker for restart recovery and multi-worker coordination. |
| How would you rate-limit a user across many service instances? | Use a token bucket or sliding window with atomic shared state, expiry, and a clear fail-open/fail-closed policy. |
| How would you build autocomplete? | Use a trie for prefix traversal or a search index for ranking and large-scale updates; measure memory and update needs. |
| How would you find the shortest unweighted path? | BFS with a queue and visited set; the first discovery gives the fewest edges. |
| When is BFS not enough for shortest path? | When edges have different costs; use Dijkstra for nonnegative weights, or another algorithm for negative weights. |
| How would you model user-to-user relationships? | Use a graph/adjacency list conceptually; at scale, partition storage, bound traversal, and precompute hot queries. |
| How would you support fast range sums with frequent updates? | Use a Fenwick or segment tree; static prefix sums are simpler when data rarely changes. |
| How would you sort data larger than memory? | External merge sort over disk-backed sorted runs, or push ordering into a database/search engine. |
| What pagination works for a changing large dataset? | Cursor pagination over a stable indexed order; offset pagination can become slow and produce shifting pages. |
| How do you avoid duplicate event processing? | Make consumers idempotent and persist message IDs or business keys; in-memory sets do not survive restarts. |
| How do you reduce expensive membership checks against a large store? | A Bloom filter can avoid many misses, but positives must still be verified. |
| What is a hot key or hot partition? | One key or shard gets disproportionate traffic; spread keys, shard the workload, cache carefully, or change the access pattern. |
| When is a local data structure insufficient? | When data must survive restarts, be shared across instances, exceed memory, or support coordinated concurrent updates. |
| Heap or balanced tree for priority work? | Heap for repeated best-item extraction; balanced tree when ordered lookup and range queries also matter. |
| Why not always use a trie for search? | Its memory and update cost may exceed the benefit; a database or search index may better fit ranking and operations. |
| How do you handle memory limits? | Bound capacity, define eviction or backpressure, estimate per-item overhead, and monitor actual memory and GC behavior. |
| What does amortized `O(1)` mean? | Some operations are expensive, but total work across a long sequence averages to constant time per operation. |
| How would you handle concurrent access to a shared map? | Use atomic operations or synchronization appropriate to the store; a process-local map does not coordinate other instances. |

## Scenario Prompts and Follow-Ups

Use these when answering as a candidate or interviewing another engineer.

| Scenario | Initial design | Follow-up questions |
|---|---|---|
| Build an LRU cache | Map + doubly linked list | Is capacity measured in entries or bytes? What happens on restart, concurrent writes, and stale values? |
| Build a job scheduler | Min-heap by due time | Must jobs survive restarts? How do retries, cancellation, duplicate delivery, and multiple workers work? |
| Build a distributed rate limiter | Token bucket with shared atomic counters | What is the key and time window? What happens if the limiter store is unavailable? |
| Build autocomplete | Trie or search index | How are ranking, updates, personalization, memory, and Unicode handled? |
| Find mutual connections | Graph traversal with bounded depth | How large is the graph? How fresh must results be? Can high-cost results be precomputed? |
| Deduplicate incoming events | Durable idempotency key / inbox | What is the deduplication window? What if processing succeeds but acknowledgement fails? |
| Find the top trending items | Bounded heap over counts or an aggregation pipeline | Is the answer exact or approximate? What is the time window and update rate? |
| Maintain live range totals | Fenwick or segment tree in one process; persistent aggregate at scale | How many updates and reads occur? Must updates be atomic or replicated? |

## Interviewer Checklist

Ask the candidate to clarify:

- Which operation is most frequent, and what is the expected data size?
- Is the complexity average, worst-case, or amortized? What assumptions make it true?
- Does the data need ordering, range queries, prefix search, or only exact lookup?
- Is the structure local, shared, or durable? What happens on restart or node failure?
- How are concurrency, duplicate requests, hot keys, memory limits, and backpressure handled?
- What is the simplest alternative, and what trade-off justifies the chosen design?

**Strong signals:** The candidate asks about workload before choosing, qualifies Big-O, separates an algorithmic structure from durable distributed infrastructure, and identifies failure modes.

**Warning signs:** Choosing by fashion, claiming unconditional `O(1)`, treating a local queue/cache as durable, or ignoring memory, concurrency, and failure behavior.

## 30-Minute Revision

1. Review the [data-structure study map](./README.md) and selection table above.
2. Answer the LRU, scheduler, rate-limiter, and autocomplete scenarios aloud.
3. For each answer, state one invariant, one complexity assumption, one trade-off, and one production concern.
4. Use the [core interview questions](./interview-questions.md) for coding-focused follow-up practice.

For deeper notes, revisit [hash tables](./hash-tables.md), [heaps](./heaps.md), [trees](./trees.md), [graphs](./graphs.md), [linked lists](./linked%20list/00.Linked%20Lists.md), and [stacks and queues](./Stacks%20and%20Queues/index.md).