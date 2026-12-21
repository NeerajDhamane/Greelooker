"""Package an evaluated candidate and independent audit without overwriting a release."""
import argparse
import json
from pathlib import Path
import shutil
import sys

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from app.vision_service import VisionModel,extension_version,manifest_digest


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--candidate',type=Path,required=True)
    parser.add_argument('--audit',type=Path,required=True)
    parser.add_argument('--audit-manifest',type=Path,required=True)
    parser.add_argument('--out',type=Path,required=True,help='New staging directory, never an existing release')
    args=parser.parse_args()
    report=json.loads((args.candidate/'evaluation.json').read_text(encoding='utf-8'))
    audit=json.loads(args.audit.read_text(encoding='utf-8'))
    training=json.loads((args.candidate/'source_manifest.json').read_text(encoding='utf-8'))['records']
    independent=json.loads(args.audit_manifest.read_text(encoding='utf-8'))['records']
    if not report['passed'] or not audit['comparative_release_passed'] or audit['test_images']!=len(independent):
        raise RuntimeError('The evaluated candidate and independent audit must pass their release gates')
    if ({row['sha256'] for row in training}&{row['sha256'] for row in independent} or
            {row['capture_group'] for row in training}&{row['capture_group'] for row in independent}):
        raise RuntimeError('Independent audit overlaps the model dataset')
    args.out.mkdir(parents=True,exist_ok=False)
    base=ROOT/'app/vision'
    for name in ('model.onnx','evaluation.json'):
        shutil.copy2(base/name,args.out/name)
    output=args.out/'catalog-extension';output.mkdir()
    for name in ('catalog-extension.onnx','source_manifest.json'):
        shutil.copy2(args.candidate/name,output/name)
    shutil.copy2(args.audit,output/'independent-audit.json')
    shutil.copy2(args.audit_manifest,output/'independent-manifest.json')
    shutil.copy2(ROOT/'data/photo/dinov2-small/LICENSE',output/'DINOV2-LICENSE.txt')
    report['source_manifest_sha256']=manifest_digest(output/'source_manifest.json')
    report['independent_audit_sha256']=manifest_digest(output/'independent-audit.json')
    report['independent_manifest_sha256']=manifest_digest(output/'independent-manifest.json')
    report['model_version']=extension_version(report)
    (output/'evaluation.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8')
    model=VisionModel(args.out)
    if not model.extension_report:raise RuntimeError('Packaged model failed runtime checks')
    print('Verified package:',model.info()['model_version'],len(model.info()['species']),'species')


if __name__=='__main__':main()
