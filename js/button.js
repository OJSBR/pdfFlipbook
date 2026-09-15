/**
 * @file plugins/generic/pdfFlipbook/js/button.js
 *
 * Copyright (c) 2026 OJSBR (https://ojsbr.com)
 * Distributed under the GNU GPL v3. For full terms see the file docs/COPYING.
 *
 * Adds a "Flip through" button next to every PDF link of the book and chapter
 * pages. Done in the browser because OMP has no hook inside the download link
 * template. Labels and the query parameter come from .pdfFlipbookButtonData.
 */
(function () {
	'use strict';

	function decorate() {
		var data = document.querySelector('.pdfFlipbookButtonData');
		if (!data) {
			return;
		}
		var param = data.getAttribute('data-param');
		var links = document.querySelectorAll('a[href*="/catalog/view/"]');
		Array.prototype.forEach.call(links, function (link) {
			if (link.dataset.flipDone) {
				return;
			}
			link.dataset.flipDone = '1';
			// PDF formats only.
			if ((link.textContent || '').toUpperCase().indexOf('PDF') === -1) {
				return;
			}
			var button = document.createElement('a');
			// The classes of the neighbouring link come first: it is the OMP PDF link
			// (cmp_download_link), which each theme styles as a button. Without them the
			// button only looked like a button where the theme happened to style every
			// link - in the formats box, but not in the chapter list.
			button.className = ((link.className || '') + ' flip_open_btn').trim();
			button.href = link.href + (link.href.indexOf('?') === -1 ? '?' : '&') + param;
			button.textContent = data.getAttribute('data-label');
			button.title = data.getAttribute('data-title');
			link.parentNode.insertBefore(button, link.nextSibling);
		});
	}

	if (document.readyState !== 'loading') {
		decorate();
	} else {
		document.addEventListener('DOMContentLoaded', decorate);
	}
})();
