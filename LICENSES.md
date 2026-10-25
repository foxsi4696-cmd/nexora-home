# 3D Assets & Textures License Manifest

All 3D models, textures, and HDR environment maps used in **NEXORA HOME** are provided under open Creative Commons licenses (CC0 1.0 Universal / Public Domain Dedication and CC-BY 4.0).

---

## 1. PBR Texture Sets (assets/textures/<material>/)

| Material | Source / ID | Author / Provider | License | Maps Included (1K JPG) |
| :--- | :--- | :--- | :--- | :--- |
| **Дуб / Паркет (светлый)** | [Poly Haven: rectangular_parquet](https://polyhaven.com/a/rectangular_parquet) | Rob Tuytel / Poly Haven | CC0 1.0 Universal | `color.jpg`, `normal.jpg`, `roughness.jpg`, `ao.jpg` |
| **Тёмный орех (массив)** | [Poly Haven: dark_wood](https://polyhaven.com/a/dark_wood) | Poly Haven | CC0 1.0 Universal | `color.jpg`, `normal.jpg`, `roughness.jpg`, `ao.jpg` |
| **Римский травертин** | [Poly Haven: marble_01](https://polyhaven.com/a/marble_01) | Rob Tuytel / Poly Haven | CC0 1.0 Universal | `color.jpg`, `normal.jpg`, `roughness.jpg`, `ao.jpg` |
| **Мрамор Calacatta** | [Poly Haven: marble_tiles](https://polyhaven.com/a/marble_tiles) | Poly Haven | CC0 1.0 Universal | `color.jpg`, `normal.jpg`, `roughness.jpg`, `ao.jpg` |
| **Микроцемент / Бетон** | [Poly Haven: brushed_concrete](https://polyhaven.com/a/brushed_concrete) | Poly Haven | CC0 1.0 Universal | `color.jpg`, `normal.jpg`, `roughness.jpg`, `ao.jpg` |
| **Минеральная штукатурка** | [Poly Haven: grey_plaster](https://polyhaven.com/a/grey_plaster) | Poly Haven | CC0 1.0 Universal | `color.jpg`, `normal.jpg`, `roughness.jpg`, `ao.jpg` |
| **Ткань рогожка / букле** | [Poly Haven: denim_fabric](https://polyhaven.com/a/denim_fabric) | Poly Haven | CC0 1.0 Universal | `color.jpg`, `normal.jpg`, `roughness.jpg`, `ao.jpg` |
| **Кожа Primo Fiore** | [Poly Haven: brown_leather](https://polyhaven.com/a/brown_leather) | Poly Haven | CC0 1.0 Universal | `color.jpg`, `normal.jpg`, `roughness.jpg`, `ao.jpg` |
| **Шпонированные рейки / панели** | [Poly Haven: dark_paneled_wood](https://polyhaven.com/a/dark_paneled_wood) | Poly Haven | CC0 1.0 Universal | `color.jpg`, `normal.jpg`, `roughness.jpg`, `ao.jpg` |
| **Студийное окружение HDRI** | [Poly Haven: brown_photostudio_02](https://polyhaven.com/a/brown_photostudio_02) | Andreas Mischok / Poly Haven | CC0 1.0 Universal | `studio_env.hdr` |

---

## 2. 3D glTF Models (assets/models/)

| Model Asset | Source | Author / Provider | License | Format |
| :--- | :--- | :--- | :--- | :--- |
| **Modular Lounge Sofa** | [Poly Haven: sofa_02](https://polyhaven.com/a/sofa_02) | Poly Haven / CC0 | CC0 1.0 Universal | glTF 2.0 / PBR |
| **Coffee Table Round** | [Poly Haven: coffee_table_round_01](https://polyhaven.com/a/coffee_table_round_01) | Poly Haven / CC0 | CC0 1.0 Universal | glTF 2.0 / PBR |
| **Dining Armchair** | [Poly Haven: dining_chair_02](https://polyhaven.com/a/dining_chair_02) | Poly Haven / CC0 | CC0 1.0 Universal | glTF 2.0 / PBR |
| **Modern Ceiling Pendant** | [Poly Haven: modern_ceiling_lamp_01](https://polyhaven.com/a/modern_ceiling_lamp_01) | Poly Haven / CC0 | CC0 1.0 Universal | glTF 2.0 / PBR |

---

## 3. Procedural Compound Rounded Geometry
Custom procedural rounded furniture components (Boffi kitchen island, Poliform wardrobe, TV media console, walk-in glass shower, freestanding composite bathtub) are mathematically generated in `index.html` using `createRoundedBox` (continuous cubic/quadratic bevels) with zero sharp edges and high geometric smoothness.

---

## 4. Software Libraries (vendor/)
- **Three.js** (r128) — MIT License (c) Ricardo Cabello (mrdoob)
- **OrbitControls** — MIT License
- **GLTFLoader & DRACOLoader** — MIT License / Apache 2.0 (Google Draco)
- **RGBELoader** — MIT License
- **tween.js** — MIT License (c) tween.js authors
