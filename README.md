# Тихая Заводь 3D — Симулятор рыбака (Web / PWA / Android)

Реалистичный 3D-симулятор рыбалки и жизни рыбака на **React 19 + TypeScript + Three.js + Tailwind CSS 4 + Capacitor 7 (Android) + PWA (`vite-plugin-pwa`)**.

> **Назначение этого документа:** полное техническое и функциональное описание приложения, каталогов, схем сохранений, архитектуры и инструкций по сборке. По этому файлу проект можно восстановить «с нуля» без потерь данных пользователя, игровых механик, ассетов и самой сути игры.

---

## Содержание

1. [Паспорт проекта и суть игры](#1-паспорт-проекта-и-суть-игры)
2. [Технологический стек и конфигурации](#2-технологический-стек-и-конфигурации)
3. [Полная структура файлов проекта](#3-полная-структура-файлов-проекта)
4. [Реализованные функции и игровые системы](#4-реализованные-функции-и-игровые-системы)
5. [Модель данных и сохранность прогресса (Save / Backup / Update)](#5-модель-данных-и-сохранность-прогресса-save--backup--update)
6. [Справочники и каталоги (точные ID и параметры)](#6-справочники-и-каталоги-точные-id-и-параметры)
7. [Звук, виброотклик, графика и производительность](#7-звук-виброотклик-графика-и-производительность)
8. [Команды разработки, тесты и проверка качества](#8-команды-разработки-тесты-и-проверка-качества)
9. [Сборка Android APK (Capacitor и GitHub Actions)](#9-сборка-android-apk-capacitor-и-github-actions)
10. [Чеклист полного восстановления проекта без потерь](#10-чеклист-полного-восстановления-проекта-без-потерь)

---

## 1. Паспорт проекта и суть игры

| Параметр | Значение |
|---|---|
| Название | **Тихая Заводь 3D** |
| Android `appId` | `ru.tikhayazavod.fishing3d` |
| Имя пакета (`package.json`) | `tikhaya-zavod-3d` (версия пакета: `1.0.0`) |
| Внутренняя версия приложения (`APP_VERSION`) | `2.4.0` (`src/game/appUpdate.ts`) |
| Версия схемы сохранений (`SAVE_SCHEMA_VERSION`) | `2` (`src/game/appUpdate.ts`) |
| Платформы | Web (десктоп и мобильные, портрет/альбом), устанавливаемое **PWA**, **Android APK** (Capacitor) |
| Порт dev-сервера | `3000` (`vite --port=3000 --host=0.0.0.0`) |
| Язык интерфейса | Русский (`lang="ru"`) |

### Суть игры и основной цикл

Игрок — рыбак, живущий у собственной базы (**домашний двор**). Он исследует открытый 3D-мир с **10 уникальными водоёмами** — от простого карасёвого пруда до заполярного ледяного фьорда:

1. **База / Двор** — гараж с выбором и ремонтом техники, покупка снастей/наживок/снаряжения, крафт прикормки, рынок рыбы, живые **аукционы артефактов**, дневник рекордов и справка.
2. **Открытый мир и дорога** — реальное вождение **4 классов техники** (седан, внедорожник 4×4, болотоход, СВП) с прорисованным салоном, водителем за рулём, динамическими указателями к водоёмам, бездорожьем/грязью/водой и **системой повреждений и ремонта** (кузов, спускающие колёса, вмятины, оторванный бампер/зеркало).
3. **Многоэтапная работа** — грузоперевозки с реальной погрузкой в точке «А» и доставкой в точку «Б» (вес груза влияет на физику автомобиля).
4. **Летняя и межсезонная рыбалка** — **поплавок**, **фидер/донка**, **спиннинг**, с **арендой лодки**, реалистичным поведением 30 видов рыб (20 обычных + 10 эксклюзивных редких), миграцией косяков, всплесками хищника, учётом глубины, погоды и давления.
5. **Зимняя подлёдная рыбалка** — на сезонных и круглогодичных ледовых водоёмах: **ручное бурение лунок в реальном времени** (вращение коловорота, глубина в сантиметрах, 3D-анимация ледобура и ледяной крошки), **ловля на живца на жерлицы** (установка до 5 жерлиц, срабатывание красного флажка, звуковой сигнал, вываживание хищника), **шкала тепла**, термокостюмы и палатки.
6. **Подводная охота** — открывается с **5-го уровня**: погружение под воду с маской/ластами, гидрокостюмом, фонарём и подводным ружьём (ограничение по кислороду).
7. **Садок по весу и прогрессия** — улов считается по массе (кг), опыт повышает уровень, открывает новые водоёмы, технику, снасти и рекорды в дневнике.
8. **Безопасные обновления без потери данных** — встроенная система PWA-обновлений с автобэкапом, историей обновлений и ручным экспортом/импортом JSON-сохранения.

---

## 2. Технологический стек и конфигурации

### Зависимости (`package.json`)

**Runtime (`dependencies`):**
- `react` `^19.0.1`, `react-dom` `^19.0.1`
- `three` `^0.187.0`, `@types/three` `^0.187.0`
- `@capacitor/core` `^7.6.11`, `@capacitor/cli` `^7.6.11`, `@capacitor/android` `^7.6.11`
- `@tailwindcss/vite` `^4.3.3`
- `@vitejs/plugin-react` `^6.1.1`, `vite` `^8.3.0`
- `lucide-react` `^0.546.0`
- `motion` `^12.23.24`
- `@google/genai` `^2.4.0`, `dotenv` `^17.2.3`, `express` `^4.21.2` (входят в шаблон окружения)

**Dev (`devDependencies`):**
- `typescript` `^7.0.2`, `tsx` `^4.21.0`, `esbuild` `^0.25.0`
- `tailwindcss` `^4.3.3`, `autoprefixer` `^10.4.21`
- `vite-plugin-pwa` `^2.0.0`
- `@types/react` `^19.3.0`, `@types/react-dom` `^19.3.0`, `@types/express` `^4.17.21`, `@types/node` `^22.14.0`

### Ключевые конфигурационные файлы

- **`vite.config.ts`**:
  - Плагины: `react()`, `tailwindcss()`, `VitePWA(...)`, пользовательский плагин **`copy-unbundled-src-assets`**.
  - **ВАЖНО:** плагин `copy-unbundled-src-assets` копирует `src/assets/` в `dist/src/assets/` при `vite build`, чтобы корневые URL вида `/src/assets/images/...` и `/src/assets/fish/...` гарантированно работали в production-сборке. **Не удалять.**
  - **Конфигурация `VitePWA`:**
    - `registerType: 'prompt'`, `injectRegister: null` (ручной контроль обновления через `useAppUpdater.ts`).
    - `includeAssets`: `apple-touch-icon.png`, `pwa-192x192.png`, `pwa-512x512.png`, `pwa-maskable-512x512.png`.
    - `manifest`: `id: '/'`, `name: 'Тихая Заводь 3D — Симулятор рыбака'`, `short_name: 'Тихая Заводь'`, `display: 'standalone'`, `orientation: 'any'`, `theme_color: '#101815'`, `background_color: '#0d1512'`.
    - `workbox`: `maximumFileSizeToCacheInBytes: 8 * 1024 * 1024` (8 МБ на крупные бандлы/фото), `globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2,webp}']`, `cleanupOutdatedCaches: true`, runtime-кэш `CacheFirst` для Google Fonts (`fonts.googleapis.com`, `fonts.gstatic.com`, 365 дней).
    - `devOptions`: `{ enabled: true, type: 'module' }`.
  - Алиас `@` → корень проекта (`.`).
  - `server.hmr = process.env.DISABLE_HMR !== 'true'`, `server.watch = process.env.DISABLE_HMR === 'true' ? null : {}`.
- **`tsconfig.json`**: `target: ES2022`, `module: ESNext`, `moduleResolution: bundler`, `jsx: react-jsx`, `types: ["vite/client", "vite-plugin-pwa/client"]`, `allowImportingTsExtensions: true`, `noEmit: true`.
- **`capacitor.config.json`**: `appId: "ru.tikhayazavod.fishing3d"`, `appName: "Тихая Заводь 3D"`, `webDir: "dist"`, `server.androidScheme: "https"`, `android.allowMixedContent: true`, `android.backgroundColor: "#0d1512"`.
- **`index.html`**: `viewport-fit=cover`, `user-scalable=no`, `theme-color: #101815`, мета-теги OpenGraph/Twitter/Apple PWA, шрифты Google Fonts (`Manrope`, `Oswald`, `JetBrains Mono`), `body data-state="title"`.
- **`metadata.json`**: имя, описание и возможности приложения для окружения AI Studio.
- **`.github/workflows/android-release.yml`**: CI/CD-сборка и публикация Android APK в GitHub Releases.

---

## 3. Полная структура файлов проекта

```text
/
├── .env.example
├── .gitignore
├── .github/
│   └── workflows/
│       └── android-release.yml        # Автосборка и публикация Android APK
├── capacitor.config.json              # Конфигурация Capacitor Android
├── index.html                         # HTML-вход, мета-теги, шрифты, PWA-иконки
├── metadata.json                      # Метаданные приложения
├── package.json                       # Зависимости и npm-скрипты
├── tsconfig.json                      # Настройки TypeScript (вкл. vite-plugin-pwa/client)
├── vite.config.ts                     # Vite + Tailwind + VitePWA + copy-unbundled-src-assets
├── README.md                          # Этот документ
├── public/
│   ├── apple-touch-icon.png           # Иконка iOS
│   ├── manifest.webmanifest           # Web App Manifest
│   ├── pwa-192x192.png                # Иконка PWA 192×192
│   ├── pwa-512x512.png                # Иконка PWA 512×512
│   ├── pwa-maskable-512x512.png       # Maskable-иконка PWA 512×512
│   └── assets/                        # Статические ассеты (если добавляются)
└── src/
    ├── main.tsx                       # Точка входа React
    ├── index.css                      # Глобальные стили Tailwind CSS 4
    ├── App.tsx                        # Главный контроллер игры, режимов, таймеров и сохранений
    ├── assets/
    │   ├── fish/                      # 20 фотореалистичных изображений рыб (.jpg)
    │   │   ├── arctic_char.jpg, asp.jpg, bream.jpg, burbot.jpg, carp.jpg
    │   │   ├── chub.jpg, dace.jpg, grayling.jpg, ide.jpg, roach.jpg
    │   │   ├── sleeper.jpg, tench.jpg, zander.jpg
    │   │   └── rare_beluga.jpg, rare_bersh_ghost.jpg, rare_golden_koi.jpg,
    │   │       rare_onega_salmon.jpg, rare_peat_eel.jpg, rare_polar_salmon.jpg,
    │   │       rare_sterlet.jpg
    │   └── images/                    # 24 изображения: иконка, фон, фото рыб, PBR-текстуры (.jpg)
    │       ├── app_icon_1796843962816.jpg            # Оригинальная иконка приложения
    │       ├── hero_lake_backdrop_1796843967440.jpg  # Фон титульного экрана
    │       ├── fish_photo_albino_catfish_1797597332565.jpg
    │       ├── fish_photo_black_pike_1797597332187.jpg
    │       ├── fish_photo_catfish_1797593435236.jpg
    │       ├── fish_photo_crucian_1797593438353.jpg
    │       ├── fish_photo_nelma_1797597332422.jpg
    │       ├── fish_photo_perch_1797593434802.jpg
    │       ├── fish_photo_pike_1797593443432.jpg
    │       ├── fish_photo_sturgeon_1797593433574.jpg
    │       ├── fish_photo_taimen_1797597335117.jpg
    │       ├── fish_photo_trout_1797593435517.jpg
    │       ├── pbr_alpine_mountain_rock_1797104265300.jpg
    │       ├── pbr_cabin_roof_shingles_1797110408941.jpg
    │       ├── pbr_country_asphalt_road_1797104262836.jpg
    │       ├── pbr_forest_meadow_ground_1797104263142.jpg
    │       ├── pbr_outdoor_canvas_fabric_1797108956042.jpg
    │       ├── pbr_pine_bark_real_1797110409677.jpg
    │       ├── pbr_weathered_timber_planks_1797104265845.jpg
    │       ├── real_birch_tree_1797108949881.jpg
    │       ├── real_spruce_tree_1797108948999.jpg
    │       ├── real_wild_shrub_1797108974364.jpg
    │       ├── seamless_grass_shore_1796843964281.jpg
    │       └── seamless_wood_pier_1796843965757.jpg
    ├── components/                    # 17 React-компонентов UI / HUD / модальных окон
    │   ├── AppUpdatePanel.tsx         # Панель обновлений, автобэкапа, истории и JSON-экспорта/импорта + баннер
    │   ├── ArtifactAuctionModal.tsx   # Живой аукцион продажи артефактов (раунды ставок покупателей)
    │   ├── ArtifactIllustration.tsx   # Визуализация/карточка артефактов
    │   ├── ArtifactModal.tsx          # Модалка поднятия затонувшего артефакта со дна
    │   ├── CatchModal.tsx             # Карточка улова (фото рыбы, вес, XP, рекорд, оставить/выпустить)
    │   ├── DrivingHud.tsx             # HUD вождения (спидометр, указатели водоёмов, состояние авто, груз, эвакуатор)
    │   ├── FishDiaryModal.tsx         # Дневник рекордов и справочник рыб/артефактов
    │   ├── FishIllustration.tsx       # Фотореалистичный рендер рыбы (подставляет jpg по speciesId)
    │   ├── FishingHud.tsx             # HUD рыбалки (поплавок/фидер/спиннинг/зимняя, глубина, жерлицы, тепло)
    │   ├── HomeHud.tsx                # HUD домашнего двора/базы
    │   ├── IceDrillModal.tsx          # Модалка ручного бурения лунки (коловорот, удержание, Пробел, см льда)
    │   ├── PauseModal.tsx             # Пауза и настройки (чувствительность, хардкор, звук, графика, обновления)
    │   ├── PhotoModeOverlay.tsx       # Фоторежим (скрытие HUD, снимок экрана)
    │   ├── SpearfishingHud.tsx        # HUD подводной охоты (кислород, глубина, прицел, гарпун)
    │   ├── TitleScreen.tsx            # Стартовый экран («Продолжить» / «Новая игра»)
    │   ├── TouchControls.tsx          # Сенсорный джойстик, D-pad, обзор 360°, адаптация под телефон
    │   └── WorldHubModal.tsx          # Хаб базы: водоёмы, магазин (снасти/наживки/лёд/подводная/техника), крафт, работа, рынок
    └── game/
        ├── types.ts                   # Все TypeScript-интерфейсы и типы (вкл. PlayerSaveState)
        ├── appUpdate.ts               # Константы версий, ключи localStorage, бэкапы и история обновлений
        ├── useAppUpdater.ts           # Хук регистрации Service Worker, проверки и применения обновлений PWA
        ├── storage.ts                 # Загрузка/сохранение/нормализация, восстановление из бэкапа, export/import JSON
        ├── fishingEngine.ts           # Ядро симуляции клёва, погоды, давления, вываживания, XP и уровней
        ├── fishMigration.ts           # Миграция косяков, давление ловли, зоны активности на водоёме
        ├── iceFishing.ts              # Зимняя ловля: толщина льда, бурение в реал. времени, жерлицы, живец, тепло
        ├── spearfishing.ts            # Подводная охота: доступ, бонусы снаряжения, кислород, выбор целей
        ├── artifactAuction.ts         # Логика аукционов артефактов (покупатели, раунды, предложения)
        ├── deliveryJobs.ts            # Многоэтапные грузоперевозки (погрузка → доставка, масса груза)
        ├── soundEngine.ts             # Процедурный Web Audio движок (катушка, заброс, ледобур, флажок, мотор и др.)
        ├── haptics.ts                 # Тактильная виброотдача (мобильные устройства)
        ├── *.test.ts                  # 5 модульных тестов логики (см. раздел 8)
        ├── data/
        │   ├── waters.ts              # 10 водоёмов (уровни, цены, дороги, транспорт, лёд, редкие виды)
        │   ├── fishCatalog.ts         # 30 видов рыб (20 обычных + 10 эксклюзивных редких) с наживками и снастями
        │   ├── catalog.ts             # Снасти, наживки, живцы, зимнее/подводное снаряжение, техника, крафт, работа
        │   └── artifacts.ts           # 16 затонувших артефактов (4 редкости)
        └── engine3d/
            ├── FishingWorld3D.ts      # Главная 3D-сцена Three.js (мир, вода, лёд, лунки, жерлицы, бур, лодка, НПС, авто)
            ├── models.ts              # Процедурные 3D-модели (рыбак, НПС, деревья, дом, пирс, лодка, ледобур)
            ├── vehicles.ts            # Детализированные 3D-модели 4 машин с салоном, водителем и повреждениями
            ├── vehiclePhysics.ts      # Физика вождения, грязь, сопротивление, повреждения, стоимость ремонта
            ├── openWorldMap.ts        # Карта открытого мира, сегменты дорог, опасности, указатели, навигация
            ├── worldPhysics.ts        # Физика мира, коллизии, высота рельефа
            ├── characterControls.ts   # Ориентация персонажа, джойстик, D-pad, yaw/pitch ограничения
            ├── renderTuning.ts        # Fixed timestep 60 Гц, адаптивное разрешение, экспозиция, тени, эко-профили
            ├── shaders.ts             # GLSL-шейдеры воды, льда, неба, атмосферы
            ├── textures.ts            # Загрузка PBR-текстур и генерация процедурных материалов
            └── *.test.ts              # 5 модульных тестов 3D-движка и физики (см. раздел 8)
```

---

## 4. Реализованные функции и игровые системы

### 4.1. Режимы и интерфейс
- **Титульный экран** (`TitleScreen`) с живым фоном (`hero_lake_backdrop_*.jpg`) и кнопками «Продолжить» / «Новая игра».
- **Домашняя база / двор** (`HomeHud`, `WorldHubModal`): единая точка доступа к водоёмам, магазину (снасти, наживки, прикормка, зимнее, подводное, техника), рынку рыбы, аукциону артефактов, работе и ремонту авто. Дублирующий пункт верхней панели объединён так, что «База» и «Дневник» имеют разные функции.
- **Адаптивный HUD для телефонов** (вертикальная и горизонтальная ориентация, `viewport-fit=cover`, отсутствие горизонтального переполнения, `TouchControls`).
- **Меню паузы и настроек** (`PauseModal`): вынесены **чувствительность сенсора**, **хардкор-режим**, **включение/выключение звука**, **качество графики** (`eco` / `balanced` / `high` для снижения нагрева телефона), **панель обновлений и резервных копий**.
- **Фоторежим** (`PhotoModeOverlay`).

### 4.2. Рыбалка, ихтиология и вываживание
- **4 типа снастей:** поплавочная (`float`), фидерная/донная (`feeder`), спиннинговая (`spinning`), зимняя (`ice`). Разные специализированные HUD-интерфейсы для поплавка/донки/спиннинга/зимы.
- **Уборка и доставание удочки** (не висит постоянно в руках).
- **Реалистичная ихтиология:** нехищная рыба (плотва, карась, лещ, сазан, елец, линь) не клюёт на спиннинговые вертушки/воблеры; привязка каждой приманки к конкретным видам, снастям и глубинам.
- **30 видов рыб** (20 обычных + 10 уникальных редких, по 1 на каждый водоём) с **фотореалистичными изображениями** в `/src/assets/fish/` и `/src/assets/images/`.
- **Индикатор глубины** с ручной регулировкой спуска поплавка/мормышки и отображением глубины опускания блесны.
- **Сложное вываживание**, зависящее от соотношения массы/сопротивления рыбы к предельной нагрузке удилища, фрикциона катушки и разрывной нагрузки лески (в хардкор-режиме строже).
- **Садок по весу** (кг, от 8 до 180 кг) и **подсак** (4 уровня).
- **Миграция косяков и зоны активности** (`fishMigration.ts`): клёв различается в разных частях водоёма; интенсивная ловля снижает активность в точке (давление ловли).
- **Аренда лодки** (`BOAT_RENTAL_COST = 450 ₽`): можно плавать по водоёму и ловить прямо с воды.
- **Живые НПС-рыбаки** на берегах водоёмов (анимированы, меняют позы/движения, а не стоят статично).
- **Реалистичный персонаж** (игрок виден со стороны от 3-го лица и сидит за рулём в машине).

### 4.3. Зимняя подлёдная рыбалка (вкл. бурение и жерлицы)
- Работает на сезонных водоёмах зимой (`zarechye_pond`, `svetlaya_river`, `sosnovka_reservoir`) и круглый год на северных/таёжных (`mokhovoe_swamp`, `karelian_skalistaya`, `siberian_taiga_river`, `polar_fjord`).
- **Проверка толщины льда** относительно ледобура (`canDrillIceHole`):
  - В зимний сезон толщина рассчитывается с коэффициентом (`×1.12`), например на `karelian_skalistaya` базовые `44 см` зимой дают **`49 см`**, поэтому ручной `auger_hand_130` (лимит `45 см`) не пробьёт лёд — нужен титановый `auger_titanium_150` (`70 см`) или мотоледобур `auger_motor_200` (`120 см`).
- **Бурение лунок в реальном времени** (`IceDrillModal.tsx` + `stepManualDrilling` + 3D `iceAugerGroup`):
  - Игрок сам вращает **коловорот** мышью/пальцем, удерживает кнопку или клавишу **Пробел**.
  - Отображается живая глубина бурения в см, 3D-анимация вращения ледобура, разлёт ледяной крошки и хрустящий процедурный звук (`playIceDrillCrunch`).
  - После завершения лунка появляется на открытом льду (`getNewIceHoleTarget`, смещение `f: 6.8..10.2` за краем пирса для чистого обзора), а прогресс бурения сбрасывается в `0% / 0 см`.
- **Ловля на живца на жерлицы** (`tipup_*` + `live_*`):
  - Вместимость: 2 шт. (`tipup_classic`), 3 шт. (`tipup_arctic`, +20% к скорости поклёвки), 5 шт. (`tipup_electronic`, +35%).
  - 4 вида живца (`live_roach`, `live_crucian`, `live_perch`, `live_gudgeon`, пачки по 5 шт.), добавлены в `preferredBaits` **12 видов холодноводных хищников**: окунь, щука, судак, налим, форель, таймень, арктический голец, волжский берш-призрак, чёрная торфяная щука, онежский лосось-кумжа, царь-нельма, полярная сёмга.
  - Титановый зимний поводок (`line_ice_leader_steel`, 24 кг).
  - 3D-жерлицы на льду с **выстреливающими красными флажками**, звуком щелчка (`playFlagSnap`), счётчиком `Жерлицы X/Y`, выбором живца и пульсирующим уведомлением **`ФЛАЖОК (N)! Проверить`**.
- **Тепло и защита от холода** (`stepWarmthLevel`): термокостюмы (`ice_suit_*`) и палатки (`ice_tent_*`).

### 4.4. Открытый мир, вождение и повреждения транспорта
- **4 класса техники** (`VEHICLES`): седан, внедорожник 4×4, болотоход, СВП (катер на воздушной подушке).
- **Детализированные 3D-модели с салоном**, рулём, приборной панелью и **водителем за рулём** (без артефакта «воды в салоне»).
- **Открытый мир без «прямой трубы»:** сеть сегментов дорог (`OPEN_WORLD_ROAD_SEGMENTS`), границы (`OPEN_WORLD_BOUNDS`), визуально заметное бездорожье/грязь/болото/лёд, **динамические указатели** направлений к водоёмам (`OPEN_WORLD_SIGNPOSTS`, `evaluateOpenWorldNavTargets`).
- **Проходимость и самовывоз:** игрок может пытаться самостоятельно выбраться из грязи или препятствий, а не сразу жать эвакуатор.
- **Система повреждений** (`VehicleDamageState`):
  - `bodyIntegrity` (0–100%),
  - 4 колеса `flatTires: [FL, FR, RL, RR]`,
  - `detachedBumper`, `detachedMirror`, `hoodDented`.
  - Ремонт за игровые деньги на базе (`calculateVehicleRepairCost`).

### 4.5. Многоэтапная работа (грузоперевозки)
- Убрана «быстрая смена».
- 4 контракта (`WORK_JOBS`), каждый состоит из этапов: **доехать до точки погрузки → загрузить груз → отвезти на точку выгрузки**.
- Масса груза (`getCargoMassMultiplier`) влияет на динамику и разгон машины.

### 4.6. Подводная охота
- Доступна с **5-го уровня** (`SPEARFISHING_UNLOCK_LEVEL = 5`), базовый входной набор (`SPEARFISHING_GEAR_PRICE = 3900 ₽`).
- Отдельный магазин снаряжения (`SPEARFISHING_GEAR`, 8 предметов): арбалеты/пневмат, маски и ласты, гидрокостюмы 5/9 мм, подводный фонарь.
- Отдельный HUD (`SpearfishingHud`), симуляция **расхода кислорода** (`stepOxygenLevel`), выбор подводных целей и зачисление добычи в садок/дневник.

### 4.7. Артефакты и живые аукционы
- **16 затонувших артефактов** 4 степеней редкости (`common`, `uncommon`, `rare`, `relic`).
- При продаже на рынке запускается **живой аукцион** (`ArtifactAuctionModal` + `artifactAuction.ts`) — покупатели в несколько раундов предлагают повышенную цену.

### 4.8. Крафт прикормки
- **9 ингредиентов** (`GROUNDBAIT_INGREDIENTS`) → замес партий прикормки → активация баффа на водоёме (`ActiveGroundbaitEffect`).

### 4.9. Обновления из приложения без переустановки
- `vite-plugin-pwa` с ручной активацией (`registerType: 'prompt'`, `injectRegister: null`) и хуком `useAppUpdater.ts`.
- Баннер `AppUpdateBanner` появляется, когда доступен новый Service Worker; обновление применяется **без переустановки** и без потери `localStorage`.
- `AppUpdatePanel` внутри меню паузы показывает: текущую версию (`APP_VERSION = '2.4.0'`), схему сохранений (`v2`), кнопку проверки обновлений, статус автобэкапа, **историю применённых обновлений**, а также **экспорт и импорт сохранения в JSON-файл**.

---

## 5. Модель данных и сохранность прогресса (Save / Backup / Update)

### Ключи `localStorage` (`src/game/appUpdate.ts`)

| Ключ | Назначение |
|---|---|
| `tikhaya_zavod_3d_save_v1` | Основное сохранение игрока (`PlayerSaveState` + `updateSchemaVersion`) |
| `tikhaya_zavod_3d_save_backup_v1` | Автоматический резервный снимок (`SaveBackupEnvelope`: `{ appVersion, schemaVersion, savedAt, save }`), обновляется не чаще раза в 15 с |
| `tikhaya_zavod_3d_update_history_v1` | Массив истории обновлений (`UpdateHistoryEntry[]`: `{ version, appliedAt, fishCount, level, money }`) |

### Механизмы защиты данных
- При старте `storage.ts` читает `SAVE_KEY`; если запись отсутствует или повреждена, автоматически пытается восстановиться из `SAVE_BACKUP_KEY` через `readLocalBackup()`.
- Все загруженные/импортированные данные проходят **`normalizeSaveState()`** — недостающие поля новых версий (например, `ownedIceGearIds`, `equippedIceGear`, `ownedSpearfishingGearIds`, `vehicleDamage`, `graphicsQuality`, `updateSchemaVersion`) заполняются безопасными значениями по умолчанию без сброса старого прогресса.
- При смене версии сохранений **обязательно** увеличивайте `SAVE_SCHEMA_VERSION` и добавляйте миграцию в `normalizeSaveState()`, **не переименовывая** существующие ключи `localStorage`.

### Поля `PlayerSaveState` (`src/game/types.ts`)

- **Прогресс и экономика:** `money`, `xp`, `level`, `totalFishCaught`, `totalMoneyEarned`, `shiftsCompleted`.
- **Локации и погода:** `currentWaterId`, `unlockedWaterIds`, `weather`, `rentedBoatWaterIds?`, `boatRentalExpiresDay?`.
- **Инвентарь и экипировка:** `ownedRodIds`, `ownedReelIds`, `ownedLineIds`, `ownedKeepnetIds?`, `ownedLandingNetIds?`, `baitInventory`, `ingredientInventory`, `groundbaitBatches`, `activeGroundbait`, `equipped`.
- **Техника и повреждения:** `ownedVehicleIds`, `selectedVehicleId`, `vehicleDamage?`.
- **Улов и коллекции:** `keepnet`, `artifacts`, `foundArtifactIds`, `diary`.
- **Зимняя рыбалка:** `ownedIceGearIds?`, `equippedIceGear?` (включая `tipUpId` и живец).
- **Подводная охота:** `spearfishingGearOwned?`, `ownedSpearfishingGearIds?`, `equippedSpearfishingGear?`.
- **Настройки и мета:** `cameraMode`, `hardcoreMode`, `touchSensitivity`, `soundMuted?`, `graphicsQuality?`, `updateSchemaVersion?`.

---

## 6. Справочники и каталоги (точные ID и параметры)

### 6.1. Водоёмы (`src/game/data/waters.ts` — 10 шт.)

| ID | Название | Ур. | Цена (₽) | Транспорт | Покрытие | Макс. глуб. | Лёд (см / режим) | Редкий вид | Видов |
|---|---|---:|---:|---|---|---:|---|---|---:|
| `zarechye_pond` | Карасёвый пруд «Заречье» | 1 | 0 | `sedan` | `asphalt` | 3.2 м | 24 см / сезонный | `rare_golden_koi` | 5 |
| `svetlaya_river` | Река Светлая (Перекат) | 2 | 1 500 | `sedan` | `dirt` | 5.0 м | 28 см / сезонный | `rare_sterlet` | 6 |
| `glukhoe_peat` | Торфяное озеро «Глухое» | 3 | 4 000 | `offroad` | `mud` | 5.8 м | нет | `rare_peat_eel` | 6 |
| `sosnovka_reservoir` | Водохранилище «Сосновка» | 4 | 8 500 | `offroad` | `dirt` | 12.0 м | 38 см / сезонный | `rare_bersh_ghost` | 7 |
| `volga_ilmen` | Волжская протока «Ильмень» | 5 | 16 000 | `offroad` | `mud` | 15.0 м | нет | `rare_albino_catfish` | 7 |
| `mokhovoe_swamp` | Таёжная топь «Моховое» | 6 | 28 000 | `swamp_buggy` | `swamp` | 9.5 м | 32 см / всегда | `rare_black_pike` | 6 |
| `karelian_skalistaya` | Карельская ламбушка «Скалистая» | 7 | 42 000 | `swamp_buggy` | `mud` | 14.0 м | 44 см (~49 см зимой) / всегда | `rare_onega_salmon` | 6 |
| `siberian_taiga_river` | Сибирская река «Тайга» | 8 | 65 000 | `swamp_buggy` | `swamp` | 16.0 м | 58 см / всегда | `rare_nelma` | 6 |
| `caspian_delta` | Дельта «Каспийские раскаты» | 9 | 95 000 | `hovercraft` | `ice_water` | 17.0 м | нет | `rare_beluga` | 7 |
| `polar_fjord` | Заполярное озеро «Ледяной Фьорд» | 10 | 140 000 | `hovercraft` | `ice_water` | 20.0 м | 82 см / всегда | `rare_polar_salmon` | 7 |

### 6.2. Рыбы (`src/game/data/fishCatalog.ts` — 30 видов)

**Обычные виды (20):**
`crucian` (Карась золотой, 0.12–2.6 кг, `float,feeder`), `sleeper` (Ротан-головешка, 0.06–0.72 кг, `float,spinning`), `roach` (Плотва, 0.08–1.65 кг, `float,feeder,ice`), `perch` (Окунь, 0.1–2.5 кг, `spinning,float,ice`), `chub` (Голавль, 0.25–4.8 кг, `spinning,float`), `dace` (Елец, 0.05–0.55 кг, `float,ice`), `tench` (Линь, 0.3–4.9 кг, `float,feeder`), `pike` (Щука, 0.6–18 кг, `spinning,float,ice`), `bream` (Лещ, 0.4–6.2 кг, `feeder,float,ice`), `zander` (Судак, 0.7–12.5 кг, `spinning,feeder,ice`), `carp` (Сазан, 1.2–24 кг, `feeder,float`), `catfish` (Сом, 3.5–78 кг, `feeder,spinning`), `asp` (Жерех, 0.8–9.8 кг, `spinning`), `ide` (Язь, 0.4–5.4 кг, `float,feeder,spinning`), `burbot` (Налим, 0.6–11.5 кг, `feeder,ice`), `trout` (Форель озёрная, 0.5–9.2 кг, `spinning,float,ice`), `grayling` (Хариус, 0.25–3.6 кг, `spinning,float,ice`), `taimen` (Таймень, 3–54 кг, `spinning,ice`), `sturgeon` (Осётр сибирский, 2.5–48 кг, `feeder`), `arctic_char` (Арктический голец, 0.9–14.5 кг, `spinning,feeder,ice`).

**Эксклюзивные редкие виды (10, по 1 на водоём):**
`rare_golden_koi` (`zarechye_pond`), `rare_sterlet` (`svetlaya_river`), `rare_peat_eel` (`glukhoe_peat`), `rare_bersh_ghost` (`sosnovka_reservoir`), `rare_albino_catfish` (`volga_ilmen`), `rare_black_pike` (`mokhovoe_swamp`), `rare_onega_salmon` (`karelian_skalistaya`), `rare_nelma` (`siberian_taiga_river`), `rare_beluga` (`caspian_delta`), `rare_polar_salmon` (`polar_fjord`).

### 6.3. Артефакты (`src/game/data/artifacts.ts` — 16 шт.)

- **Обычные (`common`):** `art_anchor` (520 ₽), `art_vintage_lure` (740 ₽), `art_copper_button` (880 ₽), `art_sealed_bottle` (1 050 ₽).
- **Необычные (`uncommon`):** `art_clay_pipe` (1 750 ₽), `art_lucky_horseshoe` (2 200 ₽), `art_silver_ruble` (3 100 ₽), `art_brass_compass` (3 650 ₽).
- **Редкие (`rare`):** `art_pocket_watch` (7 200 ₽), `art_mini_samovar` (8 600 ₽), `art_amber_pendant` (9 800 ₽), `art_spearhead` (11 800 ₽).
- **Реликвии (`relic`):** `art_gold_chervonets` (19 500 ₽), `art_silver_goblet` (26 500 ₽), `art_mammoth_ivory` (34 000 ₽), `art_astrolabe` (48 000 ₽).

### 6.4. Снаряжение, техника, наживки, крафт и работа (`src/game/data/catalog.ts`)

- **Удилища (`RODS`, 17 шт.):**
  - *Поплавок:* `rod_float_bamboo` (0 ₽, 4 кг), `rod_float_bolognese` (1 350 ₽, 7.5 кг), `rod_float_match` (6 800 ₽, 12 кг), `rod_float_tele_heavy` (15 500 ₽, 22 кг).
  - *Фидер/донка:* `rod_feeder_start` (1 800 ₽, 9.5 кг), `rod_feeder_picker` (3 900 ₽, 14 кг), `rod_feeder_river` (11 200 ₽, 21 кг), `rod_feeder_heavy` (18 500 ₽, 28 кг), `rod_feeder_titan` (78 000 ₽, 82 кг).
  - *Спиннинг:* `rod_spin_start` (2 400 ₽, 11 кг), `rod_spin_ultralight` (5 200 ₽, 8.5 кг), `rod_spin_jigmaster` (16 800 ₽, 24 кг), `rod_spin_taiga` (32 000 ₽, 35 кг), `rod_spin_arctic` (68 000 ₽, 64 кг).
  - *Зимние:* `rod_ice_mormyshka` (950 ₽, 4.5 кг), `rod_ice_spinner` (2 600 ₽, 10.5 кг), `rod_ice_trophy` (11 800 ₽, 28 кг).
- **Катушки (`REELS`, 10 шт.):** `reel_classic` (0 ₽), `reel_ultralight` (1 450 ₽), `reel_river3000` (2 600 ₽), `reel_baitrunner4000` (6 900 ₽), `reel_taiga5000` (14 500 ₽), `reel_jig6000` (27 500 ₽), `reel_taiga_heavy` (44 000 ₽), `reel_arctic8000` (58 000 ₽), зимние `reel_ice_mini` (1 400 ₽), `reel_ice_frost` (8 900 ₽).
- **Лески и поводки (`LINES`, 11 шт.):** `line_mono_4` (0 ₽, 4.5 кг), `line_mono_soft_7` (650 ₽, 7.5 кг), `line_fluoro_12` (1 400 ₽, 12 кг), `line_fluoro_pro_20` (4 800 ₽, 20 кг), `line_braid_28` (8 200 ₽, 28 кг), `line_braid_stream_38` (16 500 ₽, 38 кг), `line_braid_55` (24 500 ₽, 55 кг), `line_braid_80` (34 000 ₽, 80 кг), зимние `line_ice_fluoro_5` (750 ₽, 5.5 кг), `line_ice_braid_18` (4 200 ₽, 18 кг), `line_ice_leader_steel` (1 150 ₽, 24 кг, титановый поводок).
- **Садки (`KEEPNETS`, 5 шт.):** `keepnet_starter` (0 ₽, 8 кг), `keepnet_river` (1 800 ₽, 25 кг), `keepnet_carp` (5 600 ₽, 65 кг), `keepnet_expedition_110` (9 800 ₽, 110 кг), `keepnet_pro` (16 500 ₽, 180 кг).
- **Подсаки (`LANDING_NETS`, 4 шт.):** `lnet_starter` (0 ₽), `lnet_stream` (1 100 ₽), `lnet_carp` (2 200 ₽), `lnet_trophy` (7 800 ₽).
- **Наживки, приманки и живцы (`BAITS`, 28 шт.):**
  - *Естественные/растительные (14):* `bread`, `pearl_barley`, `bloodworm`, `worm`, `maggot`, `dough`, `corn`, `caddisfly`, `nightcrawler`, `mussel`, `minnow`, `leech`, `boilie`, `frog`.
  - *Спиннинг (6):* `spinner`, `jig`, `spoon`, `crankbait`, `wobbler`, `rattlin`.
  - *Зимние (4):* `ice_gammarus`, `ice_mormyshka`, `ice_spoon`, `ice_balancer`.
  - *Живцы для жерлиц (`isLiveBait: true`, пачка 5 шт., 4):* `live_roach` (280 ₽), `live_crucian` (340 ₽), `live_perch` (310 ₽), `live_gudgeon` (390 ₽).
- **Зимнее снаряжение (`ICE_GEAR`, 10 шт.):**
  - *Ледобуры:* `auger_hand_130` (1 650 ₽, до 45 см), `auger_titanium_150` (5 400 ₽, до 70 см), `auger_motor_200` (14 500 ₽, до 120 см).
  - *Костюмы:* `ice_suit_basic` (2 400 ₽), `ice_suit_arctic` (7 800 ₽).
  - *Палатки:* `ice_tent_cube` (4 900 ₽), `ice_tent_thermal` (12 400 ₽).
  - *Жерлицы:* `tipup_classic` (680 ₽, 2 шт., +0%), `tipup_arctic` (1 450 ₽, 3 шт., +20%), `tipup_electronic` (3 200 ₽, 5 шт., +35%).
- **Подводная охота (`SPEARFISHING_GEAR`, 8 шт., с 5 ур., базовый набор `3 900 ₽`):** `sgun_rubber_60`, `sgun_pneumatic_75`, `sgun_carbon_95`, `smask_basic`, `smask_pro`, `swet_5mm`, `swet_9mm`, `slight_led`.
- **Техника (`VEHICLES`, 4 шт.):** `sedan` (Лада-Классика, 0 ₽, 92 км/ч), `offroad` (Нива-Тайга 4×4, 14 000 ₽, 84 км/ч), `swamp_buggy` (Шерп-Тундра, 54 000 ₽, 64 км/ч), `hovercraft` (СВП Арктика-Х, 135 000 ₽, 105 км/ч).
- **Аренда лодки:** `BOAT_RENTAL_COST = 450 ₽`.
- **Ингредиенты прикормки (`GROUNDBAIT_INGREDIENTS`, 9 шт.):** `ing_breadcrumbs`, `ing_sunflower_cake`, `ing_millet_pellet`, `ing_garlic`, `ing_anise`, `ing_bloodworm_oil`, `ing_corn_crushed`, `ing_hemp_seed`, `ing_shrimp_meal`.
- **Работа (`WORK_JOBS`, 4 контракта):** `job_delivery_town` (1 200 ₽, `sedan`, `asphalt`, 750 м), `job_timber_supply` (3 400 ₽, `offroad`, `mud`, 1 100 м), `job_ranger_patrol` (8 200 ₽, `swamp_buggy`, `swamp`, 1 400 м), `job_polar_expedition` (16 500 ₽, `hovercraft`, `ice_water`, 1 700 м).

---

## 7. Звук, виброотклик, графика и производительность

- **`soundEngine.ts` (Web Audio API):** полностью процедурный синтез (0 тяжёлых mp3): `playCast`, `playPlop`, `playBiteBell`, мягкий переработанный `playReelTick`, `playSplash`, `playIceDrillCrunch`, `playFlagSnap`, `playImpact`, `playCatchFanfare`, `playCoin`, `updateEngine` (зависит от скорости и класса авто), стереопанорамирование (`computeSpatialAudioPan`).
- **`haptics.ts`:** виброотклики на заброс, поклёвку, рывки спиннинга, подсечку, высокое натяжение, улов и обрыв.
- **`renderTuning.ts`:** фиксированный шаг физики `FIXED_PHYSICS_STEP = 1/60`, ограничение `MAX_FRAME_DELTA_SEC = 0.1`, адаптивное разрешение (`AdaptiveResolutionController`), профили качества **`eco` / `balanced` / `high`** (уменьшение пиксельной плотности и нагрузки для снижения нагрева телефона), стабилизация теней (`snapShadowTarget`), адаптивная экспозиция.

---

## 8. Команды разработки, тесты и проверка качества

```bash
# Установка зависимостей
npm install

# Запуск dev-сервера (порт 3000)
npm run dev

# Проверка типов TypeScript (без сборки)
npm run lint

# Production-сборка (включает генерацию Service Worker PWA и копирование src/assets)
npm run build

# Предпросмотр собранного приложения
npm run preview

# Очистка артефактов сборки
npm run clean

# Запуск всех 10 модульных тестов (Node.js test runner + tsx)
npx tsx --test \
  src/game/fishingEngine.test.ts \
  src/game/fishMigration.test.ts \
  src/game/featuresR2.test.ts \
  src/game/iceFishing.test.ts \
  src/game/round4.test.ts \
  src/game/engine3d/characterControls.test.ts \
  src/game/engine3d/openWorldMap.test.ts \
  src/game/engine3d/renderTuning.test.ts \
  src/game/engine3d/vehiclePhysics.test.ts \
  src/game/engine3d/worldPhysics.test.ts
```

---

## 9. Сборка Android APK (Capacitor и GitHub Actions)

### Локальная синхронизация с Android
```bash
npm run android:add    # однократно: создаёт папку android/
npm run android:sync   # npm run build && npx cap sync android
```

### Автоматическая сборка APK в GitHub Releases
При синхронизации (push в ветку `main` или `master`, либо ручном запуске через **Actions → Build & Publish Android APK Release**) workflow `.github/workflows/android-release.yml` автоматически:
1. Устанавливает зависимости (`npm ci --legacy-peer-deps` или `npm install --legacy-peer-deps`) и собирает веб-приложение (`npm run build`).
2. Генерирует и синхронизирует Android-проект через Capacitor (`capacitor.config.json`).
3. Устанавливает оригинальную иконку приложения (`src/assets/images/app_icon_1796843962816.jpg`) во все Android-ресурсы (`mipmap-mdpi`…`mipmap-xxxhdpi`: `ic_launcher.png`, `ic_launcher_round.png`, `ic_launcher_foreground.png`).
4. Принимает лицензии Android SDK, компилирует APK (`./gradlew assembleDebug --no-daemon`), сохраняет `Tikhaya-Zavod-3D-v1.0.<run_number>.apk` в артефакты и публикует его в разделе **Releases** репозитория.

---

## 10. Чеклист полного восстановления проекта без потерь

Если проект нужно воссоздать с нуля или восстановить после сбоя:

1. **Конфигурации и плагины:** восстановить `package.json`, `tsconfig.json`, `capacitor.config.json`, `index.html`, `metadata.json`, `.github/workflows/android-release.yml` и **`vite.config.ts`** (обязательно сохранить `VitePWA` с `registerType: 'prompt'`, `injectRegister: null`, `maximumFileSizeToCacheInBytes: 8 * 1024 * 1024`, а также плагин `copy-unbundled-src-assets` и правило `DISABLE_HMR`).
2. **Ассеты:** убедиться, что на месте все 4 PWA-иконки в `/public/` (`pwa-192x192.png`, `pwa-512x512.png`, `pwa-maskable-512x512.png`, `apple-touch-icon.png`), все **20 фото рыб** в `/src/assets/fish/` и все **24 файла** в `/src/assets/images/` (вкл. `app_icon_1796843962816.jpg` для Android и `hero_lake_backdrop_1796843967440.jpg` для титульного экрана).
3. **Не ломать совместимость сохранений:** сохранить неизменными ключи `tikhaya_zavod_3d_save_v1`, `tikhaya_zavod_3d_save_backup_v1`, `tikhaya_zavod_3d_update_history_v1`, функцию `normalizeSaveState()` в `src/game/storage.ts` и JSON экспорт/импорт в `AppUpdatePanel.tsx`.
4. **Проверить каталоги и балансы:** 10 водоёмов (вкл. `karelian_skalistaya` с зимней толщиной ~49 см), 30 рыб (20+10 редких, живец в `preferredBaits` 12 хищников), 16 артефактов, 17 удилищ, 10 катушек, 11 лесок/поводков, 28 наживок (вкл. 4 живца), 10 предметов зимнего снаряжения (вкл. 3 набора жерлиц), 8 предметов подводной охоты, 5 садков, 4 подсака, 4 машины, 9 ингредиентов, 4 работы.
5. **Прогнать проверку:** выполнить `npm run lint`, все 10 тестов через `npx tsx --test ...` и `npm run build` (убедиться, что `dist/src/assets/` и `dist/sw.js` сформированы).
6. **Проверить ключевые сценарии вручную:**
   - Телефон (портрет и альбом): HUD не сползает, нет горизонтального скролла.
   - Движение на машине: салон и водитель за рулём, динамические указатели, грязь/повреждения/ремонт, погрузка и доставка груза.
   - Рыбалка: убрать/достать удочку, разные HUD для поплавка/спиннинга/зимы, глубина, садок по весу, аренда лодки, живые НПС.
   - Зима: проверка толщины льда, реальное ручное бурение с вращением ледобура (после лунки сброс на `0% / 0 см`), установка жерлиц на живца на открытом льду и срабатывание флажка.
   - База: аукцион артефактов, подводная охота с 5 уровня, настройки в меню паузы (`eco`/`balanced`/`high`), панель обновлений и бэкапов.
