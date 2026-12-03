// app.js — UI behaviour, ported from main.js / MainMenu.jsx / mapOverlays.js.

(function () {
	const $ = (id) => document.getElementById(id);

	const loaderEl = $("loader");
	const brandEl = $("brand");
	const loadingMessageEl = $("loadingMessage");
	const offlineMessageEl = $("offline-message");
	const onlineDotEl = $("online-dot");
	const mapEl = $("map");
	const dragOverlay = $("drag-overlay");
	const mapTitleEl = $("map-title");
	const basemapBtn = $("base-map--toggle");
	const createBtn = $("create");
	const reportBtn = $("open-report");
	const dataBtn = $("open-data");
	const actionButtonsEl = createBtn.parentElement;
	const sharingModal = $("sharing-modal");
	const modalClose = $("create-modal-close");
	const importChatBtn = $("import-chat-btn");
	const demoChatBtn = $("demo-chat-btn");
	const exportHelpLink = $("export-help-link");
	const exportHelp = $("export-help");
	const shareHelpLink = $("share-help-link");
	const shareHelp = $("share-help");
	const fileInput = $("file-input");
	const filePickerButton = $("filePickerButton");

	let currentDataset = null; // GeoJSON FeatureCollection (== currentDataset in React)
	// Names of the contributors. A chat imported in this session shows the names
	// in the chat on the map; what is shared (report, private link, downloads)
	// uses city names instead while the "Anonymise group members' names" switch is on.
	// observerNames is { city name: name in the chat }, or null when the map was
	// not made from a chat here (then there is nothing to switch).
	let observerNames = null;
	let namesAnonymised = true;

	/* ------------------------------------------------------------------
	 * Browser recommendation (from main.js)
	 * ---------------------------------------------------------------- */
	function showBrowserRecommendationIfNeeded() {
		const ua = navigator.userAgent;
		const isMobile =
			/iPad|iPhone|iPod|android|Mobile|mini|Fennec|Symbian|Windows Phone|BlackBerry|IEMobile/i.test(ua) ||
			(window.innerWidth <= 1024 && ("ontouchstart" in window || navigator.maxTouchPoints > 0));
		const isChrome = /Chrome/.test(ua) && !/Edg|OPR|Brave|SamsungBrowser|UCBrowser|CriOS/.test(ua);
		const isEdge = /Edg/.test(ua);
		if (isMobile && !(isChrome || isEdge)) {
			alert("WAMaps works best on Chrome or Edge browsers.");
		}
	}
	showBrowserRecommendationIfNeeded();

	/* ------------------------------------------------------------------
	 * Splash loader (Loader.jsx: hidden after 1800 ms, then brand appears)
	 * ---------------------------------------------------------------- */
	// The green "Your map is loading" box waits for the splash to finish: a map
	// that starts loading straight away (opened from a link, or a file shared to
	// the app) must not show it on top of the splash.
	let splashDone = false;
	let loadingWanted = false;
	setTimeout(() => {
		loaderEl.style.display = "none";
		brandEl.style.display = "flex";
		map.invalidateSize();
		splashDone = true;
		if (loadingWanted) showLoadingMessage(true);
	}, 1800);

	/* ------------------------------------------------------------------
	 * Online / offline indicator (main.js)
	 * ---------------------------------------------------------------- */
	const setOnline = (online) => {
		onlineDotEl.style.backgroundColor = online ? "transparent" : "#FF6B35";
		onlineDotEl.title = online ? "Online" : "Offline";
	};
	setOnline(navigator.onLine);
	window.addEventListener("online", () => {
		setOnline(true);
		offlineMessageEl.style.display = "none";
	});
	window.addEventListener("offline", () => {
		setOnline(false);
		offlineMessageEl.style.display = "block";
		setTimeout(() => (offlineMessageEl.style.display = "none"), 5000);
	});

	/* ------------------------------------------------------------------
	 * Basemap toggle
	 * ---------------------------------------------------------------- */
	basemapBtn.addEventListener("click", () => {
		basemapBtn.title = `Switch to ${toggleBasemap()}`;
	});

	/* ------------------------------------------------------------------
	 * Create modal (CreateModal in mapOverlays.js)
	 * ---------------------------------------------------------------- */
	const openCreateModal = () => (sharingModal.style.display = "flex");
	// "?" below the two buttons shows / hides the explanations
	const moreBtn = $("modal-more-btn");
	const moreEl = $("modal-more");
	const showMore = (visible) => {
		moreEl.style.display = visible ? "flex" : "none";
		moreBtn.setAttribute("aria-expanded", String(visible));
		moreBtn.classList.toggle("is-open", visible);
	};
	moreBtn.addEventListener("click", () => showMore(moreEl.style.display === "none"));

	const closeCreateModal = () => {
		sharingModal.style.display = "none";
		showContactView(false);
		showMore(false);
	};

	/* "Get in touch": contact form inside the modal, sent through Formspree */
	const modalMainView = sharingModal.querySelector(".option-button-container");
	const contactView = $("contact-view");
	const contactForm = $("contact-form");
	const contactStatus = $("contact-status");
	const contactSend = $("contact-send");

	function showContactView(visible) {
		modalMainView.style.display = visible ? "none" : "flex";
		contactView.style.display = visible ? "block" : "none";
		contactStatus.textContent = "";
		contactStatus.className = "contact-status";
		sharingModal.scrollTop = 0;
	}
	$("contact-link").addEventListener("click", (e) => {
		e.preventDefault();
		showContactView(true);
		contactForm.elements.name.focus();
	});
	$("contact-back").addEventListener("click", () => showContactView(false));
	contactForm.addEventListener("submit", async (e) => {
		e.preventDefault();
		const data = new FormData(contactForm);
		data.append("_subject", "New contact from WhatsApp Maps");
		contactSend.disabled = true;
		contactSend.textContent = "Sending…";
		contactStatus.className = "contact-status";
		contactStatus.textContent = "";
		try {
			const res = await fetch(CONTACT_FORM_URL, { method: "POST", body: data, headers: { Accept: "application/json" } });
			if (!res.ok) throw new Error("Formspree responded " + res.status);
			contactForm.reset();
			contactStatus.classList.add("contact-status--ok");
			contactStatus.textContent = "Thank you. We'll get back to you shortly.";
		} catch (err) {
			console.error("Error sending contact form:", err);
			contactStatus.classList.add("contact-status--error");
			contactStatus.textContent = "Something went wrong. Please try again in a moment.";
		} finally {
			contactSend.disabled = false;
			contactSend.textContent = "Send message";
		}
	});

	modalClose.addEventListener("click", closeCreateModal);
	// Show / hide a help text; the hand points down while it is open.
	// Opening one help text collapses the other.
	const helps = [
		[exportHelpLink, exportHelp, $("export-help-emoji")],
		[shareHelpLink, shareHelp, $("share-help-emoji")],
	];
	let autoHowTimer = null;
	const setHelp = (helpEl, emojiEl, open) => {
		helpEl.style.display = open ? "flex" : "none";
		emojiEl.textContent = open ? "👇" : "👉";
		emojiEl.parentElement.setAttribute("aria-expanded", String(open));
	};
	helps.forEach(([link, helpEl, emojiEl]) =>
		link.addEventListener("click", (e) => {
			e.preventDefault();
			const open = helpEl.style.display === "none";
			helps.forEach(([, otherHelp, otherEmoji]) => setHelp(otherHelp, otherEmoji, false));
			setHelp(helpEl, emojiEl, open);
			// "How do I export…": after half a second, show the mobile animation unless one was chosen
			clearTimeout(autoHowTimer);
			if (open && helpEl === exportHelp) {
				autoHowTimer = setTimeout(() => {
					const chosen = exportHelp.querySelector('[data-how][aria-pressed="true"]');
					if (exportHelp.style.display !== "none" && !chosen) exportHelp.querySelector('[data-how="mobile"]').click();
				}, 500);
			}
		})
	);
	// "How do I export…": mobile or PC? Shows the animation for the choice.
	exportHelp.addEventListener("click", (e) => {
		const choice = e.target.closest("[data-how]")?.dataset.how;
		if (!choice) return;
		exportHelp.querySelectorAll("[data-how]").forEach((btn) => btn.setAttribute("aria-pressed", String(btn.dataset.how === choice)));
		exportHelp.querySelectorAll("[data-how-panel]").forEach((panel) => (panel.style.display = panel.dataset.howPanel === choice ? "block" : "none"));
	});
	// close when clicking outside (useClickOutside)
	document.addEventListener("mousedown", (e) => {
		if (sharingModal.style.display !== "none" && !sharingModal.contains(e.target) && e.target !== createBtn && !createBtn.contains(e.target)) {
			closeCreateModal();
		}
	});
	importChatBtn.addEventListener("click", () => {
		filePickerButton.click();
		closeCreateModal();
		const url = new URL(window.location.href);
		url.searchParams.delete("import");
		window.history.replaceState({}, document.title, url.toString());
	});

	/* ------------------------------------------------------------------
	 * Bottom bar. Before a chat is imported: "Create WhatsApp Map".
	 * Afterwards: back arrow | "Report" | "Map". "Report" opens the report
	 * view; "Map" opens the "Share map" view.
	 * ---------------------------------------------------------------- */
	const handleDownloadMap = async (format) => {
		if (!currentDataset) return;
		// "zip" = the GeoJSON plus the photos from the chat (currentData.imgZip, map.js)
		const shared = shareData(); // with city names while "Anonymise group members' names" is on
		const file = format === "zip" ? await mapDataZip(shared.data, shared.imgZip) : mapDataFile(shared.data, format);
		saveFile(file);
	};
	function saveFile(file) {
		const url = URL.createObjectURL(file);
		const link = document.createElement("a");
		link.href = url;
		link.download = file.name;
		link.click();
		setTimeout(() => URL.revokeObjectURL(url), 2000);
	}

	/* ------------------------------------------------------------------
	 * "Share map" view (the "Map" button). "Send your map with WhatsApp"
	 * encrypts and uploads the map and its photos (js/private.js), then opens
	 * WhatsApp with the message and the private link. The text of the message
	 * can be edited, the link cannot. Below: the downloads.
	 * ---------------------------------------------------------------- */
	let linkShare = null; // { dataset, anonymised, url }: the map that was uploaded and its private link
	let uploading = false;
	let messageDataset = null; // the map the message text was written for
	const shareView = $("share-view");
	const shareText = $("share-message-text");
	const shareLink = $("share-message-link");
	const shareViewStatus = $("share-view-status");
	const shareProgress = $("share-progress");
	const shareProgressBar = $("share-progress-bar");
	const shareSendBtn = $("share-send");
	const shareDownloadStatus = $("share-download-status");

	// percent (0-100) shows the progress bar; without it the bar is hidden
	const setShareStatus = (text, percent) => {
		shareViewStatus.textContent = text || "";
		const busy = typeof percent === "number";
		shareProgress.style.display = busy ? "" : "none";
		if (busy) {
			shareProgressBar.style.width = `${percent}%`;
			shareProgress.setAttribute("aria-valuenow", String(percent));
		}
	};
	// the text box is as tall as its text
	const fitShareText = () => {
		shareText.style.height = "auto";
		shareText.style.height = `${shareText.scrollHeight}px`;
	};
	shareText.addEventListener("input", fitShareText);
	$("share-edit").addEventListener("click", () => {
		shareText.focus();
		shareText.setSelectionRange(shareText.value.length, shareText.value.length);
	});
	// the link on screen belongs to this map, with the names as the switch is now
	const linkIsCurrent = () => Boolean(linkShare) && linkShare.dataset === currentDataset && linkShare.anonymised === namesAnonymised;

	// Copy button: the message as it will be sent (the link too, once it is ready)
	const shareCopyBtn = $("share-copy");
	let copyDoneTimer = null;
	shareCopyBtn.addEventListener("click", async () => {
		const ready = linkIsCurrent();
		const text = `${shareText.value.trim()}${ready ? "\n\n" + linkShare.url : ""}`.trim();
		try {
			await navigator.clipboard.writeText(text);
		} catch (err) {
			// older browsers, or no clipboard permission
			const box = document.createElement("textarea");
			box.value = text;
			box.style.cssText = "position: fixed; opacity: 0;";
			document.body.appendChild(box);
			box.select();
			document.execCommand("copy");
			box.remove();
		}
		shareCopyBtn.classList.add("is-done");
		shareCopyBtn.title = "Copied";
		clearTimeout(copyDoneTimer);
		copyDoneTimer = setTimeout(() => {
			shareCopyBtn.classList.remove("is-done");
			shareCopyBtn.title = "Copy the message";
		}, 1500);
	});
	function showShareLink() {
		shareLink.href = linkShare.url;
		shareLink.textContent = linkShare.url;
		shareLink.style.display = "";
		setShareStatus("");
	}

	// Opens the view. Nothing is encrypted or uploaded yet: that starts with
	// "Send your map with WhatsApp" (sendMap).
	function openShareView() {
		if (!currentDataset) return;
		shareDownloadStatus.textContent = "";
		shareView.style.display = "flex";
		shareView.scrollTop = 0;
		const name = WAReport.nameOf(currentData, WAReport.pointsOf(currentData));
		if (messageDataset !== currentDataset) {
			messageDataset = currentDataset; // another map: start from the standard text again
			shareText.value = PrivateShare.messageFor(name);
		}
		fitShareText();
		if (uploading) return; // the view was closed and opened again during the upload
		shareSendBtn.disabled = false;
		if (linkIsCurrent()) return showShareLink(); // already encrypted: the link is shown again
		shareLink.style.display = "none";
		setShareStatus("");
	}

	const openWhatsApp = () => {
		const text = `${shareText.value.trim()}\n\n${linkShare.url}`.trim();
		window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
	};

	// "Send your map with WhatsApp": encrypts and uploads the map (once per map
	// and per state of the "Anonymise" switch), then opens WhatsApp with the
	// message and the private link.
	async function sendMap() {
		if (!currentDataset || uploading) return;
		if (linkIsCurrent()) return openWhatsApp();
		if (!navigator.onLine) return setShareStatus("You are offline. Connect to the internet to share the map as a link.");
		uploading = true;
		shareSendBtn.disabled = true;
		refreshNamesSwitches();
		try {
			const dataset = currentDataset;
			const anonymised = namesAnonymised;
			const name = WAReport.nameOf(currentData, WAReport.pointsOf(currentData));
			const shared = shareData(); // what is encrypted has the names the switch says
			const { url } = await PrivateShare.upload(shared.data, shared.imgZip, name, (done, total) => {
				const percent = Math.round((done / total) * 100);
				setShareStatus(`Encrypting your map… ${percent}%`, percent);
			});
			linkShare = { dataset, anonymised, url };
			if (!linkIsCurrent()) return setShareStatus(""); // another map was imported meanwhile
			showShareLink();
			// A page may only open another app right after a tap. After a long
			// encryption that moment has passed, so the button is tapped once more.
			if (navigator.userActivation && navigator.userActivation.isActive) openWhatsApp();
			else setShareStatus("Your map is encrypted. Tap “Send your map with WhatsApp” again to open WhatsApp.");
		} catch (err) {
			console.error("Error sharing the map:", err);
			setShareStatus("The map could not be encrypted and uploaded. Check your connection and try again.");
		} finally {
			uploading = false;
			shareSendBtn.disabled = false;
			refreshNamesSwitches();
		}
	}
	const closeShareView = () => (shareView.style.display = "none");
	$("share-view-close").addEventListener("click", closeShareView);
	document.addEventListener("keydown", (e) => {
		if (e.key === "Escape" && shareView.style.display !== "none") closeShareView();
	});
	shareSendBtn.addEventListener("click", sendMap);
	$("share-downloads").addEventListener("click", async (e) => {
		const format = e.target.closest("[data-format]")?.dataset.format;
		if (!format || !currentDataset) return;
		try {
			await handleDownloadMap(format);
			shareDownloadStatus.textContent = format === "zip" ? "ZIP file downloaded. Attach it to a WhatsApp chat or group." : `${format === "csv" ? "CSV" : "GeoJSON"} file downloaded.`;
		} catch (err) {
			console.error("Error downloading data:", err);
		}
	});

	/* ------------------------------------------------------------------
	 * Names of the contributors, and the "Anonymise group members' names" switch at the
	 * top of the report and "Share map" views.
	 *
	 * The map itself (marker popups) always shows the names in the chat.
	 * What is shared uses city names ("Paris-1234") while the switch is on,
	 * which it is by default: the report and its carousel, the encrypted
	 * map behind the private link, and the downloads. Switching rebuilds
	 * what is on screen. The names in the chat are kept in memory only.
	 * ---------------------------------------------------------------- */
	const namesSwitches = [...document.querySelectorAll("[data-names-switch]")];
	const reportView = $("report-view");

	// The dataset to share: the map's own data, or a copy of it with city names
	// while the switch is on. "observersAnonymised" travels with the data so a
	// report made from it later knows which kind of names it holds.
	function shareData() {
		if (!observerNames || !currentDataset) return currentData;
		const cityOf = {};
		for (const [city, real] of Object.entries(observerNames)) cityOf[real] = city;
		const hasCity = (name) => Object.prototype.hasOwnProperty.call(cityOf, name);
		const features = !namesAnonymised
			? currentDataset.features
			: (currentDataset.features || []).map((feature) => {
					const props = feature.properties || {};
					return hasCity(props.observer) ? { ...feature, properties: { ...props, observer: cityOf[props.observer] } } : feature;
				});
		return { data: { ...currentDataset, observersAnonymised: namesAnonymised, features }, imgZip: currentData.imgZip };
	}

	function refreshNamesSwitches() {
		// read by report.js for its "Observer names are anonymised." note
		window.WAMAPS_REAL_NAMES = observerNames ? !namesAnonymised : Boolean(currentDataset) && currentDataset.observersAnonymised === false;
		for (const label of namesSwitches) {
			label.style.display = observerNames ? "flex" : "none";
			const input = label.querySelector("input");
			input.checked = namesAnonymised;
			input.disabled = uploading; // not while a map is being encrypted
			label.querySelector(".names-switch__hint").textContent = namesAnonymised
				? "Shared with city names, like “Paris-1234”. Your own map keeps the real names."
				: "Shared with the names in the chat.";
		}
	}
	function setNamesAnonymised(anonymise) {
		if (!observerNames || !currentDataset || uploading || anonymise === namesAnonymised) return refreshNamesSwitches();
		namesAnonymised = anonymise;
		linkShare = null; // the uploaded map has the other names
		refreshNamesSwitches();
		if (reportView.style.display !== "none") openReport(shareData()); // report and carousel
		if (shareView.style.display !== "none") openShareView(); // the link shown belonged to the other names
	}
	namesSwitches.forEach((label) => label.querySelector("input").addEventListener("change", (e) => setNamesAnonymised(e.target.checked)));

	const refreshCreateButton = () => {
		const hasMap = Boolean(currentDataset);
		// with a map, "Create" becomes a round back arrow that reopens the Create modal
		createBtn.title = hasMap ? "Back: import another chat" : "";
		if (hasMap) createBtn.setAttribute("aria-label", "Back: import another chat");
		else createBtn.removeAttribute("aria-label");
		reportBtn.style.display = hasMap ? "flex" : "none";
		dataBtn.style.display = hasMap ? "flex" : "none";
		actionButtonsEl.classList.toggle("has-map", hasMap);
	};
	createBtn.addEventListener("click", openCreateModal);
	reportBtn.addEventListener("click", () => {
		if (currentDataset) openReport(shareData()); // also holds the photo zip; city names while "Anonymise group members' names" is on
	});
	dataBtn.addEventListener("click", openShareView);

	/* ------------------------------------------------------------------
	 * File picking (FilePicker in MainMenu.jsx) + conversion
	 * ---------------------------------------------------------------- */
	filePickerButton.addEventListener("click", () => fileInput.click());
	fileInput.addEventListener("change", (event) => {
		if (!event.target.files || event.target.files.length === 0) return;
		const file = event.target.files[0];
		loadFile(file);
		event.target.value = null; // Clear the input value
	});

	const showLoadingMessage = (visible) => {
		loadingWanted = visible;
		loadingMessageEl.style.display = visible && splashDone ? "flex" : "none";
	};

	async function loadFile(file) {
		if (!file || !allowedExtensions.some((ext) => file.name.toLowerCase().endsWith(ext))) {
			alert("Please drop a valid file (.zip, .txt, .geojson, .json) or image files.");
			return;
		}
		showLoadingMessage(true);
		try {
			const result = await parseWhatsAppFile(file);
			if (!result.data) {
				showLoadingMessage(false);
				const messages = {
					zip: "This file could not be opened as a ZIP. It may be incomplete or not a real ZIP file. Export the chat again from WhatsApp (\"With media\") and import the .zip file it creates.",
					empty: "This ZIP has no WhatsApp chat in it. Import the .zip file that WhatsApp creates when you export a chat.",
					chat: "The chat in this ZIP could not be read.",
				};
				if (result.error) alert(messages[result.error] || messages.chat);
				return;
			}
			currentDataset = result.data;
			// A chat: the import names every contributor after a city. The map shows
			// the names in the chat instead; sharing starts anonymised (shareData).
			observerNames = result.names && Object.keys(result.names).length > 0 ? result.names : null;
			if (observerNames) {
				for (const feature of result.data.features || []) {
					const props = feature.properties;
					if (props && Object.prototype.hasOwnProperty.call(observerNames, props.observer)) props.observer = observerNames[props.observer];
				}
			}
			namesAnonymised = true;
			refreshNamesSwitches();
			mapTitleEl.textContent = "";
			renderData({ data: result.data, imgZip: result.imgZip }, true);
			refreshCreateButton();
		} catch (err) {
			console.error("Error processing file:", err);
		} finally {
			// React hid the message ~300 ms after the map layer rendered
			setTimeout(() => showLoadingMessage(false), 300);
		}
	}

	/* ------------------------------------------------------------------
	 * Opened from a private map link (?map=<id>#k=<key>): show the map; photos
	 * load when needed. The key was taken out of the address bar by the inline
	 * script in index.html. A link that lost its key asks for it.
	 * ---------------------------------------------------------------- */
	const sharedMapId = PrivateShare.mapIdFromUrl();
	const keyModal = $("key-modal");
	const keyInput = $("key-input");
	const keyStatus = $("key-status");
	const keyOpenBtn = $("key-open");
	const KEY_STORE = "wamaps-map-key-"; // sessionStorage: reloading the tab does not ask again

	async function openSharedMap(text) {
		keyOpenBtn.disabled = true;
		keyStatus.textContent = "Opening the map…";
		showLoadingMessage(true);
		try {
			const result = await PrivateShare.open(sharedMapId, text);
			try {
				sessionStorage.setItem(KEY_STORE + sharedMapId, result.key);
			} catch (err) {}
			keyModal.style.display = "none";
			keyInput.value = "";
			currentDataset = result.data;
			observerNames = null; // a received map: the names are the ones it was shared with
			namesAnonymised = true;
			refreshNamesSwitches();
			mapTitleEl.textContent = "";
			renderData({ data: result.data, imgZip: result.imgZip }, true);
			refreshCreateButton();
		} catch (err) {
			if (!err.code) console.error("Error opening the shared map:", err);
			const messages = {
				nokey: "There is no key in that text. Copy the full link or the whole WhatsApp message and paste it here.",
				wrongkey: "That key does not open this map. Paste the full link you received.",
				missing: "This map is no longer available. Ask the sender to share it again.",
				network: "The map could not be loaded. Check your connection and try again.",
			};
			keyStatus.textContent = messages[err.code] || messages.network;
			keyModal.style.display = "flex";
		} finally {
			showLoadingMessage(false);
			keyOpenBtn.disabled = false;
		}
	}
	$("key-form").addEventListener("submit", (e) => {
		e.preventDefault();
		openSharedMap(keyInput.value);
	});
	// pasting a text that holds a key opens the map straight away
	keyInput.addEventListener("paste", () => setTimeout(() => PrivateShare.keysIn(keyInput.value).length && openSharedMap(keyInput.value), 0));
	const keyPasteBtn = $("key-paste");
	if (navigator.clipboard && navigator.clipboard.readText) {
		keyPasteBtn.style.display = "";
		keyPasteBtn.addEventListener("click", async () => {
			try {
				keyInput.value = await navigator.clipboard.readText();
				openSharedMap(keyInput.value);
			} catch (err) {
				keyStatus.textContent = "Paste was not allowed. Press and hold in the box, then tap Paste.";
				keyInput.focus();
			}
		});
	}
	$("key-cancel").addEventListener("click", () => {
		keyModal.style.display = "none";
		history.replaceState({}, document.title, location.pathname);
	});
	if (sharedMapId) {
		let key = window.WAMAPS_LINK_KEY || null;
		try {
			key = key || sessionStorage.getItem(KEY_STORE + sharedMapId);
		} catch (err) {}
		if (key) openSharedMap(key);
		else keyModal.style.display = "flex";
	}

	// "Open demo chat": fetch the demo zip and run it through the normal import
	demoChatBtn.addEventListener("click", async () => {
		closeCreateModal();
		showLoadingMessage(true);
		try {
			const response = await fetch(DEMO_CHAT_URL);
			if (!response.ok) throw new Error(`HTTP ${response.status}`);
			const blob = await response.blob();
			const name = DEMO_CHAT_URL.split("/").pop() || "demo.zip";
			await loadFile(new File([blob], name, { type: "application/zip" }));
		} catch (err) {
			console.error("Error opening demo chat:", err);
			showLoadingMessage(false);
			alert("Sorry, the demo chat could not be opened. Please try again later.");
		}
	});

	setDataChangedHandler((dataset) => {
		currentDataset = dataset.data;
		linkShare = null; // the map changed: its private link must be made again
	});

	// Service worker, files shared to / opened with the installed app, install button (pwa.js)
	initPwa(loadFile);

	/* ------------------------------------------------------------------
	 * Drag & drop (Map component)
	 * ---------------------------------------------------------------- */
	let dragDepth = 0;
	["dragenter", "dragover", "dragleave", "drop"].forEach((evt) =>
		document.addEventListener(evt, (e) => {
			e.preventDefault();
			e.stopPropagation();
		})
	);
	document.addEventListener("dragenter", () => {
		dragDepth++;
		mapEl.classList.add("drag-over");
		dragOverlay.style.display = "flex";
	});
	document.addEventListener("dragleave", () => {
		dragDepth = Math.max(0, dragDepth - 1);
		if (dragDepth === 0) {
			mapEl.classList.remove("drag-over");
			dragOverlay.style.display = "none";
		}
	});
	document.addEventListener("drop", (e) => {
		dragDepth = 0;
		mapEl.classList.remove("drag-over");
		dragOverlay.style.display = "none";
		const files = [...(e.dataTransfer?.files || [])];
		if (files.length === 0) return;
		const zip = files.find((f) => f.name.toLowerCase().endsWith(".zip")) || files[0];
		loadFile(zip);
	});
})();
