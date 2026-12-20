import hashlib
import hmac
import json
import math
import os
from pathlib import Path
from fastapi import FastAPI, Depends, HTTPException, Header, Request
from fastapi.responses import JSONResponse
from .catalog import load_catalog, catalog_hash, source_digest
from .features import features, FEATURE_COUNT
from .retrieval import Retriever
from .schemas import PredictRequest, SearchRequest, CareRequest
from .feedback_model import FeedbackModel, feedback_score
from .vision_service import VisionModel, InvalidPhoto, VisionUnavailable, MAX_BYTES

MODEL_PATH = Path(__file__).with_name('model.json')


def load_model():
    artifact = json.loads(MODEL_PATH.read_text(encoding='utf-8'))
    version = artifact.pop('version')
    expected = 'gl-local-' + hashlib.sha256(json.dumps(artifact,sort_keys=True).encode()).hexdigest()[:16]
    if version != expected or artifact['catalog_sha256'] != catalog_hash() or artifact['schema_version'] != 1:
        raise RuntimeError('Model or catalog integrity check failed')
    if len(artifact['weights']) != FEATURE_COUNT or not all(math.isfinite(w) for w in artifact['weights']):
        raise RuntimeError('Invalid weights')
    if artifact['evaluation']['mae'] > 3 or artifact['evaluation']['top3_agreement'] < .9:
        raise RuntimeError('Model failed quality gate')
    artifact['version'] = version
    return artifact


def create_app():
    secret = os.environ.get('GL_AI_TOKEN','')
    if len(secret) < 32:
        raise RuntimeError('GL_AI_TOKEN must contain at least 32 characters')
    model = load_model()
    feedback_model = FeedbackModel(model)
    catalog = load_catalog()
    retriever = Retriever(catalog)
    vision = VisionModel()
    app = FastAPI(title='GreeLooker local inference', docs_url=None, redoc_url=None, openapi_url=None)

    def authorize(authorization: str = Header(default='')):
        if not hmac.compare_digest(authorization.encode(), f'Bearer {secret}'.encode()):
            raise HTTPException(401, 'Unauthorized')

    @app.middleware('http')
    async def limit_body(request: Request, call_next):
        if request.method == 'POST':
            try:
                content_length = int(request.headers.get('content-length','-1'))
            except ValueError:
                return JSONResponse({'detail':'Invalid Content-Length'},status_code=400)
            maximum = MAX_BYTES if request.url.path == '/predict/identify' else 1_000_000
            if not 0 <= content_length <= maximum:
                return JSONResponse({'detail':'Request size exceeds bound'},status_code=413)
        return await call_next(request)

    @app.get('/health')
    def health():
        active=feedback_model.current()
        return {'status':'ok','model_version':active['version'] if active else model['version'],'vision_status':vision.info()['status']}

    @app.get('/model-info',dependencies=[Depends(authorize)])
    def model_info():
        active=feedback_model.current()
        return {**{key:value for key,value in model.items() if key != 'weights'},'active_feedback':{key:value for key,value in active.items() if key!='residual'} if active else None}

    @app.get('/vision-info',dependencies=[Depends(authorize)])
    def vision_info():
        return vision.info()

    @app.post('/predict/identify',dependencies=[Depends(authorize)])
    async def identify(request: Request):
        from starlette.concurrency import run_in_threadpool
        raw=await request.body()
        try:
            return await run_in_threadpool(vision.identify,raw,request.headers.get('content-type',''))
        except InvalidPhoto as error:
            raise HTTPException(422,str(error)) from error
        except VisionUnavailable as error:
            raise HTTPException(503,str(error)) from error

    @app.post('/predict/recommend',dependencies=[Depends(authorize)])
    def predict(request: PredictRequest):
        answers = request.answers.model_dump()
        active=feedback_model.current() if request.use_feedback else None
        results = []
        for candidate in request.candidates:
            plant = candidate.model_dump()
            if candidate.light_requirement is None:
                facts = catalog.get(candidate.source_url)
                if facts is None or source_digest(facts) != candidate.source_digest:
                    raise HTTPException(409, 'Catalog candidate differs from model snapshot')
            try:
                vector = features(plant, answers, catalog)
            except (ValueError, KeyError) as error:
                raise HTTPException(422,'Candidate is outside the supported model domain') from error
            score = feedback_score(vector,model,active)
            result = {'id':candidate.id,'score':score}
            if candidate.light_requirement is None:
                reason, evidence = retriever.recommendation(candidate.source_url, bool(vector[19]))
                result.update(why=reason,evidence=evidence)
            results.append(result)
        results.sort(key=lambda result:(-result['score'],result['id']))
        return {'model_version':active['version'] if active else model['version'],'results':results[:request.limit]}

    @app.post('/retrieve',dependencies=[Depends(authorize)])
    def retrieve(request: SearchRequest):
        return {'results':retriever.search(request.query,request.limit)}

    @app.post('/answer/care',dependencies=[Depends(authorize)])
    def care(request: CareRequest):
        return {'answer':retriever.care(request.query,request.field)}

    return app
