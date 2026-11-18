# Реестр лицензий и внешних ресурсов (Licenses & Third-Party Assets)

Проект **NEXORA HOME** использует исключительно программное обеспечение и графические ресурсы с открытыми лицензиями (Creative Commons Zero / CC0 1.0 Universal, MIT License, Apache License 2.0, SIL Open Font License 1.1).

---

## 1. Товарные знаки и торговые марки (Trademark Disclaimer)

> **Оговорка о товарных знаках:**
> Все наименования мебели, оборудования, материалов и систем в интерфейсе приложения, каталоге, чертежах CAD и сметах носят исключительно описательный архитектурно-концептуальный характер.
> **Названия, которые могут напоминать торговые марки, используются только как обобщённые описания. Продукт не связан с правообладателями.**
> Все зарегистрированные товарные знаки, фирменные наименования и знаки обслуживания принадлежат их законным владельцам.

---

## 2. 3D glTF-модели (`assets/models/`)

Все трёхмерные полигональные модели, используемые в сцене и каталоге, получены из открытого репозитория **Poly Haven** под свободной лицензией **CC0 1.0 Universal (Public Domain Dedication)**:

| Модель в проекте | Источник / Модель Poly Haven | Автор / Провайдер | Лицензия | Формат |
| :--- | :--- | :--- | :--- | :--- |
| **Модульный лаунж-диван** | [Poly Haven: sofa_02](https://polyhaven.com/a/sofa_02) | Poly Haven / CC0 | CC0 1.0 Universal | glTF 2.0 / PBR |
| **Журнальный стол круглый** | [Poly Haven: coffee_table_round_01](https://polyhaven.com/a/coffee_table_round_01) | Poly Haven / CC0 | CC0 1.0 Universal | glTF 2.0 / PBR |
| **Обеденное кресло** | [Poly Haven: dining_chair_02](https://polyhaven.com/a/dining_chair_02) | Poly Haven / CC0 | CC0 1.0 Universal | glTF 2.0 / PBR |
| **Потолочный подвесной светильник** | [Poly Haven: modern_ceiling_lamp_01](https://polyhaven.com/a/modern_ceiling_lamp_01) | Poly Haven / CC0 | CC0 1.0 Universal | glTF 2.0 / PBR |

---

## 3. PBR-текстуры и HDR-окружение (`assets/textures/`)

Наборы бесшовных PBR-карт (diffuse/color, normal, roughness, ambient occlusion) и карта панорамного студийного освещения HDRI предоставлены сервисом **Poly Haven** под лицензией **CC0 1.0 Universal**:

| Материал | Источник / Ссылка Poly Haven | Автор / Провайдер | Лицензия | Карты (1K JPG) |
| :--- | :--- | :--- | :--- | :--- |
| **Дуб / Паркет (светлый)** | [Poly Haven: rectangular_parquet](https://polyhaven.com/a/rectangular_parquet) | Rob Tuytel / Poly Haven | CC0 1.0 | `color.jpg`, `normal.jpg`, `roughness.jpg`, `ao.jpg` |
| **Тёмный орех (массив)** | [Poly Haven: dark_wood](https://polyhaven.com/a/dark_wood) | Poly Haven | CC0 1.0 | `color.jpg`, `normal.jpg`, `roughness.jpg`, `ao.jpg` |
| **Римский травертин** | [Poly Haven: marble_01](https://polyhaven.com/a/marble_01) | Rob Tuytel / Poly Haven | CC0 1.0 | `color.jpg`, `normal.jpg`, `roughness.jpg`, `ao.jpg` |
| **Мрамор Calacatta** | [Poly Haven: marble_tiles](https://polyhaven.com/a/marble_tiles) | Poly Haven | CC0 1.0 | `color.jpg`, `normal.jpg`, `roughness.jpg`, `ao.jpg` |
| **Микроцемент / Бетон** | [Poly Haven: brushed_concrete](https://polyhaven.com/a/brushed_concrete) | Poly Haven | CC0 1.0 | `color.jpg`, `normal.jpg`, `roughness.jpg`, `ao.jpg` |
| **Минеральная штукатурка** | [Poly Haven: grey_plaster](https://polyhaven.com/a/grey_plaster) | Poly Haven | CC0 1.0 | `color.jpg`, `normal.jpg`, `roughness.jpg`, `ao.jpg` |
| **Ткань рогожка / букле** | [Poly Haven: denim_fabric](https://polyhaven.com/a/denim_fabric) | Poly Haven | CC0 1.0 | `color.jpg`, `normal.jpg`, `roughness.jpg`, `ao.jpg` |
| **Кожа Primo Fiore** | [Poly Haven: brown_leather](https://polyhaven.com/a/brown_leather) | Poly Haven | CC0 1.0 | `color.jpg`, `normal.jpg`, `roughness.jpg`, `ao.jpg` |
| **Шпонированные рейки / панели** | [Poly Haven: dark_paneled_wood](https://polyhaven.com/a/dark_paneled_wood) | Poly Haven | CC0 1.0 | `color.jpg`, `normal.jpg`, `roughness.jpg`, `ao.jpg` |
| **Студийное окружение HDRI** | [Poly Haven: brown_photostudio_02](https://polyhaven.com/a/brown_photostudio_02) | Andreas Mischok / Poly Haven | CC0 1.0 | `studio_env.hdr` |

---

## 4. Графические ассеты проекта (`assets/tv/`, `assets/thumbs/`, `assets/furniture/`)

- **Заставка ТВ-экрана (`assets/tv/screen.jpg`):**
  Абстрактная архитектурная заставка 1920×1080px (4K OLED HDR), процедурно сгенерированная на Canvas скриптом проекта. Авторские права принадлежат команде NEXORA HOME.
- **Превью-изображения каталога (`assets/thumbs/`):**
  Изометрические снимки 3D-моделей сцены, отрендеренные в Headless-браузере через собственный движок `tools/make-thumbs.js`.
- **Векторные чертежи мебели (`assets/furniture/`):**
  Архитектурные карточки CAD, сгенерированные скриптом `generate_furniture_svgs.js`.
- **Favicon (`assets/favicon.svg`):**
  Векторная монограмма NEXORA HOME, оригинальная разработка проекта.

---

## 5. Типографика и шрифты (`assets/fonts/`)

Шрифты размещены локально в репозитории проекта (формат WOFF2 с поддержкой кириллицы и латиницы) и распространяются под свободной лицензией **SIL Open Font License 1.1 (OFL)**. Текст лицензии доступен в файле `assets/fonts/OFL.txt`.

- **Inter:** Rasmus Andersson (SIL Open Font License 1.1)
- **Cormorant Garamond:** Christian Robertson, Denis Masharov, Alexei Vanyashin (SIL Open Font License 1.1)
- **IBM Plex Mono:** Mike Abbink, Bold Monday (SIL Open Font License 1.1)

---

## 6. Программные библиотеки (`vendor/`)

### 6.1. Three.js и компоненты (MIT License)
- **Three.js** (ревизия r128) — Copyright © 2010-2021 Three.js Authors
- **OrbitControls.js** — Copyright © Three.js Authors
- **GLTFLoader.js** — Copyright © Three.js Authors
- **DRACOLoader.js** — Copyright © Three.js Authors
- **RGBELoader.js** — Copyright © Three.js Authors
- **TransformControls.js** — Copyright © 2010-2021 Three.js Authors

> **MIT License Text:**
> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
> The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.

### 6.2. tween.js (MIT License)
- **tween.umd.js** (версия 18.6.4) — Copyright © 2010-2020 Tween.js authors (MIT License)

### 6.3. Supabase JavaScript Client (MIT License)
- **@supabase/supabase-js** (версия 2.118.0, локальный бандл `vendor/supabase.min.js`) — Copyright © Supabase Inc. (MIT License)

### 6.4. Google Draco 3D Data Compression (`vendor/draco/gltf/`)
Файлы `draco_decoder.wasm`, `draco_decoder.js`, `draco_wasm_wrapper.js` разработаны компанией **Google LLC** и распространяются под лицензией **Apache License 2.0**:

> **Apache License, Version 2.0 (January 2004):**
> Copyright 2016 The Draco Authors (Google LLC).
> Licensed under the Apache License, Version 2.0 (the "License"); you may not use this file except in compliance with the License. You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
> Unless required by applicable law or agreed to in writing, software distributed under the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied. See the License for the specific language governing permissions and limitations under the License.

### 6.5. Линейные SVG-иконки интерфейса (MIT License)
- **Lucide / Feather Icons** — Copyright © 2020-2024 Lucide Contributors, Copyright © 2013-2020 Cole Bemis
- Распространяются под лицензией **MIT License** (https://opensource.org/licenses/MIT). Все иконки интерфейса локальные, векторные (SVG), без внешних запросов к CDN.
