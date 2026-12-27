// mix owns the catalog and the files it names. CC0-1.0.
export const world = {
	name: "World",
	bundle: "https://data.source.coop/smartmaps/foil4gr1/mix/osm-world-1.equat",
	center: [85, 50],
	scale: 60000000,
	attribution: "© OpenStreetMap contributors · ODbL",
};

export async function places() {
	const response = await fetch("https://dwg7.unopengis.org/mix/places.json");
	if (!response.ok) throw new Error(`The mix catalog could not be read (HTTP ${response.status}).`);
	return (await response.json()).places;
}
