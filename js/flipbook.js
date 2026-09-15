/**
 * @file plugins/generic/pdfFlipbook/js/flipbook.js
 *
 * Copyright (c) 2026 OJSBR (https://ojsbr.com)
 * Distributed under the GNU GPL v3. For full terms see the file docs/COPYING.
 *
 * Page-turning reader: PDF.js draws each page on a canvas and StPageFlip builds
 * the sheets. Design points that are not obvious:
 *
 * - Pages are drawn ON DEMAND and the canvas cache has a ceiling: a PDF of
 *   hundreds of pages does not fit in memory if everything is rasterised.
 * - Zoom, resizing and full screen REBUILD the book. StPageFlip only takes width
 *   and height in its constructor; there is no API to resize on the fly.
 *   Rebuilding keeps the current page and is cheap, because only the neighbours
 *   are drawn again.
 * - StPageFlip MOVES the page divs into its own structure (.stf__block) instead of
 *   cloning them. The reader does not rely on it: a sheet is looked up by
 *   data-page from the book root and, failing that, in the whole document, with a
 *   single warning. Should a future version clone, the reader degrades with a
 *   message instead of silently drawing blank pages.
 * - The configuration is read once from the data attributes of #flip_book: the
 *   element itself is replaced when StPageFlip is destroyed.
 */
(function () {
	'use strict';

	var bookElement = document.getElementById('flip_book');
	var area = document.querySelector('.flip_area');
	var statusElement = document.getElementById('flip_status');
	var positionElement = document.getElementById('flip_pos');
	var zoomElement = document.getElementById('flip_zoom_level');
	if (!bookElement || !area) {
		return;
	}

	var config = {
		pdfUrl: bookElement.getAttribute('data-pdf-url'),
		workerUrl: bookElement.getAttribute('data-worker-url'),
		pageLimit: parseInt(bookElement.getAttribute('data-page-limit'), 10) || 1000,
		text: {
			error: bookElement.getAttribute('data-text-error') || '',
			of: bookElement.getAttribute('data-text-of') || '/',
			loading: bookElement.getAttribute('data-text-loading') || '',
			tooLarge: bookElement.getAttribute('data-text-too-large') || ''
		}
	};

	var NEIGHBOURS = 2; // pages drawn on each side of the current one
	var MAX_CACHE = 14; // canvases kept in memory (the real RAM ceiling)
	var DPR_MAX = 2;
	var ZOOM_MIN = 0.5, ZOOM_MAX = 2.5, ZOOM_STEP = 0.25;

	var pdf = null, flip = null, total = 0, baseViewport = null;
	var zoom = 1, currentSize = null;
	var cache = new Map(); // page number -> rendered canvas
	var used = []; // order of use, to discard the oldest
	var warnedFallback = false;
	var rebuilding = false;

	function setStatus(message) {
		statusElement.textContent = message || '';
		statusElement.style.display = message ? '' : 'none';
	}

	/* ---------- sizes ---------- */

	function computeSize() {
		var portrait = area.clientWidth < 700;
		var columns = portrait ? 1 : 2;
		var maxWidth = Math.floor(area.clientWidth / columns) - 10;
		var maxHeight = area.clientHeight - 10;
		var scale = Math.min(maxWidth / baseViewport.width, maxHeight / baseViewport.height) * zoom;
		return {
			width: Math.max(60, Math.floor(baseViewport.width * scale)),
			height: Math.max(90, Math.floor(baseViewport.height * scale)),
			portrait: portrait
		};
	}

	/* ---------- pages ---------- */

	function pageElement(number) {
		var selector = '.flip_page[data-page="' + number + '"]';
		var element = bookElement.querySelector(selector);
		if (element) {
			return element;
		}
		// Safety net.
		element = document.querySelector(selector);
		if (element && !warnedFallback) {
			warnedFallback = true;
			if (window.console) {
				console.warn('[pdfFlipbook] sheet outside the book root; the library changed its behaviour.');
			}
		}
		return element;
	}

	function placeholder(number) {
		var span = document.createElement('span');
		span.className = 'flip_page_num';
		span.textContent = String(number);
		return span;
	}

	function markUsed(number) {
		var index = used.indexOf(number);
		if (index !== -1) {
			used.splice(index, 1);
		}
		used.push(number);
		while (used.length > MAX_CACHE) {
			var oldest = used.shift();
			var canvas = cache.get(oldest);
			if (canvas) {
				// Frees the bitmap.
				canvas.width = canvas.height = 0;
				cache.delete(oldest);
			}
			var target = pageElement(oldest);
			if (target) {
				target.replaceChildren(placeholder(oldest));
			}
		}
	}

	function draw(number) {
		if (number < 1 || number > total) {
			return Promise.resolve();
		}
		var target = pageElement(number);
		if (!target) {
			return Promise.resolve();
		}
		if (cache.has(number) && target.firstElementChild === cache.get(number)) {
			markUsed(number);
			return Promise.resolve();
		}

		return pdf.getPage(number).then(function (page) {
			var dpr = Math.min(window.devicePixelRatio || 1, DPR_MAX);
			var scale = (currentSize.width / baseViewport.width) * dpr;
			var viewport = page.getViewport({scale: scale});
			var canvas = document.createElement('canvas');
			canvas.width = Math.floor(viewport.width);
			canvas.height = Math.floor(viewport.height);
			canvas.style.width = '100%';
			canvas.style.height = '100%';
			return page.render({canvasContext: canvas.getContext('2d'), viewport: viewport}).promise
				.then(function () {
					var element = pageElement(number);
					if (!element) {
						return;
					}
					element.replaceChildren(canvas);
					cache.set(number, canvas);
					markUsed(number);
				});
		}).catch(function () {
			// A single page that fails does not bring the reader down.
		});
	}

	function drawAround(current) {
		for (var i = current - NEIGHBOURS; i <= current + NEIGHBOURS + 1; i++) {
			draw(i);
		}
	}

	function showPosition(index) {
		var page = Math.min((index || 0) + 1, total);
		positionElement.textContent = page + ' ' + config.text.of + ' ' + total;
	}

	/* ---------- build / rebuild ---------- */

	/* StPageFlip's destroy() removes its OWN container from the page, not only the
	   content. Without recreating it, a rebuild (zoom, resize, full screen) went into
	   an orphan node and the screen stayed empty, with no error in the console. */
	function ensureContainer() {
		if (!bookElement || !document.body.contains(bookElement)) {
			bookElement = document.createElement('div');
			bookElement.id = 'flip_book';
			area.insertBefore(bookElement, area.firstChild);
		}
		return bookElement;
	}

	function build(startPage) {
		currentSize = computeSize();
		ensureContainer();
		bookElement.replaceChildren();
		cache.clear();
		used = [];

		for (var number = 1; number <= total; number++) {
			var div = document.createElement('div');
			div.className = 'flip_page';
			div.setAttribute('data-page', number);
			div.appendChild(placeholder(number));
			bookElement.appendChild(div);
		}

		flip = new St.PageFlip(bookElement, {
			width: currentSize.width,
			height: currentSize.height,
			size: 'fixed',
			maxShadowOpacity: 0.5,
			showCover: true,
			mobileScrollSupport: true,
			usePortrait: true
		});
		flip.loadFromHTML(bookElement.querySelectorAll('.flip_page'));
		flip.on('flip', function (event) {
			showPosition(event.data);
			drawAround(event.data + 1);
		});

		if (startPage && startPage > 1) {
			try {
				flip.turnToPage(Math.min(startPage - 1, total - 1));
			} catch (e) {
				// Stays on the first page.
			}
		}
		var current = (flip.getCurrentPageIndex ? flip.getCurrentPageIndex() : 0) + 1;
		showPosition(current - 1);
		drawAround(current);
		showZoom();
	}

	function rebuild() {
		if (rebuilding || !flip) {
			return;
		}
		rebuilding = true;
		var current = 1;
		try {
			current = (flip.getCurrentPageIndex() || 0) + 1;
		} catch (e) {
			// Rebuild from the first page.
		}
		try {
			flip.destroy();
		} catch (e) {
			// Already gone.
		}
		flip = null;
		build(current);
		rebuilding = false;
	}

	function showZoom() {
		if (zoomElement) {
			zoomElement.textContent = Math.round(zoom * 100) + '%';
		}
	}

	function changeZoom(delta) {
		var next = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom + delta));
		if (next === zoom) {
			return;
		}
		zoom = next;
		rebuild();
	}

	/* ---------- full screen ---------- */

	function isFullScreen() {
		return !!(document.fullscreenElement || document.webkitFullscreenElement);
	}

	function toggleFullScreen() {
		var root = document.documentElement;
		if (!isFullScreen()) {
			(root.requestFullscreen || root.webkitRequestFullscreen || function () {}).call(root);
		} else {
			(document.exitFullscreen || document.webkitExitFullscreen || function () {}).call(document);
		}
	}

	/* ---------- start ---------- */

	if (!window.pdfjsLib || !window.St) {
		setStatus(config.text.error);
		return;
	}
	pdfjsLib.GlobalWorkerOptions.workerSrc = config.workerUrl;

	setStatus(config.text.loading);
	// isEvalSupported: false keeps a crafted font in the PDF from running script
	// (CVE-2024-4367 in the PDF.js 3.x shipped here).
	pdfjsLib.getDocument({url: config.pdfUrl, isEvalSupported: false}).promise.then(function (document_) {
		pdf = document_;
		total = document_.numPages;
		if (total > config.pageLimit) {
			setStatus(config.text.tooLarge.replace('{pages}', total).replace('{limit}', config.pageLimit));
			return null;
		}
		return document_.getPage(1);
	}).then(function (firstPage) {
		if (!firstPage) {
			return;
		}
		baseViewport = firstPage.getViewport({scale: 1});
		setStatus('');
		build(1);

		document.getElementById('flip_prev').addEventListener('click', function () {
			if (flip) {
				flip.flipPrev();
			}
		});
		document.getElementById('flip_next').addEventListener('click', function () {
			if (flip) {
				flip.flipNext();
			}
		});
		document.getElementById('flip_zoom_out').addEventListener('click', function () {
			changeZoom(-ZOOM_STEP);
		});
		document.getElementById('flip_zoom_in').addEventListener('click', function () {
			changeZoom(ZOOM_STEP);
		});
		document.getElementById('flip_full').addEventListener('click', toggleFullScreen);

		document.addEventListener('keydown', function (event) {
			if (event.target && /INPUT|SELECT|TEXTAREA/.test(event.target.tagName)) {
				return;
			}
			if (event.key === 'ArrowLeft') {
				if (flip) {
					flip.flipPrev();
				}
			} else if (event.key === 'ArrowRight') {
				if (flip) {
					flip.flipNext();
				}
			} else if (event.key === '+' || event.key === '=') {
				changeZoom(ZOOM_STEP);
			} else if (event.key === '-') {
				changeZoom(-ZOOM_STEP);
			} else if (event.key.toLowerCase() === 'f') {
				toggleFullScreen();
			}
		});

		// Resizing and rotating the device rebuild the book, with a delay so it does
		// not rebuild on every pixel while the window is dragged.
		var timer = null;
		function scheduleRebuild() {
			clearTimeout(timer);
			timer = setTimeout(rebuild, 250);
		}
		window.addEventListener('resize', scheduleRebuild);
		window.addEventListener('orientationchange', scheduleRebuild);
		document.addEventListener('fullscreenchange', scheduleRebuild);
		document.addEventListener('webkitfullscreenchange', scheduleRebuild);
	}).catch(function (error) {
		setStatus(config.text.error + ' (' + (error && error.message ? error.message : error) + ')');
	});
})();
