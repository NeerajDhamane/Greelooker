# AI workspace

Reserved for GreeLooker's future Python inference and training work. There is no
running ML service or trained model in this folder yet. The existing chatbot and
recommendation engine remain in the backend and are rule based.

When the AI scaffold phase is approved, use this layout:

```text
ai/
  app/          # FastAPI serving and schemas
  training/     # Data preparation, training and evaluation
  tests/        # Inference contracts and evaluation checks
  data/         # Local/licensed datasets (ignored)
  models/       # Local model artifacts (ignored)
  pyproject.toml
  Dockerfile
```

Node owns browser authentication, product APIs and Postgres access. Future Node
requests to Python need explicit timeouts, model-version metadata and a tested
fallback to the existing rule engine. Keep datasets and model weights out of Git;
record their licences, provenance, storage location and versions in manifests.

Model selection, hosting and dataset decisions belong to the AI phase. No Python
runtime or dependency installation is needed for the current application.
