{**
 * plugins/generic/pdfFlipbook/templates/settingsForm.tpl
 *
 * Copyright (c) 2026 OJSBR (https://ojsbr.com)
 * Distributed under the GNU GPL v3. For full terms see the file docs/COPYING.
 *
 * Settings of the flipbook button.
 *}
<script type="text/javascript">
	$(function() {ldelim}
		$('#pdfFlipbookSettingsForm').pkpHandler('$.pkp.controllers.form.AjaxFormHandler');
	{rdelim});
</script>

<form class="pkp_form" id="pdfFlipbookSettingsForm" method="post" action="{url router=PKP\core\PKPApplication::ROUTE_COMPONENT op="manage" category="generic" plugin=$pluginName verb="settings" save=true}">
	{csrf}

	{include file="controllers/notification/inPlaceNotification.tpl" notificationId="pdfFlipbookFormNotification"}

	{fbvFormArea id="pdfFlipbookPdfLink" title="plugins.generic.pdfFlipbook.settings.pdfLink"}
		{fbvFormSection list=true description="plugins.generic.pdfFlipbook.settings.replacePdfLink.description"}
			{fbvElement type="checkbox" id="replacePdfLink" checked=$replacePdfLink label="plugins.generic.pdfFlipbook.settings.replacePdfLink"}
		{/fbvFormSection}
		{fbvFormSection list=true description="plugins.generic.pdfFlipbook.settings.keepPdfLabel.description"}
			{fbvElement type="checkbox" id="keepPdfLabel" checked=$keepPdfLabel label="plugins.generic.pdfFlipbook.settings.keepPdfLabel"}
		{/fbvFormSection}
	{/fbvFormArea}

	{fbvFormButtons}
</form>
