// The named regions describe groups of related components, not individual
// flight hardware. Each pose frames its group in the close-up model.
const platform = {
    key: "bus",
    name: ["Spacecraft bus", "Piattaforma", "Satellitenplattform"],
    text: [
        "The bus keeps the instruments pointed at Earth, distributes power and stores measurements between ground contacts. Precise pointing helps align observations of the same field on different dates.",
        "La piattaforma orienta gli strumenti verso la Terra, distribuisce energia e conserva i dati tra i contatti con le stazioni a terra. Un puntamento preciso aiuta ad allineare le immagini dello stesso campo in date diverse.",
        "Die Plattform richtet die Instrumente auf die Erde aus, verteilt Strom und speichert Messdaten bis zum nächsten Bodenkontakt. Eine präzise Ausrichtung hilft dabei, Aufnahmen desselben Feldes aus verschiedenen Zeitpunkten zu vergleichen."
    ]
};
const solar = {
    key: "array",
    name: ["Solar array", "Pannelli solari", "Solargenerator"],
    text: [
        "Photovoltaic cells convert sunlight into electricity. The hinged panels unfold after launch to expose a large collecting area. During daylight the array powers the satellite and charges batteries for the night side of each orbit.",
        "Le celle fotovoltaiche convertono la luce in elettricità. Dopo il lancio i pannelli si aprono per esporre una superficie più ampia. Al Sole alimentano il satellite e caricano le batterie per il tratto in ombra di ogni orbita.",
        "Solarzellen wandeln Sonnenlicht in Strom um. Nach dem Start entfalten sich die Paneele zu einer großen Fläche. Im Sonnenlicht versorgen sie den Satelliten und laden die Batterien für den Flug durch den Erdschatten."
    ]
};

export const missions = [
    {
        name: "Landsat 8", source: ["NASA model · adapted", "Modello NASA adattato", "Bearbeitetes NASA-Modell"],
        url: new URL("./landsat-detail.glb", import.meta.url).href,
        parts: [
            { name: ["Overview", "Panoramica", "Übersicht"], pose: [-.33,.68,-.19],
              text: ["Landsat 8 measures reflected sunlight and emitted heat. A field can still look green while its leaves are already warming from water stress. Select a label to explore the spacecraft.",
                "Landsat 8 misura luce riflessa e calore emesso. Un campo può sembrare ancora verde mentre le foglie si scaldano per la carenza d’acqua. Seleziona un’etichetta per scoprire i componenti.",
                "Landsat 8 misst reflektiertes Sonnenlicht und abgestrahlte Wärme. Ein Feld kann noch grün aussehen, obwohl sich die Blätter durch Wassermangel bereits erwärmen. Wähle eine Beschriftung, um das Bauteil zu erkunden."] },
            { key: "payload", name: ["Imaging instruments", "Strumenti di osservazione", "Aufnahmeinstrumente"],
              short: ["OLI + TIRS", "OLI + TIRS", "OLI + TIRS"],
              fact: ["One 30 m Landsat pixel covers 900 m². A narrow hedgerow can share that pixel with crops on both sides.", "Un pixel Landsat di 30 m copre 900 m². Una siepe stretta può condividere il pixel con le colture ai lati.", "Ein 30-m-Pixel von Landsat umfasst 900 m². Eine schmale Hecke kann sich dieses Pixel mit den Feldern auf beiden Seiten teilen."],
              point: [-.26,.12,-.115], pose: [.48,2.44,.26], zoom: 2.28,
              text: ["The Operational Land Imager (OLI) records nine bands, including near-infrared light reflected by leaves. The Thermal Infrared Sensor (TIRS) measures emitted energy in two thermal bands. Together they help map vegetation and estimate land surface temperature.",
                "L’Operational Land Imager (OLI) registra nove bande, incluso il vicino infrarosso riflesso dalle foglie. Il Thermal Infrared Sensor (TIRS) misura l’energia emessa in due bande termiche. Insieme aiutano a mappare la vegetazione e a stimare la temperatura superficiale.",
                "Der Operational Land Imager (OLI) erfasst neun Bänder, darunter das von Blättern reflektierte Nahinfrarot. Der Thermal Infrared Sensor (TIRS) misst die abgegebene Strahlung in zwei Wärmebändern. Die Daten helfen, Vegetation zu kartieren und Oberflächentemperaturen zu schätzen."] },
            { ...platform, fact: ["The onboard recorder holds 3.14 terabits of data, about 393 gigabytes.", "Il registratore di bordo può memorizzare 3,14 terabit di dati, circa 393 gigabyte.", "Der Bordspeicher fasst 3,14 Terabit an Daten, also rund 393 Gigabyte."],
              point: [-.25,.13,.09], pose: [-.55,1.05,-.3], zoom: 2.28 },
            { ...solar, fact: ["Landsat 8 circles Earth in 99 minutes. A 125 amp-hour nickel-hydrogen battery keeps it running in Earth’s shadow.", "Landsat 8 orbita intorno alla Terra in 99 minuti. Una batteria al nichel-idrogeno da 125 Ah lo alimenta quando è in ombra.", "Landsat 8 umrundet die Erde in 99 Minuten. Im Erdschatten versorgt ihn eine Nickel-Wasserstoff-Batterie mit 125 Ah."],
              point: [.122,-.026,.109], pose: [-.14,.13,.15], zoom: 1.32 }
        ]
    },
    {
        name: "Sentinel-2", source: ["Independent 3D reconstruction", "Ricostruzione 3D indipendente", "Eigenständige 3D-Rekonstruktion"],
        url: new URL("./sentinel-2-detail.glb", import.meta.url).href,
        parts: [
            { name: ["Overview", "Panoramica", "Übersicht"], pose: [-1.12,-.52,.47],
              text: ["Sentinel-2 maps land in 13 spectral bands. Its visible and near-infrared imagery helps distinguish vegetation from soil. This simplified reconstruction shows the main subsystems. Select a label to see how each works.",
                "Sentinel-2 osserva la Terra in 13 bande spettrali. Il visibile e il vicino infrarosso aiutano a distinguere la vegetazione dal suolo. Seleziona un’etichetta per esplorare i componenti di questa ricostruzione semplificata.",
                "Sentinel-2 beobachtet die Landoberfläche in 13 Spektralbändern. Sichtbares Licht und Nahinfrarot helfen, Vegetation vom Boden zu unterscheiden. Wähle eine Beschriftung, um die Baugruppen dieser vereinfachten Rekonstruktion zu erkunden."] },
            { key: "payload", name: ["Multispectral Instrument", "Strumento multispettrale", "Multispektralinstrument"],
              short: ["MSI sensor", "Sensore MSI", "MSI-Sensor"],
              fact: ["A single pass covers a strip 290 km wide. Four of the 13 bands resolve the ground in 10 m pixels.", "Una singola acquisizione copre una fascia larga 290 km. Quattro delle 13 bande hanno pixel di 10 m.", "Ein Überflug erfasst einen 290 km breiten Streifen. Vier der 13 Bänder bilden den Boden mit 10 m großen Pixeln ab."],
              point: [.295,-.125,.105], focus: [.298,-.052,.085], pose: [-1.23,-.27,.28], zoom: 1.87,
              text: ["The Multispectral Instrument (MSI) records strips of the landscape as the satellite moves forward. Its red-edge bands sample the sharp rise in leaf reflectance between red and near-infrared light. These measurements help track changes in chlorophyll.",
                "Lo strumento multispettrale (MSI) registra strisce di paesaggio durante il volo. Le bande red edge misurano il rapido aumento della riflettanza delle foglie fra rosso e vicino infrarosso. Aiutano a rilevare variazioni nella clorofilla.",
                "Das Multispektralinstrument (MSI) erfasst die Landschaft beim Überflug in Streifen. Die Red-Edge-Bänder messen den steilen Anstieg der Blattreflexion zwischen Rot und Nahinfrarot. Damit lassen sich Änderungen im Chlorophyllgehalt verfolgen."] },
            { ...platform, fact: ["At 786 km above Earth, Sentinel-2 uses a dual-frequency navigation receiver to track its own position.", "A 786 km dalla Terra, Sentinel-2 determina la propria posizione con un ricevitore di navigazione a doppia frequenza.", "In 786 km Höhe bestimmt Sentinel-2 seine Position mit einem Zweifrequenz-Navigationsempfänger."],
              point: [.305,-.06,-.113], focus: [.305,.012,-.098], pose: [.84,-1.13,.14], zoom: 1.75 },
            { ...solar, fact: ["The batteries were sized for 12 years of operations, well beyond the original 7¼-year design life.", "Le batterie sono state dimensionate per 12 anni di attività, ben oltre la vita nominale di 7 anni e 3 mesi.", "Die Batterien sind für 12 Betriebsjahre ausgelegt. Die ursprünglich geplante Lebensdauer betrug 7¼ Jahre."],
              point: [-.11,-.014,.075], pose: [-1.1,-.28,.22], zoom: 1.35 }
        ]
    }
];
