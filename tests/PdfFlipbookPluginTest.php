<?php

/**
 * @file plugins/generic/pdfFlipbook/tests/PdfFlipbookPluginTest.php
 *
 * Copyright (c) 2026 OJSBR (https://ojsbr.com)
 * Distributed under the GNU GPL v3. For full terms see the file docs/COPYING.
 *
 * @class PdfFlipbookPluginTest
 *
 * @brief When the flipbook takes over a file, the parameter of earlier releases,
 *        and the reader page.
 */

namespace APP\plugins\generic\pdfFlipbook\tests;

use APP\plugins\generic\pdfFlipbook\PdfFlipbookPlugin;
use PHPUnit\Framework\Attributes\CoversClass;
use PKP\plugins\Hook;
use PKP\tests\PKPTestCase;

#[CoversClass(PdfFlipbookPlugin::class)]
class PdfFlipbookPluginTest extends PKPTestCase
{
    private function file(string $path): string
    {
        return (string) file_get_contents(dirname(__DIR__) . '/' . $path);
    }

    public function testOnlyAPdfTakenOverWhenTheFlipbookIsAskedFor(): void
    {
        $this->assertTrue(PdfFlipbookPlugin::takesOver('flipbook', 'application/pdf'));
        // Without the parameter the core PDF viewer must work as usual.
        foreach ([null, '', 'other'] as $mode) {
            $this->assertFalse(PdfFlipbookPlugin::takesOver($mode, 'application/pdf'), 'Took over with ' . var_export($mode, true));
        }
        foreach (['application/epub+zip', 'audio/mpeg', 'text/html', '', null] as $mimetype) {
            $this->assertFalse(PdfFlipbookPlugin::takesOver('flipbook', $mimetype), 'Took over ' . var_export($mimetype, true));
        }
    }

    public function testLinksOfEarlierReleasesKeepWorking(): void
    {
        $this->assertSame('flipbook', PdfFlipbookPlugin::requestedMode('flipbook', null));
        $this->assertSame('flipbook', PdfFlipbookPlugin::requestedMode(null, 'folhear'));
        $this->assertSame('other', PdfFlipbookPlugin::requestedMode('other', 'folhear'), 'The current parameter wins.');
        $this->assertNull(PdfFlipbookPlugin::requestedMode(null, 'other'));
        $this->assertNull(PdfFlipbookPlugin::requestedMode('', null));
    }

    public function testWithoutAFileTheCoreAnswers(): void
    {
        $this->assertSame(Hook::CONTINUE, (new PdfFlipbookPlugin())->viewCallback('CatalogBookHandler::view', []));
    }

    public function testTheReaderPageKeepsTheCoreFooterHookAndHasNoInlineScript(): void
    {
        $template = $this->file('templates/flipbook.tpl');

        $this->assertStringContainsString('{call_hook name="Templates::Common::Footer::PageFooter"}', $template);
        $this->assertSame(0, preg_match('/<script(?![^>]*\bsrc=)[^>]*>/', $template), 'Inline script in the reader page.');
        preg_match_all('/\{\$(pluginUrl|pdfUrl|parentUrl|pdfViewerUrl)[^}]*\}/', $template, $matches);
        foreach ($matches[0] as $output) {
            $this->assertStringContainsString('|escape', $output, "{$output} is not escaped.");
        }
    }

    public function testThePluginFilesCarryThePluginVersion(): void
    {
        // Without it, browsers keep the files of the previous release after an update.
        $template = $this->file('templates/flipbook.tpl');
        preg_match_all('/\{\$pluginUrl\|escape\}\/[^"]+/', $template, $matches);
        $this->assertCount(5, $matches[0]);
        foreach ($matches[0] as $url) {
            $this->assertStringEndsWith("?v={\$assetVersion|escape:'url'}", $url);
        }
        $plugin = $this->file('PdfFlipbookPlugin.php');
        $this->assertStringContainsString("'/js/button.js' . \$stamp", $plugin);
        $this->assertStringContainsString("'/styles/button.css' . \$stamp", $plugin);
    }

    public function testPdfJsNeverEvaluatesCodeFromThePdf(): void
    {
        // CVE-2024-4367: PDF.js before 4.2.67 can run script from a crafted font when eval is allowed.
        $this->assertStringContainsString('isEvalSupported: false', $this->file('js/flipbook.js'));
    }
}
