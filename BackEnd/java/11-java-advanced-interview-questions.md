# Java Advanced Interview Questions — 70 High-Level Q&A

> Companion to `10-java-interview-questions.md`. Covers architect/principal-level depth:
> Microservices, Reactive, Advanced JVM, Hibernate deep dives, Kafka, Cloud-native, API design, DDD/CQRS.
> Assumes you can already answer the 80 fundamentals.

---

## Section 1: Microservices & Distributed Systems (Q1-Q12)

### Q1. What are the core challenges of microservices that don't exist in a monolith?

| Challenge | Why it's hard |
|-----------|--------------|
| **Network failures** | Service calls can time out, fail, or return partial results |
| **Distributed transactions** | No single ACID boundary across services |
| **Data consistency** | Each service owns its DB; eventual consistency is the norm |
| **Service discovery** | Instances come and go; clients must find healthy nodes |
| **Distributed tracing** | A single request hops N services; hard to debug without correlation IDs |
| **Configuration drift** | Each service has config; centralized management needed |
| **Testing** | Contract tests, integration tests across service boundaries |

---

### Q2. What is the Circuit Breaker pattern?

**Answer:** Wraps a remote call. The circuit has three states: **Closed** (requests pass through), **Open** (requests fail fast without calling the remote service, after failure threshold is exceeded), **Half-Open** (lets a probe request through to test recovery). Prevents cascading failures — if ServiceB is slow/down, Circuit Breaker in ServiceA stops hammering it. Implementations: **Resilience4j** (preferred for Spring Boot), Hystrix (deprecated).

```java
@CircuitBreaker(name = "orderService", fallbackMethod = "fallback")
public Order getOrder(String id) { ... }

public Order fallback(String id, Exception e) {
    return Order.defaultEmpty(id);
}
```

---

### Q3. What is the difference between Circuit Breaker, Retry, and Bulkhead?

| Pattern | Purpose | When to use |
|---------|---------|-------------|
| **Circuit Breaker** | Stop calling a failing service; fail fast | Service is known-down or consistently slow |
| **Retry** | Retry transient failures with backoff | Temporary blips (network glitch, brief timeout) |
| **Bulkhead** | Isolate resources per service (thread pools, semaphores) | Prevent one slow dependency from exhausting all threads |
| **Rate Limiter** | Cap requests per time window | Protect downstream from bursts |

Combine all four with Resilience4j's annotations/decorators.

---

### Q4. How do microservices handle distributed transactions?

**Answer:** Two main patterns:
- **Saga Pattern**: Break the transaction into local transactions, each publishing an event. If one step fails, compensating transactions roll back prior steps. Two variants: **Choreography** (services react to events) and **Orchestration** (a central saga coordinator drives the flow).
- **Two-Phase Commit (2PC)**: Coordinator asks all participants to prepare, then commit. Rarely used in microservices — it blocks resources, doesn't scale, and coordinators become SPOFs.

Most teams prefer the **Saga + eventual consistency** approach. Use **Outbox Pattern** to atomically persist the event alongside the local DB change.

---

### Q5. What is the Outbox Pattern and why is it needed?

**Answer:** A service must atomically update its DB **and** publish an event to a message broker. If you do both separately, you risk: DB committed but event lost (crash between them). The Outbox Pattern: write the event to an `outbox` table in the **same DB transaction** as your domain change. A separate process (CDC via Debezium, or a polling publisher) reads the outbox table and publishes to Kafka/RabbitMQ. Guarantees **at-least-once delivery**.

---

### Q6. What is Service Discovery? Types?

| Type | How it works | Example |
|------|-------------|---------|
| **Client-side** | Client queries a registry, picks an instance, calls it directly | Netflix Eureka + Ribbon |
| **Server-side** | Client calls a load balancer, which queries the registry | AWS ALB + ECS Service Discovery |
| **DNS-based** | Service registry updates DNS; clients resolve via DNS | Kubernetes (kube-dns / CoreDNS) |

In Kubernetes, service discovery is built in — a `Service` object gets a stable DNS name; individual pods register/deregister automatically.

---

### Q7. How does an API Gateway differ from a load balancer?

| Feature | API Gateway | Load Balancer (L4/L7) |
|---------|------------|----------------------|
| Routing | Based on URL path, headers, method | IP/port or basic URL |
| Auth/AuthZ | JWT validation, OAuth token introspection | No |
| Rate limiting | Yes | Rarely |
| Request transformation | Can rewrite headers, body | No |
| Aggregation | Can fan-out and merge multiple service calls | No |
| SSL termination | Yes | Yes |

Examples: **Spring Cloud Gateway**, Kong, AWS API Gateway, Nginx (basic).

---

### Q8. What is a sidecar pattern?

**Answer:** A secondary container deployed alongside the main service container (in the same pod in Kubernetes). The sidecar handles cross-cutting concerns — service mesh proxying (Envoy in Istio), log shipping, secret injection, or metrics scraping. The main service doesn't need to know about these concerns. It's the foundation of **service meshes** (Istio, Linkerd) which add mTLS, tracing, and traffic management transparently.

---

### Q9. What is eventual consistency? How do you reason about it?

**Answer:** In a distributed system, writes to different nodes eventually converge, but there is a window where replicas disagree. You accept this in exchange for availability and partition tolerance (CAP theorem — you can't have all three). To reason about it: (1) define acceptable staleness, (2) use **idempotent operations** so retries are safe, (3) use **optimistic locking** (`@Version` in JPA) to detect conflicts, (4) design UIs to handle "pending" states, (5) use **event sourcing** to reconstruct state from an ordered log.

---

### Q10. How do you implement distributed tracing?

**Answer:** Each incoming request gets a **trace ID**; each service call within that request gets a **span ID**. These propagate in headers (W3C `traceparent`, or Zipkin's `X-B3-*`). Spans are reported to a collector. Stack: **Micrometer Tracing** (Spring Boot 3+) + **OpenTelemetry** exporter → **Jaeger** or **Zipkin** or cloud vendor (AWS X-Ray, Datadog). Spring Boot auto-instruments `@RestTemplate`, `WebClient`, and Kafka consumers/producers.

---

### Q11. What is CQRS and when does it make sense?

**Answer:** **Command Query Responsibility Segregation** — split the write model (commands that change state) from the read model (queries). The write side enforces business rules and emits events; the read side maintains denormalized projections optimized for queries. Benefits: query models can be tailored to UI needs, independent scaling, different storage engines. When to use: complex domains with read/write performance mismatch, many different read views. When **not** to use: simple CRUD — the dual-model overhead isn't worth it.

---

### Q12. What is Event Sourcing?

**Answer:** Instead of storing current state, store the **sequence of events** that led to it. Reconstruct state by replaying events. Benefits: full audit log, temporal queries ("what was the state at time T?"), easy event replay for new projections. Trade-offs: more complex reads (need projections/snapshots), schema evolution is hard, event store becomes critical infra. Often paired with CQRS. Implementations: **Axon Framework**, EventStoreDB, Kafka as an append-only log.

---

## Section 2: Reactive Programming & WebFlux (Q13-Q20)

### Q13. What is reactive programming? Core concepts?

**Answer:** A programming paradigm based on asynchronous **data streams** and backpressure. Core concepts:
- **Publisher**: emits items
- **Subscriber**: consumes items
- **Backpressure**: subscriber signals how many items it can handle, preventing overflow
- **Non-blocking I/O**: a small thread pool handles many concurrent connections (vs. one-thread-per-request)

In Java: **Project Reactor** (`Mono<T>` = 0 or 1 item, `Flux<T>` = 0 to N items). Spring WebFlux is built on it.

---

### Q14. When should you choose WebFlux over Spring MVC?

| Choose WebFlux | Choose Spring MVC |
|---------------|------------------|
| Many concurrent connections with blocking I/O (HTTP calls, DB) | Simpler, synchronous code paths |
| Streaming responses (SSE, WebSocket) | JDBC/JPA — blocking drivers dominate |
| Microservices making many parallel downstream calls | Team not familiar with reactive |
| R2DBC or reactive MongoDB | Traditional relational DBs without reactive driver |

WebFlux shines for **I/O-bound, high-concurrency** scenarios. CPU-bound work gets no benefit. Never block inside a reactive pipeline — use `subscribeOn(Schedulers.boundedElastic())` to offload.

---

### Q15. What is the difference between `Mono` and `Flux`?

| Type | Emits | Think of it as |
|------|-------|---------------|
| `Mono<T>` | 0 or 1 item | A reactive `Optional` or `CompletableFuture` |
| `Flux<T>` | 0 to N items | A reactive `Stream` or `List` |

```java
Mono<User> user = userRepository.findById(id);         // 0 or 1
Flux<User> users = userRepository.findAll();            // 0 to N
Flux<Long> ticks = Flux.interval(Duration.ofSeconds(1)); // infinite stream
```

---

### Q16. What is backpressure and how does Reactor handle it?

**Answer:** Backpressure is the mechanism by which a subscriber signals to the publisher how many items it can consume. Without it, a fast publisher overwhelms a slow subscriber (buffer overflow, OOM). Reactor uses the **Reactive Streams** protocol: `Subscription.request(n)` asks for N items. Strategies when demand is insufficient: **buffer** (hold items), **drop** (discard when full), **latest** (keep only the latest), **error** (throw). Use `onBackpressureBuffer()`, `onBackpressureDrop()` operators to choose.

---

### Q17. How do you combine multiple reactive streams?

| Operator | Behavior |
|----------|---------|
| `zip(a, b)` | Waits for one item from each, combines them pairwise |
| `merge(a, b)` | Interleaves items from both streams as they arrive |
| `concat(a, b)` | Exhausts `a` first, then subscribes to `b` (sequential) |
| `flatMap` | Subscribes to inner publishers concurrently |
| `concatMap` | Subscribes to inner publishers one at a time (ordered) |
| `combineLatest(a, b)` | Emits when either stream emits, using latest from both |

---

### Q18. How do you do error handling in reactive streams?

```java
Flux.just(1, 2, 3)
    .map(i -> { if (i == 2) throw new RuntimeException(); return i; })
    .onErrorReturn(-1)           // replace error with fallback value
    .onErrorResume(e -> Flux.just(0))  // switch to fallback stream
    .onErrorContinue((e, v) -> log.warn("Skipping {}", v))  // skip & continue
    .retry(3)                    // retry up to 3 times
    .retryWhen(Retry.backoff(3, Duration.ofSeconds(1)));  // exponential backoff
```

Never swallow errors silently. Use `doOnError` for side-effect logging before recovery.

---

### Q19. What is `subscribeOn` vs `publishOn`?

| Operator | Affects |
|----------|---------|
| `subscribeOn(Scheduler)` | The thread that **subscribes** (source emission) — changes where the upstream runs |
| `publishOn(Scheduler)` | The thread for **downstream operators** after the call — switches execution context mid-pipeline |

```java
Flux.fromIterable(list)
    .subscribeOn(Schedulers.boundedElastic())  // source runs on elastic pool
    .map(expensiveTransform)
    .publishOn(Schedulers.parallel())          // map and below run on parallel pool
    .subscribe(result -> ...);
```

---

### Q20. How does WebFlux handle SSE (Server-Sent Events)?

```java
@GetMapping(value = "/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
public Flux<ServerSentEvent<String>> stream() {
    return Flux.interval(Duration.ofSeconds(1))
        .map(seq -> ServerSentEvent.<String>builder()
            .id(String.valueOf(seq))
            .event("message")
            .data("tick-" + seq)
            .build());
}
```

The connection stays open; Netty pushes events as the Flux emits. Client uses `EventSource` JS API. Use for real-time dashboards, notifications, live feeds.

---

## Section 3: Advanced JVM & Performance (Q21-Q28)

### Q21. How does JIT compilation work?

**Answer:** The JVM interprets bytecode initially, profiling method call frequency. Methods that cross a **hotspot threshold** (C1 at ~1,500 invocations, C2 at ~10,000) are compiled to native machine code with increasingly aggressive optimizations: **inlining**, **escape analysis** (stack-allocate short-lived objects), **dead code elimination**, **loop unrolling**, **intrinsics**. Tiered compilation (Java 7+) uses C1 for quick wins and C2 for maximum optimization. You can inspect with `-XX:+PrintCompilation` and JITWatch.

---

### Q22. What is escape analysis and how does it help?

**Answer:** JIT analysis that determines if an object's lifetime is confined to a method (doesn't "escape" to other threads or returns). If so, the JVM can: (1) **stack-allocate** the object instead of heap-allocating (no GC pressure), (2) **scalar replace** it (break into individual fields on the stack), (3) **eliminate synchronization** on lock objects that never escape (lock elision). The result: fewer GC pauses for short-lived objects. Enabled by default; disable with `-XX:-DoEscapeAnalysis` to benchmark its effect.

---

### Q23. What is GraalVM and native image?

**Answer:** **GraalVM** is a polyglot JVM with an advanced JIT (Graal compiler). Its **native image** tool AOT-compiles Java to a standalone native binary (no JVM needed at runtime). Benefits: **fast startup** (ms vs. seconds), **low memory footprint** — ideal for serverless/containers. Limitations: reflection/dynamic proxies must be declared in config files, no runtime class loading, some frameworks need special support. Spring Boot 3+ has first-class native support via Spring AOT processing.

---

### Q24. How do you diagnose a Java production performance problem?

**Step-by-step:**

1. **High CPU**: take a **JFR (Java Flight Recorder)** recording → open in JDK Mission Control. Identify hot methods. `jstack -l <pid>` for thread dumps.
2. **Memory leak/OOM**: `-XX:+HeapDumpOnOutOfMemoryError`, analyze with **Eclipse MAT** or **VisualVM**. Find dominator tree, retained heap by class.
3. **GC pressure**: parse GC logs (`-Xlog:gc*`). Look for long pause times, frequent full GCs, rapid old gen growth.
4. **Thread contention**: repeated `BLOCKED` threads in dumps, same lock object. Check for `synchronized` bottlenecks; switch to `ReentrantLock` with `tryLock`.
5. **I/O wait**: check thread states for `WAITING`/`TIMED_WAITING` on network/DB calls.
6. **Async profiling**: use `async-profiler` for CPU + allocation profiles without safepoint bias.

---

### Q25. What is false sharing and how do you fix it?

**Answer:** CPU caches operate in **cache lines** (~64 bytes). If two threads write to different variables that happen to reside on the same cache line, every write invalidates the other CPU's cache line, causing expensive cache coherence traffic — **false sharing**. Fix: pad fields so each lives on its own cache line. Java 8+: `@Contended` annotation on fields (requires `-XX:-RestrictContended`). Alternatively, use `LongAdder` over `AtomicLong` for high-contention counters — it internally stripes across multiple cells.

---

### Q26. What is JVM safepoint and how does it affect profiling?

**Answer:** A **safepoint** is a point where all JVM threads are paused for GC, deoptimization, or thread dumps. Traditional profilers sample at safepoints only — causing **safepoint bias** (they miss time spent between safepoints, e.g., tight native loops). `async-profiler` uses OS signals to sample at any instruction, not just safepoints. When profiling, always use an async profiler for CPU analysis to get an unbiased picture.

---

### Q27. What is Project Loom and how do Virtual Threads change the threading model?

**Answer:** Project Loom (shipped in Java 21 as stable) introduces **Virtual Threads** — lightweight user-space threads managed by the JVM's scheduler on top of **carrier threads** (platform threads). Key properties:
- Create millions: `Thread.ofVirtual().start(task)` or `Executors.newVirtualThreadPerTaskExecutor()`
- Blocking I/O unmounts the virtual thread from the carrier — the carrier is free for other virtual threads
- **Pinning**: virtual thread stays mounted if it synchronizes on `synchronized` and blocks (use `ReentrantLock` instead, or wait for fixes in future Java releases)
- **Thread locals** still work but can be expensive at scale — prefer `ScopedValue` (Java 21 preview)
- For Spring Boot: set `spring.threads.virtual.enabled=true` in Spring Boot 3.2+

---

### Q28. What is ahead-of-time (AOT) compilation vs. JIT?

| Aspect | JIT (Just-in-Time) | AOT (Ahead-of-Time) |
|--------|-------------------|---------------------|
| When compiled | At runtime (after warmup) | Before deployment |
| Startup time | Slow (needs warmup) | Fast (native binary ready) |
| Peak throughput | Higher (profile-guided optimizations) | Slightly lower |
| Memory | JVM overhead | Lower footprint |
| Dynamic features | Full reflection, proxies | Restricted (need config) |
| Use case | Long-running services | Serverless, CLI, containers |

---

## Section 4: Hibernate & JPA Deep Dive (Q29-Q36)

### Q29. What is the N+1 query problem and how do you fix it?

**Answer:** Fetching N entities and then issuing 1 extra query per entity to load a related association = N+1 queries total.

```java
// N+1: 1 query for orders + N queries for each order's items
List<Order> orders = orderRepo.findAll();
orders.forEach(o -> o.getItems().size()); // triggers N queries
```

**Fixes:**
1. `JOIN FETCH`: `SELECT o FROM Order o JOIN FETCH o.items`
2. `@EntityGraph`: `@EntityGraph(attributePaths = {"items"})`
3. `FetchType.EAGER` on the relation (blunt; can cause over-fetching)
4. `@BatchSize(size = 25)` on collection: Hibernate fetches in batches
5. DTO projections with `SELECT NEW` for read-only cases

---

### Q30. What are the Hibernate entity states?

| State | Description |
|-------|-------------|
| **Transient** | New object, no ID, not in persistence context |
| **Persistent (Managed)** | In the persistence context — changes are tracked and auto-flushed |
| **Detached** | Was persistent, now outside the session — changes NOT tracked |
| **Removed** | Marked for deletion, will be deleted on flush |

Transitions: `persist()` → Transient→Persistent; `detach()`/close session → Detached; `merge()` → re-attach a detached object; `remove()` → Removed.

---

### Q31. What is the first-level and second-level cache in Hibernate?

| Cache | Scope | Default |
|-------|-------|---------|
| **First-level (Session cache)** | Per `EntityManager` / `Session` instance | Always on |
| **Second-level (L2 cache)** | Shared across sessions in the same `SessionFactory` | Off by default |
| **Query cache** | Caches query result sets (IDs or scalars) | Off, requires L2 |

L2 cache providers: **EhCache**, **Caffeine**, **Redis** (via Redisson). Enable with `@Cache(usage = CacheConcurrencyStrategy.READ_WRITE)` on the entity. Be careful: stale data, cluster invalidation complexity.

---

### Q32. What is optimistic vs pessimistic locking in JPA?

| Strategy | How | When |
|----------|-----|------|
| **Optimistic** | `@Version` field; on update, checks version matches; throws `OptimisticLockException` on conflict | Low contention, most reads |
| **Pessimistic Read** | `SELECT ... FOR SHARE` — others can read but not write | Moderate contention |
| **Pessimistic Write** | `SELECT ... FOR UPDATE` — exclusive lock; others blocked | High contention, must not lose |

```java
@Version
private int version; // JPA manages this automatically
```

Optimistic locking is preferred — doesn't hold DB locks; retryable at application level.

---

### Q33. What is the difference between `save()`, `persist()`, and `merge()` in Hibernate?

| Method | Source | Behavior |
|--------|--------|---------|
| `persist()` | JPA | Makes transient → managed; must be in a transaction; entity must not have an ID |
| `save()` | Hibernate | Like persist but returns the generated ID immediately; can be called outside a tx (but risky) |
| `merge()` | JPA | Copies detached object state into a new managed instance; returns the managed copy |
| `saveOrUpdate()` | Hibernate | Insert or update based on whether the ID is present |

Prefer JPA methods (`persist`, `merge`) for portability.

---

### Q34. What is lazy loading and when does `LazyInitializationException` occur?

**Answer:** Lazy loading defers loading of related entities until accessed. `LazyInitializationException` occurs when you access a lazy collection/association **after the Session/EntityManager is closed** — the proxy tries to load from DB but there's no active session.

**Fixes:**
1. **Open Session in View** (anti-pattern — keep session open for the whole request): degrades performance
2. **Fetch the data you need** in the service layer before the session closes (`JOIN FETCH`, `@EntityGraph`)
3. **DTO projections**: don't return entities outside the transaction boundary
4. **`Hibernate.initialize(entity.getCollection())`** while session is open

---

### Q35. How do you handle database migrations with Spring Boot?

| Tool | Approach |
|------|---------|
| **Flyway** | Sequential versioned SQL scripts (`V1__init.sql`, `V2__add_column.sql`). Simple, SQL-first. |
| **Liquibase** | XML/YAML/JSON changelogs. Database-agnostic, rollback support, more complex. |

Best practice: check migrations into version control, run in CI, never modify an already-applied migration, test against a real DB (use **Testcontainers** in integration tests).

---

### Q36. What is the difference between `@OneToMany(fetch=LAZY)` and `@ElementCollection`?

| Aspect | `@OneToMany` | `@ElementCollection` |
|--------|-------------|---------------------|
| Target | Another entity (has its own lifecycle) | Value objects / embeddables (no ID, no lifecycle) |
| Table | Separate entity table | Separate collection table |
| Cascading | Yes (`CascadeType`) | Automatic (owned entirely) |
| Use when | Related entities with own identity | List of strings, enums, or value objects |

---

## Section 5: Kafka & Messaging (Q37-Q44)

### Q37. What is Kafka and how does it differ from a traditional message queue?

| Aspect | Kafka | Traditional MQ (RabbitMQ, JMS) |
|--------|-------|-------------------------------|
| Model | Log-based publish-subscribe | Queue (message deleted after consumed) |
| Message retention | Configurable retention period | Deleted after ACK |
| Consumers | Each consumer group maintains its own offset | Competing consumers share the queue |
| Throughput | Very high (sequential disk I/O) | Lower |
| Replayability | Yes — seek to any offset | No |
| Ordering | Per-partition only | Per-queue (usually) |
| Use case | Event streaming, log aggregation, event sourcing | Task queues, RPC, work distribution |

---

### Q38. What is a Kafka partition and why does it matter?

**Answer:** A topic is split into **partitions** — ordered, immutable sequences of records. Partitions enable **parallelism**: each partition is consumed by at most one consumer in a consumer group at a time. More partitions → more consumers in a group → higher throughput. The partition key determines which partition a message lands in — same key → same partition → ordering guaranteed. Too few partitions = bottleneck; too many = overhead (Zookeeper/Kraft file handles, replication).

---

### Q39. What does `at-most-once`, `at-least-once`, and `exactly-once` mean in Kafka?

| Guarantee | How | Risk |
|-----------|-----|------|
| **At-most-once** | Commit offset before processing | Message lost if consumer crashes after commit |
| **At-least-once** | Commit offset after processing (default) | Duplicate processing if consumer crashes after process, before commit |
| **Exactly-once** | Idempotent producer + transactional consumer | Most complex; use Kafka transactions (`isolation.level=read_committed`) |

For most apps: **at-least-once + idempotent processing** is the pragmatic choice.

---

### Q40. How does Spring Kafka work?

```java
// Producer
@Autowired KafkaTemplate<String, Order> kafkaTemplate;
kafkaTemplate.send("orders", order.getId(), order);

// Consumer
@KafkaListener(topics = "orders", groupId = "order-processor")
public void consume(Order order, @Header(KafkaHeaders.RECEIVED_PARTITION) int partition) {
    processOrder(order);
}
```

Configure via `application.yml`: `spring.kafka.bootstrap-servers`, `spring.kafka.consumer.group-id`, `spring.kafka.consumer.auto-offset-reset`. Use `@EnableKafka` and `KafkaAutoConfiguration`. Dead Letter Topics (DLT) for error handling via `@RetryableTopic`.

---

### Q41. What is consumer lag and how do you monitor it?

**Answer:** **Consumer lag** = latest offset in partition - consumer group's committed offset = number of unprocessed messages. High lag means consumers can't keep up with producers. Monitor with: `kafka-consumer-groups.sh --describe`, **JMX metrics**, or dedicated tools (Burrow, Kafka UI, Datadog). Alert when lag exceeds a threshold or grows continuously. Remediation: scale consumers (up to partition count), optimize processing, add partitions.

---

### Q42. What is Kafka Streams?

**Answer:** A Java library for **stateful stream processing** directly on Kafka (no separate cluster). Provides higher-level abstractions: `KStream` (record stream), `KTable` (changelog stream, like a materialized view), joins, windowed aggregations, state stores (backed by RocksDB, replicated to Kafka). Runs inside your application — no Flink/Spark needed for moderate complexity. Use for real-time aggregations, enrichments, and transformations.

---

### Q43. How do you ensure message ordering in a distributed system?

**Answer:** Kafka guarantees ordering **within a partition**. Strategies: (1) Use a **consistent partition key** (e.g., `customerId`) so all events for one customer go to one partition. (2) Use a **single-partition topic** only if throughput allows. (3) For cross-service ordering: use **sequence numbers** or **timestamps** in messages and sort on the consumer side. (4) Design for **idempotency** — processing an out-of-order duplicate should be safe. Perfect global ordering at scale is impractical; design around it.

---

### Q44. What is the Saga pattern choreography vs. orchestration?

| Aspect | Choreography | Orchestration |
|--------|-------------|--------------|
| Control | Distributed — services react to events | Centralized — a saga orchestrator drives steps |
| Coupling | Low — services don't know each other | Orchestrator knows all participants |
| Visibility | Hard — flow implicit in event chain | Easy — orchestrator can be visualized |
| Failure handling | Each service issues compensating events | Orchestrator coordinates compensations |
| Tools | Pure Kafka events | Axon Framework, Temporal, Conductor |

Choreography suits simple flows; orchestration for complex multi-step transactions.

---

## Section 6: Cloud-Native Java (Q45-Q52)

### Q45. What does "cloud-native" mean for a Java application?

**Answer:** 12-factor principles applied to Java:
1. **Config via environment variables** (not files in the jar)
2. **Stateless** — no in-memory session, no local file state
3. **Health endpoints** — `/actuator/health` for liveness/readiness probes
4. **Graceful shutdown** — drain in-flight requests on `SIGTERM`
5. **Containerized** — small Docker image, non-root user
6. **Observability** — structured logs (JSON), metrics (Micrometer → Prometheus), traces (OpenTelemetry)
7. **Fast startup** — native image or optimized JVM (spring.jvm.optimizations)

---

### Q46. How do you configure Spring Boot for Kubernetes readiness and liveness probes?

```yaml
# application.yml
management:
  endpoint:
    health:
      probes:
        enabled: true
  health:
    livenessState:
      enabled: true
    readinessState:
      enabled: true
```

```yaml
# k8s deployment
livenessProbe:
  httpGet:
    path: /actuator/health/liveness
    port: 8080
  initialDelaySeconds: 30
readinessProbe:
  httpGet:
    path: /actuator/health/readiness
    port: 8080
  initialDelaySeconds: 10
```

The app moves itself to **not-ready** (OUT_OF_SERVICE) during graceful shutdown, allowing Kubernetes to drain connections before termination.

---

### Q47. How do you build a small Docker image for a Spring Boot app?

**Layered jar approach:**
```dockerfile
FROM eclipse-temurin:21-jre AS base
WORKDIR /app
# Layered jar — dependencies rarely change
ARG JAR_FILE=target/*.jar
COPY ${JAR_FILE} app.jar
RUN java -Djarmode=layertools -jar app.jar extract

FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=base /app/dependencies/ ./
COPY --from=base /app/spring-boot-loader/ ./
COPY --from=base /app/snapshot-dependencies/ ./
COPY --from=base /app/application/ ./
USER 1001
ENTRYPOINT ["java", "org.springframework.boot.loader.launch.JarLauncher"]
```

Layers: stable (JDK libraries) change less often than snapshot dependencies, which change less than application code — improves Docker cache hit rate.

---

### Q48. What is Micrometer and how does it relate to Prometheus/Grafana?

**Answer:** **Micrometer** is a vendor-neutral metrics facade for JVM apps (like SLF4J for logging). Spring Boot Auto-configures it. Instrument code: `Counter`, `Timer`, `Gauge`, `DistributionSummary`. Export to: Prometheus (pull), Datadog, InfluxDB, CloudWatch (push). Prometheus scrapes `/actuator/prometheus`, stores time-series data. **Grafana** queries Prometheus and renders dashboards. Spring Boot exposes JVM, HTTP, DB, and cache metrics out of the box.

---

### Q49. How do you implement structured logging in Spring Boot?

**Answer:** Structured logging emits JSON instead of plain text — parseable by log aggregators (ELK, Splunk, Loki). Spring Boot 3.4+ supports native structured logging:

```yaml
logging:
  structured:
    format:
      console: ecs   # Elastic Common Schema
```

Or use **Logstash Logback Encoder**:
```xml
<appender name="json" class="ch.qos.logback.core.ConsoleAppender">
  <encoder class="net.logstash.logback.encoder.LogstashEncoder"/>
</appender>
```

Always include: `traceId`, `spanId`, `service`, `level`, `message`. Use MDC (`MDC.put("userId", id)`) to add context.

---

### Q50. How does Spring Cloud Config work?

**Answer:** A centralized config server that serves application properties from a Git repo, Vault, or file system. Clients (`spring-cloud-config-client`) fetch config at startup via `/configserver/{app}/{profile}`. Benefits: environment-specific config without rebuilding images, audit trail in Git, secrets via Vault integration. For Kubernetes: **ConfigMaps + Secrets** are the native alternative; Spring Cloud Kubernetes Config can mount them directly.

---

### Q51. What is a Blue-Green deployment and how does it relate to Spring Boot?

**Answer:** Maintain two identical production environments: **Blue** (live traffic) and **Green** (new version). Deploy to Green, test, then switch router/load balancer to send traffic to Green. If issues arise, roll back instantly to Blue. Spring Boot helps via: health/readiness probes (Kubernetes won't switch traffic until Green is ready), `spring.lifecycle.timeout-per-shutdown-phase` for graceful drain, and feature flags (`@ConditionalOnProperty`) to control behavior without deployment.

---

### Q52. What is Spring Boot Actuator? Key endpoints?

| Endpoint | Purpose |
|----------|---------|
| `/health` | Liveness, readiness, component status |
| `/metrics` | Micrometer metrics (or use `/prometheus` for scraping) |
| `/env` | Active properties (caution: may expose secrets) |
| `/beans` | All Spring beans in context |
| `/mappings` | All `@RequestMapping` routes |
| `/loggers` | View/change log levels at runtime (without restart) |
| `/threaddump` | Current thread states |
| `/heapdump` | Download a heap dump |
| `/info` | Build info, git commit, custom metadata |

**Always** secure actuator endpoints in production: `management.endpoints.web.exposure.include=health,info,metrics`.

---

## Section 7: API Design & Best Practices (Q53-Q60)

### Q53. What makes a good REST API design?

**Key principles:**

| Principle | Example |
|-----------|---------|
| **Nouns for resources** | `GET /orders/{id}`, not `GET /getOrder?id=` |
| **HTTP verbs semantically** | `GET` (safe, idempotent), `POST` (create), `PUT` (replace), `PATCH` (partial update), `DELETE` |
| **Proper status codes** | `201 Created`, `400 Bad Request`, `404 Not Found`, `409 Conflict`, `422 Unprocessable` |
| **Versioning** | `/v1/orders` (URI) or `Accept: application/vnd.api.v1+json` (header) |
| **Consistent error format** | RFC 9457 Problem Details: `{ type, title, status, detail, instance }` |
| **Pagination** | Cursor-based for large datasets; `Link` headers for pages |

---

### Q54. What is the difference between `PUT` and `PATCH`?

| Method | Behavior | Idempotent? |
|--------|---------|-------------|
| `PUT` | Replace the entire resource with the request body | Yes |
| `PATCH` | Partially update — only fields in the request body change | Depends on implementation |

`PUT` to `/orders/1` with `{status: "SHIPPED"}` would null out all other fields not included. `PATCH` with the same body updates only `status`. Use **JSON Merge Patch** (RFC 7396) or **JSON Patch** (RFC 6902) for `PATCH` semantics.

---

### Q55. How do you design for API versioning?

| Strategy | Pros | Cons |
|----------|------|------|
| **URI versioning** (`/v1/`) | Simple, cacheable, visible in logs | URL proliferation |
| **Header versioning** (`Accept: application/vnd.app.v1+json`) | Clean URLs | Harder to test in browser |
| **Query param** (`?version=1`) | Easy to override | Pollutes URLs |
| **No versioning (evolving contract)** | No breaking changes by design | Requires strict backward compatibility |

Best practice: **URI versioning** for external APIs. Never break existing versions without a deprecation window (minimum 6 months). Use Spring's `@RequestMapping(path = "/v1/...")` on base classes.

---

### Q56. How do you implement pagination and sorting in Spring Data?

```java
// Controller
@GetMapping("/orders")
public Page<OrderDto> list(
    @RequestParam(defaultValue = "0") int page,
    @RequestParam(defaultValue = "20") int size,
    @RequestParam(defaultValue = "createdAt,desc") String[] sort) {
    Pageable pageable = PageRequest.of(page, size, Sort.by(sort));
    return orderService.findAll(pageable);
}
```

For large datasets, prefer **cursor-based pagination** (WHERE `id > lastId`) over offset pagination — offset degrades at high page numbers (full table scan to skip rows).

---

### Q57. What is OpenAPI (Swagger) and how do you use it in Spring Boot?

**Answer:** OpenAPI 3.0 is a standard for describing REST APIs in YAML/JSON. Add `springdoc-openapi-starter-webmvc-ui` dependency — Spring Boot auto-generates the spec from your controllers and annotations. Access at `/swagger-ui.html`. Annotate with `@Operation`, `@Parameter`, `@ApiResponse` for richer docs. Generate client SDKs from the spec (OpenAPI Generator). Keep the spec in source control as the contract for consumer-driven contract testing.

---

### Q58. What is GraphQL and when does it make sense over REST?

| Aspect | REST | GraphQL |
|--------|------|---------|
| **Data fetching** | Fixed response shape per endpoint | Client specifies exact fields needed |
| **Over/under-fetching** | Common — extra fields or multiple calls | Avoided — one query, exact data |
| **Multiple resources** | Multiple round trips | Single query with nested types |
| **Caching** | HTTP caching works naturally (GET) | Harder — usually POST requests |
| **Learning curve** | Low | Medium (schema, resolvers, N+1 risk) |
| **Best for** | Simple CRUD, public APIs, caching-heavy | Complex UIs, mobile (bandwidth), BFF layer |

Spring supports GraphQL via **Spring for GraphQL** (`@QueryMapping`, `@MutationMapping`).

---

### Q59. What is Idempotency and how do you implement it in APIs?

**Answer:** An operation is **idempotent** if applying it multiple times has the same effect as applying it once. `GET`, `PUT`, `DELETE` are inherently idempotent. `POST` is not. For non-idempotent POSTs (payments, order creation): (1) client sends a unique **idempotency key** in a header (`Idempotency-Key: <UUID>`). (2) Server stores `(key → response)` in a cache/DB. (3) If the same key is retried, return the stored response. This safely handles network retries without double charges.

---

### Q60. What is the difference between synchronous REST and asynchronous messaging? When to choose?

| Scenario | Synchronous REST | Async Messaging (Kafka/RabbitMQ) |
|----------|-----------------|----------------------------------|
| Response needed immediately | Yes | No (use callbacks/polling) |
| Tight coupling acceptable | Yes | No |
| Producer needs to know consumer succeeded | Yes | Only with response topics |
| Fan-out to multiple consumers | No | Yes |
| High throughput, decoupled scaling | Poor | Excellent |
| Long-running background tasks | No | Yes |
| Event-driven / audit trail | No | Yes |

Rule of thumb: **user-facing reads/writes** → REST. **Background processing, notifications, integrations** → messaging.

---

## Section 8: Testing & Quality (Q61-Q70)

### Q61. What is the testing pyramid and how does it apply to Spring Boot?

```
        [E2E / Integration]        — Few, slow, expensive
            [API / Component]      — Moderate
        [Unit tests]               — Many, fast, cheap
```

| Layer | Spring Boot | Goal |
|-------|------------|------|
| **Unit** | JUnit 5 + Mockito (no Spring context) | Test logic in isolation |
| **Slice** | `@WebMvcTest`, `@DataJpaTest`, `@JsonTest` | Test one layer without full context |
| **Integration** | `@SpringBootTest` + Testcontainers | Real DB, real HTTP, full context |
| **Contract** | Pact / Spring Cloud Contract | Verify API contract between services |
| **E2E** | Selenium, Playwright, REST-assured | Full user journey |

---

### Q62. What is `@WebMvcTest` and when do you use it?

**Answer:** Loads only the web layer: controllers, `@ControllerAdvice`, filters, and `WebMvcConfigurer`. Does NOT load service beans — use `@MockBean` for them. Faster than `@SpringBootTest`. Use for: testing controller logic, request/response serialization, validation, error handling, security rules.

```java
@WebMvcTest(OrderController.class)
class OrderControllerTest {
    @Autowired MockMvc mvc;
    @MockBean OrderService service;

    @Test void getOrder_returns200() throws Exception {
        when(service.findById("1")).thenReturn(new Order("1"));
        mvc.perform(get("/orders/1"))
           .andExpect(status().isOk())
           .andExpect(jsonPath("$.id").value("1"));
    }
}
```

---

### Q63. What is Testcontainers and why is it valuable?

**Answer:** A library that spins up **real Docker containers** (Postgres, Kafka, Redis, etc.) during tests, runs tests against them, then tears them down. Eliminates the gap between mocked behaviour and real infrastructure behaviour. Used with `@SpringBootTest` or directly with JUnit 5's `@Testcontainers` + `@Container` annotations. Spring Boot 3.1+ has first-class integration: declare a `ConnectionDetails` bean from a Testcontainer, and Spring auto-configures the `DataSource`/broker using it.

---

### Q64. How do you test Kafka consumers/producers?

```java
@SpringBootTest
@EmbeddedKafka(partitions = 1, topics = {"orders"})
class OrderConsumerTest {
    @Autowired KafkaTemplate<String, Order> producer;
    @Autowired OrderRepository repo;

    @Test void consumedOrderIsSaved() throws Exception {
        producer.send("orders", new Order("1", "PENDING")).get();
        await().atMost(5, SECONDS)
               .until(() -> repo.findById("1").isPresent());
    }
}
```

Use `@EmbeddedKafka` for unit/integration tests. Use Testcontainers with a real Kafka image for closer-to-production fidelity.

---

### Q65. What is mutation testing and how is it different from code coverage?

| Metric | What it measures | Pitfall |
|--------|-----------------|---------|
| **Code coverage** | Lines/branches executed by tests | Tests that execute but don't assert = 100% coverage, 0% quality |
| **Mutation testing** | Whether tests DETECT code changes (mutations) | Slower to run |

**PITest** (Java) introduces mutations (flip conditionals, change return values) and runs your test suite. If a mutation is not caught (killed) by any test, that test is insufficient. Mutation score of 70%+ is a meaningful quality gate. Run in CI on changed code only for performance.

---

### Q66. What is consumer-driven contract testing?

**Answer:** In a microservices world, provider teams often break consumer APIs unknowingly. Contract testing flips the model: **consumers** define the contracts (what they need), providers verify their implementation satisfies those contracts. Tool: **Pact** (or Spring Cloud Contract). Workflow: (1) Consumer writes a Pact test, publishes the contract to a **Pact Broker**. (2) Provider CI retrieves contracts and runs **provider verification tests**. Breaks are caught before deployment, not in production.

---

### Q67. How do you test `@Transactional` behaviour?

**Answer:** `@DataJpaTest` runs each test in a transaction and rolls it back after, keeping the DB clean. For tests that need to verify post-commit effects (e.g., `@TransactionalEventListener`, second-level cache), you need actual commits: (1) use `@Commit` on the test method, or (2) use a `TransactionTemplate` to control transaction boundaries manually, or (3) use Testcontainers with a real DB and no auto-rollback. Never test transactional boundary behavior with mocks — it lies.

---

### Q68. What is ArchUnit?

**Answer:** A library to enforce **architectural rules** as unit tests. Write rules like "services should not depend on controllers", "classes in the `domain` package must not import from `infrastructure`", "all `@Controller` classes must be in the `web` package". Rules run in milliseconds (analyzes bytecode). Great for enforcing hexagonal/onion/layered architecture boundaries and preventing architecture erosion over time.

```java
@Test void domainMustNotDependOnInfrastructure() {
    noClasses().that().resideInAPackage("..domain..")
        .should().dependOnClassesThat().resideInAPackage("..infrastructure..")
        .check(importedClasses);
}
```

---

### Q69. What is a good strategy for integration test data management?

| Strategy | How | When |
|----------|-----|------|
| **Test data builders** | Fluent builders that set sensible defaults | Unit + integration tests |
| **`@Sql` / `@BeforeEach` inserts** | Insert known data before each test | Slice tests |
| **Testcontainers + Flyway** | Fresh DB per test run, schema applied by Flyway | Full integration tests |
| **Database per test class** | Separate schema/catalog | Parallel test runs |
| **Avoid shared test data** | Shared state causes flaky tests | Always |

---

### Q70. What are the most important quality gates to enforce in CI?

| Gate | Tool | Threshold |
|------|------|-----------|
| **Build & unit tests** | Maven/Gradle + JUnit | Must pass |
| **Code coverage** | JaCoCo | ≥ 80% line/branch |
| **Static analysis** | SpotBugs, PMD, Checkstyle | 0 high-severity |
| **Dependency vulnerability scan** | OWASP Dependency-Check, Snyk | 0 critical CVEs |
| **Mutation testing** | PITest | ≥ 70% kill rate on changed code |
| **Architecture rules** | ArchUnit | Must pass |
| **Performance regression** | JMH benchmarks (opt.) | Within 5% of baseline |
| **Contract verification** | Pact / Spring Cloud Contract | Must pass |

---

## Advanced Self-Test Checklist

Before a principal/architect-level interview, be ready to explain:

- [ ] Saga pattern: choreography vs. orchestration with a concrete failure scenario
- [ ] Outbox pattern and why dual-write is broken without it
- [ ] Circuit breaker state machine and when each state transition fires
- [ ] Reactive backpressure: how `request(n)` flows from subscriber to publisher
- [ ] JIT compilation tiers: when does C1/C2 kick in and what optimizations do they apply
- [ ] GraalVM native image constraints: what breaks and how to fix it (reflection config)
- [ ] Virtual threads: pinning problem and when to use `ReentrantLock` vs `synchronized`
- [ ] N+1 query detection: how to spot it in Hibernate's SQL logs and fix with `JOIN FETCH`
- [ ] Kafka partition assignment: how consumer groups rebalance, and what cooperative rebalancing is
- [ ] Exactly-once Kafka semantics: idempotent producer + transactional consumer
- [ ] CQRS: how the write model publishes events that update read projections
- [ ] Event sourcing: snapshot strategy for performance, schema evolution challenges
- [ ] Spring Boot health probes: difference between liveness and readiness, when to fail each
- [ ] Structured logging + distributed tracing: how `traceId` propagates through Kafka consumer headers
- [ ] ArchUnit: how to encode and enforce hexagonal architecture boundaries
- [ ] Contract testing: Pact broker workflow from consumer test to provider verification
- [ ] API idempotency: storage strategy for idempotency keys, TTL considerations
- [ ] Optimistic locking retry strategy: `@Retryable(OptimisticLockException.class)` pattern

---

*Pairs with `10-java-interview-questions.md`. Last updated: 2026.*
