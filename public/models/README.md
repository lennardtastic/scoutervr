# Models

`efficientdet_lite0.tflite` — MediaPipe Object Detector, EfficientDet-Lite0 (float16),
COCO classes. Source:
https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/latest/efficientdet_lite0.tflite

Licensed under the Apache License 2.0 (see the MediaPipe model card).
The float16 variant scored people ~0.15 higher than int8 in testing, with the
same results as float32 at half the size. Vendored so detection runs fully on-device without network access.
