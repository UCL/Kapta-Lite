// utils.js — helpers used by the chat conversion (unchanged from the original).
const slugify = (str) => {
	str = str.replace(/^\s+|\s+$/g, ""); // trim leading/trailing white space
	str = str.toLowerCase();
	str = str
		.replace(/[^a-z0-9 -]/g, "") // remove any non-alphanumeric characters
		.replace(/\s+/g, "-") // replace spaces with hyphens
		.replace(/-+/g, "-"); // remove consecutive hyphens
	return str;
};

const sha256 = async (text) => {
	const encoder = new TextEncoder();
	const data = encoder.encode(text);
	const hash = await crypto.subtle.digest("SHA-256", data);

	return Array.from(new Uint8Array(hash))
		.map((byte) => byte.toString(16).padStart(2, "0"))
		.join("");
};

// Download names: WhatsAppMaps_<kind>_<YYYY-MM-DD_HH-MM-SS>.<ext>
const exportFilename = (kind, ext) => {
	const d = new Date();
	const p = (n) => String(n).padStart(2, "0");
	const stamp = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`;
	return `WhatsAppMaps_${kind}_${stamp}.${ext}`;
};

// The map data as a downloadable file: "geojson" (can be opened again in
// WhatsApp Maps) or "csv" (one row per point, for spreadsheets).
function mapDataFile(data, format) {
	if (format !== "csv") {
		return new File([JSON.stringify(data)], exportFilename("map_data", "geojson"), { type: "application/geo+json" });
	}
	const points = (data.features || []).filter((f) => Array.isArray(f.geometry && f.geometry.coordinates));
	const keys = [];
	for (const f of points) {
		for (const key of Object.keys(f.properties || {})) if (!keys.includes(key)) keys.push(key);
	}
	const cell = (value) => {
		if (value === null || value === undefined) return "";
		if (typeof value === "number") return String(value);
		let text = Array.isArray(value) ? value.filter(Boolean).join("; ") : typeof value === "object" ? JSON.stringify(value) : String(value);
		text = text.replace(/<br\s*\/?>/gi, " ").replace(/\r?\n/g, " ");
		if (/^[=+\-@]/.test(text)) text = "'" + text; // never let a spreadsheet run chat text as a formula
		return /[",;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
	};
	const rows = [["latitude", "longitude", ...keys].map(cell).join(",")];
	for (const f of points) {
		const [lng, lat] = f.geometry.coordinates;
		rows.push([lat, lng, ...keys.map((key) => (f.properties || {})[key])].map(cell).join(","));
	}
	// the BOM makes Excel read the file as UTF-8
	return new File(["\ufeff" + rows.join("\r\n")], exportFilename("map_data", "csv"), { type: "text/csv" });
}

// A ZIP with the GeoJSON and every photo it refers to. It can be imported
// again in WhatsApp Maps, photos included. imgZip is the JSZip of the chat.
async function mapDataZip(data, imgZip) {
	const zip = new JSZip();
	zip.file("map.geojson", JSON.stringify(data));
	if (imgZip) {
		const names = new Set();
		for (const f of data.features || []) {
			for (const name of (f.properties && f.properties.imgFilenames) || []) if (name) names.add(name);
		}
		for (const name of names) {
			const found = imgZip.file(new RegExp(name.replace(/[-\/\\^$*+?.()|[\]{}]/g, "\\$&") + "$"));
			if (found && found.length > 0) zip.file(name, await found[0].async("blob"));
		}
	}
	return new File([await zip.generateAsync({ type: "blob" })], exportFilename("map_data", "zip"), { type: "application/zip" });
}
