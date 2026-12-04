// map.js — Leaflet map and rendering of the converted chat data.
// Ported 1:1 from the React `Map` / `MapDataLayer` components (WhatsApp
// "features" format). Depends on the global `L` (Leaflet) and `JSZip`.

/************************************************************************************************
 *   Mobile helpers (from main.js)
 ************************************************************************************************/
function isMobileOrTablet() {
	return (
		/iPad|iPhone|iPod|android|Mobile|mini|Fennec|Symbian|Windows Phone|BlackBerry|IEMobile/i.test(
			navigator.userAgent
		) ||
		(window.innerWidth <= 1024 &&
			("ontouchstart" in window || navigator.maxTouchPoints > 0))
	);
}

// The map's size comes from the stylesheet: #map is pinned to the four edges of
// the screen, so it follows a phone's address bar showing and hiding (a height
// set here in pixels went stale, and the page's own height does not follow the
// address bar: the map was cut above the bottom buttons after scrolling the
// report). Further down, Leaflet is told whenever the map's box changes size.

/************************************************************************************************
 *   Icons (FontAwesome SVGs that the React build rendered inline)
 ************************************************************************************************/
const ICONS = {
	edit:
		'<svg class="svg-inline--fa" viewBox="0 0 512 512" fill="currentColor" style="color:#000000;font-size:14px" aria-hidden="true"><path d="M471.6 21.7c-21.9-21.9-57.3-21.9-79.2 0L362.3 51.7l97.9 97.9 30.1-30.1c21.9-21.9 21.9-57.3 0-79.2L471.6 21.7zm-299.2 220c-6.1 6.1-10.8 13.6-13.5 21.9l-29.6 88.8c-2.9 8.6-.6 18.1 5.8 24.6s15.9 8.7 24.6 5.8l88.8-29.6c8.2-2.7 15.7-7.4 21.9-13.5L437.7 172.3 339.7 74.3 172.4 241.7zM96 64C43 64 0 107 0 160V416c0 53 43 96 96 96H352c53 0 96-43 96-96V320c0-17.7-14.3-32-32-32s-32 14.3-32 32v96c0 17.7-14.3 32-32 32H96c-17.7 0-32-14.3-32-32V160c0-17.7 14.3-32 32-32h96c17.7 0 32-14.3 32-32s-14.3-32-32-32H96z"/></svg>',
	next:
		'<svg class="svg-inline--fa" viewBox="0 0 320 512" fill="currentColor" aria-hidden="true"><path d="M52.5 440.6c-9.5 7.9-22.8 9.7-34.1 4.4S0 428.4 0 416V96c0-12.4 7.2-23.7 18.4-29s24.5-3.6 34.1 4.4L224 214.3V256v41.7L52.5 440.6zM256 352V256 128 96c0-17.7 14.3-32 32-32s32 14.3 32 32V416c0 17.7-14.3 32-32 32s-32-14.3-32-32V352z"/></svg>',
};

/************************************************************************************************
 *   Image Download Helper (unchanged logic)
 ************************************************************************************************/
const downloadImageAsPNG = async (imgElement, filename) => {
	try {
		const canvas = document.createElement("canvas");
		const ctx = canvas.getContext("2d");
		canvas.width = imgElement.naturalWidth || imgElement.width;
		canvas.height = imgElement.naturalHeight || imgElement.height;
		ctx.drawImage(imgElement, 0, 0);
		canvas.toBlob((blob) => {
			if (!blob) return;
			const url = URL.createObjectURL(blob);
			const link = document.createElement("a");
			const nameWithoutExt = filename.replace(/\.[^/.]+$/, "");
			link.href = url;
			link.download = `${nameWithoutExt}.png`;
			document.body.appendChild(link);
			link.click();
			document.body.removeChild(link);
			setTimeout(() => URL.revokeObjectURL(url), 10000);
		}, "image/png");
	} catch (error) {
		console.error("Error downloading image as PNG:", error);
		const link = document.createElement("a");
		link.href = imgElement.src;
		const nameWithoutExt = filename.replace(/\.[^/.]+$/, "");
		link.download = `${nameWithoutExt}.png`;
		document.body.appendChild(link);
		link.click();
		document.body.removeChild(link);
	}
};

function attachImageDownloadHandlers(img, filename) {
	img.addEventListener("contextmenu", async (e) => {
		// Handle right-click to ensure PNG download
		e.preventDefault();
		await downloadImageAsPNG(img, filename);
	});
	img.addEventListener("touchstart", () => {
		// Handle long press on mobile devices
		img.dataset.longPressTimeout = setTimeout(() => {
			downloadImageAsPNG(img, filename);
		}, 800); // 800ms long press
	});
	const clearLongPress = () => {
		if (img.dataset.longPressTimeout) {
			clearTimeout(Number(img.dataset.longPressTimeout));
			delete img.dataset.longPressTimeout;
		}
	};
	img.addEventListener("touchend", clearLongPress);
	img.addEventListener("touchmove", clearLongPress);
}

/************************************************************************************************
 *   Basemaps (TileLayers)
 ************************************************************************************************/
// Basemaps cycled by the layers button: dark -> satellite -> streets -> dark
const BASEMAPS = [
	{ style: "dark-v11", label: "dark map" },
	{ style: "satellite-streets-v12", label: "satellite view" },
	{ style: "streets-v12", label: "street map" },
];

function makeTileLayer(index) {
	if (MAPBOX_TOKEN) {
		const style = BASEMAPS[index].style;
		return L.tileLayer(
			`https://api.mapbox.com/styles/v1/mapbox/${style}/tiles/{z}/{x}/{y}?access_token=${MAPBOX_TOKEN}`,
			{ minZoom: 2, maxZoom: 19, attribution: "Mapbox | OSM contributors", crossOrigin: true }
		);
	}
	return L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
		minZoom: 2,
		maxZoom: 19,
		attribution: "&copy; OpenStreetMap contributors",
		crossOrigin: true, // lets the report draw the same tiles onto a canvas
	});
}

/************************************************************************************************
 *  Map (same config as the React MapContainer)
 ************************************************************************************************/
var southWest = L.latLng(-70, -180);
var northEast = L.latLng(80, 180);
var zoomOnload = 3;

const map = L.map("leaflet-map", {
	center: [0, 0],
	zoom: zoomOnload,
	minZoom: 2,
	maxZoom: 21,
	zoomControl: false,
	attributionControl: false,
	maxBounds: L.latLngBounds(southWest, northEast),
	preferCanvas: true,
});

// Redraw when the map's box changes size (address bar, rotation, window resize)
if ("ResizeObserver" in window) {
	new ResizeObserver(() => map.invalidateSize({ pan: false })).observe(document.getElementById("leaflet-map"));
}

L.control.scale({ position: "bottomleft", metric: true, imperial: false }).addTo(map);
L.control.attribution({ position: "bottomright", prefix: "Leaflet" }).addTo(map);

let basemapIndex = 0;
let tileLayer = makeTileLayer(basemapIndex).addTo(map);

// Switch to the next basemap; returns the label of the one that comes after it.
function toggleBasemap() {
	basemapIndex = (basemapIndex + 1) % BASEMAPS.length;
	map.removeLayer(tileLayer);
	tileLayer = makeTileLayer(basemapIndex).addTo(map);
	return BASEMAPS[(basemapIndex + 1) % BASEMAPS.length].label;
}

/************************************************************************************************
 * Display Data (port of MapDataLayer)
 ***********************************************************************************************/
const WhatsAppMarkerIcon = L.divIcon({
	html: `
  <img
    src="images/WAMapsMarker.png"
    alt="WAMaps Marker"
    style="width: 35px; height: 35px;"
  />
`,
	className: "whatsapp-marker-icon",
	iconSize: [30, 30],
	iconAnchor: [15, 30],
});

// A point the sender placed by moving the pin on the map (properties.locationType
// "pin", set by import_whatsapp.js): a yellow marker and a yellow popup
const MapPinMarkerIcon = L.divIcon({
	html: '<span class="map-pin-marker"></span>',
	className: "whatsapp-marker-icon whatsapp-marker-icon--pin",
	iconSize: [30, 30],
	iconAnchor: [15, 30],
});
const isMapPin = (feature) => feature.properties && feature.properties.locationType === "pin";

function getFriendlyDatetime(datetime) {
	// Convert the datetime string into a more readable form
	return datetime.split("T").join(" ").replaceAll("-", "/");
}

const getImageURLFromZip = async (zip, imgFilename) => {
	try {
		const file = zip.file(
			new RegExp(imgFilename.replace(/[-\/\\^$*+?.()|[\]{}]/g, "\\$&") + "$")
		);
		if (!file || file.length === 0) {
			console.error(`File not found in ZIP: ${imgFilename}`);
			return null;
		}
		const blob = await file[0].async("blob");
		let urlCreator = window.URL || window.webkitURL;
		let url = urlCreator.createObjectURL(blob);
		return url;
	} catch (error) {
		console.error(`Error extracting file ${imgFilename}:`, error);
		return null;
	}
};

const dataLayer = L.layerGroup().addTo(map);
const featureImages = {}; // this is basically a cache
let errorPopup = null;
let currentData = null; // { data, imgZip }
let hasInitiallyFitBounds = false;
let onDataChanged = null; // callback so app.js can keep the download in sync

function el(tag, className, text) {
	const node = document.createElement(tag);
	if (className) node.className = className;
	if (text !== undefined) node.textContent = text;
	return node;
}

// A button with an icon of index.html's set (#i-<icon>) before its text
function iconButton(className, icon, text) {
	const button = el("button", className);
	button.innerHTML = `<svg class="ico" aria-hidden="true"><use href="#i-${icon}"/></svg>`;
	button.appendChild(el("span", null, text));
	return button;
}

function setDataChangedHandler(fn) {
	onDataChanged = fn;
}

function showErrorPopup(message) {
	map.setView([0, 0], map.getZoom(), { animate: true }); // Center the map
	const content = document.createElement("div");
	const h2 = el("h2", "error-popup");
	const span = document.createElement("span");
	span.style.fontSize = "1rem";
	span.textContent = t("No data to display or parsing error. ");
	const a = document.createElement("a");
	a.href = "https://form.typeform.com/to/jnnU3B1I";
	a.target = "_blank";
	a.rel = "noopener noreferrer";
	a.textContent = t("Contact us");
	a.style.cssText =
		"display:inline-block;margin-top:1rem;margin-left:0.5rem;padding:0.4rem 0.75rem;background-color:white;color:black;border:black 1px solid;border-radius:8px;text-decoration:none;font-weight:bold;font-size:1rem;font-family:Ubuntu, sans-serif;cursor:pointer";
	h2.append(span, a);
	content.appendChild(h2);
	errorPopup = L.popup({ offset: L.point(0, -15), maxWidth: 200, maxHeight: 400, autoPan: true, autoClose: false })
		.setLatLng([2, 0])
		.setContent(content)
		.openOn(map);
}

/**
 * Render a converted dataset. Returns the number of markers drawn.
 * @param {{data: GeoJSON.FeatureCollection, imgZip: JSZip|null}} dataset
 * @param {boolean} fitBounds  fit map to markers (only on initial load, like React)
 */
function renderData(dataset, fitBounds = true) {
	dataLayer.clearLayers();
	if (errorPopup) {
		map.closePopup(errorPopup);
		errorPopup = null;
	}
	currentData = dataset;
	const { data: geoJSON, imgZip } = dataset;
	const bounds = [];

	if (!geoJSON || !Array.isArray(geoJSON.features)) return 0;

	// If it's the old format with no features
	if (geoJSON.features.length === 0) {
		showErrorPopup();
		return 0;
	}

	geoJSON.features.forEach((feature) => {
		if (!feature.geometry?.coordinates) return;

		const { coordinates } = feature.geometry;
		const latlng = { lat: coordinates[1], lng: coordinates[0] };

		bounds.push([latlng.lat, latlng.lng]);

		const pin = isMapPin(feature);
		const marker = L.marker(latlng, { icon: pin ? MapPinMarkerIcon : WhatsAppMarkerIcon });
		marker.bindPopup(
			() => buildPopup(feature, latlng, imgZip, marker),
			{ offset: L.point(2, -15), maxWidth: 250, maxHeight: 400, className: pin ? "map-pin-popup" : "" }
		);
		marker.on("click", () => handleMarkerClick(feature, imgZip, marker));
		marker.addTo(dataLayer);
	});

	// fit map to bounds only on initial load, not when data changes due to edits/deletes
	if (fitBounds && bounds.length > 0) {
		setTimeout(() => {
			map.fitBounds(bounds);
			hasInitiallyFitBounds = true;
		}, 100); // Small delay to ensure markers are rendered
	}
	return bounds.length;
}

// Handle WhatsApp style image zip: extract images on click (cached)
async function handleMarkerClick(feature, imgZip, marker) {
	if (imgZip && feature.properties?.imgFilenames?.length > 0) {
		let changed = false;
		for (const filename of feature.properties.imgFilenames) {
			if (filename && !featureImages[filename]) {
				featureImages[filename] = await getImageURLFromZip(imgZip, filename);
				changed = true;
			}
		}
		// Re-render the open popup so freshly-extracted images appear
		if (changed && marker.isPopupOpen()) {
			const { coordinates } = feature.geometry;
			marker.setPopupContent(
				buildPopup(feature, { lat: coordinates[1], lng: coordinates[0] }, imgZip, marker)
			);
		}
	}
}

function buildPopup(feature, latlng, imgZip, marker) {
	let observations = feature.properties.observations
		.replace(/remove_this_msg/g, "")
		.replace(/<br\s*\/?>/gi, "\n");
	const imgFilenames = feature.properties.imgFilenames;

	const wrapper = document.createElement("div");
	/* ---------- map pin: say so at the top ---------- */
	if (isMapPin(feature)) {
		const notice = el("div", "map-pin-notice");
		notice.append(el("strong", null, t("📍 Map pin")), el("span", null, t("The sender moved the pin on the map by hand: this is a chosen place, not their own location.")));
		wrapper.appendChild(notice);
	}
	const body = el("div", "map-popup-body");
	wrapper.appendChild(body);

	/* ---------- images ---------- */
	if (imgFilenames && imgFilenames.length > 0) {
		const imagesWrap = el("div", "feature-images");
		imagesWrap.addEventListener("click", (e) => {
			e.stopPropagation();
			const images = document.querySelectorAll(".feature-images img");
			const currentIndex = [...images].findIndex((img) => img.style.display === "block");
			for (let i = 0; i < images.length; i++) {
				images[i].style.display = "none"; // Hide all images
			}
			if (images.length === 0) return;
			const nextIndex = (currentIndex + 1) % images.length; // Loop back to the first image
			images[nextIndex].style.display = "block"; // Show the next image
		});

		imgFilenames.forEach((filename, index) => {
			if (!featureImages[filename]) return;
			const img = document.createElement("img");
			img.src = featureImages[filename];
			img.alt = t("Feature image {n}", { n: index + 1 });
			img.style.display = index > 0 ? "none" : "block";
			attachImageDownloadHandlers(img, filename);
			imagesWrap.appendChild(img);
		});

		if (imgFilenames.length > 1) {
			const next = el("div", "next-image");
			next.innerHTML = ICONS.next;
			imagesWrap.appendChild(next);
		}
		body.appendChild(imagesWrap);
	}

	/* ---------- observations (display / edit) ---------- */
	const obsContainer = el("div", "popup-observation-container");
	body.appendChild(obsContainer);

	const renderDisplay = () => {
		obsContainer.innerHTML = "";
		const display = el("div", "popup-observation-display");
		const text = el("div", "popup-observation-text");
		observations.split("\n").forEach((o) => text.appendChild(el("p", null, o)));
		const btnWrap = el("div", "popup-edit-button-container");
		const editBtn = el("button", "popup-edit-btn");
		editBtn.title = t("Edit observation");
		editBtn.innerHTML = ICONS.edit;
		editBtn.addEventListener("click", (e) => {
			e.stopPropagation();
			renderEdit();
		});
		btnWrap.appendChild(editBtn);
		display.append(text, btnWrap);
		obsContainer.appendChild(display);
	};

	const renderEdit = () => {
		obsContainer.innerHTML = "";
		const textarea = el("textarea", "popup-edit-textarea");
		textarea.value = observations;
		const actions = el("div", "popup-edit-actions");
		const save = iconButton("popup-save-btn", "check", t("Save"));
		save.addEventListener("click", (e) => {
			e.stopPropagation();
			observations = textarea.value;
			feature.properties.observations = observations;
			if (onDataChanged) onDataChanged(currentData);
			renderDisplay();
		});
		const cancel = iconButton("popup-cancel-btn", "x", t("Cancel"));
		cancel.addEventListener("click", (e) => {
			e.stopPropagation();
			renderDisplay();
		});
		actions.append(save, cancel);
		obsContainer.append(textarea, actions);
		textarea.focus();
	};
	renderDisplay();

	/* ---------- footer ---------- */
	const footer = el("div", "map-popup-footer");
	const dir = feature.properties.gpsImgDirection;
	footer.append(
		t("Date: {date}", { date: getFriendlyDatetime(feature.properties.datetime) }),
		document.createElement("br"),
		t("Observer: {name}", { name: feature.properties.observer }),
		document.createElement("br"),
		el("strong", null, t("Coordinates:")),
		document.createElement("br"),
		`lat ${latlng.lat}`,
		document.createElement("br"),
		`lng ${latlng.lng}`,
		document.createElement("br"),
		el("strong", null, t("Direction:")),
		` ${dir && dir !== "not recorded" ? `${dir}°` : t("not recorded")}` // a chat without it stores the words "not recorded"
	);
	const delWrap = el("div", "popup-bottom-delete-container");
	const delBtn = iconButton("popup-bottom-delete-btn", "trash", t("Delete"));
	delBtn.title = t("Delete this point");
	delBtn.addEventListener("click", (e) => {
		e.stopPropagation();
		if (window.confirm(t("Are you sure you want to delete this point?"))) {
			currentData.data.features = currentData.data.features.filter(
				(f) =>
					!(
						f.geometry.coordinates[0] === feature.geometry.coordinates[0] &&
						f.geometry.coordinates[1] === feature.geometry.coordinates[1] &&
						f.properties.datetime === feature.properties.datetime
					)
			);
			map.closePopup();
			dataLayer.removeLayer(marker);
			if (onDataChanged) onDataChanged(currentData);
		}
	});
	delWrap.appendChild(delBtn);
	footer.appendChild(delWrap);
	wrapper.appendChild(footer);

	return wrapper;
}
