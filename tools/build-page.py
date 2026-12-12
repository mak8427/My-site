"""Combine the editable HTML sections into a static, search-friendly page."""
from pathlib import Path

root = Path(__file__).resolve().parents[1]
sections = ["profile", "research", "publications", "projects", "about", "experience", "contact"]
html = (root / "sections/layout.html").read_text()
html = html.replace("<!-- inspector -->", (root / "sections/inspector.html").read_text())
content = "\n".join((root / f"sections/{name}.html").read_text() for name in sections)
(root / "index.html").write_text("<!-- Generated with python3 tools/build-page.py from sections/ -->\n" +
                                 html.replace("<!-- sections -->", content))
