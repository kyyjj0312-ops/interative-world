# 청포도 캐릭터 에셋 기록

- 프로젝트 경로: `public/mochi/grape-character.png`
- 용도: 모찌 체험의 원본 캐릭터 텍스처. 작은 검정 눈, 두툼한 초록 입술, 둥근 실루엣과 얼룩진 청포도 표면을 유지합니다.
- 입력: 사용자가 이 대화에 첨부한 청포도 캐릭터 이미지.
- 제작 방식: 내장 `image_gen` 도구의 이미지 편집과 투명 배경 옵션을 사용했습니다. 첨부 이미지 기반의 배경 제거 에셋이며 원본 파일과 픽셀이 완전히 동일하다는 의미는 아닙니다.
- 코팅, 찹쌀 피, 단면과 크림 실은 정지 이미지를 교체하지 않고 Three.js 지오메트리와 Canvas 텍스처로 생성합니다.

## 최종 이미지 편집 프롬프트

```text
Use case: background-extraction. Asset type: transparent character texture for an interactive dessert-making website. Input image 1 is the EDIT TARGET, not a loose style reference. Remove only the white background from the attached green grape character. Keep the same nearly round lime-green grape, exact small black dot eyes, thick two green lips, blank funny expression, porous mottled realistic grape skin and existing lighting. Preserve face position and proportions. Front view centered, entire grape fully visible, snug square framing with about 3% transparent padding, no shadow outside the fruit. Do not invent arms, legs, leaves, text, objects, or change it into a cartoon. Actual transparent alpha background. High-fidelity clean cutout of this supplied character.
```
