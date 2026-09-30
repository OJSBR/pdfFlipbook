/**
 * @file plugins/generic/pdfFlipbook/js/button.js
 *
 * Copyright (c) 2026 OJSBR (https://ojsbr.com)
 * Distributed under the GNU GPL v3. For full terms see the file docs/COPYING.
 *
 * Adds a "Flip through" button next to every PDF link of the book and chapter
 * pages or, when the press chose so, in place of it. Done in the browser because
 * OMP has no hook inside the download link template. Labels, the query parameter
 * and the settings come from .pdfFlipbookButtonData.
 */
(function () {
	'use strict';

	function decorate() {
		var data = document.querySelector('.pdfFlipbookButtonData');
		if (!data) {
			return;
		}
		var param = data.getAttribute('data-param');
		var replace = data.hasAttribute('data-replace');
		var keepLabel = replace && data.hasAttribute('data-keep-label');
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
			button.className = ((link.className || '') + ' flip_open_btn'
				+ (replace ? ' flip_replaces_pdf' : '') + (keepLabel ? ' flip_keeps_label' : '')).trim();
			button.href = link.href + (link.href.indexOf('?') === -1 ? '?' : '&') + param;
			if (keepLabel) {
				// The label of the PDF link as the theme drew it, markup included.
				Array.prototype.forEach.call(link.childNodes, function (node) {
					button.appendChild(node.cloneNode(true));
				});
			} else {
				button.textContent = data.getAttribute('data-label');
			}
			// The title says where the button leads, above all when it keeps the PDF label.
			button.title = data.getAttribute('data-title');
			if (replace) {
				// The PDF viewer stays one click away, from "View as PDF" in the flipbook.
				link.parentNode.replaceChild(button, link);
			} else {
				link.parentNode.insertBefore(button, link.nextSibling);
			}
		});
	}

	if (document.readyState !== 'loading') {
		decorate();
	} else {
		document.addEventListener('DOMContentLoaded', decorate);
	}
})();
