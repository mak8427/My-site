# Davide Mattioli · Earth observation and deep learning

The portfolio runs on a static host. Serve the repository from its root with
`python3 -m http.server 8080` and open [localhost](http://localhost:8080).
The index contains the complete English content. Scripted controls provide
Italian and German translations, a theme switch, a comparison slider and
interactive models. Direct file access, reduced motion and devices without
WebGL use still renders.

## Editing the portfolio

- Edit the files in `sections/` and run `python3 tools/build-page.py` from the
  root. Commit the generated index with the section changes. The layout
  contains shared navigation and icons. English text has Italian and German
  equivalents on the same element.
- The [interactive scene source](tools/satellite.js) uses Three.js. Run
  `sh tools/build-satellite.sh` after edits. It builds with temporary npm
  dependencies and leaves the self-hosted module in `assets/orbit/`.
- [The optical satellite](tools/satellite.blend) is editable in Blender.
  Export the model in glTF Binary format to `assets/orbit/imager.glb` with
  modifiers applied. To recreate the original design from scratch,
  `blender -b --factory-startup --python tools/model.py` regenerates both
  files and **overwrites manual changes to the Blender model**.
- Test the navigation, CV, language preferences, model dragging, pause and
  image comparison. Check mobile layouts, both themes, and reduced motion.
  The scene uses illustrative motion and does not display live telemetry.

## Credits and data

- The globe combines the day, cloud, specular and normal maps from
  [Solar System Scope](https://www.solarsystemscope.com/textures/) under
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The atlas
  encodes land, relief and clouds in RGB channels, shaded in blue by the
  site shader.
- The aerial comparison uses [Geobasis NRW digital orthophotos](https://www.opengeodata.nrw.de/produkte/geobasis/lusat/akt/dop/),
  [dl-de/zero-2-0](https://www.govdata.de/dl-de/zero-2-0), RGB and CIR,
  EPSG 25832, bounds 390000,5770000,390600,5770400. This is a separate
  illustration of two band combinations. The cited model scores are from
  [Mattioli et al. (2026)](https://doi.org/10.1109/JSTARS.2026.3754258).
- Inter, Archivo, Instrument Serif and IBM Plex Mono use the SIL Open Font
  License. Font licenses are in `assets/fonts/`. The Three.js MIT license is
  in `assets/orbit/`.
