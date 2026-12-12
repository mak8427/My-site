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
- The Blender source files for [Landsat 8](tools/spacecraft/landsat.blend)
  and [Aqua](tools/spacecraft/aqua.blend) contain the centered NASA meshes
  before decimation. For web export, select the mesh, apply a Decimate
  modifier in Collapse mode (ratio 0.22 for Landsat 8 and 0.33 for Aqua)
  and export the selection as glTF Binary with default axes, without Draco
  compression. Replace the corresponding GLB and transparent square WebP
  still in `assets/orbit/`. The stills use the scene’s initial rotations.
- [Sentinel-2](tools/spacecraft/sentinel-2.blend) is an original, simplified
  model. From the repository root, `blender -b --factory-startup --python
  tools/spacecraft/sentinel.py` regenerates its editable Blender file and
  GLB, overwriting any manual changes.
- Test the navigation, CV, language preferences, model dragging, pause and
  image comparison. Check mobile layouts, both themes, and reduced motion.
  The scene uses illustrative motion and does not display live telemetry.
  The opening orbit takes 144 seconds. Scroll position drives the passes
  between sections and the approach to the globe at Contact. Mission labels
  track points on each spacecraft and link to Copernicus and NASA. Landsat 8
  and Sentinel-2 appear in the opening. Aqua takes over the second orbit
  during the passes between sections. Hovering over a label
  or focusing it with the keyboard stops the automatic motion.

## Credits and data

- Spacecraft geometry from [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources/tree/11ebb4ee043715aefbba6aeec8a61746fad67fa7/3D%20Models),
  [Landsat 8](https://science.nasa.gov/mission/landsat-8/) and
  [Aqua (B)](https://science.nasa.gov/mission/aqua/). The models were
  reoriented, normalized and simplified in Blender for the browser.
  Landsat’s materials were adjusted for contrast. The spacecraft and Earth
  are shown at illustrative scales.

- The Sentinel-2 illustration uses the [Copernicus mission schematic,
  Figure 2](https://sentiwiki.copernicus.eu/web/s2-mission) and ESA's
  [dimensions](https://www.esa.int/articles/about-us/directorates/earth-observation-programmes/copernicus/sentinel-2/facts-and-figures)
  and [reference images](https://www.esa.int/articles/about-us/directorates/earth-observation-programmes/copernicus/sentinel-2/sentinel-2-downloads).
  It is an independent interpretation with approximate details.
- The Earth uses NASA Earth Observatory’s [Blue Marble Next Generation,
  July 2004 with topography](https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-topography/july/world.topo.200407.3x5400x2700.jpg)
  (Reto Stöckli, NASA GSFC), a true-color MODIS composite resized for WebGL.
  The separately animated [Solar System Scope cloud texture](https://www.solarsystemscope.com/textures/)
  is resized and converted to grayscale under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
  Lighting, atmospheric scattering and cloud movement are illustrative.
- The aerial comparison uses [Geobasis NRW digital orthophotos](https://www.opengeodata.nrw.de/produkte/geobasis/lusat/akt/dop/),
  [dl-de/zero-2-0](https://www.govdata.de/dl-de/zero-2-0), RGB and CIR,
  EPSG 25832, bounds 390000,5770000,390600,5770400. The two
  views share a 3000 × 2000 grid. The hand-traced polygons in
  [hedgerows.svg](assets/hedgerows.svg) mark likely hedgerows and lines of
  trees, including discontinuous roadside crowns. The matching
  [binary PNG](assets/hedgerow-mask.png) uses white for traced canopy and
  black elsewhere. This example has no field validation. The paper’s scores
  come from a separate evaluation in
  [Mattioli et al. (2026)](https://doi.org/10.1109/JSTARS.2026.3754258).
- Inter, Archivo, Instrument Serif and IBM Plex Mono use the SIL Open Font
  License. Font licenses are in `assets/fonts/`. The Three.js MIT license is
  in `assets/orbit/`.
