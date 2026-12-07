# 빙점 수련장 음원

## 루이즈 등장 음성

- `louise-intro-ko.wav`는 “극한의 추위를 안겨주겠어”를 읽는 한국어 AI 합성 음성입니다. 기본 제공 여성 프리셋 F5로 생성했습니다.
- Supertone의 Supertonic 3 공식 아카이브 `aafc6e32416a594460b32413efc49d7fe4ce6d46`을 사용했습니다. 한국어 `ko`, 속도 0.94, 노이즈 제거 14단계로 생성하고 앞뒤 여백·페이드·음량을 손봤습니다. [공식 모델 아카이브](https://huggingface.co/supertone-oss-archive/supertonic-3) · [모델 라이선스](https://huggingface.co/supertone-oss-archive/supertonic-3/raw/main/LICENSE)
- WAV는 44.1kHz, 모노, PCM 16비트입니다. SHA-256은 `4935a75ce9bfef2df64cc7c0aec3400d17a04eb48945514b070079ffc480d4b1`입니다.

## 루이즈 스킬 음성·효과음

- 결정검을 제외한 스킬 음원 6개는 같은 Supertonic 3 아카이브의 F5 여성 프리셋으로 만든 한국어 AI 합성 음성입니다. 대사별로 속도·쉼·강세를 조정했습니다.
- 결정검 `louise-skill-light-ko.wav`는 두 번의 휘두름과 방향을 바꿀 때의 낮은 얼음 공명을 합성한 자체 효과음입니다. 모든 스킬 음원은 44.1kHz 모노 PCM 16비트 WAV입니다.

## 루이즈 적중 효과음

- `louise-impact-*.wav` 8개는 저역 충격, 얼음 균열과 파편을 자체 합성한 오리지널 효과음입니다. 32kHz 모노 PCM 16비트 WAV입니다.
- 저장소 루트에서 `node scripts/generate-frost-louise-impacts.mjs`로 같은 음원을 다시 생성할 수 있습니다.

## 잭턴 적중 효과음

- `jacton-impact-*.wav` 6개는 단도의 금속 공명, 옷감 마찰, 바닥 충격을 자체 합성한 오리지널 효과음입니다. 32kHz 모노 PCM 16비트 WAV입니다.
- 저장소 루트에서 `node scripts/generate-frost-jacton-impacts.mjs`로 같은 음원을 다시 생성할 수 있습니다.

## 잭턴 전투 추임새

- Nox_Sound의 **Voice_Male_Attack_Mono.wav** 녹음에 포함된 비언어 발성 3개를 사용했습니다. 라이선스는 CC0 1.0입니다. [Freesound 원작 페이지](https://freesound.org/people/Nox_Sound/sounds/474651/) · [공식 MP3 미리듣기](https://cdn.freesound.org/previews/474/474651_9250976-hq.mp3) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)
- 공개 MP3 미리듣기에서 아래 구간을 발췌해 32kHz 모노 PCM 16비트 WAV로 변환했습니다. 음높이와 속도는 유지했고, 음량과 양끝 페이드만 조정했습니다. 발췌 시각은 MP3를 디코딩한 뒤 0초를 기준으로 합니다.

| 파일 | 발췌 구간 | 길이 | RMS |
| --- | ---: | ---: | ---: |
| `jacton-voice-reaper.wav` | 1.275~1.770초 | 0.495초 | −25.0dBFS |
| `jacton-voice-paradox.wav` | 0.070~0.660초 | 0.590초 | −23.0dBFS |
| `jacton-voice-memento.wav` | 3.480~4.220초 | 0.740초 | −22.0dBFS |
