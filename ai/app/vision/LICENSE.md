# Vision model attribution and license

The vision model artifact (`model.onnx`) is released under the Creative Commons
Attribution-ShareAlike 4.0 International license, https://creativecommons.org/licenses/by-sa/4.0/,
following the user's approval for the Pl@ntNet image-derived artifact. This
license statement applies to the vision artifact and its derived image materials.

Sources:

- Sarhan, A. M. and Shaheen, M. A. (2026), *EgyPLI: A Real-life Annotated Image
  Dataset for Egyptian Plant Leaf Identification*, Scientific Data 13, 203.
  Paper DOI https://doi.org/10.1038/s41597-025-06539-8. Dataset DOI
  https://doi.org/10.34740/kaggle/dsv/9782525, CC BY 4.0.
  Original photos were resized and grouped for training and evaluation.
- Garcin, C. et al., *Pl@ntNet-300K: a plant image dataset with high label
  ambiguity and a long-tailed distribution* (NeurIPS 2021), v2 image dataset
  https://doi.org/10.5281/zenodo.10419064. Image records selected under CC BY-SA.
  Individual authors, observation IDs, source image URLs, licenses and hashes
  are recorded in `source_manifest.json`. Data source: Pl@ntNet,
  https://plantnet.org. Images were resized for training and evaluation.
- MobileNetV3 Small pretrained backbone from Ross Wightman's `timm` project,
  https://huggingface.co/timm/mobilenetv3_small_100.lamb_in1k, revision
  `76b303ec28c466e9df37f4745dfb7aef20ab87ae`, Apache 2.0
  (https://www.apache.org/licenses/LICENSE-2.0). The original classification
  head was replaced and a new local species classifier trained.

Attribution for original EgyPLI fixture images in `ai/tests/fixtures/vision`
is the same as the first entry above. The fixture names match source manifest
row identifiers. Pl@ntNet fixtures `100270`, `100052`, `100149`, and `100011`
are individually attributed in the corresponding manifest rows; they remain
CC BY-SA. No user-uploaded photos are included.
