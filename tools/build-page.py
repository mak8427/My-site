"""Generate localized, crawlable pages from sections (requires beautifulsoup4)."""
import json
from pathlib import Path
from bs4 import BeautifulSoup

root = Path(__file__).resolve().parents[1]
base = "https://www.davidemattioli.net"
paths = {"en": "/", "it": "/it/", "de": "/de/"}
sections = ["profile", "doctoral", "research", "publications", "projects", "talks", "about", "experience", "contact"]
titles = {"en": "Earth Observation & Deep Learning", "it": "Osservazione della Terra e deep learning", "de": "Erdbeobachtung und Deep Learning"}
descriptions = {
    "en": "Davide Mattioli, PhD researcher at the University of Göttingen. Deep learning for vegetation mapping and plant health monitoring with satellite and drone imagery.",
    "it": "Davide Mattioli, dottorando all’Università di Göttingen. Deep learning per mappare la vegetazione e monitorare la salute delle piante con immagini satellitari e da drone.",
    "de": "Davide Mattioli, Doktorand an der Universität Göttingen. Deep Learning zur Kartierung der Vegetation und zur Beobachtung der Pflanzengesundheit mit Satelliten- und Drohnenbildern."
}

def section(name):
    return (root / f"sections/{name}.html").read_text()

def structured_data(page):
    person = {"@type": "Person", "@id": base + "/#davide", "name": "Davide Mattioli",
              "url": base + "/", "jobTitle": "PhD Researcher",
              "affiliation": {"@type": "CollegeOrUniversity", "name": "University of Göttingen"},
              "sameAs": [a["href"] for a in page.select("#contact .social a")]}
    works = []
    for i, paper in enumerate(page.select("#publications .paper")):
        authors = paper.select_one("p").get_text().replace(" & ", ", ").split(", ")
        works.append({"@type": "Chapter" if i else "ScholarlyArticle", "name": paper.h3.get_text(),
                      "url": paper["href"], "datePublished": paper.select_one(".meta").contents[0].strip(),
                      "author": [{"@id": person["@id"]} if name == "D. Mattioli" else
                                 {"@type": "Person", "name": name} for name in authors]})
    return {"@context": "https://schema.org", "@graph": [person, *works]}

template = section("layout").replace("<!-- inspector -->", section("inspector"))
template = template.replace("<!-- sections -->", "\n".join(map(section, sections)))
for lang, path in paths.items():
    page = BeautifulSoup(template, "html.parser")
    page.html["lang"] = lang
    page.title.string = "Davide Mattioli · " + titles[lang]
    page.select_one('[property="og:title"]')["content"] = page.title.string
    for meta in page.select('[name="description"], [property="og:description"]'):
        meta["content"] = descriptions[lang]
    page.head.append(page.new_tag("link", rel="canonical", href=base + path))
    page.head.append(page.new_tag("meta", property="og:url", content=base + path))
    for code, href in {**paths, "x-default": "/"}.items():
        page.head.append(page.new_tag("link", rel="alternate", hreflang=code, href=base + href))
    schema = page.new_tag("script", type="application/ld+json")
    schema.string = json.dumps(structured_data(page), ensure_ascii=False)
    page.head.append(schema)
    page.select_one(f'option[value="{lang}"]')["selected"] = ""
    if lang != "en":
        for tag in page.select("[data-it]"):
            tag["data-en"] = tag.get_text()
            tag.string = tag["data-" + lang]
        for tag in page.select("[data-alt-it]"):
            tag["data-alt-en"] = tag["alt"]
            tag["alt"] = tag["data-alt-" + lang]
    for tag in page.select("[src], [href], [srcset]"):
        for key in ("src", "href", "srcset"):
            if key in tag.attrs and tag[key].startswith(("assets/", "style.css", "mediaqueries.css", "script.js")):
                tag[key] = tag[key].replace("assets/", "/assets/") if key == "srcset" else "/" + tag[key]
    folder = root / path.strip("/")
    folder.mkdir(exist_ok=True)
    (folder / "index.html").write_text("<!-- Generated with python3 tools/build-page.py from sections/ -->\n" + str(page))

urls = [*paths.values(), "/playground/", "/playground/worlds/", "/indovina-il-comune-il-gioco/"]
(root / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    "".join(f"  <url><loc>{base}{url}</loc></url>\n" for url in urls) + "</urlset>\n")
