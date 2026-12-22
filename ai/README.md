# GreeLooker local AI service

This service uses our versioned 1,000-record plant knowledge snapshot. There are
no external AI API calls, model downloads, embeddings services or external
inference dependencies. Training is local CPU supervised learning. The model
is a compact linear recommendation ranker with categorical interaction features,
initially trained on synthetic curated profiles and then fine-tuned with the
real catalog's rule-engine labels. Retrieval uses exact source identifiers for
recommendations and BM25-style lexical search for knowledge queries. Generated
recommendation explanations and care answers are constrained to retrieved fields. Name retrieval prioritizes full
common and scientific names, supports a unique one-edit spelling correction,
and abstains on ambiguous species or multiple plant mentions. Node validates
care answers against the same packaged source catalog. The local retrieval
regression set covers 22 name queries across two care fields, including spelling
errors, ambiguous names and unsupported queries. It improved from 28/44 correct
resolutions or abstentions to 44/44, with wrong-species answers dropping from
four to zero on this specific regression set.
This is a task-specific ranker and retrieval system, not an instruction-tuned LLM.

## Reproduce training and evaluation

From the monorepo root:

```powershell
python -m pip install -r ai/requirements-dev.txt
node ai/training/generate_training_data.cjs
python ai/training/train_recommender.py
Push-Location ai
python -m unittest discover -s tests -v
Pop-Location
```

The data generator calls the actual Node fallback functions and holds out entire
quiz configurations and synthetic curated plant profiles. The 1,200 query groups
use explicit sunlight as the primary observation and exclude incompatible light,
small-space size and balcony exposure candidates before ranking. It never reads user events or creates fake outcome labels.
`runs/training_data.json` is ignored by Git. The trained, inspectable JSON artifact
is `app/model.json`. Training exits unsuccessfully if held-out mean absolute
error exceeds 3 or top-three agreement falls below 90%. Startup verifies the
artifact version, catalog hash, feature schema and quality gate. The report
includes pre-fine-tuning and post-fine-tuning metrics. The current local model
was fitted on 960 query groups (55,393 eligible labels) and evaluated on 240
separate groups (7,808 labels), including unseen synthetic curated profiles.
The benchmark is agreement with the corrected eligibility and scoring rules. These metrics measure
agreement with the rule engine; actual plant outcomes require the Phase 5
feedback loop and regional validation described in `data/README.md`.

## Run locally

Generate a shared secret and put it in both the API's private environment and
Python's environment. From PowerShell in the repository root:

```powershell
$env:GL_AI_TOKEN = python -c "import secrets; print(secrets.token_urlsafe(32))"
$env:AI_RECOMMENDER_ENABLED = 'true'
$env:AI_SERVICE_URL = 'http://127.0.0.1:8000'
$env:AI_TIMEOUT_MS = '1500'
python -m pip install -r ai/requirements.txt
python -m uvicorn app.main:create_app --factory --app-dir ai --host 127.0.0.1 --port 8000
```

Use the same token in the Node process environment (`backend/.env`, or your
shell environment) and start Node in a separate terminal. The frontend still
uses the existing Node API. The flag defaults to false. No database credentials,
user IDs or personal information are sent to Python; only the recommendation
conditions and candidate plant attributes are transmitted. Missing or invalid
responses, timeouts and service outage fall back to the rule engine. After three
consecutive failures the circuit opens for 30 seconds and permits one probe.
Actual model version is recorded with quiz and chat recommendation requests.

## Container deployment

```powershell
docker build -t greelooker-ai:local ai
docker run --rm --name greelooker-ai -p 127.0.0.1:8000:8000 -e GL_AI_TOKEN greelooker-ai:local
```

For production, deploy on a private service network alongside Node, inject
`GL_AI_TOKEN` from the hosting secret manager, and set `AI_SERVICE_URL` to that
private service origin. Use TLS for traffic crossing hosts or trust boundaries.
The service runs as a non-root user, has bounded request sizes and concurrency,
validates inputs and authenticates inference and retrieval requests. `/health`
is the readiness and liveness endpoint; `/model-info` is authenticated. Do not
expose Python directly to browser clients. Start with the rule engine flag off,
verify readiness and model metadata, then enable and monitor the inference path.
Set `AI_RECOMMENDER_ENABLED=false` to roll back immediately. The container uses
only the packaged catalog and model at runtime.

## End-to-end acceptance

Run the standard `npm run check` and Python tests. With an explicitly disposable
Postgres database configured and migrated, run `node backend/scripts/verify-ai.js`
with `NODE_ENV=test`, `PHASE2_DISPOSABLE_DB=yes`, and a test `JWT_SECRET`. The
script launches Python, verifies quiz and chat results and stored model versions,
stops Python, and verifies the Node fallback. CI runs the same integration and
builds the container. Deployment and load testing still depend on your hosting.

## Phase 5: real-feedback learning

The quiz and chat collect helpful/not-helpful votes, which users can change or
withdraw. My Plants offers a check-in after 30 days and a confirmed removal
action. Adds and survival reports are linked to the recommendation that led to
the plant. Removal is tracked separately because removal alone does not establish
that a plant died. Explicit survival outcomes take precedence over votes and
adds for training; missing feedback is excluded. Only recommendation results
served after this migration have a frozen learning-feature snapshot.

The Node API immediately adjusts ranking within already eligible candidates based
on past feedback. A bounded adjustment uses exact plant and category signals.
The compatibility score remains intact. A stable 10% control cohort (configured
with `AI_CONTROL_PERCENT`) receives the packaged local model and unpersonalized
ranking. Both the cohort and model version are logged. `node backend/scripts/feedback-report.js`
reports observed exposure, add, vote and survival counts over 90 days by cohort
and model. A missing survival report is unknown, never a failed plant.

After applying `npm run db:migrate`, configure a private `AI_EXPORT_SECRET`
of at least 32 characters for the retraining process. Its database account
needs read access to the feedback tables, plant outcomes, recommendation records,
and events. The export removes direct user and request identifiers using stable
keyed hashes and includes structured growing conditions, frozen candidate facts,
and observed outcome labels. Keep generated `ai/runs` files and model artifacts
private. Export limits are 200,000 observed rows and training limits are 100
pairs per user and 100,000 total pairs. User text and contact data are excluded.

Run once, review the evaluation, or run the periodic worker on a single host:

```powershell
node backend/scripts/run-feedback-cycle.js
node backend/scripts/run-feedback-cycle.js --promote
node backend/scripts/run-feedback-cycle.js --watch --promote
```

`AI_RETRAIN_INTERVAL_HOURS` defaults to 24 and accepts 1–168. A filesystem lock
prevents overlapping runs on the same shared workspace. Run one worker per
model directory. Configure `GL_FEEDBACK_MODEL_DIR` as the same private
persistent volume for the trainer and inference service (read-only for the latter).
The service loads a new valid active file on the next request. The packaged
base model remains available for control and immediate rollback. Restore the
previous accepted model with `python ai/training/rollback_feedback.py` or use
`--baseline` to restore the original. A missing or invalid active artifact
causes inference to use the packaged model. When the packaged base version
changes, the worker evaluates feedback against the new base and preserves the
old residual artifact until a new candidate passes the quality gates.

Training fits a bounded pairwise ranking residual, splitting by whole users.
Promotion requires at least 30 training users, 10 held-out users, 100 training
pairs and 40 held-out requests containing different observed labels. The candidate
must improve mean user-level NDCG@3 by at least 0.01 against the current active
model and preserve hit rate@3. No model is promoted for insufficient evidence or
failed gates. The report is written to `ai/runs/feedback-evaluation.json`.
Offline metrics on observed feedback are affected by exposure bias; use the
cohort report to monitor actual behavior and survival. Real-user efficacy and
hosting capacity require live evidence. The test fixtures are artificial and
never written into the real-data export or active model directory.

## Phase 6: plant identification from photographs

The local service accepts JPEG, PNG or WebP photo bytes on `/predict/identify`.
Node authenticates uploads, limits them to 5 MB, verifies the file signature,
applies a rate limit and forwards only bytes to the private Python service.
Python decodes and verifies the format, rejects oversized, tiny, animated or
invalid images, corrects EXIF orientation, and uses the CPU ONNX model. Photos
are held in memory only; no request image, metadata or result is saved.
The authenticated `/vision-info` endpoint reports model scope and evaluation.

The trained vision artifact is separate from the recommendation ranker. It
uses local MobileNetV3 transfer learning with a newly trained classification
head. Unknown handling combines a dedicated unknown class, calibrated confidence,
and the separation between the two leading scores. Unsupported plants can still
be misclassified; review the confusion matrix and supported species list in
`app/vision/evaluation.json`. The benchmark is a held-out capture-time group and
observation split, not a guarantee of performance on independently collected
Indian houseplant photos. Neither disease diagnosis nor overall plant health is
inferred from these images. The previous fake dashboard health analysis now
shows species suggestions without changing the watering-derived health score.

Set `AI_VISION_ENABLED=true` in the Node environment after the local vision
service reports ready. The authenticated My Plants screen and Dashboard accept
photos. A low-confidence result has no species suggestions, and service outage
returns an explicit unavailable status. Only an exact scientific-name match is
linked to a database plant; a species match never selects a cultivar arbitrarily.
The purchase and collection-confirmation flow is part of Phase 7.

### Reproduce the vision training

The evaluated model, source manifest, and source licenses are included in
`app/vision/`. Raw datasets and pretrained weights remain in ignored `data/photo/`.
See `app/vision/LICENSE.md` for attribution and model license. Download the
original archive and pinned backbone from the following official data locations:

```powershell
New-Item -ItemType Directory -Force ai/data/photo
curl.exe -L --fail -o ai/data/photo/egypli.zip 'https://www.kaggle.com/api/v1/datasets/download/mahmoudshaheen1134/plant-leaf-image-dataset'
curl.exe -L --fail -o ai/data/photo/mobilenet.safetensors 'https://huggingface.co/timm/mobilenetv3_small_100.lamb_in1k/resolve/76b303ec28c466e9df37f4745dfb7aef20ab87ae/model.safetensors'
curl.exe -L --fail -o ai/data/photo/plantnet_metadata.csv 'https://zenodo.org/records/10419064/files/plantnet300K_metadata.csv?download=1'
curl.exe -L --fail -o ai/data/photo/species_metadata.csv 'https://zenodo.org/records/10419064/files/species_metadata.csv?download=1'
python -m pip install torch==2.11.0 torchvision==0.26.0 --index-url https://download.pytorch.org/whl/cpu
python -m pip install -r ai/requirements-vision-train.txt
python ai/training/prepare_egypli.py
python ai/training/prepare_plantnet.py
python ai/training/train_vision.py
```

Only data preparation requires network access. The training pipeline uses local
weights and photos. `prepare_egypli.py` verifies the source archive checksum and
caps capture-minute groups. The Pl@ntNet preparation filters CC BY-SA photos,
keeps one image per observation and uses published dataset splits. The model is
exported only if the holdout thresholds for accuracy, coverage and unknown
rejection pass. A failed gate leaves the existing deployed model in place.

Run `python -m unittest discover -s tests -v` from `ai/` and
`node backend/scripts/verify-vision.js` against the disposable PostgreSQL
database using the Phase 3–5 test environment. The latter starts the actual
local inference server and checks accepted, unknown, malformed, unauthorized
and unavailable outcomes. CI also tests the browser upload flow and Docker build.
With the original prepared test data available, run
`python ai/training/verify_vision_artifact.py` to confirm the exported ONNX
model reproduces the reported holdout metrics. The initial blended model covers
eight species; unsupported inputs can still be misclassified. The EgyPLI archive
folder named Palm conflicts with the paper's Plum label and is used only as an
unknown validation class, with no scientific-name claim.

## Phase 10 vision expansion evaluation

The current model was re-evaluated on all 623 previous holdout photos. The
actual ONNX predictions reproduced the documented 97.29% known top-one
accuracy, 98.80% accepted known accuracy and 87.40% unsupported rejection.

An additional 345 licensed, attributed Pl@ntNet observations were prepared for
Boston fern (Nephrolepis exaltata), burro's tail (Sedum morganianum) and African
marigold (Tagetes erecta). The expanded head retained the original frozen
feature extractor, selected weights and thresholds on the validation split,
and evaluated the actual candidate ONNX graph on 698 held-out images. It
preserved the exact original holdout membership and added 75 separate new
species observations.

The candidate achieved 96.17% known top-one, 99.20% accepted known accuracy
and 84.69% known coverage. Unsupported rejection was 83.86%, below the
predeclared release gate (85% minimum and at most 2.5 percentage points below
the existing benchmark). The eight-species released model remains active.
No candidate weights are published.

Source attribution is in training/vision_expansion_sources.json and the
rejected candidate report in training/vision_expansion_evaluation.json.
The expansion is reproducible using existing Phase 6 dataset assets:

    python ai/training/prepare_vision_expansion.py --base-manifest ai/app/vision/source_manifest.json --out ai/data/photo/expansion-manifest.json
    python ai/training/expand_vision.py --base ai/app/vision --manifest ai/data/photo/expansion-manifest.json --out ai/runs/vision-candidate

Use the pinned vision-training requirements and local CPU PyTorch. This
pipeline uses the existing ONNX feature extractor; no external AI API is
involved. Wider release coverage requires additional independent unknown and
regional validation data and successful acceptance gates.

## Catalog-scale photo identification

The catalog has 1,000 records, including named cultivars, hybrids and
infraspecific varieties. Photo coverage is measured against those exact
scientific names. A parent-species match is reported separately and cannot
automatically select a cultivar. The coverage report enumerates every catalog
record and marks unsupported entries explicitly.

The new acquisition pipeline uses existing licensed EgyPLI and Pl@ntNet-300K-v2
photos and targeted research-grade iNaturalist observations with CC BY, CC BY-SA
or CC0 image licenses. iNaturalist metadata requests are spaced according to
the provider's guidance and downloads use the public open-data image bucket.
An observation contributes at most one photo. iNaturalist observer groups are
assigned to splits before training; Pl@ntNet retains its published splits.
Exact file hashes, capture or observation groups and perceptual duplicate checks
are used to prevent leakage. Inadequate species remain unqualified.

Source references: https://zenodo.org/records/10419064,
https://www.inaturalist.org/pages/api%2Brecommended%2Bpractices,
https://registry.opendata.aws/inaturalist-open-data/.

The prepared candidate dataset includes 4,887 real attributed photos across
35 candidate species and unknown examples, including 380 additional
out-of-catalog photos from species-disjoint negative groups. The original
holdout membership is retained. All feature extraction, classifier fitting,
calibration and inference run locally on CPU. New classes must pass per-species
held-out precision and recall gates; unsupported candidate classes count
toward unknown rejection. The incumbent is retained if the aggregate release
gates or legacy-species gates fail.

Reproduce the data preparation and local model evaluation from the repository
root, after installing the pinned training requirements. Raw photos and
checkpoints stay under the ignored `ai/data/photo` and `ai/runs` directories.

```powershell
python ai/training/prepare_catalog_vision.py --out ai/data/photo/catalog-expansion-manifest.json --limit 40
python ai/training/prepare_vision_negatives.py --manifest ai/data/photo/catalog-expansion-manifest.json --out ai/data/photo/catalog-vision-manifest.json
```

For the stronger classifier, download the public DINOv2 Small Apache-2.0 weights
and config from https://huggingface.co/facebook/dinov2-small/tree/main into
`ai/data/photo/dinov2-small`. The weight SHA256 is
`ae1e99fcefd534ed978cdeb8326f08030c96e28b7a81ffcbc98a857c84d14be1`.
The training script loads local weights, exports and dynamically quantizes the
feature backbone, then fine-tunes a classification head using the real photo
features. Calibration uses validation photos with single-image inference,
matching production inference. Test images are kept separate from training
and calibration.

```powershell
$env:HF_HUB_OFFLINE='1'
python ai/training/train_catalog_primary.py --manifest ai/data/photo/catalog-vision-manifest.json --out ai/runs/catalog-vision-dino
```

The primary candidate's conservative thresholds failed to preserve legacy
coverage. The released consensus policy was calibrated on validation photos,
keeps the original model for validated legacy agreement/fallback decisions,
and replays the complete test split through the exported ONNX artifact. New
classes require at least 15 held-out observations, 50% recall and 90% precision.
A legacy class below 90% precision is retained only if its precision is at least
80%, improves by at least ten percentage points versus the incumbent on the
same expanded test data and preserves its recall. Aggregate old-species and
unknown-rejection gates also apply.

```powershell
python ai/training/calibrate_catalog_consensus.py --candidate ai/runs/catalog-vision-dino --manifest ai/data/photo/catalog-vision-manifest.json --out ai/runs/catalog-vision-final
python ai/training/prepare_vision_regression_holdout.py --manifest ai/data/photo/catalog-vision-manifest.json --out ai/data/photo/catalog-legacy-audit.json
```

Stage the base files and candidate extension in a new directory for the
independent audit. The audit command can evaluate an unpromoted candidate;
the normal application loader requires the integrity-checked audit manifest.
After the comparative audit passes, `package_catalog_vision.py` creates and
validates a new staging directory containing the complete release. It does not
overwrite any existing model.

```powershell
python ai/training/verify_legacy_audit.py --directory ai/runs/catalog-vision-release-check --manifest ai/data/photo/catalog-legacy-audit.json --out ai/runs/catalog-vision-release-check/independent-audit.json
python ai/training/package_catalog_vision.py --candidate ai/runs/catalog-vision-final --audit ai/runs/catalog-vision-release-check/independent-audit.json --audit-manifest ai/data/photo/catalog-legacy-audit.json --out ai/runs/catalog-release-package
```

The initial 23-species model, evaluation, source manifest and the independent
legacy audit are packaged under `app/vision/catalog-extension/`. The independent
audit preserves its absolute-domain failure and comparative release pass. The
report and both manifests are integrity-checked at startup. The original
eight-species artifact is retained as the fallback if the extension is missing
or invalid. The backend links only an unambiguous exact scientific-name record.

On 1,215 disjoint test photos, the exported model achieved 99.62% accepted known
accuracy, 81.72% known coverage, 98.61% out-of-scope rejection and 86.22% legacy
coverage (legacy accepted accuracy 99.37%). On the independent 111-photo audit,
accepted known accuracy was 100% and unknown rejection 87.10%, versus 72% and
40.32% for the incumbent. Both models failed to identify any of the 19 fresh
Malus domestica observations; Lavandula angustifolia recall was 56.67% versus 60%
for the incumbent. The absolute-domain gate therefore remains unmet. The
comparative audit and original leaf-photo regression gate passed.

Initial coverage measured against all 1,000 catalog records was 19 exact scientific
names, 108 additional parent-species-only records and 873 unsupported records.
Neither the catalog nor the model can establish cultivar identity from a
species-level photo. See `training/catalog_vision_coverage.json` for every item.

```powershell
python ai/training/verify_catalog_vision.py
python ai/training/catalog_vision_coverage.py --extension ai/app/vision/catalog-extension/evaluation.json --data ai/data/photo/catalog-vision-manifest.json --out ai/training/catalog_vision_coverage.json
```

Additional data can be prepared in bounded, resumable batches with `--all-exact`,
`--offset` and `--limit`. For large iNaturalist collections, use a licensed bulk
export rather than overwhelming the observation API. New catalog entries need
independent, correctly labelled real photographs before promotion.

### Cumulative local photo-identification batches

The latest accepted batch supports 105 species. The cumulative held-out set
contains 5,204 photos (2,453 known and 2,751 out of scope). Accepted known accuracy
is 98.12%, known coverage is 67.22%, and out-of-scope rejection is 96.66%.
The catalog coverage report records 84 exact scientific names, 221 additional
parent-species-only records and 695 unsupported records. The independent
111-photo audit still fails the absolute apple domain check.

The existing DINOv2 encoder is reused for each new classifier head. Each head
is fitted from attributed real photos and calibrated using its validation
split. Earlier accepted predictions take precedence unless a validation-calibrated disagreement guard abstains. Candidate species must
pass held-out recall and precision gates, and the cumulative result must
preserve existing accepted accuracy and reject unfamiliar photos. The
independent legacy audit is replayed before publishing a candidate.

```powershell
python ai/training/prepare_catalog_vision.py --base-manifest ai/app/vision/catalog-extension/source_manifest.json --include-parent-species --skip-attempted --exclude-manifest ai/app/vision/catalog-extension/independent-manifest.json --out ai/data/photo/catalog-next.json --limit 40
python ai/training/train_catalog_batch.py --manifest ai/data/photo/catalog-next.json --incumbent ai/app/vision --out ai/runs/catalog-next --cache ai/runs/catalog-vision-dino
python ai/training/verify_catalog_vision.py --directory ai/runs/catalog-next
python ai/training/verify_legacy_audit.py --directory ai/runs/catalog-next --manifest ai/app/vision/catalog-extension/independent-manifest.json --out ai/runs/catalog-next/independent-replay.json
python ai/training/package_catalog_vision.py --candidate ai/runs/catalog-next/catalog-extension --audit ai/runs/catalog-next/independent-replay.json --audit-manifest ai/app/vision/catalog-extension/independent-manifest.json --out ai/runs/catalog-next-package
```

The acquisition checkpoint, encoder features and checksum-keyed legacy-logit caches remain local. The cached decision evaluator is checked against actual ONNX predictions before the full held-out replay. Use
`--retry-insufficient` for previously attempted species with inadequate
independent licensed photos. For hundreds of taxa, use licensed bulk data
exports. Species-level evidence must never be used to claim a cultivar identity.

When broader holdouts reveal look-alike errors, run `calibrate_catalog_guard.py --candidate ai/runs/catalog-next --cache ai/runs/catalog-vision-dino --out ai/runs/catalog-next-guarded`. The guard can only abstain when the latest classifier strongly disagrees. Publish the guarded directory only after replaying both held-out and independent photo checks. On the 2,167-photo set, the new guard increased accepted known accuracy from 94.61% to 97.17% and unknown rejection from 89.97% to 94.64%, with known coverage changing from 81.55% to 79.31%.

The cumulative held-out results expose remaining class-level weaknesses, including Cenchrus longisetus (64.29% precision) and Brassica napus (66.67% precision). The aggregate metrics must not be interpreted as per-species accuracy guarantees. Further batches need additional look-alike negatives and validation before catalog-wide recognition can be claimed.

Supplemental collection uses `--supplement-species` to gather fresh independent evidence for an existing species, without introducing duplicate class labels. The learned guard may require positive classifier confirmation for a confusing species. In the 74-species release, supplemental photos and confirmation increased held-out Acer palmatum precision to 95.65% and Rubus idaeus precision to 94.74%.

For existing classifier candidates that failed earlier gates, `--retry-unapproved` permits renewed training after at least 30 new source photos have been acquired. The 94-species release includes a successfully retrained Helianthus annuus classifier. The `--verified-aliases` acquisition option uses only documented species synonyms from the curated Kew reference file, preserving the observed source name and taxonomy reference on each photo. It does not infer cultivar identity.

The 94-species policy intentionally abstains on two previously accepted Japanese maple fixture photos. Both originals remain in the regression suite as uncertainty cases, alongside a correctly identified independent positive. The user approved prioritizing reliable identification over retaining every formerly accepted prediction.

The 105-species candidate improves on the unreleased 101-species experiment using new independent photos and validation-only guard calibration. Its source manifest includes 300 additional field apple photos and close botanical relatives; the apple-specific recovery experiments have not yet passed their precision gates.
