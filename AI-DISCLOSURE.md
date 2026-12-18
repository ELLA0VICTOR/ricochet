# AI disclosure

Codex through Fireworks Nexus, using Nexus Auto, wrote most of Ricochet’s
code and helped draft the documentation and run the checks. Victor directed
the work, reviewed it, and can explain the implementation and results.

No AI runs inside Ricochet. The CLI uses Playwright, adapter-defined browser
actions and network conditions, and counts from a read-only observer. It
does not call a model to run a test, assign a verdict, or export a spec.

See [NEXUS-LOG.md](NEXUS-LOG.md) for the build record.
