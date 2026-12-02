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
	const shareRow = $("share-row");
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
	setTimeout(() => {
		loaderEl.style.display = "none";
		brandEl.style.display = "flex";
		map.invalidateSize();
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
	 * Afterwards: back arrow | "Report" | "Data". "Report" opens the report
	 * view; "Data" swaps the bar for a row with back and the download formats.
	 * ---------------------------------------------------------------- */
	let shareKind = null; // "data" while the share row is shown

	const handleDownloadMap = async (format) => {
		if (!currentDataset) return;
		// "zip" = the GeoJSON plus the photos from the chat (currentData.imgZip, map.js)
		const file = format === "zip" ? await mapDataZip(currentDataset, currentData.imgZip) : mapDataFile(currentDataset, format);
		const url = URL.createObjectURL(file);
		const link = document.createElement("a");
		link.href = url;
		link.download = file.name;
		link.click();
		setTimeout(() => URL.revokeObjectURL(url), 2000);
	};

	// Data row: GeoJSON / CSV / ZIP download the file straight away
	$("format-chooser").addEventListener("click", (e) => {
		const format = e.target.closest("[data-format]")?.dataset.format;
		if (!format || !currentDataset) return;
		handleDownloadMap(format).catch((err) => console.error("Error downloading data:", err));
	});

	// short note above the row, e.g. "CSV file downloaded. Attach it in WhatsApp."
	const rowStatus = $("share-row-status");
	let rowStatusTimer = null;
	function showRowStatus(text) {
		clearTimeout(rowStatusTimer);
		rowStatus.textContent = text || "";
		rowStatus.style.display = text ? "block" : "none";
		if (text) rowStatusTimer = setTimeout(() => showRowStatus(""), 8000);
	}

	const refreshCreateButton = () => {
		const hasMap = Boolean(currentDataset);
		const sharing = hasMap && Boolean(shareKind);
		// with a map, "Create" becomes a round back arrow that reopens the Create modal
		createBtn.title = hasMap ? "Back: import another chat" : "";
		if (hasMap) createBtn.setAttribute("aria-label", "Back: import another chat");
		else createBtn.removeAttribute("aria-label");
		createBtn.style.display = sharing ? "none" : "";
		reportBtn.style.display = hasMap && !sharing ? "flex" : "none";
		dataBtn.style.display = hasMap && !sharing ? "flex" : "none";
		shareRow.style.display = sharing ? "flex" : "none";
		actionButtonsEl.classList.toggle("has-map", hasMap);
	};
	const showShareRow = (kind) => {
		shareKind = kind;
		showRowStatus("");
		refreshCreateButton();
	};
	createBtn.addEventListener("click", openCreateModal);
	reportBtn.addEventListener("click", () => {
		if (currentDataset) openReport(currentData); // currentData (map.js) also holds the photo zip
	});
	dataBtn.addEventListener("click", () => showShareRow("data"));
	shareRow.addEventListener("click", (e) => {
		const action = e.target.closest("[data-share]")?.dataset.share;
		if (action === "back") showShareRow(null);
	});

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
		loadingMessageEl.style.display = visible ? "flex" : "none";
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
			shareKind = null;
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
