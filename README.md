# Davide Mattioli · Earth observation and deep learning

The portfolio runs on a static host. Serve the repository from its root with
`python3 -m http.server 8080` and open [localhost](http://localhost:8080).
The build generates complete pages at /, /it/ and /de/. Scripted controls
provide language switching, theme selection, a drone viewing-angle diagram,
a comparison slider and interactive models. Dark mode is the default until a visitor saves a theme.
Direct file access, reduced motion and devices without
WebGL use still renders.

## Editing the portfolio

- Install `beautifulsoup4`, edit the files in `sections/` and run `python3 tools/build-page.py` from the
  root. Commit all three indexes and the sitemap with the section changes. The layout
  contains shared navigation and icons. English text has Italian and German
  equivalents on the same element.
- The [interactive scene source](tools/satellite.js) uses Three.js. Run
  `sh tools/build-satellite.sh` after edits. It builds with temporary npm
  dependencies. Commit the entry point and both generated chunks in `assets/orbit/`.
- Run `python3 tools/build-map.py` to redraw the Turin map in `playground/`
  from the geography game's municipality boundaries. The root `.htaccess`
  redirects former project landing pages and serves the custom 404 on Apache.
- The Blender source for [Landsat 8](tools/spacecraft/landsat.blend)
  contains the centered NASA mesh before decimation. For web export, select
  the mesh, apply a Decimate modifier in Collapse mode (ratio 0.22) and
  export the selection as glTF Binary with default axes, without Draco
  compression. Replace the corresponding GLB and transparent square WebP
  still in `assets/orbit/`. The stills use the scene’s initial rotations.
- [Sentinel-2](tools/spacecraft/sentinel-2.blend) is an original, simplified
  model. From the repository root, `blender -b --factory-startup --python
  tools/spacecraft/sentinel.py` regenerates its editable Blender file and
  GLB, overwriting any manual changes.
- Regenerate both detailed spacecraft with
  `blender -b --factory-startup --python tools/spacecraft/detail.py`.
  It uses the Landsat Blender file and Sentinel Python source directly.
- Run `blender -b --factory-startup --python tools/marks/render.py` to
  regenerate the metallic WebP marks for the header and timeline.

## Exploring the spacecraft

Desktop browsers load the animated scene during idle time. On phones,
tablets and data-saving connections, activate a satellite to load WebGL.
The opening orbit takes 144 seconds. Scroll position drives a pass every
two sections and the approach to Earth at Contact. A procedural Sun and
corona rise behind the globe there. The spacecraft move at illustrative
speeds and scales. This scene does not use live tracking data.

Click a satellite or activate its name to zoom in at the current scroll
position. [The inspector](tools/inspector.js) shares the orbit scene,
camera and canvas. It loads a detailed GLB on first use and retains the
lighter model if that request fails. The mission details link opens NASA
or Copernicus. Those are also the fallback destinations of the labels.

Drag or use arrow keys to rotate. Select a dot, its label or the detailed
mesh to focus on a component. The component groups, highlights and solar
cell patterns are illustrative. [The component data](tools/instruments.js)
holds local anchor points, camera poses and multilingual explanations.
Use All components to see the labels again. Back to orbit or Escape
restores the original view and playback state.

Test both spacecraft, navigation, CV, language preferences, dragging,
pause and image comparison. Check mobile layouts, both themes, and
reduced motion. When testing a build, confirm that the detail files load
only after selection and the page still scrolls after leaving the view.

## Local time and Earth

The interactive globe uses the representative city of the browser's IANA
time zone to frame the opening view. For an unknown zone, the UTC offset
estimates longitude at the equator. No location permissions or external
lookups are involved. The static fallback shows Europe in daylight.

The shader estimates sunlight from UTC and the season once per minute.
The textures are composites, and the cloud motion is illustrative. Dragging
the globe moves the map and its day–night boundary together. To refresh
the public-domain [IANA time zone data](https://www.iana.org/time-zones),
run `python3 tools/build-zones.py` on Linux with tzdata installed, then
rebuild the satellite module.

## Credits and data

- The timeline marks use adapted symbols from the
  [University of Göttingen](https://www.uni-goettingen.de/img/redesign/logo.svg),
  [University of Turin](https://cdn.unito.it/unito-loghi/logo_sigillo.svg)
  and [GWDG](https://gwdg.de/images/logos/gwdg_logo.min.svg).
  The network motif for the Machine Learning Journal Club is an original
  illustration. The header uses a custom orbital symbol.
- The component descriptions use the
  [USGS Landsat 8 specifications](https://www.usgs.gov/landsat-missions/landsat-8)
  and the [Copernicus Sentinel-2 mission guide](https://sentiwiki.copernicus.eu/web/s2-mission).
- Spacecraft geometry from [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources/tree/11ebb4ee043715aefbba6aeec8a61746fad67fa7/3D%20Models),
  [Landsat 8](https://science.nasa.gov/mission/landsat-8/). The model was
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
  The city lights use a grayscale intensity map derived from NASA Earth
  Observatory’s [Black Marble](https://blackmarble.gsfc.nasa.gov/) 2016
  nighttime composite (NASA Earth Observatory, Joshua Stevens).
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
- JetBrains Mono, Victor Mono and Instrument Sans use the SIL Open Font
  License. Font licenses are in `assets/fonts/`. The Three.js MIT license is
  in `assets/orbit/`.
