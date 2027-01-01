# Borotva & Fésű

**Live site:** https://robinx99git.github.io/3d-barbershop-experience/

A one-page 3D site for a fictional Budapest barbershop. A detailed vintage razor model turns under a lamp, the camera moves around it as you scroll, and it comes apart into its five pieces.

This is a concept. The barbershop, its people, prices, address and email are invented.

## Open it

- **Quick look:** double click `index.html`.
- **Local server** (closer to how it runs online):

  ```bash
  python3 -m http.server 8000
  ```

  Then open `http://localhost:8000`.
- **Publish:** upload the whole folder to any static host. There is no build step, and the page loads nothing from other servers.

## Files

| Path | What it is |
|---|---|
| `index.html` | All text and sections |
| `css/style.css` | All styling. Colours and fonts are at the top under `:root` |
| `js/main.js` | Booking, opening hours and the razor film |
| `js/vendor/three.bundle.js` | Three.js r180 (MIT), self-hosted |
| `models/razor.glb` | The razor, 2.9 MB |
| `models/razor.inline.js` | The same razor as text. Only used when `index.html` is opened by double click; safe to delete online |
| `img/`, `fonts/` | Graded photographs and self-hosted fonts |

## Change things

- **Where bookings go:** `BOOKING_EMAIL` at the top of `js/main.js`. The current address is a placeholder. The form opens the visitor's own email app with the request filled in; it does not store or confirm anything.
- **Opening hours:** `HOURS` in `js/main.js` (drives "Open now") and the table in `index.html`.
- **Prices:** the list in the `services` section, the price chip in the hero, and the options in the booking form, all in `index.html`.
- **Camera moves:** `WIDE` (computers) and `TALL` (phones) in `js/main.js`. Each row is one moment of the scroll.
- **Exploded view:** `PARTS` in `js/main.js` sets how far each part travels and its label.

## Credits

**3D model:** [Vintage Straight Razor - Classic Barber's Tool](https://sketchfab.com/3d-models/vintage-straight-razor-classic-barbers-tool-6810084303194949baa67eddf4c82301) by [OVROO](https://sketchfab.com/OVROO), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
Changes made: separated into named parts, turned upright, textures and geometry compressed for the web. If you reuse the model, keep this credit.

**Photographs** ([Unsplash License](https://unsplash.com/license)), cropped and colour graded:

| File | Unsplash image ID | Photographer |
|---|---|---|
| `shop.webp`, `shop-soft.webp` | 1585747860715-2ba37e788b70 | Nathon Oski |
| `barber-bence.webp` | 1562004760-aceed7bb0fe3 | Hannah Skelly |
| `chair-soft.webp` | 1512690459411-b9245aed614b | name not confirmed |
| `shave.webp` | 1596728325488-58c87691e9af | name not confirmed |
| `barber-mate.webp` | 1635273051937-a0ddef9573b6 | name not confirmed |
| `barber-nora.webp` | 1544005313-94ddf0286df2 | name not confirmed |

The names given to the people in the photographs are invented. They have no connection to this concept.

**Fonts:** Bodoni Moda and Archivo, SIL Open Font License 1.1.
**Code library:** [Three.js](https://threejs.org), MIT licence, included in `js/vendor/THREE-LICENSE.txt`.
