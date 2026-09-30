/**
 * @file cypress/tests/functional/PdfFlipbook.cy.js
 *
 * Copyright (c) 2026 OJSBR (https://ojsbr.com)
 * Distributed under the GNU GPL v3. For full terms see the file docs/COPYING.
 *
 * Functional tests on OMP.
 *
 * Parameters (--env): contextPath, adminUser, adminPassword (captcha on login
 * must be off for the run). The defaults match the data set of PKP's
 * continuous integration, and the first test enables the plugin when it is off.
 *
 * The reader tests also need pdfBookPage: the path, from the site root, of a
 * book page with an available PDF format (for example
 * index.php/press/catalog/book/1). They are skipped without it.
 */

describe('PDF Flipbook plugin', function() {
	const contextPath = Cypress.env('contextPath') || 'publicknowledge';
	const adminUser = Cypress.env('adminUser') || 'admin';
	const adminPassword = Cypress.env('adminPassword') || 'admin';
	const pdfBookPage = Cypress.env('pdfBookPage');

	// ---- OJSBR spec helpers (padrão v2): work on OJS/OMP 3.3, 3.4 and 3.5 and in PKP's CI ----

	const pageUrl = (path) => '/index.php/' + contextPath + (path ? '/' + path : '');

	// Same as PKP's cy.waitJQuery(), which the support files of OJS 3.3 test sites may lack.
	// The Plugins tab can keep requests open for a while (the plugin gallery), hence the timeout.
	const waitJQuery = () => cy.window().its('jQuery.active', {timeout: 60000}).should('eq', 0);

	// Requests carry the browser's User-Agent: OJS 3.3 drops a session whose agent changes.
	const request = (options) => cy.window({log: false}).then((win) => cy.request(Object.assign(
		typeof options === 'string' ? {url: options} : options,
		{headers: Object.assign({'User-Agent': win.navigator.userAgent}, (typeof options === 'string' ? {} : options.headers) || {})}
	)));

	// Signs in through requests (the login page can re-render while it is typed into), then
	// falls back to the form when the session did not stick (OJS 3.3 cookie handling).
	const login = (username, password) => {
		cy.clearCookies();
		request(pageUrl('login')).then((response) => {
			const token = /name="csrfToken" value="([^"]+)"/.exec(response.body)[1];
			// The form posts to the URL with the language: a redirect would turn the POST into a GET.
			const action = /<form[^>]*id="login"[^>]*action="([^"]+)"/.exec(response.body)[1];
			request({method: 'POST', url: action, form: true, body: {csrfToken: token, username: username, password: password}, log: false});
		});
		cy.visit(pageUrl('submissions') + '?reload=' + Date.now());
		cy.get('body').then(($body) => {
			if ($body.find('form#login').length) {
				cy.get('form#login input[name="username"]').type(username, {delay: 0});
				cy.get('form#login input[name="password"]').type(password, {delay: 0, log: false});
				cy.get('form#login').submit();
				cy.get('form#login', {timeout: 30000}).should('not.exist');
			}
		});
	};

	// REST API calls made from the page itself, so they carry the browser's own session.
	const api = (path, options = {}) => cy.window({log: false}).then((win) => cy.wrap(
		win.fetch(path, Object.assign({credentials: 'same-origin'}, options)).then((response) => {
			if (!response.ok) {
				return response.text().then((text) => {
					throw new Error(path + ' answered ' + response.status + ': ' + text.slice(0, 300));
				});
			}
			return response.json();
		}),
		{log: false, timeout: 30000}
	));

	// The website settings page on its Plugins tab (a new query string forces a load). Load it
	// once per test: loading it again while its plugin gallery request is pending stalls the
	// web server of PKP's CI; API calls and settings modals work on the page already open.
	const openPluginsTab = () => {
		cy.visit(pageUrl('management/settings/website') + '?reload=' + Date.now() + '#plugins');
		cy.get('button[id="plugins-button"]', {timeout: 60000}).click();
		cy.get('button[id="plugins-button"]').should('have.attr', 'aria-selected', 'true');
		waitJQuery();
	};

	// Enables the plugin in the grid when it is off (never turns it off).
	const enablePlugin = (rowName) => {
		cy.get('input[id^="select-cell-' + rowName + '-enabled"]', {timeout: 30000}).then(($checkbox) => {
			if (!$checkbox.is(':checked')) {
				cy.wrap($checkbox).click();
				waitJQuery();
			}
		});
		cy.get('input[id^="select-cell-' + rowName + '-enabled"]').should('be.checked');
	};

	// Opens the settings modal from the grid, without reloading the page: a reload right
	// after saving can stall the web server of PKP's CI. The form is fetched each time.
	const openPluginSettings = (rowName, formSelector) => {
		cy.get('a[id*="-row-' + rowName + '-settings-button-"]', {timeout: 30000}).then(($link) => {
			if (!$link.is(':visible')) {
				cy.get('tr[id$="-row-' + rowName + '"] a.show_extras').first().click();
			}
		});
		// The grid may still be animating the extras row: the link is clicked once it exists.
		cy.get('a[id*="-row-' + rowName + '-settings-button-"]').first().click({force: true});
		waitJQuery();
		cy.window().should((win) => {
			expect(win.jQuery(formSelector).data('pkp.handler')).to.exist;
		});
	};

	// ---- end of helpers ----

	const openBookPage = () => cy.visit('/' + pdfBookPage.replace(/^\//, ''));

	// Saves the settings of the button in the modal, on the plugins tab already open.
	const saveSettings = (replace, keepLabel) => {
		openPluginSettings('pdfflipbookplugin', '#pdfFlipbookSettingsForm');
		const tick = (name, on) => cy.get('#pdfFlipbookSettingsForm input[name="' + name + '"]').then(($box) => {
			if ($box.is(':checked') !== on) {
				cy.wrap($box).click();
			}
		});
		tick('replacePdfLink', replace);
		tick('keepPdfLabel', keepLabel);
		cy.get('#pdfFlipbookSettingsForm button[type="submit"]').click();
		waitJQuery();
		// The modal closes only when the save went through.
		cy.get('#pdfFlipbookSettingsForm').should('not.exist');
	};

	// The ordinary PDF links of the page, the ones the button stands next to or replaces.
	const pdfLinks = ($body) => $body.find('a[href*="/catalog/view/"]').filter((i, a) => !a.classList.contains('flip_open_btn') && /PDF/i.test(a.textContent));

	// The counter only leaves the dash once PDF.js opened the document and the first sheet was drawn.
	const waitForPages = () => {
		cy.get('body').should('have.class', 'pdf_flipbook');
		cy.get('#flip_pos', {timeout: 60000}).should('not.contain', '\u2014');
		cy.get('#flip_book .stf__item', {timeout: 60000}).should('have.length.at.least', 1);
	};

	it('Enables the plugin', function() {
		login(adminUser, adminPassword);
		openPluginsTab();
		enablePlugin('pdfflipbookplugin');
	});

	(pdfBookPage ? it : it.skip)('Offers the flipbook next to the ordinary PDF link and renders pages', function() {
		openBookPage();
		// The button sits next to the PDF link, it does not replace it: the reader chooses.
		cy.get('a.flip_open_btn').should('have.length.at.least', 1);
		cy.get('a[href*="/catalog/view/"]').should('have.length.at.least', 1);
		cy.get('a.flip_open_btn').first().should('have.attr', 'href').and('contain', 'reader=flipbook');
		cy.get('a.flip_open_btn').first().click();

		waitForPages();
		cy.get('.flip_area').should('be.visible');
		// The core PDF viewer stays one click away.
		cy.get('a.flip_link').should('have.attr', 'href').and('contain', '/catalog/view/').and('not.contain', 'reader=');
	});

	(pdfBookPage ? it : it.skip)('Navigates, zooms and returns to the book page', function() {
		openBookPage();
		cy.get('a.flip_open_btn').first().click();
		waitForPages();

		cy.get('#flip_pos').invoke('text').then((start) => {
			cy.get('#flip_next').click();
			cy.get('#flip_pos').should('not.have.text', start);
			cy.get('#flip_prev').click();
			cy.get('#flip_pos').should('have.text', start);
		});

		// Zoom destroys and rebuilds StPageFlip; it once rebuilt into an orphan node and
		// left the screen blank with no error in the console.
		cy.get('#flip_zoom_in').click();
		cy.get('#flip_zoom_level').should('not.have.text', '100%');
		cy.get('#flip_book .stf__item', {timeout: 60000}).should('have.length.at.least', 1);
		cy.get('#flip_zoom_out').click();
		cy.get('#flip_zoom_level').should('have.text', '100%');

		cy.get('header.header_viewable_file a.return').click();
		cy.url().should('contain', '/catalog/book/');
	});

	(pdfBookPage ? it : it.skip)('Still opens links shared from earlier releases', function() {
		openBookPage();
		cy.get('a.flip_open_btn').first().invoke('attr', 'href').then((href) => {
			cy.visit(href.replace('reader=flipbook', 'leitor=folhear'));
			waitForPages();
		});
	});

	it('Saves the PDF link settings and reads them back', function() {
		login(adminUser, adminPassword);
		openPluginsTab();
		enablePlugin('pdfflipbookplugin');

		saveSettings(true, true);
		openPluginSettings('pdfflipbookplugin', '#pdfFlipbookSettingsForm');
		cy.get('#pdfFlipbookSettingsForm input[name="replacePdfLink"]').should('be.checked');
		cy.get('#pdfFlipbookSettingsForm input[name="keepPdfLabel"]').should('be.checked');
		cy.get('#pdfFlipbookSettingsForm button[type="submit"]').click();
		waitJQuery();
		// A second modal opened over this one would find this form first.
		cy.get('#pdfFlipbookSettingsForm').should('not.exist');

		// Unticked boxes are not posted: they must still turn the settings off.
		saveSettings(false, false);
		openPluginSettings('pdfflipbookplugin', '#pdfFlipbookSettingsForm');
		cy.get('#pdfFlipbookSettingsForm input[name="replacePdfLink"]').should('not.be.checked');
		cy.get('#pdfFlipbookSettingsForm input[name="keepPdfLabel"]').should('not.be.checked');
	});

	(pdfBookPage ? it : it.skip)('Replaces the PDF link with the flipbook button', function() {
		login(adminUser, adminPassword);
		openPluginsTab();
		saveSettings(true, false);

		openBookPage();
		cy.get('.pdfFlipbookButtonData').invoke('attr', 'data-label').then((label) => {
			cy.get('a.flip_open_btn.flip_replaces_pdf').should('have.length.at.least', 1).each(($button) => {
				expect($button.text().trim()).to.eq(label);
				expect($button.attr('href')).to.contain('reader=flipbook');
			});
		});
		// No PDF link is left beside the button; the links of other formats stay.
		cy.get('body').should(($body) => expect(pdfLinks($body)).to.have.length(0));
		cy.get('a.flip_open_btn.flip_replaces_pdf').first().should('be.visible').click();
		waitForPages();
	});

	(pdfBookPage ? it : it.skip)('Keeps the label of the PDF link when asked to', function() {
		login(adminUser, adminPassword);
		openPluginsTab();
		saveSettings(true, true);

		openBookPage();
		cy.get('.pdfFlipbookButtonData').then(($data) => {
			cy.get('a.flip_open_btn.flip_replaces_pdf.flip_keeps_label').should('have.length.at.least', 1).each(($button) => {
				// The label of the PDF link, not the one of the flipbook; the title still says where it leads.
				expect($button.text()).to.match(/PDF/i);
				expect($button.text()).not.to.contain($data.attr('data-label'));
				expect($button.attr('title')).to.eq($data.attr('data-title'));
				expect($button.attr('href')).to.contain('reader=flipbook');
			});
		});
		cy.get('body').should(($body) => expect(pdfLinks($body)).to.have.length(0));
	});

	it('Puts the PDF link back', function() {
		login(adminUser, adminPassword);
		openPluginsTab();
		saveSettings(false, false);
		if (!pdfBookPage) {
			return;
		}

		openBookPage();
		cy.get('a.flip_open_btn').should('have.length.at.least', 1);
		cy.get('a.flip_replaces_pdf').should('not.exist');
		// Each button stands right after the PDF link it opens.
		cy.get('a.flip_open_btn').each(($button) => {
			const $link = $button.prev('a');
			expect($link.length, 'the PDF link before the button').to.eq(1);
			expect($button.attr('href').split('?')[0]).to.eq($link.attr('href'));
		});
	});
});
