// config.js — edit these values to suit your deployment.

// Mapbox token from the original map.js (referer-restricted). If tiles fail to
// load on your domain, set it to "" to fall back to OpenStreetMap tiles.
var MAPBOX_TOKEN =
	"";

// Demo chat opened by the "Open demo chat" button.
var DEMO_CHAT_URL = "https://whatsappmaps-demo.s3.eu-west-2.amazonaws.com/canons2.zip";

// Formspree endpoint that receives the "Get in touch" messages
// (the same form used by the askphotos.earth website).
var CONTACT_FORM_URL = "https://formspree.io/f/xrevyrel";

// Private map links (js/private.js): where the encrypted map and photos go.
// SHARE_API_URL answers POST /upload-url with { presignedUrl } for a PUT to
// S3; SHARE_FILES_URL serves the uploaded files (same backend as v2.0). Both
// must allow this site's address in their CORS settings.
var SHARE_API_URL = "https://5jx97xhyvc.execute-api.eu-west-2.amazonaws.com/prod/captallite";
var SHARE_FILES_URL = "https://d2r9z549in6xyk.cloudfront.net";
