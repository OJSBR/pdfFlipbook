{**
 * plugins/generic/pdfFlipbook/templates/flipbook.tpl
 *
 * Copyright (c) 2026 OJSBR (https://ojsbr.com)
 * Distributed under the GNU GPL v3. For full terms see the file docs/COPYING.
 *
 * Page-turning reader of a PDF file. It reuses the header of the core reader
 * (.header_viewable_file), so Back and Download stay where readers expect them.
 *
 * @hook Templates::Common::Footer::PageFooter []
 *}
<!DOCTYPE html>
<html lang="{$currentLocale|replace:"_":"-"|escape}" xml:lang="{$currentLocale|replace:"_":"-"|escape}">
<head>
	<meta http-equiv="Content-Type" content="text/html; charset={$defaultCharset|escape}" />
	<meta name="viewport" content="width=device-width, initial-scale=1.0" />
	<title>{$submissionFile->getLocalizedData('name')|escape}</title>
	{load_header context="frontend" headers=$headers}
	{load_stylesheet context="frontend" stylesheets=$stylesheets}
	<link rel="stylesheet" href="{$pluginUrl|escape}/styles/flipbook.css?v={$assetVersion|escape:'url'}" type="text/css" />
</head>
<body class="pkp_page_{$requestedPage|escape} pkp_op_{$requestedOp|escape} pdf_flipbook">

	<header class="header_viewable_file">
		<a href="{$parentUrl|escape}" class="return">
			<span class="pkp_screen_reader">{translate key="common.back"}</span>
		</a>
		<span class="title">{$submissionFile->getLocalizedData('name')|escape}</span>
		<a href="{$pdfUrl|escape}" class="download" download>
			<span class="label">{translate key="common.download"}</span>
		</a>
	</header>

	<div class="flip_toolbar">
		<button type="button" id="flip_prev" class="flip_btn" aria-label="{"plugins.generic.pdfFlipbook.previous"|translate|escape}">&lsaquo;</button>
		<span id="flip_pos" class="flip_pos" role="status" aria-live="polite">&mdash;</span>
		<button type="button" id="flip_next" class="flip_btn" aria-label="{"plugins.generic.pdfFlipbook.next"|translate|escape}">&rsaquo;</button>
		<span class="flip_sep"></span>
		<span class="flip_group">
			<button type="button" id="flip_zoom_out" class="flip_btn" aria-label="{"plugins.generic.pdfFlipbook.zoomOut"|translate|escape}">&minus;</button>
			<span id="flip_zoom_level" class="flip_zoom_level">100%</span>
			<button type="button" id="flip_zoom_in" class="flip_btn" aria-label="{"plugins.generic.pdfFlipbook.zoomIn"|translate|escape}">+</button>
		</span>
		<button type="button" id="flip_full" class="flip_btn flip_btn_text">{translate key="plugins.generic.pdfFlipbook.fullScreen"}</button>
		<span class="flip_sep"></span>
		<a class="flip_btn flip_btn_text flip_link" href="{$pdfViewerUrl|escape}">{translate key="plugins.generic.pdfFlipbook.pdfMode"}</a>
	</div>

	<div class="flip_area">
		<div id="flip_book"
			data-pdf-url="{$pdfUrl|escape}"
			data-worker-url="{$pluginUrl|escape}/lib/pdfjs/pdf.worker.js?v={$assetVersion|escape:'url'}"
			data-page-limit="{$pageLimit|escape}"
			data-text-error="{"plugins.generic.pdfFlipbook.error"|translate|escape}"
			data-text-of="{"plugins.generic.pdfFlipbook.of"|translate|escape}"
			data-text-loading="{"plugins.generic.pdfFlipbook.loading"|translate|escape}"
			data-text-too-large="{"plugins.generic.pdfFlipbook.tooLarge"|translate|escape}"></div>
		<div id="flip_status" class="flip_status">{translate key="plugins.generic.pdfFlipbook.loading"}</div>
	</div>

	<script src="{$pluginUrl|escape}/lib/pdfjs/pdf.js?v={$assetVersion|escape:'url'}"></script>
	<script src="{$pluginUrl|escape}/lib/page-flip/page-flip.js?v={$assetVersion|escape:'url'}"></script>
	<script src="{$pluginUrl|escape}/js/flipbook.js?v={$assetVersion|escape:'url'}"></script>
	{call_hook name="Templates::Common::Footer::PageFooter"}
</body>
</html>
