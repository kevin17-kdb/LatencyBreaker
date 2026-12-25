# LatencyBreaker

A Linux release check for a C++20 price-time order book. Replay the same burst on two revisions, inspect where latency changed and keep the input that reproduces it.

**[Download the offline dashboard](https://github.com/kevin17-kdb/LatencyBreaker/raw/refs/heads/main/LatencyBreaker.html)** · [Recorded benchmark](web/benchmark.json) · [Pull request check](.github/workflows/replay.yml)

### Real data and AI

Open **Real data** in the top navigation. The standalone viewer runs locally, including the machine learning model. Only **Start capture** connects to the exchange. No order placement or account credentials are involved.

- **Live depth.** Choose BTCUSDT or ETHUSDT and start capture. The browser requests [Binance partial book depth](https://developers.binance.com/docs/binance-spot-api-docs/web-socket-streams) at 100 ms intervals. The first snapshot seeds the book. One local order represents each of up to 20 visible levels per side. A changed quantity becomes a cancel and replacement. Disappearing levels become cancels. A level can leave the visible window without actually being cancelled. This reconstruction cannot recover individual orders, queue position, executions or exchange latency. The browser uses price units of 0.01 USDT and base quantity units of 0.00001, rejecting unsupported precision. Availability varies by network and region. The stop target is 2,048 events or 60 seconds. Save the burst to preserve it before changing sources.
- **Your logs.** Choose CSV or LB01. Files must be at most 1 MiB and contain 1–16,384 events. Use one instrument per file, raw comma-separated fields without quotes, positive 32-bit order IDs, integer price ticks and quantity units. Use a unique ID for each new live order. The importer checks field validity, not book history. Start with the initial resting orders when replaying a partial log. Rows are processed in order without original interarrival delays.

```csv
op,id,price,qty
bid,1,10000,20
ask,2,10001,5
market_buy,3,0,2
cancel,1,0,0
market_sell,4,0,1
```

- **Measured CSV.** Append columns named baseline_ns and candidate_ns with nonnegative times for the same event in each build. At least 80 rows enable immediate analysis in the browser. Try **Replay lab → Model accuracy & explanation → Export measured CSV**, then upload that CSV in **Real data**. The input timings are for exploration only. The saved binary burst contains just order events.
- **C++ comparison.** Run `python3 serve.py --base HEAD~1 --head HEAD` with two compatible trusted commits on Linux. Open [the dashboard](http://127.0.0.1:8042), choose **Real data**, load or capture events, then **Run C++ replay**. Only the order fields go to the loopback server. It remeasures both builds with artificial faults disabled and saves the inputs and report in runs/ui. Use different revisions with actual book changes for a meaningful release check. With no revision arguments both builds use the same working tree.

**AI analysis** appears above the trace. A depth-three regression tree trains on the first 70% of the current trace to predict candidate minus baseline latency using operation, size, price and operation streak. Training targets are clipped at the first and 99th percentiles. The remaining 30% are held out in message order. The panel highlights the highest predicted group only if it has at least five held-out matches, positive observed mean delay and lower overall mean absolute error than predicting the training median. This exploratory model runs on 80–65,536 measured events. Correlations do not establish causality. The statistical release check remains independent.

**Optional language model.** Start a local OpenAI-compatible chat endpoint on 127.0.0.1 port 11434. Launch `python3 serve.py --model MODEL` using its installed model name. Open **Model accuracy & explanation → Ask local AI for a fix**. Only numeric aggregates go to the local endpoint. No patch is executed. The separate command-line helper below can also review source diffs.

### Try the replay in one minute

Open the downloaded HTML in a modern browser. The two saved comparisons use the same 1,024 messages and return the same trade and final-book digest.

1. Choose **Delay injected**. A synthetic cancellation delay pushes paired p99 up 213.9%. All nine batches exceed the 25% limit.
2. Select **Inspect cancellations**. All ten of the largest delays are cancellations. Message 94, for order 59, adds 11,110 ns. Click any chart position to open just the messages in that bin.
3. Choose **Clean rerun**. The same input without the artificial delay produces a 4.2% paired p99 change. One batch crosses the limit, below the eight needed to fail.

The recordings show how a change can preserve matching correctness while hurting performance. They measure a synthetic workload on a shared host. The clean recording uses the same local revision on both sides. Its local Git ID is not a public commit. Export burst saves the full binary input. Import report opens a new report.json. Use Linux for new measurements.

The chart groups per-message timings into bins. Switch between mean, median and peak to see how averaging affects the apparent size of a spike. The small lines on the percentile cards show the candidate's nine batch results. Market buys and sells are grouped together. The burst contains 703 adds, 242 cancellations and 79 market orders.

Run the optional UI behavior checks with Node.js 18+ using `node tests/dashboard.cjs` and `node tests/dashboard.cjs --offline`.

## Run locally

Use Linux on a little-endian machine, GCC 12+, Git and Python 3.10+. No Python packages, database, cloud credentials or JavaScript build are needed.

```bash
git clone https://github.com/kevin17-kdb/LatencyBreaker.git
cd LatencyBreaker
python3 serve.py
```

Open [127.0.0.1:8042](http://127.0.0.1:8042). **New replay** compares two compiled copies of your working tree. Try **Deep cancellation** with 1,024 messages and seed 42, then **Clean build** with the same settings. The opening report is always the saved example. The saved-run selector switches recordings without starting a benchmark. Restart after changing source. To compare trusted commits in the UI, launch with `python3 serve.py --base HEAD~1 --head HEAD`. The server reads only the web directory for static assets and stores measurements under runs/ui.

## Command line

```bash
# Synthetic regression. Exit 1 is expected when detected.
python3 lb.py --fault 1 --seed 42 --shrink --perf --out runs/demo

# Same input without the artificial delay
python3 lb.py --input runs/demo/burst.lb --out runs/control

# Search across two revisions, then remeasure the selected burst
python3 lb.py --base HEAD~1 --head HEAD --size 4096 --search 10 --out runs/change
```

The exit code is zero for a pass. A detected regression or execution error fails the command. Check the log and report before interpreting a failure. Use separate output folders for each comparison. When search times out without a confirmed case, the gate still checks the initial generated burst. A pass covers only the sampled inputs.

Both commits must contain a compatible **src/book.hpp**. The current replay harness and compiler flags are held constant. No checkout is changed. Only compile trusted code on your machine. External repositories require an adapter implementing the same Message and Book API.

| Artifact | Use |
| --- | --- |
| report.json | Import into the dashboard for paired percentiles, message timings, control drift and optional counters |
| burst.lb | Exact replay input. Supply the original commits and fault ID separately |
| small.lb | Rechecked delta-debugging result when available. It can equal the input if reduction was unstable |
| samples.gz | Raw nanoseconds as little-endian uint64, ordered by replay pair, baseline then candidate, then message index |
| search.json | Attempts and successful generator parameters for search runs |

LB01 starts with ASCII LB01 followed by 16-byte records. Each has four little-endian unsigned 32-bit integers for operation, ID, integer price and quantity. Operations 0–4 are bid, ask, cancel, market buy and market sell. Missing cancellations are no-ops, duplicate live IDs are ignored and market residuals expire. Generated cancellations can reference already filled orders. Shrinking preserves the remaining bytes, so check that a reduced input still exercises the intended cause.

## Measurement method

- Pin to one permitted logical CPU with Linux affinity, or select one with `--cpu`. Two warm-ups per version precede 63 measured AB/BA pairs. Each replay starts empty. The native loop writes to preallocated buffers using CLOCK_MONOTONIC_RAW. Timer and fault dispatch costs are included. This measures service time without queueing or network traffic.
- Compare trade and final queue digests every pair. A mismatch aborts. A digest is a sanity check, not a proof of equivalence.
- Shared-host scheduling made raw tails noisy. Each batch takes the median of seven timings at each message position, then nearest-rank p50, p99 and p99.9 across positions. Cards summarize nine batches by median. The timeline uses per-position medians across batches. These repeatable percentiles suppress isolated spikes. Inspect raw samples for intermittent stalls. For short bursts p99.9 approaches the maximum.
- Calibrate with ten baseline-vs-baseline bursts. The limit is the larger of 25% and 1.5 times the largest absolute median paired p99 drift. At least eight of nine paired p99 increases must exceed it. The median paired change can differ from the ratio of the two displayed p99 values. A noisy environment can hide real regressions.
- The search varies cancel rate, market fraction, price spread, bid fraction, operation repetition and max quantity. It resamples one parameter of a high-scoring parent or starts fresh, with fresh message seeds. The orchestration is Python. C++ handles generation, matching and timing. Screening uses three batches of three, followed by an independent full comparison on the same input. Reduction removes contiguous chunks and retests. It does not guarantee a global minimum.

## Recorded experiment · 25 December 2026

Shared Linux environment, AMD EPYC 7763 as reported by the guest, logical CPU 0, GCC 14.2, -O3. One seed schedule, 1,024 messages, 1.5 seconds wall time per strategy per fault, stopping on confirmation. Both strategies share the first generated burst and alternate which runs first by fault. The ten triggers use two synthetic costs, a temporary buffer or an arithmetic loop. Several triggers are easy enough for the first random burst. These are not ten independent real-world bugs.

| Check | Observation |
| --- | --- |
| Mutation vs random | **10/10 vs 10/10**. No demonstrated search advantage |
| Unchanged builds | **0/50** held-out alarms at 25%. Too few trials to establish a production rate |
| Reduction | 18 of 20 recorded witnesses became shorter. Two mutation cases retained all 1,024 messages |
| Saved cancellation demo | 291 ns to 922 ns repeatable p99, 9/9 batches above threshold, 34 messages after reduction |
| External validation | No accepted upstream regressions or backend team trials yet |

This is a promising prototype. Further search tuning is paused. The next evidence needed is an accepted finding across three external order books and a pilot with at least one of five teams.

### Reproduce the experiment

```bash
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release -DSANITIZE=ON
cmake --build build
ctest --test-dir build --output-on-failure
cp build/libreplay.so build/a.so
cp build/libreplay.so build/b.so
python3 -m unittest
python3 controls.py
python3 search.py --seconds 1.5 --seed 42
python3 shrink.py
```

With GCC alone, replace the first four commands with `mkdir -p build && g++ -std=c++20 -O3 -shared -fPIC -fno-gnu-unique src/replay.cpp -o build/a.so`. To test separately, run `g++ -std=c++20 -fsanitize=address,undefined -no-pie src/test.cpp -o build/test && build/test`. Shrinking deep queues may take minutes. New benchmark files stay in runs/benchmark. The UI displays the committed snapshot until you deliberately replace web/benchmark.json and web/controls.json and rebuild with `python3 standalone.py`.

## Diagnosis and verification

With perf installed and permitted, `--perf` collects whole-process cache misses, branch misses and page faults for repeated replays of each build in separate processes. Startup and driver work contribute. Missing or restricted counters are reported explicitly. No counters were available for the saved run.

Optional local model integration expects an OpenAI-compatible JSON chat endpoint on 127.0.0.1 port 11434. Run `python3 advise.py BASE HEAD runs/change/report.json --model MODEL` with actual revisions and an installed model. It sends a truncated book diff and timing evidence to that local endpoint and records elapsed model time, a hypothesis, a proposed patch and six generator parameters. Review them before using `--params` with `--search`. No patch is applied automatically. Model benefit has not been measured.

After reviewing and committing a fix, run `python3 verify.py BASE BAD FIXED runs/change/burst.lb`. It tests the fixed header under sanitizers and requires the original regression to reproduce and the fixed revision to fall within the same limit. For synthetic faults use the CLI demo sequence instead.

Pull requests use GitHub-hosted Linux runners and upload evidence. Shared runners are noisy. For release decisions rerun trusted revisions on a quiet dedicated Linux machine. This public repository does not send arbitrary PR code to a personal runner. Make the check required in branch protection if you want merges blocked.
