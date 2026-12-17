# Inventory Manager · Demo

실제 인버터 재고관리 웹에 사용한 React 컴포넌트와 CSS로 만든 브라우저 체험판입니다. 회사 표식과 모델·시리얼·위치는 샘플로 바꿨습니다.

## 체험하기

1. `docs/index.html`을 Chrome이나 Edge로 엽니다.
2. **제품 → INVERTER → STRING → DEMO-STR-50**에서 재고와 출고 상태를 확인합니다.
3. **출고**에서 `DEMO-0501`을 선택하고 **샘플 발전소 B**를 출고처로 골라 출고를 기록합니다.
4. **이력**에서 같은 장비의 출고 기록을 엽니다. **데이터**에서는 모델·시리얼을 선택해 펌웨어를 수정할 수 있습니다.
5. **샘플 초기화**를 누르면 처음 상태로 돌아갑니다.

## 구성

- `src/App.tsx`, `src/InventoryUI.tsx`, `src/styles.css`, `src/inventory.css`는 기존 React 화면을 데모에 맞게 조정한 코드입니다.
- `src/demo-store.ts`는 가상 장비와 브라우저 저장소를 통해 조회·입고·출고·이동·펌웨어 변경을 처리합니다. 실제 운영 서비스와 독립적으로 실행됩니다.
- 사내 운영 시스템은 React·TypeScript, Python·FastAPI, PostgreSQL로 구성됩니다. 이 패키지는 실행 가능한 프론트엔드 발췌본입니다.

## 빌드와 배포

Node.js 24에서 `npm ci`와 `npm run build`를 실행합니다. 결과는 외부 접속 없이 실행되는 `docs/index.html`에 저장됩니다. GitHub Pages의 게시 브랜치에서 `/docs`를 선택해 배포할 수 있습니다.
