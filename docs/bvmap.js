// bvmap layers and codes -> yozora properties, for the Sapporo sample only. CC0-1.0.
// A short form of dwg7/mix mappings/bvmap.csv and tools/transcode.py (commit c522b81, CC0-1.0).
// It is part of this demo, not of ecu: the bundles that mix publishes are in the yozora schema already.
// Text and symbols (Anno, contour values) are left out until ecu draws labels.

const ROAD_RANK = { "3m未満": 0.1, "3m-5.5m未満": 0.3, "5.5m-13m未満": 0.5, "13m-19.5m未満": 0.7, "19.5m以上": 0.9 };
const RAIL_RANK = { "JR": 1.0, "地下鉄": 0.83, "路面": 0.67, "索道": 0.67, "特殊鉄道": 0.5, "側線": 0.5 };
const RAIL_STATE = { "通常部": "surface", "橋・高架": "bridge", "トンネル": "tunnel", "雪覆い": "tunnel", "地下": "underground" };
const ROAD_STATE = { 1: "surface", 2: "tunnel", 3: "bridge", 4: "tunnel" };
const BOUNDARY_RANK = { 1211: 0.9, 1212: 0.6, 1221: 0.4 };

const LAYERS = {
	AdmArea: ["zone", "land"], WA: ["zone", "water"], TpgphArea: ["zone", "landcover"],
	Cstline: ["stream", "coastline"], RvrCL: ["stream", "river-centerline"], WL: ["stream", "waterline"], WRltLine: ["stream", "water-line-annotation"],
	AdmBdry: ["boundary", "admin-boundary"], Cntr: ["contour", "contour"], Isbt: ["contour", "depth-contour"], TpgphLine: ["contour", "landform-line"],
	RdCL: ["transport", "road"], RdEdg: ["transport", "road-edge"], RdCompt: ["transport", "road-component"], RailCL: ["transport", "rail"], RailTrCL: ["transport", "rail-track"],
	BldA: ["building", "building"], StrctArea: ["works", "structure"], StrctLine: ["works", "structure"], WStrA: ["works", "structure"], WStrL: ["works", "structure"],
	PwrTrnsmL: ["works", "power-line"], SpcfArea: ["zone-outline", "special-district-line"],
};

export function yozora(layer, p) {
	const to = LAYERS[layer], code = Number(p.vt_code);
	if (!to || code === 7352 || code === 7372) return null;
	const out = { plane: to[0], class: to[1], level: Number(p.vt_lvorder ?? 0), state: "surface" };
	if (layer === "RdCL") { out.rank = p.vt_rdctg === "高速自動車国道等" ? 1 : ROAD_RANK[p.vt_rnkwidth]; out.state = ROAD_STATE[code % 10]; }
	if (layer === "RailCL") { out.rank = RAIL_RANK[p.vt_rtcode]; out.state = RAIL_STATE[p.vt_railstate]; }
	if (layer === "AdmBdry") out.rank = BOUNDARY_RANK[code];
	return out;
}
