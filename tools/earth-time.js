import zones from "./zones.json";

const rad = Math.PI / 180;

// Use the reference city for the browser's zone. A fixed UTC offset gives
// longitude only, so give those visitors a neutral equatorial view.
export function region(date, zone = Intl.DateTimeFormat().resolvedOptions().timeZone) {
    const [latitude, longitude] = zones[zone] ?? [0, -date.getTimezoneOffset() / 4];
    return { latitude: latitude * rad, longitude: longitude * rad };
}

// Approximate apparent solar time and declination from the fractional year.
// The map's prime meridian is +X and east is toward -Z in SphereGeometry.
export function sunlight(date, vector) {
    const year = date.getUTCFullYear();
    const start = Date.UTC(year, 0, 1);
    const days = (date.getTime() - start) / 86400000;
    const yearDays = (Date.UTC(year + 1, 0, 1) - start) / 86400000;
    const g = 2 * Math.PI * (days - .5) / yearDays;
    const correction = 229.18 * (.000075 + .001868 * Math.cos(g) - .032077 * Math.sin(g)
        - .014615 * Math.cos(2 * g) - .040849 * Math.sin(2 * g));
    const declination = .006918 - .399912 * Math.cos(g) + .070257 * Math.sin(g)
        - .006758 * Math.cos(2 * g) + .000907 * Math.sin(2 * g)
        - .002697 * Math.cos(3 * g) + .00148 * Math.sin(3 * g);
    const longitude = (180 - (days % 1) * 360 - correction / 4) * rad;
    return vector.set(Math.cos(declination) * Math.cos(longitude), Math.sin(declination),
        -Math.cos(declination) * Math.sin(longitude));
}
