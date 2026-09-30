<?php

/**
 * @file plugins/generic/pdfFlipbook/tests/SettingsTest.php
 *
 * Copyright (c) 2026 OJSBR (https://ojsbr.com)
 * Distributed under the GNU GPL v3. For full terms see the file docs/COPYING.
 *
 * @class SettingsTest
 *
 * @brief The settings of a press, from the posted form to the database and from
 *        the database to the element the button script reads.
 */

namespace APP\plugins\generic\pdfFlipbook\tests;

use APP\core\Application;
use APP\core\PageRouter;
use APP\plugins\generic\pdfFlipbook\PdfFlipbookPlugin;
use APP\plugins\generic\pdfFlipbook\PdfFlipbookSettingsForm;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\CoversClass;
use PKP\context\Context;
use PKP\core\PKPRequest;
use PKP\plugins\PluginRegistry;
use PKP\plugins\PluginSettingsDAO;
use PKP\tests\PKPTestCase;

#[CoversClass(PdfFlipbookPlugin::class)]
#[CoversClass(PdfFlipbookSettingsForm::class)]
class SettingsTest extends PKPTestCase
{
    private ?Context $context = null;
    private ?PdfFlipbookPlugin $plugin = null;
    private array $savedSettings = [];

    protected function setUp(): void
    {
        parent::setUp();

        $contextDao = Application::getContextDAO();
        $this->context = $contextDao->getById((int) DB::table($contextDao->tableName)->min($contextDao->primaryKeyColumn));
        if (!$this->context) {
            $this->markTestSkipped('there is no press');
        }

        $this->pinContext();
        PluginRegistry::loadCategory('generic', false, $this->contextId());
        $this->plugin = PluginRegistry::getPlugin('generic', 'pdfflipbookplugin');
        if (!$this->plugin) {
            $this->markTestSkipped('the plugin is not installed here');
        }
        foreach (array_keys(PdfFlipbookPlugin::DEFAULTS) as $name) {
            $this->savedSettings[$name] = $this->plugin->getSetting($this->contextId(), $name);
        }
    }

    protected function tearDown(): void
    {
        foreach ($this->savedSettings as $name => $value) {
            if ($value === null) {
                // Never saved before the test: removed, not left off.
                $this->forgetSetting($name);
            } else {
                $this->plugin->updateSetting($this->contextId(), $name, $value, 'bool');
            }
        }
        $this->savedSettings = [];
        Application::get()->getRequest()->_requestVars = null;
        parent::tearDown();
    }

    public function testAPressThatNeverSavedTheFormKeepsThePdfLink(): void
    {
        foreach (array_keys(PdfFlipbookPlugin::DEFAULTS) as $name) {
            $this->forgetSetting($name);
        }

        $this->assertSame(['replacePdfLink' => false, 'keepPdfLabel' => false], $this->plugin->settings($this->contextId()));
        $data = $this->pageData();
        $this->assertStringContainsString('data-param="reader=flipbook"', $data);
        $this->assertStringNotContainsString('data-replace', $data);
        $this->assertStringNotContainsString('data-keep-label', $data);
    }

    public function testTheFormStoresTheChoiceAndThePageCarriesIt(): void
    {
        // Replace, with the label of the flipbook: the other box is not posted at all.
        $this->post(['replacePdfLink' => '1']);
        $this->assertSame(['replacePdfLink' => '1', 'keepPdfLabel' => '0'], $this->stored());
        $data = $this->pageData();
        $this->assertStringContainsString('data-replace="1"', $data);
        $this->assertStringNotContainsString('data-keep-label', $data);

        // Replace and keep the label of the PDF link.
        $this->post(['replacePdfLink' => '1', 'keepPdfLabel' => '1']);
        $this->assertSame(['replacePdfLink' => '1', 'keepPdfLabel' => '1'], $this->stored());
        $data = $this->pageData();
        $this->assertStringContainsString('data-replace="1"', $data);
        $this->assertStringContainsString('data-keep-label="1"', $data);

        // The form opens with what was saved.
        $form = new PdfFlipbookSettingsForm($this->plugin, $this->contextId());
        $form->initData();
        $this->assertTrue($form->getData('replacePdfLink'));
        $this->assertTrue($form->getData('keepPdfLabel'));

        // Unticking both turns both off, although nothing is posted.
        $this->post([]);
        $this->assertSame(['replacePdfLink' => '0', 'keepPdfLabel' => '0'], $this->stored());
        $this->assertStringNotContainsString('data-replace', $this->pageData());
    }

    public function testKeepingTheLabelAloneChangesNothing(): void
    {
        // The label belongs to the PDF link; with the link in place there is nothing to keep.
        $this->post(['keepPdfLabel' => '1']);
        $this->assertSame(['replacePdfLink' => '0', 'keepPdfLabel' => '1'], $this->stored());
        $data = $this->pageData();
        $this->assertStringNotContainsString('data-replace', $data);
        $this->assertStringNotContainsString('data-keep-label', $data);
    }

    public function testTheElementIsSafeHtml(): void
    {
        $html = PdfFlipbookPlugin::buttonData(['replacePdfLink' => true, 'keepPdfLabel' => true]);
        $this->assertMatchesRegularExpression('/^<div class="pdfFlipbookButtonData" hidden( data-[a-z-]+="[^"<>]*")+><\/div>$/u', $html);
    }

    /** The form as the modal posts it: read from the request, then saved. */
    private function post(array $vars): void
    {
        $request = Application::get()->getRequest();
        $request->_requestVars = $vars;
        $form = new PdfFlipbookSettingsForm($this->plugin, $this->contextId());
        $form->readInputData();
        $form->execute();
        $request->_requestVars = null;
    }

    /** The rows in the database, read past the settings cache. */
    private function stored(): array
    {
        $rows = DB::table('plugin_settings')
            ->where('plugin_name', $this->plugin->getName())
            ->where('context_id', $this->contextId())
            ->whereIn('setting_name', array_keys(PdfFlipbookPlugin::DEFAULTS))
            ->pluck('setting_value', 'setting_name')
            ->all();
        ksort($rows);
        $expected = array_keys(PdfFlipbookPlugin::DEFAULTS);
        sort($expected);
        $this->assertSame($expected, array_keys($rows), 'a setting was not saved');

        return ['replacePdfLink' => (string) $rows['replacePdfLink'], 'keepPdfLabel' => (string) $rows['keepPdfLabel']];
    }

    /** What the book page receives from the hook. */
    private function pageData(): string
    {
        $output = '';
        $this->plugin->addButtonData('Templates::Catalog::Book::Details', [[], null, &$output]);

        return $output;
    }

    /**
     * Remove a setting, as if it had never been saved. Not through
     * PluginSettingsDAO::deleteSetting(), which filters on a "plugin_Name"
     * column: MySQL does not mind the case, PostgreSQL has no such column.
     */
    private function forgetSetting(string $name): void
    {
        $settings = new class () extends PluginSettingsDAO {
            public function forget(int $contextId, string $pluginName, string $name): void
            {
                $pluginName = static::_normalizePluginName($pluginName);
                DB::table('plugin_settings')
                    ->where('plugin_name', $pluginName)
                    ->whereRaw('COALESCE(context_id, 0) = ?', [$contextId])
                    ->where('setting_name', $name)
                    ->delete();
                Cache::forget($this->_getCacheId($contextId, $pluginName, true));
            }
        };
        $settings->forget($this->contextId(), $this->plugin->getName(), $name);
    }

    private function contextId(): int
    {
        return (int) $this->context->getId();
    }

    /** The request of the test answers for the press, as a page of that press would. */
    private function pinContext(): void
    {
        $request = Application::get()->getRequest();
        $router = new class () extends PageRouter {
            public $pinned;

            public function getContext(PKPRequest $request, bool $forceReload = false): ?Context
            {
                return $this->pinned;
            }
        };
        $router->setApplication(Application::get());
        $router->pinned = $this->context;
        $request->setRouter($router);
    }
}
