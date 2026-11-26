# Workshop camera effects / MediaPipe assets

- `hand_landmarker.task`: Google MediaPipe Hand Landmarker, float16, version 1.
  Source: https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task
- `face_landmarker.task`: Google MediaPipe Face Landmarker, float16, version 1.
  Source: https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task
- `selfie_segmenter_landscape.tflite`: Google MediaPipe Selfie Segmenter (landscape), float16, version 1.
  Source: https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter_landscape/float16/1/selfie_segmenter_landscape.tflite
- `pose_landmarker_lite.task`: Google MediaPipe Pose Landmarker Lite, float16, version 1.
  Source: https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task
- `wasm/`: copied unchanged from the npm package `@mediapipe/tasks-vision@1.2.3`.
  Source: https://www.npmjs.com/package/@mediapipe/tasks-vision/v/1.2.3
- Upstream repository and Apache 2.0 license: https://github.com/google-ai-edge/mediapipe
  The upstream license is included as `LICENSE`.
- API documentation: https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker

The camera experiences serve these files locally. When upgrading the npm dependency, replace the entire `wasm/` directory with the matching version from `node_modules/@mediapipe/tasks-vision/wasm/`.
