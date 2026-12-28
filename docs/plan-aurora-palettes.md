# План: три палитры Aurora, каждая светлая и тёмная, вместо прежних тем

## Context

Пользователь просит тёмную Aurora, убрать прежние темы и иметь несколько палитр. Решения:
- старые светлая/тёмная темы и палитры Violet, Ocean, Berry, Forest, Sunset убираются;
- переключатель темы: только **светлая** и **тёмная**;
- переключатель палитры остаётся, палитры **Aurora, Lagoon, Graphite** — итого 3 светлых и 3 тёмных;
- тему делаем **после** тестирования H01–H06.

## Порядок (один агент за раз)

0. Сразу после выхода из режима планирования: закоммитить готовый H01 (`Test H01: Login and PINs`:
   `server/tests/harden.login.test.ts`, `docs/hardening/H01.md`, `docs/plan-hardening.md`,
   `docs/ISSUES.md`, `docs/issues/117–119`), затем исправить **117 (P0)** — лимит PIN обходится
   поддельным `X-Forwarded-For` без прокси — свежим `issue-fixer` + `reviewer`.
1. H02–H06 по `run-hardening` (P0/P1 исправляются сразу).
2. Две задачи темы (`report-issue`, свободные номера), свежие `issue-fixer`; после первой — `reviewer`.

## Задача A — Aurora как основа, три палитры, старое уходит

- `shared/src/team.ts`: `THEME_PREFERENCES = ['light','dark']`,
  `PALETTES = ['aurora','lagoon','graphite']`. `normalizeLook` хранит только отличия от умолчания
  (`dark`, `lagoon`, `graphite`, `lang`). Старые `system`, `aurora`-тема, violet/ocean/… молча
  отбрасываются → светлая Aurora. Миграция не нужна, старые бэкапы восстанавливаются
  (проверить `shared/src/schemas.ts`).
- `ThemeContext.tsx`: тема `light|dark` без `matchMedia`; механизм палитры и `bindMember` остаётся.
  `ThemeToggle.tsx` — два положения. `PaletteToggle.tsx` — три палитры, виден всегда.
- `client/public/theme-init.js`: ставит `data-theme` и `data-palette` из новых значений.
- `client/src/styles/index.css`: токены Aurora переезжают в `:root`; старые значения, `--brand-*`,
  `--neutral-*`, Inter удаляются; `aurora:`-классы становятся обычными (UI-кит, `tiles.ts`,
  `lib/roomColors.ts`, `StatusUnitCard`, `OverviewCard`, `MyDay`, `Login`, `AppShell`).
  Палитра переопределяет только градиент фона и акцент (`--primary-soft`, `--ring`, свечение):
  - Aurora: сиреневый → персиковый; лайм.
  - Lagoon: голубой → мятный; бирюзовый.
  - Graphite: нейтральный серый; песочно-жёлтый.
  Цвета статусов, формы, шрифт, анимации — общие.
- Точки палитр (`data-swatch` в `Profiles.tsx`), `Salute.tsx`, `index.html` (`theme-color`),
  `favicon.svg`, seed, i18n en/et/ru (названия палитр, убрать `system`/`aurora` из тем).
- Тесты: `team.test.ts`, `ThemeContext.test.tsx`, `roomColors.test.ts`, серверные тесты `PUT /me/look`.
- Документы: `docs/behaviour.md`, `docs/structure.md`, скилл `ui`.

## Задача B — тёмные варианты

- `[data-theme='dark']`: все семантические токены; карточки `#1C1C20`, вторая поверхность
  `#26262B`, граница `#34343B`; текст `#F2F2F4`/`#A8A8B2`; главная кнопка светлая с тёмным текстом;
  статусы: зелёный `#1F3524`/`#8FDB9A`, жёлтый `#3A3016`/`#E9CB6A`, красный `#3D2022`/`#FF9C9C`,
  остальные семь по тому же принципу; названия без перевода `#9AA8C7`.
- `[data-theme='dark'][data-palette=…]`: градиент и акцент — Aurora слива → тёплый коричневый
  (лайм `#C9D77A`), Lagoon тёмно-синий → морская волна (бирюза), Graphite почти чёрный (песочный).
- Контраст текста ≥ 4.5:1 во всех шести (расчётом); `color-scheme: dark`.

## Verification

- `npm run lint && npm run typecheck && npm test` после каждой задачи.
- `grep -rn "aurora:\|violet\|berry\|sunset" client/src shared/src` — старых следов нет.
- Пользователь вручную: 6 вариантов на телефоне и десктопе (Stock, инвентаризация, чек-лист,
  статусы, уборка, My day, диспетчер, PIN-экран); участник со старой палитрой входит без ошибок;
  перезагрузка не мигает чужой темой.

## Состояние на паузе (2026-12-28)

- Пункт 0 сделан (H01, задача 117 исправлена и одобрена). H02, H03, H04 проверены (в H04 дефектов нет).
- Дальше: H05, H06, потом задачи A и B этого плана.
- После H06 спросить пользователя про открытые P2 (задачи 118+) и вопросы из `docs/hardening/H0*.md`.
- Пользователь просил не готовить ручную тест-сессию без просьбы и не делать push.
