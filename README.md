# work-item-grouper

`work-item-grouper`는 raw 작업 목록을 정규화하고, LLM 기반 그룹핑 결과를 검토 가능한 JSON으로 정리하기 위한 작은 워크플로 저장소입니다.

## Files

- `*.raw`: 원본 작업 목록
- `src/main.js`: `codex` 또는 `claude`를 선택해 현재 디렉토리 작업을 시작하는 launcher
- `src/normalize-work-items.js`: raw 텍스트를 구조화된 JSON으로 정규화하는 스크립트
- `src/grouping-prompt.md`: 업무 유사성 기준 그룹핑용 프롬프트 템플릿
- `output/`: `normalized`, `grouped`, `review` 같은 생성 결과물
- `run.sh`: `node src/main.js`를 실행하는 셸 엔트리포인트

## Run

```bash
node src/normalize-work-items.js my-works.raw
```

출력 파일명을 직접 지정할 수도 있습니다.

```bash
node src/normalize-work-items.js my-works.raw output/my-works.normalized.json
```

에이전트 세션을 바로 시작하려면:

```bash
./run.sh
```

입력 파일을 지정하고 바로 시작하려면:

```bash
./run.sh my-works.raw
```

## Output

- 기본 출력은 `output/<name>.normalized.json`입니다.
- 생성된 JSON의 `items`를 `src/grouping-prompt.md`의 `{{ITEMS_JSON}}` 자리에 넣어 그룹핑에 사용합니다.
- `grouped`, `review` 같은 후속 결과물도 `output/` 아래에 두는 것을 기본 규칙으로 사용합니다.
- 전용 그룹 정의나 검증용 보조 스크립트가 필요하면 `output/<name>.grouping.js`처럼 입력 파일 단위로 `output/` 아래에 둡니다.
- 최종 `grouped` 결과는 전체 항목이 `groups`와 `ungrouped`에 정확히 1번씩만 들어가도록 검증하는 것을 기본 흐름으로 사용합니다.

## Notes

- 정규화 단계는 `id`, `title`, `tags`, `raw`를 일관된 형태로 만드는 데 목적이 있습니다.
- 줄바꿈이 깨진 항목 복구, 중복 ID 집계, 태그 분리 같은 전처리를 코드로 고정해서 LLM이 그룹핑 판단에만 집중하게 합니다.
